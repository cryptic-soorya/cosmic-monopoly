'use client'

import { useEffect, useRef, useCallback } from 'react'
import PartySocket from 'partysocket'
import type { ClientMessage, ServerMessage, GameAction, TokenType } from '@/game/types'
import { useGameStore } from '@/store/gameStore'

const PARTYKIT_HOST = process.env.NEXT_PUBLIC_PARTYKIT_HOST ?? 'localhost:1999'

export function usePartykit(roomId: string) {
  const socketRef = useRef<PartySocket | null>(null)
  const setState = useGameStore(s => s.setState)
  const setSelfId = useGameStore(s => s.setSelfId)
  const setConnected = useGameStore(s => s.setConnected)
  const addChatMessage = useGameStore(s => s.addChatMessage)
  const setError = useGameStore(s => s.setError)
  const playerJoined = useGameStore(s => s.playerJoined)
  const playerLeft = useGameStore(s => s.playerLeft)

  useEffect(() => {
    if (!roomId) return

    const socket = new PartySocket({ host: PARTYKIT_HOST, room: roomId })
    socketRef.current = socket

    socket.addEventListener('open', () => {
      setConnected(true)
      setSelfId(socket.id)
    })

    socket.addEventListener('close', () => setConnected(false))

    socket.addEventListener('message', event => {
      const msg: ServerMessage = JSON.parse(event.data)
      switch (msg.type) {
        case 'GAME_STATE':
          setState(msg.state)
          break
        case 'ACTION_RESULT':
          setState(msg.newState)
          break
        case 'PLAYER_JOINED':
          playerJoined(msg.player)
          break
        case 'PLAYER_LEFT':
          playerLeft(msg.playerId)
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
  }, [roomId, setState, setSelfId, setConnected, addChatMessage, setError, playerJoined, playerLeft])

  const send = useCallback((msg: ClientMessage) => {
    socketRef.current?.send(JSON.stringify(msg))
  }, [])

  const join = useCallback((playerName: string, token: TokenType) => {
    send({ type: 'JOIN', playerName, token })
  }, [send])

  const startGame = useCallback(() => {
    send({ type: 'START_GAME' })
  }, [send])

  const sendAction = useCallback((action: GameAction) => {
    send({ type: 'ACTION', action })
  }, [send])

  const sendChat = useCallback((message: string) => {
    send({ type: 'CHAT', message })
  }, [send])

  const isConnected = useGameStore(s => s.isConnected)
  const players = useGameStore(s => s.state?.players ?? [])

  return { isConnected, players, join, startGame, sendAction, sendChat }
}
