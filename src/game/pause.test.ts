import { joinRoom, startGame, setConnected, type LobbyResult } from './lobby'
import { pauseGame, resumeGame, undoToSnapshot, UNDO_WINDOW_MS } from './pause'
import { applyAction } from './actions'
import type { GameState } from './types'

function must(result: LobbyResult): GameState {
  if (!result.ok || !result.state) throw new Error('expected a state')
  return result.state
}

function running(): GameState {
  let state: GameState | null = null
  for (const [i, name] of ['Ada', 'Bob'].entries()) state = must(joinRoom(state, 'room', `p${i + 1}`, name, 'ship'))
  return must(startGame(state, 'p1', 1_000))
}

describe('pauseGame / resumeGame', () => {
  it('only the host can pause, and only a running game', () => {
    const state = running()
    expect(pauseGame(state, 'p2', 2_000).ok).toBe(false)
    expect(pauseGame({ ...state, phase: 'lobby' }, 'p1', 2_000).ok).toBe(false)
    const paused = pauseGame(state, 'p1', 2_000)
    expect(paused.ok && paused.state.pausedAt).toBe(2_000)
  })

  it('rejects double pauses and resuming a running game', () => {
    const state = running()
    expect(resumeGame(state, 'p1', 2_000).ok).toBe(false)
    const paused = pauseGame(state, 'p1', 2_000)
    if (!paused.ok) throw new Error('pause failed')
    expect(pauseGame(paused.state, 'p1', 3_000).ok).toBe(false)
  })

  it('blocks every action while paused', () => {
    const paused = pauseGame(running(), 'p1', 2_000)
    if (!paused.ok) throw new Error('pause failed')
    const current = paused.state.players[paused.state.currentPlayerIndex].id
    const result = applyAction(paused.state, current, { type: 'ROLL_DICE' })
    expect(result).toEqual({ ok: false, error: 'The game is paused' })
  })

  it('shifts deadlines by the time spent paused', () => {
    const base = running()
    const withTimers: GameState = {
      ...base,
      activeAuction: { squareId: 'x', currentBid: 0, currentBidderId: null, participants: ['p1', 'p2'], endTime: 10_000 },
    }
    const paused = pauseGame(withTimers, 'p1', 2_000)
    if (!paused.ok) throw new Error('pause failed')
    const resumed = resumeGame(paused.state, 'p1', 7_000)
    if (!resumed.ok) throw new Error('resume failed')
    expect(resumed.state.pausedAt).toBeUndefined()
    expect(resumed.state.startedAt).toBe(base.startedAt + 5_000)
    expect(resumed.state.activeAuction?.endTime).toBe(15_000)
  })
})

describe('undoToSnapshot', () => {
  it('restores the earlier state but keeps current connection flags', () => {
    const before = running()
    const roller = before.players[before.currentPlayerIndex].id
    const after = applyAction(before, roller, { type: 'ROLL_DICE' })
    if (!after.ok) throw new Error('roll failed')
    const live = setConnected(after.state, 'p2', false)

    const undone = undoToSnapshot(live, { state: before, at: 10_000 }, 'p1', 12_000)
    if (!undone.ok) throw new Error(undone.error)
    expect(undone.state.turnPhase).toBe(before.turnPhase)
    expect(undone.state.players.find(p => p.id === 'p2')?.connected).toBe(false)
  })

  it('refuses non-hosts, late requests and paused games', () => {
    const state = running()
    const snap = { state, at: 10_000 }
    expect(undoToSnapshot(state, snap, 'p2', 11_000).ok).toBe(false)
    expect(undoToSnapshot(state, snap, 'p1', 10_000 + UNDO_WINDOW_MS + 1).ok).toBe(false)
    expect(undoToSnapshot({ ...state, pausedAt: 1 }, snap, 'p1', 11_000).ok).toBe(false)
  })
})
