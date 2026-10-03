import type * as Party from 'partykit/server'
import type {
  ClientMessage,
  ServerMessage,
  GameState,
  GameAction,
  TokenType,
} from '../src/game/types'
import { createInitialState, createPlayer } from '../src/game/engine'
import { applyAction } from '../src/game/actions'

const TOKENS: TokenType[] = ['ship', 'planet', 'rocket', 'satellite', 'comet']

export default class GameRoom implements Party.Server {
  gameState: GameState | null = null
  // Maps connection id -> playerId, so we know who sent an action
  connectionPlayers: Record<string, string> = {}

  constructor(readonly room: Party.Room) {}

  onConnect(conn: Party.Connection) {
    if (this.gameState) {
      this.send(conn, { type: 'GAME_STATE', state: this.gameState })
    }
  }

  onClose(conn: Party.Connection) {
    const playerId = this.connectionPlayers[conn.id]
    if (!playerId) return
    delete this.connectionPlayers[conn.id]
    if (this.gameState) {
      this.broadcast({ type: 'PLAYER_LEFT', playerId })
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
        return this.handleJoin(msg, sender)
      case 'START_GAME':
        return this.handleStart(sender)
      case 'ACTION':
        return this.handleAction(msg.action, sender)
      case 'CHAT':
        return this.handleChat(msg, sender)
      case 'REQUEST_STATE':
        if (this.gameState) this.send(sender, { type: 'GAME_STATE', state: this.gameState })
        return
    }
  }

  private handleJoin(msg: Extract<ClientMessage, { type: 'JOIN' }>, sender: Party.Connection) {
    if (!this.gameState) {
      const player = createPlayer(sender.id, msg.playerName, msg.token)
      this.gameState = createInitialState(this.room.id, [player])
      this.gameState = { ...this.gameState, phase: 'lobby' }
    } else {
      if (this.gameState.players.some(p => p.id === sender.id)) {
        // Already joined (e.g. reconnect) — no-op
      } else {
        const takenTokens = new Set(this.gameState.players.map(p => p.token))
        const token = takenTokens.has(msg.token) ? TOKENS.find(t => !takenTokens.has(t)) ?? msg.token : msg.token
        const player = createPlayer(sender.id, msg.playerName, token)
        this.gameState = { ...this.gameState, players: [...this.gameState.players, player] }
      }
    }

    this.connectionPlayers[sender.id] = sender.id
    const player = this.gameState.players.find(p => p.id === sender.id)!
    this.broadcast({ type: 'PLAYER_JOINED', player })
    this.broadcast({ type: 'GAME_STATE', state: this.gameState })
  }

  private handleChat(msg: Extract<ClientMessage, { type: 'CHAT' }>, sender: Party.Connection) {
    this.broadcast({ type: 'CHAT', playerId: sender.id, message: msg.message })
  }

  // Minimal host-only start; full lobby (bots, config, capacity) comes with the server rewrite.
  private handleStart(sender: Party.Connection) {
    const state = this.gameState
    if (!state || state.phase !== 'lobby') return this.send(sender, { type: 'ERROR', message: 'Nothing to start' })
    if (state.players[0].id !== sender.id) return this.send(sender, { type: 'ERROR', message: 'Only the host can start' })
    if (state.players.length < 2) return this.send(sender, { type: 'ERROR', message: 'Need at least 2 players' })

    this.gameState = { ...state, phase: 'playing', turnPhase: 'pre_roll', currentPlayerIndex: 0 }
    this.broadcast({ type: 'GAME_STATE', state: this.gameState })
    this.maybeRunBotTurn()
  }

  private handleAction(action: GameAction, sender: Party.Connection) {
    if (!this.gameState) {
      this.send(sender, { type: 'ERROR', message: 'Game has not started' })
      return
    }

    const playerId = this.connectionPlayers[sender.id]
    if (!playerId) {
      this.send(sender, { type: 'ERROR', message: 'Join the room before acting' })
      return
    }

    // All rule validation (turn order, phase, ownership, trades...) lives in the engine
    const result = applyAction(this.gameState, playerId, action)
    if (!result.ok) {
      this.send(sender, { type: 'ERROR', message: result.error })
      return
    }

    this.gameState = result.state
    this.broadcast({ type: 'ACTION_RESULT', action, newState: this.gameState })

    this.maybeRunBotTurn()
  }

  private maybeRunBotTurn() {
    if (!this.gameState || this.gameState.phase === 'game_over') return
    const current = this.gameState.players[this.gameState.currentPlayerIndex]
    if (!current.isBot) return
    // Bot turns are computed server-side via src/game/bot in Phase 3
  }

  private send(conn: Party.Connection, msg: ServerMessage) {
    conn.send(JSON.stringify(msg))
  }

  private broadcast(msg: ServerMessage) {
    this.room.broadcast(JSON.stringify(msg))
  }
}
