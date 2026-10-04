// Lobby rules: who can join, who is host, what the host may configure, and how a room starts.
// Pure functions (no Partykit, no React) so the server stays a thin dispatcher and the rules are unit-testable.
import type { BotDifficulty, GameSettings, GameState, Player, TokenType } from './types'
import { addLog, createInitialState, createPlayer, DEFAULT_SETTINGS, SPEED_STARTING_CASH } from './engine'

export const TOKENS: TokenType[] = ['ship', 'planet', 'rocket', 'satellite', 'comet']
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 5
export const MAX_NAME_LENGTH = 20
const ALLOWED_TIME_LIMITS: (number | null)[] = [null, 30, 60]
const BOT_NAMES = ['Nova', 'Quasar', 'Pulsar', 'Nebula', 'Vega']

// `state: null` means the room is empty (nobody has joined, or every human left the lobby).
export type LobbyResult =
  | { ok: true; state: GameState | null }
  | { ok: false; error: string }

const fail = (error: string): LobbyResult => ({ ok: false, error })
const ok = (state: GameState | null): LobbyResult => ({ ok: true, state })

/** The host is the first human in seat order, so if the host leaves the next human inherits the room. */
export function getHostId(state: GameState): string | null {
  return state.players.find(p => !p.isBot)?.id ?? null
}

function pickToken(players: Player[], wanted: TokenType): TokenType {
  const taken = new Set(players.map(p => p.token))
  if (!taken.has(wanted)) return wanted
  return TOKENS.find(t => !taken.has(t)) ?? wanted
}

function requireHostInLobby(state: GameState | null, playerId: string): string | null {
  if (!state || state.phase !== 'lobby') return 'The game has already started'
  if (getHostId(state) !== playerId) return 'Only the host can do that'
  return null
}

export function joinRoom(
  state: GameState | null,
  roomId: string,
  playerId: string,
  playerName: string,
  token: TokenType,
): LobbyResult {
  const existing = state?.players.find(p => p.id === playerId)
  if (state && existing) {
    // Reconnect / duplicate JOIN: keep the seat, just mark it live again
    return ok(setConnected(state, playerId, true))
  }
  if (state && state.phase !== 'lobby') return fail('The game has already started')

  const name = playerName.trim().slice(0, MAX_NAME_LENGTH)
  if (!name) return fail('Enter a name')
  if (!TOKENS.includes(token)) return fail('Unknown token')

  if (!state) {
    const base = createInitialState(roomId, [createPlayer(playerId, name, token)])
    return ok({ ...base, phase: 'lobby' })
  }
  if (state.players.length >= state.settings.maxPlayers) return fail('Room is full')

  const player = createPlayer(playerId, name, pickToken(state.players, token))
  return ok({ ...state, players: [...state.players, player] })
}

/** Remove a seat from the lobby. If no humans remain the room is empty again (state: null). */
export function leaveRoom(state: GameState, playerId: string): LobbyResult {
  if (state.phase !== 'lobby') return fail("You can't leave a game in progress")
  if (!state.players.some(p => p.id === playerId)) return ok(state)
  const players = state.players.filter(p => p.id !== playerId)
  if (!players.some(p => !p.isBot)) return ok(null)
  return ok({ ...state, players })
}

/** Host removes a bot or kicks a human from the lobby. */
export function removePlayer(state: GameState | null, requesterId: string, targetId: string): LobbyResult {
  const error = requireHostInLobby(state, requesterId)
  if (error || !state) return fail(error ?? 'No room')
  if (targetId === requesterId) return fail('Use LEAVE to leave the room')
  if (!state.players.some(p => p.id === targetId)) return fail('No such player')
  return ok({ ...state, players: state.players.filter(p => p.id !== targetId) })
}

export function addBot(state: GameState | null, requesterId: string, difficulty: BotDifficulty): LobbyResult {
  const error = requireHostInLobby(state, requesterId)
  if (error || !state) return fail(error ?? 'No room')
  if (!['easy', 'medium', 'hard'].includes(difficulty)) return fail('Unknown bot difficulty')
  if (state.players.length >= state.settings.maxPlayers) return fail('Room is full')

  const usedIds = new Set(state.players.map(p => p.id))
  let n = 1
  while (usedIds.has(`bot-${n}`)) n++
  const botNames = new Set(state.players.map(p => p.name))
  const label = BOT_NAMES.find(b => !botNames.has(`Bot ${b}`)) ?? String(n)
  const bot = createPlayer(`bot-${n}`, `Bot ${label}`, pickToken(state.players, TOKENS[n % TOKENS.length]), 1500, {
    isBot: true,
    botDifficulty: difficulty,
  })
  return ok({ ...state, players: [...state.players, bot] })
}

/** Validates a host's settings patch. Values arrive over the wire, so every field is range-checked. */
export function configureLobby(
  state: GameState | null,
  requesterId: string,
  patch: Partial<GameSettings>,
): LobbyResult {
  const error = requireHostInLobby(state, requesterId)
  if (error || !state) return fail(error ?? 'No room')
  const next: GameSettings = { ...state.settings }

  if (patch.maxPlayers !== undefined) {
    const n = patch.maxPlayers
    if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) return fail('Players must be 2–5')
    if (n < state.players.length) return fail('Remove players before lowering the capacity')
    next.maxPlayers = n
  }
  if (patch.speedMode !== undefined) {
    if (typeof patch.speedMode !== 'boolean') return fail('Invalid speed mode')
    next.speedMode = patch.speedMode
    // Speed mode is a preset for starting cash; an explicit startingCash in the same patch wins below
    next.startingCash = patch.speedMode ? SPEED_STARTING_CASH : DEFAULT_SETTINGS.startingCash
  }
  if (patch.startingCash !== undefined) {
    const c = patch.startingCash
    if (!Number.isInteger(c) || c < 100 || c > 50000) return fail('Starting cash must be $100–$50,000')
    next.startingCash = c
  }
  for (const key of ['freeParkingJackpot', 'auctionEnabled'] as const) {
    const v = patch[key]
    if (v === undefined) continue
    if (typeof v !== 'boolean') return fail(`Invalid ${key}`)
    next[key] = v
  }
  if (patch.maxTurnMinutes !== undefined) {
    if (!ALLOWED_TIME_LIMITS.includes(patch.maxTurnMinutes)) return fail('Time limit must be none, 30 or 60 minutes')
    next.maxTurnMinutes = patch.maxTurnMinutes
  }
  return ok({ ...state, settings: next })
}

export function startGame(state: GameState | null, requesterId: string, now = Date.now()): LobbyResult {
  const error = requireHostInLobby(state, requesterId)
  if (error || !state) return fail(error ?? 'Nothing to start')
  if (state.players.length < MIN_PLAYERS) return fail('Need at least 2 players')

  // Seats were created before the host finished configuring, so seed everyone's cash now
  const players = state.players.map(p => ({ ...p, cash: state.settings.startingCash }))
  const started: GameState = {
    ...state,
    players,
    phase: 'playing',
    turnPhase: 'pre_roll',
    currentPlayerIndex: 0,
    turnCount: 0,
    startedAt: now,
  }
  return ok(addLog(started, null, `The game begins. ${players[0].name} rolls first.`, 'system'))
}

export function setConnected(state: GameState, playerId: string, connected: boolean): GameState {
  if (!state.players.some(p => p.id === playerId)) return state
  return { ...state, players: state.players.map(p => (p.id === playerId ? { ...p, connected } : p)) }
}
