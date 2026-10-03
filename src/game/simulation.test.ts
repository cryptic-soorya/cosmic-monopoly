import { createInitialState, createPlayer, checkInvariants } from './engine'
import { applyAction, getLegalActions } from './actions'
import { pickChaosMove } from './chaos'
import type { GameAction, GameState } from './types'

// Simulation tests: thousands of random-legal-action games, with the engine's structural
// invariants (ownership agreement, no negative cash, building supply, jail-card conservation…)
// checked after EVERY action. Cheapest way to find the bugs unit tests don't imagine.

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Deck shuffles use Math.random; pin it to the seeded rng so any failure replays exactly
function seedGlobalRandom(rng: () => number): void {
  jest.spyOn(Math, 'random').mockImplementation(rng)
}
afterEach(() => jest.restoreAllMocks())

const totalCash = (s: GameState) => s.players.reduce((n, p) => n + p.cash, 0)

function newGame(seed: number, extra: Partial<GameState['settings']> = {}): GameState {
  const count = 2 + (seed % 4)
  const players = Array.from({ length: count }, (_, i) => createPlayer(`p${i}`, `P${i}`, 'ship'))
  return { ...createInitialState(`sim-${seed}`, players, extra), startedAt: 0 }
}

// A plain "reasonable" player: buys everything, builds when flush, mortgages/sells to survive.
function greedyMove(state: GameState): { playerId: string; action: GameAction } | null {
  const actors = new Set<string>([state.players[state.currentPlayerIndex].id])
  state.activeAuction?.participants.forEach(id => actors.add(id))

  for (const playerId of actors) {
    const legal = getLegalActions(state, playerId)
    const has = (t: GameAction['type']) => legal.find(a => a.type === t)
    const player = state.players.find(p => p.id === playerId)!

    if (state.turnPhase === 'auction') {
      const bid = has('PLACE_BID')
      const asset = state.activeAuction
      if (bid && bid.type === 'PLACE_BID' && asset && bid.amount <= player.cash / 2 && bid.amount < 200) {
        return { playerId, action: bid }
      }
      const pass = has('PASS_AUCTION')
      if (pass) return { playerId, action: pass }
      continue
    }
    if (playerId !== state.players[state.currentPlayerIndex].id) continue

    const pick = (t: GameAction['type']) => { const a = has(t); return a ? { playerId, action: a } : null }
    if (state.turnPhase === 'debt') {
      return pick('MORTGAGE_PROPERTY') ?? pick('SELL_HOTEL') ?? pick('SELL_HOUSE') ?? pick('DECLARE_BANKRUPTCY')
    }
    if (state.turnPhase === 'awaiting_buy') return pick('BUY_PROPERTY') ?? pick('DECLINE_PROPERTY')
    if (state.turnPhase === 'pre_roll') {
      if (player.inJail && player.cash > 400) return pick('USE_JAIL_CARD') ?? pick('PAY_JAIL_FINE') ?? pick('ROLL_DICE')
      return pick('ROLL_DICE')
    }
    if (state.turnPhase === 'post_roll') {
      if (player.cash > 600) {
        const build = pick('BUILD_HOTEL') ?? pick('BUILD_HOUSE')
        if (build) return build
      }
      if (player.cash > 300) {
        const unmortgage = pick('UNMORTGAGE_PROPERTY')
        if (unmortgage) return unmortgage
      }
      return pick('END_TURN')
    }
  }
  return null
}

interface SimResult { state: GameState; steps: number }

function simulate(
  start: GameState,
  rng: () => number,
  nextMove: (s: GameState) => { playerId: string; action: GameAction } | null,
  maxSteps: number,
): SimResult {
  let state = start
  let steps = 0
  while (steps < maxSteps && state.phase === 'playing') {
    const move = nextMove(state)
    if (!move) throw new Error(`no move available in phase ${state.turnPhase}`)
    const dice: [number, number] = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)]
    const before = totalCash(state)
    const r = applyAction(state, move.playerId, move.action, { dice, now: steps * 2_000 })
    if (!r.ok) throw new Error(`step ${steps}: legal action ${JSON.stringify(move.action)} rejected: ${r.error}`)

    const problems = checkInvariants(r.state)
    if (problems.length) {
      throw new Error(`step ${steps} after ${JSON.stringify(move.action)} (${state.turnPhase}):\n${problems.join('\n')}`)
    }
    // An accepted trade only moves money between players — unless it raised enough cash to
    // auto-settle a debt to the bank, which legitimately removes money from the player pool.
    if (move.action.type === 'RESPOND_TO_TRADE' && state.debts.length === 0) {
      expect(totalCash(r.state)).toBe(before)
    }
    // The log is append-only and copied on every reducer call; trim it so long games stay fast
    state = r.state.log.length > 100 ? { ...r.state, log: r.state.log.slice(-50) } : r.state
    steps++
  }
  return { state, steps }
}

describe('simulation: chaos (random legal actions)', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 100))('seed %i keeps every invariant', seed => {
    const rng = mulberry32(seed)
    seedGlobalRandom(rng)
    const { steps } = simulate(newGame(seed), rng, s => pickChaosMove(s, rng), 1500)
    expect(steps).toBeGreaterThan(0)
  })

  it('also holds with free parking jackpot, speed mode and no auctions', () => {
    for (let seed = 500; seed < 520; seed++) {
      const rng = mulberry32(seed)
      seedGlobalRandom(rng)
      const game = newGame(seed, { freeParkingJackpot: true, speedMode: true, auctionEnabled: seed % 2 === 0 })
      simulate(game, rng, s => pickChaosMove(s, rng), 1200)
    }
  })
})

describe('simulation: greedy bots play full games', () => {
  it('every game terminates (bankruptcy winner or time limit) with all invariants intact', () => {
    let bankruptcyWins = 0
    let debtsSeen = 0
    const games = 30
    for (let seed = 1; seed <= games; seed++) {
      const rng = mulberry32(seed * 7919)
      seedGlobalRandom(rng)
      // 60-minute limit at a virtual 2s/step → hard stop at 1800 steps, so termination is guaranteed
      const start = newGame(seed, { maxTurnMinutes: 60 })
      let sawDebt = false
      const { state } = simulate(start, rng, s => {
        if (s.turnPhase === 'debt') sawDebt = true
        return greedyMove(s)
      }, 3000)
      expect(state.phase).toBe('game_over')
      expect(state.winner).not.toBeNull()
      if (state.players.filter(p => !p.isBankrupt).length === 1) bankruptcyWins++
      if (sawDebt) debtsSeen++
    }
    // The point of the debt phase: real games must actually exercise it
    expect(debtsSeen).toBeGreaterThan(0)
    expect(bankruptcyWins).toBeGreaterThan(0)
  })
})
