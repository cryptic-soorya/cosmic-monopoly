import type { GameAction, GameState } from './types'
import { applyAction, getLegalActions, validateTrade } from './actions'

// Random-but-legal move picker. Pure (no React, no globals) so it can drive the debug
// UI's "Chaos" button today and the Phase 1.6 simulation test later.

export interface ChaosMove {
  playerId: string
  action: GameAction
}

// Higher = more likely. Mortgage churn and bankruptcy are deliberately rare so games progress.
const WEIGHTS: Record<GameAction['type'], number> = {
  ROLL_DICE: 10,
  END_TURN: 6,
  BUY_PROPERTY: 5,
  DECLINE_PROPERTY: 1,
  PLACE_BID: 3,
  PASS_AUCTION: 3,
  BUILD_HOUSE: 2,
  BUILD_HOTEL: 2,
  SELL_HOUSE: 0.5,
  SELL_HOTEL: 0.5,
  MORTGAGE_PROPERTY: 0.3,
  UNMORTGAGE_PROPERTY: 0.6,
  PAY_JAIL_FINE: 3,
  USE_JAIL_CARD: 3,
  PROPOSE_TRADE: 0.8,
  RESPOND_TO_TRADE: 5,
  CANCEL_TRADE: 1,
  DECLARE_BANKRUPTCY: 0.01,
}

// Everyone who could legally act right now (auctions and trades involve non-current players)
function candidateActors(state: GameState): string[] {
  const current = state.players[state.currentPlayerIndex]?.id
  const ids = new Set<string>()
  if (current) ids.add(current)
  if (state.activeAuction) state.activeAuction.participants.forEach(id => ids.add(id))
  if (state.activeTrade) ids.add(state.activeTrade.toPlayerId)
  return [...ids]
}

function randomTrade(state: GameState, playerId: string, rng: () => number): ChaosMove | null {
  const me = state.players.find(p => p.id === playerId)
  if (!me || me.properties.length === 0) return null
  const others = state.players.filter(p => p.id !== playerId && !p.isBankrupt)
  if (others.length === 0) return null
  const other = others[Math.floor(rng() * others.length)]
  const give = me.properties[Math.floor(rng() * me.properties.length)]
  const offer = {
    fromPlayerId: playerId,
    toPlayerId: other.id,
    giving: { properties: [give], cash: 0, getOutOfJailCards: 0 },
    receiving: { properties: [], cash: Math.floor(rng() * Math.min(other.cash, 400)), getOutOfJailCards: 0 },
  }
  if (validateTrade(state, offer)) return null
  return { playerId, action: { type: 'PROPOSE_TRADE', offer } }
}

export function pickChaosMove(state: GameState, rng: () => number = Math.random): ChaosMove | null {
  if (state.phase !== 'playing') return null

  const moves: ChaosMove[] = []
  for (const playerId of candidateActors(state)) {
    for (const action of getLegalActions(state, playerId)) moves.push({ playerId, action })
    if (!state.activeTrade && (state.turnPhase === 'pre_roll' || state.turnPhase === 'post_roll')) {
      const trade = randomTrade(state, playerId, rng)
      if (trade && state.players[state.currentPlayerIndex].id === playerId) moves.push(trade)
    }
  }
  if (moves.length === 0) return null

  const total = moves.reduce((sum, m) => sum + WEIGHTS[m.action.type], 0)
  let roll = rng() * total
  let chosen = moves[moves.length - 1]
  for (const move of moves) {
    roll -= WEIGHTS[move.action.type]
    if (roll <= 0) { chosen = move; break }
  }

  // Bids are enumerated at the minimum; sometimes bid higher to exercise the auction math
  if (chosen.action.type === 'PLACE_BID' && rng() < 0.6) {
    const bumped: GameAction = { type: 'PLACE_BID', amount: chosen.action.amount + Math.floor(rng() * 80) }
    if (applyAction(state, chosen.playerId, bumped).ok) chosen = { playerId: chosen.playerId, action: bumped }
  }
  return chosen
}

export interface ChaosRun {
  state: GameState
  applied: number
  // Moves that getLegalActions offered but applyAction then rejected — always an engine bug
  rejected: { move: ChaosMove; error: string }[]
}

export function runChaos(start: GameState, steps: number, rng: () => number = Math.random): ChaosRun {
  let state = start
  let applied = 0
  const rejected: ChaosRun['rejected'] = []
  for (let i = 0; i < steps; i++) {
    const move = pickChaosMove(state, rng)
    if (!move) break
    // Dice come from the same rng, so a seed replays the exact same game
    const dice: [number, number] = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)]
    const result = applyAction(state, move.playerId, move.action, { dice })
    if (result.ok) {
      state = result.state
      applied++
    } else {
      rejected.push({ move, error: result.error })
      break
    }
  }
  return { state, applied, rejected }
}
