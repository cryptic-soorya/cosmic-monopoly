// Host controls for a running game: pause/resume and a short-lived undo. Pure functions (no Partykit),
// so the rules are unit-testable and the server stays a thin dispatcher.
import type { GameState } from './types'
import { addLog } from './engine'
import { getHostId } from './lobby'

export type PauseResult = { ok: true; state: GameState } | { ok: false; error: string }

const fail = (error: string): PauseResult => ({ ok: false, error })

/** How long after a human's action the host may still take it back. */
export const UNDO_WINDOW_MS = 5_000

function requireHost(state: GameState | null, requesterId: string): string | null {
  if (!state || state.phase !== 'playing') return 'The game is not in progress'
  if (getHostId(state) !== requesterId) return 'Only the host can do that'
  return null
}

export function pauseGame(state: GameState | null, requesterId: string, now: number): PauseResult {
  const error = requireHost(state, requesterId)
  if (error || !state) return fail(error ?? 'The game is not in progress')
  if (state.pausedAt) return fail('The game is already paused')
  const host = state.players.find(p => p.id === requesterId)
  return { ok: true, state: addLog({ ...state, pausedAt: now }, requesterId, `${host?.name} paused the game`, 'system') }
}

/**
 * Resuming shifts every wall-clock deadline by the time spent paused, so an auction or trade offer
 * doesn't expire, and the game time limit doesn't run down, while everyone was away.
 */
export function resumeGame(state: GameState | null, requesterId: string, now: number): PauseResult {
  const error = requireHost(state, requesterId)
  if (error || !state) return fail(error ?? 'The game is not in progress')
  if (!state.pausedAt) return fail('The game is not paused')

  const shift = Math.max(0, now - state.pausedAt)
  const resumed: GameState = {
    ...state,
    pausedAt: undefined,
    startedAt: state.startedAt + shift,
    activeAuction: state.activeAuction && { ...state.activeAuction, endTime: state.activeAuction.endTime + shift },
    activeTrade:
      state.activeTrade && state.activeTrade.expiresAt !== undefined
        ? { ...state.activeTrade, expiresAt: state.activeTrade.expiresAt + shift }
        : state.activeTrade,
  }
  const host = state.players.find(p => p.id === requesterId)
  return { ok: true, state: addLog(resumed, requesterId, `${host?.name} resumed the game`, 'system') }
}

/**
 * Restores `snapshot` (the state before a human's last action) while keeping what must not rewind:
 * who is connected right now. The host is told it happened in the log.
 */
export function undoToSnapshot(
  current: GameState,
  snapshot: { state: GameState; at: number },
  requesterId: string,
  now: number,
): PauseResult {
  const error = requireHost(current, requesterId)
  if (error) return fail(error)
  if (current.pausedAt) return fail('Resume the game before undoing')
  if (now - snapshot.at > UNDO_WINDOW_MS) return fail('Too late to undo')

  const connected = new Map(current.players.map(p => [p.id, p.connected]))
  const restored: GameState = {
    ...snapshot.state,
    players: snapshot.state.players.map(p => ({ ...p, connected: connected.get(p.id) ?? p.connected })),
  }
  const host = current.players.find(p => p.id === requesterId)
  return { ok: true, state: addLog(restored, requesterId, `${host?.name} undid the last action`, 'system') }
}
