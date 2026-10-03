import type * as Party from 'partykit/server'
import type {
  ClientMessage,
  ServerMessage,
  GameState,
  GameAction,
  Player,
  TokenType,
} from '../src/game/types'
import {
  createInitialState,
  createPlayer,
  rollDice,
  movePlayer,
  handleSquareLanding,
  buyProperty,
  buildHouse,
  buildHotel,
  mortgageProperty,
  unmortgageProperty,
  payJailFine,
  useJailCard,
  placeBid,
  endTurn,
  declareBankruptcy,
  executeTrade,
} from '../src/game/engine'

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

    const currentPlayer = this.gameState.players[this.gameState.currentPlayerIndex]
    const requiresTurn = action.type !== 'RESPOND_TO_TRADE' && action.type !== 'PROPOSE_TRADE' && action.type !== 'PLACE_BID'
    if (requiresTurn && currentPlayer.id !== playerId) {
      this.send(sender, { type: 'ERROR', message: 'Not your turn' })
      return
    }

    const newState = this.applyAction(this.gameState, playerId, action)
    if (newState === this.gameState) {
      this.send(sender, { type: 'ERROR', message: 'Illegal action' })
      return
    }

    this.gameState = newState
    this.broadcast({ type: 'ACTION_RESULT', action, newState: this.gameState })

    this.maybeRunBotTurn()
  }

  private applyAction(state: GameState, playerId: string, action: GameAction): GameState {
    switch (action.type) {
      case 'ROLL_DICE': {
        let s = rollDice(state)
        // Only advance/land if the roll actually moved the player (jail rolls handled inside rollDice)
        return handleSquareLanding(s)
      }
      case 'BUY_PROPERTY':
        return buyProperty(state, playerId, action.squareId)
      case 'DECLINE_PROPERTY':
        return state
      case 'BUILD_HOUSE':
        return buildHouse(state, playerId, action.squareId)
      case 'BUILD_HOTEL':
        return buildHotel(state, playerId, action.squareId)
      case 'MORTGAGE_PROPERTY':
        return mortgageProperty(state, playerId, action.squareId)
      case 'UNMORTGAGE_PROPERTY':
        return unmortgageProperty(state, playerId, action.squareId)
      case 'PAY_JAIL_FINE':
        return payJailFine(state)
      case 'USE_JAIL_CARD':
        return useJailCard(state)
      case 'PLACE_BID':
        return placeBid(state, playerId, action.amount)
      case 'END_TURN':
        return endTurn(state)
      case 'DECLARE_BANKRUPTCY':
        return declareBankruptcy(state, playerId)
      case 'PROPOSE_TRADE':
        return { ...state, activeTrade: { ...action.offer, id: `trade-${Date.now()}`, status: 'pending' } }
      case 'RESPOND_TO_TRADE': {
        if (!state.activeTrade || state.activeTrade.id !== action.tradeId) return state
        if (action.response === 'reject') return { ...state, activeTrade: { ...state.activeTrade, status: 'rejected' } }
        const accepted = { ...state.activeTrade, status: 'accepted' as const }
        return { ...executeTrade({ ...state, activeTrade: accepted }, accepted), activeTrade: null }
      }
      default:
        return state
    }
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
