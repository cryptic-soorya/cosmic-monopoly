import type * as Party from 'partykit/server'
import type { ClientMessage, ServerMessage, GameState, GameAction } from '../src/game/types'
import { applyAction } from '../src/game/actions'
import {
  joinRoom,
  leaveRoom,
  removePlayer,
  addBot,
  configureLobby,
  startGame,
  setConnected,
  type LobbyResult,
} from '../src/game/lobby'

const MAX_CHAT_LENGTH = 500

// Thin dispatcher: lobby rules live in src/game/lobby.ts, game rules in src/game/actions.ts.
// Identity: the PartySocket connection id *is* the playerId. The client persists it in localStorage
// and passes it as the socket `id`, so a refresh or reconnect resumes the same seat.
export default class GameRoom implements Party.Server {
  gameState: GameState | null = null

  constructor(readonly room: Party.Room) {}

  onConnect(conn: Party.Connection) {
    // Reconnect: a known playerId reclaims its seat without needing to JOIN again
    if (this.gameState?.players.some(p => p.id === conn.id)) {
      this.gameState = setConnected(this.gameState, conn.id, true)
      this.broadcastState()
    } else {
      this.sendState(conn)
    }
  }

  onClose(conn: Party.Connection) {
    const state = this.gameState
    if (!state || !state.players.some(p => p.id === conn.id)) return
    // The same player may have another tab open under the same id
    const stillConnected = [...this.room.getConnections()].some(c => c !== conn && c.id === conn.id)
    if (stillConnected) return

    if (state.phase === 'lobby') {
      // Lobby seats carry no game state, so an abandoned one is freed (host passes to the next human)
      this.applyLobby(leaveRoom(state, conn.id), conn)
    } else {
      // Mid-game a disconnect keeps the seat; bot takeover after a grace period comes later
      this.gameState = setConnected(state, conn.id, false)
      this.broadcastState()
    }
  }

  onMessage(message: string, sender: Party.Connection) {
    let msg: ClientMessage
    try {
      msg = JSON.parse(message)
    } catch {
      this.send(sender, { type: 'ERROR', message: 'Malformed message' })
      return
    }

    switch (msg.type) {
      case 'JOIN':
        return this.applyLobby(joinRoom(this.gameState, this.room.id, sender.id, String(msg.playerName), msg.token), sender)
      case 'LEAVE':
        if (!this.gameState) return
        return this.applyLobby(leaveRoom(this.gameState, sender.id), sender)
      case 'CONFIGURE':
        return this.applyLobby(configureLobby(this.gameState, sender.id, msg.settings ?? {}), sender)
      case 'ADD_BOT':
        return this.applyLobby(addBot(this.gameState, sender.id, msg.difficulty), sender)
      case 'REMOVE_PLAYER':
        return this.applyLobby(removePlayer(this.gameState, sender.id, msg.playerId), sender)
      case 'START_GAME':
        return this.applyLobby(startGame(this.gameState, sender.id), sender)
      case 'ACTION':
        return this.handleAction(msg.action, sender)
      case 'CHAT':
        return this.handleChat(msg.message, sender)
      case 'REQUEST_STATE':
        return this.sendState(sender)
      default:
        this.send(sender, { type: 'ERROR', message: 'Unknown message type' })
    }
  }

  private applyLobby(result: LobbyResult, sender: Party.Connection) {
    if (!result.ok) {
      this.send(sender, { type: 'ERROR', message: result.error })
      return
    }
    this.gameState = result.state
    this.broadcastState()
    if (result.state?.phase === 'playing') this.maybeRunBotTurn()
  }

  private handleChat(message: string, sender: Party.Connection) {
    if (!this.gameState?.players.some(p => p.id === sender.id)) return
    const text = String(message).trim().slice(0, MAX_CHAT_LENGTH)
    if (text) this.broadcast({ type: 'CHAT', playerId: sender.id, message: text })
  }

  private handleAction(action: GameAction, sender: Party.Connection) {
    if (!this.gameState) {
      this.send(sender, { type: 'ERROR', message: 'Game has not started' })
      return
    }
    // All rule validation (turn order, phase, ownership, trades...) lives in the engine
    const result = applyAction(this.gameState, sender.id, action)
    if (!result.ok) {
      this.send(sender, { type: 'ERROR', message: result.error })
      return
    }

    this.gameState = result.state
    this.broadcast({ type: 'ACTION_RESULT', action, newState: this.gameState })
    this.maybeRunBotTurn()
  }

  private maybeRunBotTurn() {
    if (!this.gameState || this.gameState.phase !== 'playing') return
    const current = this.gameState.players[this.gameState.currentPlayerIndex]
    if (!current.isBot) return
    // Bot turns are computed server-side via src/game/bot in Phase 3
  }

  private sendState(conn: Party.Connection) {
    this.send(conn, this.gameState ? { type: 'GAME_STATE', state: this.gameState } : { type: 'ROOM_EMPTY' })
  }

  // Full-state broadcast. With no game yet (everyone left) clients get nothing to render, which is fine.
  private broadcastState() {
    if (this.gameState) this.broadcast({ type: 'GAME_STATE', state: this.gameState })
  }

  private send(conn: Party.Connection, msg: ServerMessage) {
    conn.send(JSON.stringify(msg))
  }

  private broadcast(msg: ServerMessage) {
    this.room.broadcast(JSON.stringify(msg))
  }
}
