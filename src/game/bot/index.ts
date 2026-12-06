// Bot dispatcher: the turn loop shared by every difficulty. It decides *which* seat acts and
// *which kind* of move is due; the seat's policy supplies the judgment. Pure, and every move is
// picked from getLegalActions, so a bot can never play an illegal one.
import type { BotDifficulty, GameAction, GameState, Player } from '../types'
import type { BotPolicy, TradeDecision } from './common'
import { BID_CASH_BUFFER } from './common'
import { getLegalActions, validateTrade } from '../actions'
import { getAsset } from '../engine'
import { easyPolicy } from './easy'
import { mediumPolicy } from './medium'
import { hardPolicy } from './hard'

const BID_STEP_FRACTION = 0.1

export interface BotMove {
  playerId: string
  action: GameAction
}

/**
 * What an outside advisor (Gemini, for Hard bots) has said about a trade offer so far.
 * `undefined` means no advice is coming: the policy decides. 'pending' means it is on its way:
 * the bot waits rather than answering early.
 */
export type TradeAdvice = (tradeId: string) => TradeDecision | 'pending' | undefined

export interface BotOptions {
  tradeAdvice?: TradeAdvice
}

export const POLICIES: Record<BotDifficulty, BotPolicy> = {
  easy: easyPolicy,
  medium: mediumPolicy,
  hard: hardPolicy,
}

function policyFor(player: Player): BotPolicy {
  return POLICIES[player.botDifficulty ?? 'medium']
}

/**
 * The next move for any seat the bots are playing, or null when every seat that needs to act is
 * a human in control. `isControlled` decides which seats are ours to play. A human seat on
 * takeover plays Medium, but turns every trade down: they didn't agree to be traded with.
 */
export function chooseBotMove(
  state: GameState,
  isControlled: (playerId: string) => boolean,
  options: BotOptions = {},
): BotMove | null {
  if (state.phase !== 'playing' || state.pausedAt) return null
  const current = state.players[state.currentPlayerIndex]
  if (!current) return null

  // Trade responses can come from a seat that isn't the current player
  const trade = state.activeTrade
  if (trade && isControlled(trade.toPlayerId)) {
    const target = state.players.find(p => p.id === trade.toPlayerId)
    if (target) {
      const advice = target.botDifficulty === 'hard' ? options.tradeAdvice?.(trade.id) : undefined
      if (advice === 'pending') return null
      const decision: TradeDecision = !target.isBot ? 'reject' : advice ?? policyFor(target).evaluateTrade(state, target, trade)
      const response = getLegalActions(state, target.id).find(a => a.type === 'RESPOND_TO_TRADE' && a.response === decision)
      if (response) return { playerId: target.id, action: response }
    }
  }

  if (state.turnPhase === 'auction' && state.activeAuction) return chooseAuctionMove(state, isControlled)
  if (!isControlled(current.id)) return null

  const policy = policyFor(current)
  const legal = getLegalActions(state, current.id)
  const find = (type: GameAction['type']) => legal.find(a => a.type === type)
  const act = (action: GameAction | undefined | null): BotMove | null => (action ? { playerId: current.id, action } : null)

  switch (state.turnPhase) {
    case 'pre_roll':
      if (current.inJail && policy.leavesJail(state, current)) {
        const leave = find('USE_JAIL_CARD') ?? find('PAY_JAIL_FINE')
        if (leave) return act(leave)
      }
      return act(policy.manage(state, current, legal)) ?? act(find('ROLL_DICE'))

    case 'awaiting_buy': {
      const buy = legal.find(a => a.type === 'BUY_PROPERTY')
      if (buy?.type === 'BUY_PROPERTY' && policy.wantsToBuy(state, current, buy.squareId)) return act(buy)
      return act(find('DECLINE_PROPERTY'))
    }

    case 'post_roll': {
      // Our own offer is out: give the other side time to answer (the server withdraws it on expiry)
      if (state.activeTrade?.fromPlayerId === current.id && state.activeTrade.expiresAt !== undefined) return null
      const build = act(policy.manage(state, current, legal))
      if (build) return build
      const offer = state.activeTrade ? null : policy.proposeTrade(state, current)
      if (offer && validateTrade(state, offer) === null) return act({ type: 'PROPOSE_TRADE', offer })
      return act(find('END_TURN'))
    }

    case 'debt':
      // Raise cash cheapest-first: buildings, then mortgages; give up only when nothing is left to sell
      return act(find('SELL_HOTEL') ?? find('SELL_HOUSE') ?? find('MORTGAGE_PROPERTY') ?? find('DECLARE_BANKRUPTCY'))

    default:
      return null
  }
}

// Everyone still in the auction who is ours acts in turn; the high bidder can't pass or outbid themselves
function chooseAuctionMove(state: GameState, isControlled: (playerId: string) => boolean): BotMove | null {
  const auction = state.activeAuction
  if (!auction) return null
  for (const id of auction.participants) {
    if (!isControlled(id) || id === auction.currentBidderId) continue
    const player = state.players.find(p => p.id === id)
    if (!player || !getAsset(state, auction.squareId)) continue
    const legal = getLegalActions(state, id)
    const bid = legal.find(a => a.type === 'PLACE_BID')
    const limit = policyFor(player).maxBid(state, player, auction.squareId)
    if (bid?.type === 'PLACE_BID') {
      // Raise by ~10% of the bot's ceiling rather than $1, so an auction between bots ends in a few
      // rounds instead of a 30s crawl; never past the ceiling or into the cash reserve
      const step = Math.max(1, Math.round(limit * BID_STEP_FRACTION))
      const amount = Math.min(bid.amount - 1 + step, limit, player.cash - BID_CASH_BUFFER)
      if (amount >= bid.amount) return { playerId: id, action: { type: 'PLACE_BID', amount } }
    }
    const pass = legal.find(a => a.type === 'PASS_AUCTION')
    if (pass) return { playerId: id, action: pass }
  }
  return null
}
