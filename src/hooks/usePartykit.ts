'use client'

import { useEffect, useRef, useCallback } from 'react'
import PartySocket from 'partysocket'
import type { ClientMessage, ServerMessage, GameAction, GameSettings, TokenType, BotDifficulty } from '@/game/types'
import { useGameStore } from '@/store/gameStore'

const PARTYKIT_HOST = process.env.NEXT_PUBLIC_PARTYKIT_HOST ?? 'localhost:1999'
const PLAYER_ID_KEY = 'cosmic-player-id'

// The playerId is the PartySocket connection id. Persisting it is what lets a refresh or a dropped
// connection resume the same seat. It lives in sessionStorage so each browser tab is its own player (localStorage
// is shared across tabs, which collapsed two tabs into one seat). sessionStorage can throw in private windows:
// fall back to a per-load id.
function getOrCreatePlayerId(): string {
  try {
    const saved = sessionStorage.getItem(PLAYER_ID_KEY)
    if (saved) return saved
    const id = crypto.randomUUID()
    sessionStorage.setItem(PLAYER_ID_KEY, id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

interface JoinProfile {
  playerName: string
  token: TokenType
}

export function usePartykit(roomId: string) {
  const socketRef = useRef<PartySocket | null>(null)
  const setState = useGameStore(s => s.setState)
  const markSynced = useGameStore(s => s.markSynced)
  const setSelfId = useGameStore(s => s.setSelfId)
  const setConnected = useGameStore(s => s.setConnected)
  const addChatMessage = useGameStore(s => s.addChatMessage)
  const setError = useGameStore(s => s.setError)
  // Remembered so every (re)connect can re-send JOIN: a no-op if the server still holds the seat,
  // and re-seats us if a lobby seat was freed while the socket was down.
  const profileRef = useRef<JoinProfile | null>(null)

  useEffect(() => {
    if (!roomId) return

    const playerId = getOrCreatePlayerId()
    setSelfId(playerId)
    const socket = new PartySocket({ host: PARTYKIT_HOST, room: roomId, id: playerId })
    socketRef.current = socket

    socket.addEventListener('open', () => {
      setConnected(true)
      const profile = profileRef.current
      if (profile) socket.send(JSON.stringify({ type: 'JOIN', ...profile } satisfies ClientMessage))
    })

    socket.addEventListener('close', () => setConnected(false))

    socket.addEventListener('message', event => {
      const msg: ServerMessage = JSON.parse(event.data)
      switch (msg.type) {
        case 'GAME_STATE':
          setState(msg.state)
          break
        case 'ROOM_EMPTY':
          markSynced()
          break
        case 'ACTION_RESULT':
          setState(msg.newState)
          break
        case 'CHAT':
          addChatMessage(msg.playerId, msg.message)
          break
        case 'ERROR':
          setError(msg.message)
          break
      }
    })

    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [roomId, setState, markSynced, setSelfId, setConnected, addChatMessage, setError])

  const send = useCallback((msg: ClientMessage) => {
    socketRef.current?.send(JSON.stringify(msg))
  }, [])

  const join = useCallback((playerName: string, token: TokenType) => {
    profileRef.current = { playerName, token }
    send({ type: 'JOIN', playerName, token })
  }, [send])

  const leave = useCallback(() => {
    profileRef.current = null
    send({ type: 'LEAVE' })
  }, [send])

  const configure = useCallback((settings: Partial<GameSettings>) => {
    send({ type: 'CONFIGURE', settings })
  }, [send])

  const addBot = useCallback((difficulty: BotDifficulty) => {
    send({ type: 'ADD_BOT', difficulty })
  }, [send])

  const removePlayer = useCallback((playerId: string) => {
    send({ type: 'REMOVE_PLAYER', playerId })
  }, [send])

  const startGame = useCallback(() => {
    send({ type: 'START_GAME' })
  }, [send])

  const sendAction = useCallback((action: GameAction) => {
    send({ type: 'ACTION', action })
  }, [send])

  const pause = useCallback(() => send({ type: 'PAUSE' }), [send])
  const resume = useCallback(() => send({ type: 'RESUME' }), [send])
  const undo = useCallback(() => send({ type: 'UNDO' }), [send])

  const sendChat = useCallback((message: string) => {
    send({ type: 'CHAT', message })
  }, [send])

  const isConnected = useGameStore(s => s.isConnected)

  return { isConnected, join, leave, configure, addBot, removePlayer, startGame, sendAction, sendChat, pause, resume, undo }
}
