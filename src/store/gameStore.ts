import { create } from 'zustand'
import type { GameState, Player, LogEntry } from '@/game/types'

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
