// Medium bot: rule-based heuristics, no API. Keeps a cash cushion that scales with how expensive
// the rest of the set is, builds once it owns a full group, and prefers the high-traffic groups.
import type { GameAction, GameState, Player } from '../types'
import type { BotPolicy } from './common'
import { blocksOpponent, completesSet, groupIds, isPriorityGroup, priceOf, tradeScore, unownedCount } from './common'
import { getAsset } from '../engine'
import { createTradeProposer } from './trading'

const BUY_CUSHION_RATIO = 1.5 // cash after buying must exceed 150% of the dearest unowned square in the set
const PRIORITY_CUSHION_RATIO = 0.75 // ...but orange and red see the most traffic, so ask for less
const SET_COMPLETING_MIN_CASH = 50
const BLOCKING_MIN_CASH = 100
const BUILD_MIN_CASH_AFTER = 200
const UNMORTGAGE_MIN_CASH = 500
const EARLY_GAME_UNOWNED = 5 // this many unowned squares or more = still the land-grab phase
const JAIL_FINE_MIN_CASH = 200

export const mediumPolicy: BotPolicy = {
  wantsToBuy(state, player, squareId) {
    const after = player.cash - priceOf(state, squareId)
    if (after < 0) return false
    if (completesSet(state, player, squareId)) return after >= SET_COMPLETING_MIN_CASH
    if (blocksOpponent(state, player, squareId)) return after >= BLOCKING_MIN_CASH

    const dearest = Math.max(...groupIds(state, squareId).filter(id => getAsset(state, id)?.ownerId === null).map(id => priceOf(state, id)))
    const ratio = isPriorityGroup(state, squareId) ? PRIORITY_CUSHION_RATIO : BUY_CUSHION_RATIO
    return after > dearest * ratio
  },

  maxBid(state, player, squareId) {
    const price = priceOf(state, squareId)
    if (completesSet(state, player, squareId)) return Math.round(price * 1.5)
    if (isPriorityGroup(state, squareId)) return Math.round(price * 1.2)
    return price
  },

  // Per the design: sit tight while there is still land to grab, get out once the board is claimed
  leavesJail: (state, player) => unownedCount(state) < EARLY_GAME_UNOWNED && player.cash >= JAIL_FINE_MIN_CASH,

  manage(state, player, legal) {
    return pickBuild(state, player, legal) ?? pickUnmortgage(state, player, legal)
  },

  evaluateTrade: (state, player, trade) => (tradeScore(state, player, trade) > 0 ? 'accept' : 'reject'),

  proposeTrade: createTradeProposer({ cashReserve: 200, cooldownTurns: 6 }),
}

function pickBuild(state: GameState, player: Player, legal: GameAction[]): GameAction | null {
  let best: { action: GameAction; rank: number } | null = null
  for (const action of legal) {
    if (action.type !== 'BUILD_HOUSE' && action.type !== 'BUILD_HOTEL') continue
    const prop = state.properties[action.squareId]
    if (!prop) continue
    const cost = action.type === 'BUILD_HOUSE' ? prop.houseCost : prop.hotelCost
    if (player.cash - cost <= BUILD_MIN_CASH_AFTER) continue
    // Priority groups first, then the cheapest build
    const rank = (isPriorityGroup(state, prop.id) ? 0 : 10_000) + cost
    if (!best || rank < best.rank) best = { action, rank }
  }
  return best?.action ?? null
}

function pickUnmortgage(state: GameState, player: Player, legal: GameAction[]): GameAction | null {
  if (player.cash <= UNMORTGAGE_MIN_CASH) return null
  let best: { action: GameAction; price: number } | null = null
  for (const action of legal) {
    if (action.type !== 'UNMORTGAGE_PROPERTY') continue
    const price = priceOf(state, action.squareId)
    if (!best || price > best.price) best = { action, price }
  }
  return best?.action ?? null
}
