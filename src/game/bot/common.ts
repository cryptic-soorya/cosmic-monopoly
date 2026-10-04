// Shared vocabulary for the bot policies: what a policy has to answer, plus the valuation helpers
// the heuristic bots use. Everything here is pure and works on plain GameState.
import type { GameAction, GameState, Player, TradeOffer } from '../types'
import { COLOR_GROUPS } from '../board-data'
import { getAsset } from '../engine'

export type TradeDecision = 'accept' | 'reject'

/**
 * The judgment calls that differ between difficulties. The turn loop in `index.ts` owns the
 * mechanics (phases, legality, pacing); a policy only says what it *wants*.
 */
export interface BotPolicy {
  /** Buy the property the bot is standing on? (The alternative is declining, which starts an auction.) */
  wantsToBuy(state: GameState, player: Player, squareId: string): boolean
  /** The highest bid the bot will make in an auction for this square. */
  maxBid(state: GameState, player: Player, squareId: string): number
  /** In jail: leave by card/fine (true) or sit and roll for doubles (false)? */
  leavesJail(state: GameState, player: Player): boolean
  /** An optional build/unmortgage move for the turn's free-action windows, picked from `legal`. */
  manage(state: GameState, player: Player, legal: GameAction[]): GameAction | null
  /** The bot is the target of a trade offer. */
  evaluateTrade(state: GameState, player: Player, trade: TradeOffer): TradeDecision
  /** An offer the bot wants to make this turn, or null. Offers are always validated by the caller. */
  proposeTrade(state: GameState, player: Player): TradeProposal | null
}

export type TradeProposal = Omit<TradeOffer, 'id' | 'status'>

/** Cash every heuristic bot keeps in reserve when bidding. */
export const BID_CASH_BUFFER = 150

export type TradeSide = TradeOffer['giving']

const JAIL_CARD_VALUE = 50

/** Squares that make up the same set as `squareId` (color group, all railroads, or all utilities). */
export function groupIds(state: GameState, squareId: string): string[] {
  const prop = state.properties[squareId]
  if (prop) return COLOR_GROUPS[prop.colorGroup] ?? [squareId]
  if (state.railroads[squareId]) return Object.keys(state.railroads)
  if (state.utilities[squareId]) return Object.keys(state.utilities)
  return [squareId]
}

export function isPriorityGroup(state: GameState, squareId: string): boolean {
  const group = state.properties[squareId]?.colorGroup
  return group === 'orange' || group === 'red'
}

export function unownedCount(state: GameState): number {
  return [...Object.values(state.properties), ...Object.values(state.railroads), ...Object.values(state.utilities)].filter(
    a => a.ownerId === null,
  ).length
}

/** Buying `squareId` would give `player` every square in its set. */
export function completesSet(state: GameState, player: Player, squareId: string): boolean {
  return groupIds(state, squareId).every(id => id === squareId || getAsset(state, id)?.ownerId === player.id)
}

/** Another player already holds every other square of the set: buying it denies them a monopoly. */
export function blocksOpponent(state: GameState, player: Player, squareId: string): boolean {
  const others = groupIds(state, squareId).filter(id => id !== squareId)
  if (others.length === 0) return false
  const owner = getAsset(state, others[0])?.ownerId
  return !!owner && owner !== player.id && others.every(id => getAsset(state, id)?.ownerId === owner)
}

export function priceOf(state: GameState, squareId: string): number {
  return getAsset(state, squareId)?.price ?? 0
}

function tradeAssetValue(state: GameState, squareId: string): number {
  const asset = getAsset(state, squareId)
  if (!asset) return 0
  return asset.isMortgaged ? asset.mortgageValue : asset.price
}

function sideValue(state: GameState, side: TradeSide): number {
  return (
    side.cash +
    side.getOutOfJailCards * JAIL_CARD_VALUE +
    side.properties.reduce((sum, id) => sum + tradeAssetValue(state, id), 0)
  )
}

// Owning a whole color group is what makes rent (and building) possible, so completed groups are
// worth more than the sum of their squares.
function monopolyBonus(state: GameState, owned: Set<string>): number {
  let bonus = 0
  for (const ids of Object.values(COLOR_GROUPS)) {
    if (ids.every(id => owned.has(id))) bonus += ids.reduce((sum, id) => sum + priceOf(state, id), 0) * 0.5
  }
  return bonus
}

/**
 * How much better off `bot` is if it accepts `trade` (negative = worse). "Better off" is face
 * value in and out, plus the value of monopolies gained or lost. Handing the proposer a
 * monopoly is penalised at 75% of what it is worth to them: it makes them a rent threat.
 * `giving` is what the proposer hands over, `receiving` what they ask for from the bot.
 */
export function tradeScore(state: GameState, bot: Player, trade: TradeOffer): number {
  const proposer = state.players.find(p => p.id === trade.fromPlayerId)
  if (!proposer) return -Infinity

  const botBefore = new Set(bot.properties)
  const botAfter = new Set([...bot.properties.filter(id => !trade.receiving.properties.includes(id)), ...trade.giving.properties])
  const theirBefore = new Set(proposer.properties)
  const theirAfter = new Set([
    ...proposer.properties.filter(id => !trade.giving.properties.includes(id)),
    ...trade.receiving.properties,
  ])

  const gained = sideValue(state, trade.giving) - sideValue(state, trade.receiving)
  const ownBonus = monopolyBonus(state, botAfter) - monopolyBonus(state, botBefore)
  const theirBonus = monopolyBonus(state, theirAfter) - monopolyBonus(state, theirBefore)
  return gained + ownBonus - 0.75 * theirBonus
}
