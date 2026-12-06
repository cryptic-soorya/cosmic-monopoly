import type { GameState, GameAction, ActionResult, TradeOffer, Property } from './types'
import { COLOR_GROUPS } from './board-data'
import {
  rollDice, buyProperty, buildHouse, buildHotel, mortgageProperty, unmortgageProperty,
  payJailFine, applyJailCard, placeBid, passAuction, startAuction, endTurn,
  declareBankruptcy, executeTrade, continueTurn, getAsset, getPendingPurchase, addLog,
  sellHouse, sellHotel, settleDebts, checkTimeLimit,
} from './engine'

// The single validated entry point for every game action. The Partykit server, bots,
// UI and tests all go through here — no rules live anywhere else.

export interface ActionOptions {
  dice?: [number, number] // injectable for tests; server leaves this undefined
  now?: number // injectable clock for the game time limit; defaults to Date.now()
}

/** How long an offer stays open before the server withdraws it. */
export const TRADE_OFFER_TTL_MS = 60_000

const fail = (error: string): ActionResult => ({ ok: false, error })
const ok = (state: GameState): ActionResult => ({ ok: true, state })

const MANAGE_PHASES: GameState['turnPhase'][] = ['pre_roll', 'post_roll', 'awaiting_buy']
// While in debt you may only raise cash (or give up): no building, unmortgaging, rolling or ending the turn
const RAISE_CASH_PHASES: GameState['turnPhase'][] = [...MANAGE_PHASES, 'debt']

type TradeSide = TradeOffer['giving']

export function validateTrade(
  state: GameState,
  offer: Pick<TradeOffer, 'fromPlayerId' | 'toPlayerId' | 'giving' | 'receiving'>,
): string | null {
  const from = state.players.find(p => p.id === offer.fromPlayerId)
  const to = state.players.find(p => p.id === offer.toPlayerId)
  if (!from || !to || from.isBankrupt || to.isBankrupt) return 'Trade players are invalid'
  if (from.id === to.id) return 'Cannot trade with yourself'

  const sides: [TradeSide, typeof from, string][] = [
    [offer.giving, from, 'giving'],
    [offer.receiving, to, 'receiving'],
  ]
  for (const [side, owner, label] of sides) {
    if (!Number.isInteger(side.cash) || side.cash < 0) return `Invalid ${label} cash`
    if (!Number.isInteger(side.getOutOfJailCards) || side.getOutOfJailCards < 0) return `Invalid ${label} cards`
    if (side.cash > owner.cash) return `${owner.name} cannot afford $${side.cash}`
    if (side.getOutOfJailCards > owner.getOutOfJailCards) return `${owner.name} lacks those jail cards`
    if (new Set(side.properties).size !== side.properties.length) return 'Duplicate property in trade'
    for (const id of side.properties) {
      const asset = getAsset(state, id)
      if (!asset || asset.ownerId !== owner.id) return `${owner.name} does not own ${id}`
      const prop = state.properties[id]
      if (prop && hasBuildingsInGroup(state, prop)) return `${prop.name}'s color group has buildings`
    }
  }

  const empty = (s: TradeSide) => s.properties.length === 0 && s.cash === 0 && s.getOutOfJailCards === 0
  if (empty(offer.giving) && empty(offer.receiving)) return 'Trade is empty'
  return null
}

function hasBuildingsInGroup(state: GameState, prop: Property): boolean {
  return (COLOR_GROUPS[prop.colorGroup] ?? []).some(id => {
    const p = state.properties[id]
    return p && (p.houses > 0 || p.hasHotel)
  })
}

export function applyAction(
  state: GameState,
  playerId: string,
  action: GameAction,
  opts: ActionOptions = {},
): ActionResult {
  const result = reduceAction(state, playerId, action, opts)
  if (!result.ok) return result
  // Post-processing common to every action: raising enough cash settles queued debts, and an
  // expired game timer ends the game (richest player wins).
  return ok(checkTimeLimit(settleDebts(result.state), opts.now))
}

function reduceAction(
  state: GameState,
  playerId: string,
  action: GameAction,
  opts: ActionOptions,
): ActionResult {
  if (state.phase !== 'playing') return fail('Game is not in progress')
  if (state.pausedAt) return fail('The game is paused')
  const actor = state.players.find(p => p.id === playerId)
  if (!actor || actor.isBankrupt) return fail('Unknown or eliminated player')

  const isCurrent = state.players[state.currentPlayerIndex].id === playerId
  const phase = state.turnPhase

  const requireTurn = (phases: GameState['turnPhase'][]): string | null => {
    if (!isCurrent) return 'Not your turn'
    if (!phases.includes(phase)) return `Not allowed during ${phase}`
    return null
  }
  // Wrap an engine call that signals "illegal" by returning the same state object
  const run = (next: GameState, message: string): ActionResult =>
    next === state ? fail(message) : ok(next)

  switch (action.type) {
    case 'ROLL_DICE': {
      const err = requireTurn(['pre_roll'])
      return err ? fail(err) : ok(rollDice(state, opts.dice))
    }

    case 'BUY_PROPERTY': {
      const err = requireTurn(['awaiting_buy'])
      if (err) return fail(err)
      if (action.squareId !== getPendingPurchase(state)) return fail('You are not standing on that property')
      const bought = buyProperty(state, playerId, action.squareId)
      return bought === state ? fail('Cannot afford this property') : ok(continueTurn(bought))
    }

    case 'DECLINE_PROPERTY': {
      const err = requireTurn(['awaiting_buy'])
      if (err) return fail(err)
      const pending = getPendingPurchase(state)
      if (!pending) return fail('Nothing to decline')
      const declined = addLog(state, playerId, `${actor.name} declines to buy ${getAsset(state, pending)?.name}`, 'system')
      return ok(state.settings.auctionEnabled ? startAuction(declined, pending) : continueTurn(declined))
    }

    case 'PLACE_BID': {
      if (phase !== 'auction' || !state.activeAuction) return fail('No auction in progress')
      if (!state.activeAuction.participants.includes(playerId)) return fail('You are not in this auction')
      return run(placeBid(state, playerId, action.amount), 'Invalid bid')
    }

    case 'PASS_AUCTION': {
      if (phase !== 'auction' || !state.activeAuction) return fail('No auction in progress')
      return run(passAuction(state, playerId), 'Cannot pass (not a participant, or you hold the high bid)')
    }

    case 'BUILD_HOUSE': {
      const err = requireTurn(MANAGE_PHASES)
      return err ? fail(err) : run(buildHouse(state, playerId, action.squareId), 'Cannot build a house there')
    }
    case 'BUILD_HOTEL': {
      const err = requireTurn(MANAGE_PHASES)
      return err ? fail(err) : run(buildHotel(state, playerId, action.squareId), 'Cannot build a hotel there')
    }
    case 'SELL_HOUSE': {
      const err = requireTurn(RAISE_CASH_PHASES)
      return err ? fail(err) : run(sellHouse(state, playerId, action.squareId), 'Cannot sell a house there (sell evenly across the group)')
    }
    case 'SELL_HOTEL': {
      const err = requireTurn(RAISE_CASH_PHASES)
      return err ? fail(err) : run(sellHotel(state, playerId, action.squareId), 'Cannot sell that hotel (the bank needs 4 houses to give back)')
    }
    case 'MORTGAGE_PROPERTY': {
      const err = requireTurn(RAISE_CASH_PHASES)
      return err ? fail(err) : run(mortgageProperty(state, playerId, action.squareId), 'Cannot mortgage that')
    }
    case 'UNMORTGAGE_PROPERTY': {
      const err = requireTurn(MANAGE_PHASES)
      return err ? fail(err) : run(unmortgageProperty(state, playerId, action.squareId), 'Cannot unmortgage that')
    }

    case 'PAY_JAIL_FINE': {
      const err = requireTurn(['pre_roll'])
      return err ? fail(err) : run(payJailFine(state), 'You are not in jail or cannot afford the fine')
    }
    case 'USE_JAIL_CARD': {
      const err = requireTurn(['pre_roll'])
      return err ? fail(err) : run(applyJailCard(state), 'You are not in jail or have no card')
    }

    case 'END_TURN': {
      const err = requireTurn(['post_roll'])
      return err ? fail(err) : run(endTurn(state), 'Cannot end turn')
    }

    case 'DECLARE_BANKRUPTCY': {
      const err = requireTurn(RAISE_CASH_PHASES)
      if (err) return fail(err)
      // Bankrupt because of a debt to a player → that player inherits. Debts to the bank or
      // split between several players send the assets back to the bank.
      const debt = state.debts[0]
      const creditorId = debt && !debt.splitAmong ? debt.creditorId ?? undefined : undefined
      return ok(continueTurn(declareBankruptcy(state, playerId, creditorId)))
    }

    case 'PROPOSE_TRADE': {
      if (phase === 'auction') return fail('No trading during an auction')
      if (state.activeTrade) return fail('Another trade is already pending')
      if (action.offer.fromPlayerId !== playerId) return fail('You can only propose trades from yourself')
      const invalid = validateTrade(state, action.offer)
      if (invalid) return fail(invalid)
      const { fromPlayerId, toPlayerId, giving, receiving } = action.offer
      const trade: TradeOffer = {
        id: `trade-${state.turnCount}-${state.log.length}`,
        fromPlayerId, toPlayerId, giving, receiving, status: 'pending',
        ...(opts.now !== undefined && { expiresAt: opts.now + TRADE_OFFER_TTL_MS }),
      }
      const to = state.players.find(p => p.id === toPlayerId)
      const side = (s: TradeSide) => [...s.properties.map(id => getAsset(state, id)?.name ?? id), ...(s.cash ? [`$${s.cash}`] : []), ...(s.getOutOfJailCards ? ['a jail card'] : [])].join(', ') || 'nothing'
      const logged = addLog(state, playerId, `${actor.name} offers ${to?.name ?? 'a player'} a trade: ${side(giving)} for ${side(receiving)}`, 'trade')
      return ok({ ...logged, activeTrade: trade, lastProposedTurn: { ...state.lastProposedTurn, [playerId]: state.turnCount } })
    }

    case 'RESPOND_TO_TRADE': {
      const trade = state.activeTrade
      if (phase === 'auction') return fail('No trading during an auction')
      if (!trade || trade.id !== action.tradeId) return fail('No such trade')
      if (trade.toPlayerId !== playerId) return fail('Only the recipient can respond')
      if (action.response === 'reject') {
        const from = state.players.find(p => p.id === trade.fromPlayerId)
        const s = addLog({ ...state, activeTrade: null }, playerId, `${actor.name} said NO to ${from?.name ?? 'the'} trade offer`, 'trade')
        return ok(s)
      }
      const invalid = validateTrade(state, trade)
      if (invalid) return fail(invalid)
      const done = executeTrade(state, { ...trade, status: 'accepted' })
      return ok({ ...done, activeTrade: null })
    }

    case 'CANCEL_TRADE': {
      if (!state.activeTrade || state.activeTrade.fromPlayerId !== playerId) return fail('No trade of yours to cancel')
      return ok(addLog({ ...state, activeTrade: null }, playerId, `${actor.name} withdrew the trade offer`, 'trade'))
    }
  }
}

// Every concrete action `playerId` may take right now. Candidates are filtered through
// `applyAction`, so this can never disagree with the rules.
// Open-ended actions are not enumerated: PROPOSE_TRADE (build an offer yourself), and
// PLACE_BID is listed once at the minimum legal bid (any higher affordable amount is also legal).
export function getLegalActions(state: GameState, playerId: string): GameAction[] {
  const player = state.players.find(p => p.id === playerId)
  if (!player || state.pausedAt) return []

  const candidates: GameAction[] = [
    { type: 'ROLL_DICE' },
    { type: 'END_TURN' },
    { type: 'PAY_JAIL_FINE' },
    { type: 'USE_JAIL_CARD' },
    { type: 'DECLINE_PROPERTY' },
    { type: 'PASS_AUCTION' },
    { type: 'DECLARE_BANKRUPTCY' },
    { type: 'CANCEL_TRADE' },
  ]

  const pending = getPendingPurchase(state)
  if (pending) candidates.push({ type: 'BUY_PROPERTY', squareId: pending })

  if (state.activeAuction) {
    candidates.push({ type: 'PLACE_BID', amount: state.activeAuction.currentBid + 1 })
  }
  if (state.activeTrade) {
    candidates.push(
      { type: 'RESPOND_TO_TRADE', tradeId: state.activeTrade.id, response: 'accept' },
      { type: 'RESPOND_TO_TRADE', tradeId: state.activeTrade.id, response: 'reject' },
    )
  }
  // Build / sell / mortgage only apply to the current player in the phases that allow them;
  // skipping the rest avoids ~170 pointless reducer calls per query.
  const canManage = state.players[state.currentPlayerIndex]?.id === playerId && RAISE_CASH_PHASES.includes(state.turnPhase)
  for (const squareId of canManage ? player.properties : []) {
    candidates.push(
      { type: 'BUILD_HOUSE', squareId },
      { type: 'BUILD_HOTEL', squareId },
      { type: 'SELL_HOUSE', squareId },
      { type: 'SELL_HOTEL', squareId },
      { type: 'MORTGAGE_PROPERTY', squareId },
      { type: 'UNMORTGAGE_PROPERTY', squareId },
    )
  }

  // Fixed dice so enumeration never consumes randomness
  return candidates.filter(a => applyAction(state, playerId, a, { dice: [1, 2] }).ok)
}

/** Withdraws an offer nobody answered in time. Returns the same state when there is nothing to expire. */
export function expireTrade(state: GameState, now: number): GameState {
  const trade = state.activeTrade
  if (!trade?.expiresAt || trade.expiresAt > now) return state
  const to = state.players.find(p => p.id === trade.toPlayerId)
  return addLog({ ...state, activeTrade: null }, trade.fromPlayerId, `The offer to ${to?.name ?? 'a player'} expired`, 'trade')
}
