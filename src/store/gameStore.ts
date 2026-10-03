import { create } from 'zustand'
import type { GameState, GameAction, Player, LogEntry, TokenType } from '@/game/types'
import { applyAction, type ActionOptions } from '@/game/actions'
import { createInitialState, createPlayer } from '@/game/engine'
import { runChaos } from '@/game/chaos'

const LOCAL_TOKENS: TokenType[] = ['ship', 'planet', 'rocket', 'satellite', 'comet', 'ship']

export interface LocalGameConfig {
  names: string[]
  startingCash: number
  auctionEnabled: boolean
  freeParkingJackpot: boolean
}

interface GameStore {
  state: GameState | null
  selfId: string | null
  isConnected: boolean
  chatLog: { playerId: string; message: string }[]
  error: string | null

  setState: (state: GameState) => void
  setSelfId: (id: string) => void
  setConnected: (connected: boolean) => void
  addChatMessage: (playerId: string, message: string) => void
  setError: (message: string | null) => void
  playerJoined: (player: Player) => void
  playerLeft: (playerId: string) => void
  reset: () => void

  // Hot-seat play: one browser controls every player, running the same reducer the server will
  startLocalGame: (config: LocalGameConfig) => void
  act: (playerId: string, action: GameAction, opts?: ActionOptions) => boolean
  chaos: (steps: number) => number

  // Derived selectors (as functions, since Zustand doesn't memoize)
  self: () => Player | null
  currentPlayer: () => Player | null
  isMyTurn: () => boolean
  recentLog: (count?: number) => LogEntry[]
}

export const useGameStore = create<GameStore>((set, get) => ({
  state: null,
  selfId: null,
  isConnected: false,
  chatLog: [],
  error: null,

  setState: state => set({ state }),
  setSelfId: id => set({ selfId: id }),
  setConnected: connected => set({ isConnected: connected }),
  addChatMessage: (playerId, message) =>
    set(s => ({ chatLog: [...s.chatLog, { playerId, message }] })),
  setError: message => set({ error: message }),
  playerJoined: player =>
    set(s => {
      if (!s.state) return s
      if (s.state.players.some(p => p.id === player.id)) return s
      return { state: { ...s.state, players: [...s.state.players, player] } }
    }),
  playerLeft: playerId =>
    set(s => {
      if (!s.state) return s
      return { state: { ...s.state, players: s.state.players.filter(p => p.id !== playerId) } }
    }),
  reset: () => set({ state: null, selfId: null, isConnected: false, chatLog: [], error: null }),

  startLocalGame: config => {
    const players = config.names.map((name, i) =>
      createPlayer(`local-${i}`, name, LOCAL_TOKENS[i % LOCAL_TOKENS.length], config.startingCash),
    )
    const state = createInitialState('local', players, {
      startingCash: config.startingCash,
      auctionEnabled: config.auctionEnabled,
      freeParkingJackpot: config.freeParkingJackpot,
    })
    set({ state, selfId: players[0].id, error: null })
  },
  act: (playerId, action, opts) => {
    const { state } = get()
    if (!state) return false
    const result = applyAction(state, playerId, action, opts)
    if (!result.ok) {
      set({ error: result.error })
      return false
    }
    set({ state: result.state, error: null })
    return true
  },
  chaos: steps => {
    const { state } = get()
    if (!state) return 0
    const run = runChaos(state, steps)
    set({ state: run.state, error: run.rejected[0]?.error ?? null })
    return run.applied
  },

  self: () => {
    const { state, selfId } = get()
    return state?.players.find(p => p.id === selfId) ?? null
  },
  currentPlayer: () => {
    const { state } = get()
    return state ? state.players[state.currentPlayerIndex] ?? null : null
  },
  isMyTurn: () => {
    const { state, selfId } = get()
    if (!state || !selfId) return false
    return state.players[state.currentPlayerIndex]?.id === selfId
  },
  recentLog: (count = 20) => {
    const { state } = get()
    if (!state) return []
    return state.log.slice(-count)
  },
}))
