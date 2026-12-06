import type { ClientMessage, ServerMessage, GameState, GameAction } from '../src/game/types'
import { applyAction, expireTrade } from '../src/game/actions'
import { chooseBotMove } from '../src/game/bot'
import { createTradeAdvisor, type TradeAdvisor } from '../src/game/bot/hard'
import { addLog, closeAuction } from '../src/game/engine'
import { pauseGame, resumeGame, undoToSnapshot, type PauseResult } from '../src/game/pause'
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

/** The slice of a connection the game logic uses. PartyServer's Connection satisfies it. */
export interface Conn {
  readonly id: string
  send(data: string): void
}

/** The slice of a room the game logic uses. `Main` in party/worker.ts adapts PartyServer to it. */
export interface RoomHost {
  readonly id: string
  readonly env: Record<string, string | undefined>
  readonly storage: {
    get<T>(key: string): Promise<T | undefined>
    put(entries: Record<string, unknown>): Promise<void>
    deleteAll(): Promise<void>
    getAlarm(): Promise<number | null>
    setAlarm(at: number): Promise<void>
    deleteAlarm(): Promise<void>
  }
  broadcast(data: string): void
  getConnections(): Iterable<Conn>
}

const MAX_CHAT_LENGTH = 500

// Pacing and timeouts. Bots move one step per BOT_STEP_MS so humans can follow what happened.
export const BOT_STEP_MS = 2000
// After a bot's move the board animates the dice (~1.5s) and hops the token square by square.
// Keep the bot's next step waiting until that has finished (must match Token3D's pacing).
export const BOT_DICE_MS = 1500
export const BOT_HOP_MS = 600
// A dropped human keeps their seat. In a running game a bot plays it after this grace period
// (the human reclaims it by reconnecting); in the lobby the seat is freed instead.
export const TAKEOVER_GRACE_MS = 30_000
export const LOBBY_GRACE_MS = 15_000
// A room with nobody connected is deleted this long after its last activity
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000
// Durable Object values max out at 128 KiB and the game log is unbounded, so persist only the tail
const PERSISTED_LOG_ENTRIES = 100

// Thin dispatcher: lobby rules live in src/game/lobby.ts, game rules in src/game/actions.ts,
// bot policies in src/game/bot/. This file only wires messages, storage and timers.
// Identity: the PartySocket connection id *is* the playerId. The client persists it in sessionStorage
// (per tab, so two tabs are two players) and passes it as the socket `id`, so a refresh or reconnect resumes the same seat.
export default class GameRoom {
  gameState: GameState | null = null
  // When each currently-disconnected human dropped (ms epoch); drives the grace periods
  offline: Record<string, number> = {}
  expiresAt = 0
  // Injectable clock so tests can fast-forward the grace periods
  clock: () => number = () => Date.now()

  // The state before the last *human* action, for the host's short undo window. In memory only: an undo
  // that survived a restart would be a surprise, and bots / timers clear it because they move the game on.
  private undoSnapshot: { state: GameState; at: number } | null = null
  private announcedAutopilot = new Set<string>()
  // Gemini's verdict per trade offer id, for Hard bots. 'pending' parks the bot's answer until it lands.
  private tradeAdvice = new Map<string, 'pending' | 'accept' | 'reject'>()
  private advisor: TradeAdvisor | null | undefined // undefined = not built yet, null = not configured
  // Serialises storage writes + alarm scheduling so they land in order; tests await flush()
  private pending: Promise<void> = Promise.resolve()

  constructor(readonly room: RoomHost) {}

  async onStart() {
    const stored = await this.room.storage.get<GameState>('state')
    if (!stored) return
    this.gameState = stored
    this.offline = (await this.room.storage.get<Record<string, number>>('offline')) ?? {}
    this.expiresAt = (await this.room.storage.get<number>('expiresAt')) ?? this.clock() + ROOM_TTL_MS

    // Sockets don't survive a restart: nobody is connected yet, so every human starts their grace period now
    const now = this.clock()
    let state = stored
    for (const p of stored.players) {
      if (p.isBot) continue
      const live = this.hasConnection(p.id)
      state = setConnected(state, p.id, live)
      if (live) delete this.offline[p.id]
      else this.offline[p.id] ??= now
    }
    this.gameState = state
    await this.schedule()
  }

  onConnect(conn: Conn) {
    // Reconnect: a known playerId reclaims its seat without needing to JOIN again
    if (this.gameState?.players.some(p => p.id === conn.id)) {
      this.markConnected(conn.id)
      this.broadcastState()
      this.commit()
    } else {
      this.sendState(conn)
    }
  }

  onClose(conn: Conn) {
    const state = this.gameState
    if (!state || !state.players.some(p => p.id === conn.id)) return
    // The same player may have another tab open under the same id
    if (this.hasConnection(conn.id, conn)) return

    // Disconnect != leave. Both phases keep the seat for a grace period; the alarm decides what
    // happens when it runs out (free the lobby seat / let a bot take over the game seat).
    this.offline[conn.id] = this.clock()
    this.gameState = setConnected(state, conn.id, false)
    this.broadcastState()
    this.commit()
  }

  onMessage(message: string, sender: Conn) {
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
        // A double-click (or a second tab) must not flash "already started" at someone who is in the game
        if (this.gameState?.phase !== 'lobby' && this.gameState?.players.some(p => p.id === sender.id)) return
        return this.applyLobby(startGame(this.gameState, sender.id, this.clock()), sender)
      case 'PAUSE':
        return this.applyHostControl(pauseGame(this.gameState, sender.id, this.clock()), sender)
      case 'RESUME':
        return this.applyHostControl(resumeGame(this.gameState, sender.id, this.clock()), sender)
      case 'UNDO':
        return this.handleUndo(sender)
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

  // Runs whenever the room's single alarm fires. Everything time-based is recomputed from state,
  // so it doesn't matter which deadline woke us (or that the process restarted in between).
  async onAlarm() {
    const now = this.clock()
    await this.pending

    if (now >= this.expiresAt && !this.anyConnection()) {
      this.gameState = null
      this.offline = {}
      this.announcedAutopilot.clear()
      await this.room.storage.deleteAll()
      return
    }

    this.expireLobbySeats(now)
    this.expireAuction(now)
    this.expireTradeOffer(now)
    this.runAutopilotStep(now)
    this.commit()
    await this.pending
  }

  /** Resolves once queued storage writes and alarm scheduling have finished (tests, onAlarm). */
  flush(): Promise<void> {
    return this.pending
  }

  // ─── Message handlers ────────────────────────────────────────────────────────

  private applyLobby(result: LobbyResult, sender: Conn) {
    if (!result.ok) {
      this.send(sender, { type: 'ERROR', message: result.error })
      return
    }
    this.gameState = result.state
    if (result.state) this.markConnected(sender.id)
    this.broadcastState()
    this.commit()
  }

  private applyHostControl(result: PauseResult, sender: Conn) {
    if (!result.ok) {
      this.send(sender, { type: 'ERROR', message: result.error })
      return
    }
    this.undoSnapshot = null
    this.gameState = result.state
    this.broadcastState()
    this.commit()
  }

  private handleUndo(sender: Conn) {
    if (!this.gameState || !this.undoSnapshot) {
      this.send(sender, { type: 'ERROR', message: 'Nothing to undo' })
      return
    }
    const result = undoToSnapshot(this.gameState, this.undoSnapshot, sender.id, this.clock())
    if (!result.ok) {
      this.send(sender, { type: 'ERROR', message: result.error })
      return
    }
    this.undoSnapshot = null
    this.gameState = result.state
    this.broadcastState()
    this.commit()
  }

  private handleChat(message: string, sender: Conn) {
    if (!this.gameState?.players.some(p => p.id === sender.id)) return
    const text = String(message).trim().slice(0, MAX_CHAT_LENGTH)
    if (text) this.broadcast({ type: 'CHAT', playerId: sender.id, message: text })
  }

  private handleAction(action: GameAction, sender: Conn) {
    if (!this.gameState) {
      this.send(sender, { type: 'ERROR', message: 'Game has not started' })
      return
    }
    // All rule validation (turn order, phase, ownership, trades...) lives in the engine
    const result = applyAction(this.gameState, sender.id, action, { now: this.clock() })
    if (!result.ok) {
      this.send(sender, { type: 'ERROR', message: result.error })
      return
    }

    this.undoSnapshot = { state: this.gameState, at: this.clock() }
    this.gameState = result.state
    this.broadcast({ type: 'ACTION_RESULT', action, newState: this.gameState })
    this.commit()
  }

  // ─── Timers ──────────────────────────────────────────────────────────────────

  private expireLobbySeats(now: number) {
    const start = this.gameState
    if (!start || start.phase !== 'lobby') return
    let state: GameState | null = start
    for (const p of start.players) {
      const since = this.offline[p.id]
      if (!state || p.isBot || p.connected || since === undefined || now - since < LOBBY_GRACE_MS) continue
      delete this.offline[p.id]
      const left = leaveRoom(state, p.id)
      if (left.ok) state = left.state
    }
    if (state === start) return
    this.gameState = state
    this.broadcastState()
  }

  // The auction timer is only enforced here; the engine just records `endTime`
  private expireAuction(now: number) {
    const state = this.gameState
    if (!state || state.phase !== 'playing' || state.pausedAt || state.turnPhase !== 'auction' || !state.activeAuction) return
    if (state.activeAuction.endTime > now) return
    this.gameState = closeAuction(state)
    this.broadcastState()
  }

  // Like the auction timer, an unanswered offer is only enforced here
  private expireTradeOffer(now: number) {
    const state = this.gameState
    if (!state || state.phase !== 'playing' || state.pausedAt || !state.activeTrade) return
    const next = expireTrade(state, now)
    if (next === state) return
    this.gameState = next
    this.broadcastState()
  }

  private runAutopilotStep(now: number) {
    const state = this.gameState
    // With nobody watching there's no point burning turns (and the room would never expire)
    if (!state || state.phase !== 'playing' || state.pausedAt || !this.anyConnection()) return

    this.requestTradeAdvice(state)
    if (now < this.botHoldUntil) return // the last mover's token is still hopping across the board
    const move = chooseBotMove(state, id => this.isAutopiloted(id, now), { tradeAdvice: this.adviceFor })
    if (!move) return

    let s = state
    const seat = s.players.find(p => p.id === move.playerId)
    if (seat && !seat.isBot && !this.announcedAutopilot.has(seat.id)) {
      this.announcedAutopilot.add(seat.id)
      s = addLog(s, seat.id, `${seat.name} is disconnected: autopilot is playing their seat`, 'system')
    }
    const result = applyAction(s, move.playerId, move.action, { now })
    this.undoSnapshot = null // the game moved on without a human
    if (!result.ok) return // can't happen (the policy only picks legal moves); the next tick retries
    this.gameState = result.state
    this.broadcast({ type: 'ACTION_RESULT', action: move.action, newState: this.gameState })
    this.holdForMovement(state, result.state, move.playerId, now)
  }

  private holdForMovement(before: GameState, after: GameState, playerId: string, now: number) {
    const from = before.players.find(p => p.id === playerId)?.position
    const to = after.players.find(p => p.id === playerId)?.position
    if (from === undefined || to === undefined || from === to) return
    const squares = Math.min(12, (((to - from) % 40) + 40) % 40)
    this.botHoldUntil = now + BOT_DICE_MS + squares * BOT_HOP_MS
  }

  /** Wall-clock moment before which no bot may act, so a token can finish hopping across the board. */
  private botHoldUntil = 0

  private adviceFor = (tradeId: string) => this.tradeAdvice.get(tradeId)

  /**
   * A Hard bot facing a trade offer asks Gemini once per offer. The call runs beside the bot
   * step (which waits while it is 'pending') and re-arms the alarm when it lands. Without a
   * configured endpoint nothing is requested and the bot decides by its own heuristic.
   */
  private requestTradeAdvice(state: GameState) {
    const trade = state.activeTrade
    const bot = trade && state.players.find(p => p.id === trade.toPlayerId)
    if (!trade || !bot?.isBot || bot.botDifficulty !== 'hard' || this.tradeAdvice.has(trade.id)) return
    const advisor = this.getAdvisor()
    if (!advisor) return

    if (this.tradeAdvice.size > 20) this.tradeAdvice.clear()
    this.tradeAdvice.set(trade.id, 'pending')
    void advisor.advise(state, trade).then(advice => {
      this.tradeAdvice.set(trade.id, advice.decision)
      const live = this.gameState
      if (live?.activeTrade?.id === trade.id && advice.source === 'gemini') {
        this.gameState = addLog(live, bot.id, `${bot.name} weighs the offer: ${advice.reason}`, 'system')
        this.broadcastState()
      }
      this.commit()
    })
  }

  private getAdvisor(): TradeAdvisor | null {
    if (this.advisor === undefined) {
      const { APP_URL, PARTYKIT_SECRET } = this.room.env
      this.advisor = APP_URL && PARTYKIT_SECRET
        ? createTradeAdvisor({ endpoint: `${APP_URL.replace(/\/$/, '')}/api/ai-move`, secret: PARTYKIT_SECRET, now: () => this.clock() })
        : null
    }
    return this.advisor
  }

  /** Bots always; a human only once they've been gone longer than the grace period. */
  private isAutopiloted(playerId: string, now: number): boolean {
    const p = this.gameState?.players.find(x => x.id === playerId)
    if (!p || p.isBankrupt) return false
    if (p.isBot) return true
    const since = this.offline[playerId]
    return !p.connected && since !== undefined && now - since >= TAKEOVER_GRACE_MS
  }

  /** The earliest moment something needs to happen, or null if the room is idle. */
  private nextWake(now: number): number | null {
    const state = this.gameState
    if (!state) return null
    let wake = this.expiresAt

    if (state.phase === 'lobby') {
      for (const p of state.players) {
        const since = this.offline[p.id]
        if (!p.isBot && since !== undefined) wake = Math.min(wake, since + LOBBY_GRACE_MS)
      }
    } else if (state.phase === 'playing') {
      // A paused game has no deadlines to wake for; resuming shifts them and re-arms the alarm
      if (!state.pausedAt && state.turnPhase === 'auction' && state.activeAuction) wake = Math.min(wake, state.activeAuction.endTime)
      if (!state.pausedAt && state.activeTrade?.expiresAt) wake = Math.min(wake, state.activeTrade.expiresAt)
      for (const p of state.players) {
        const since = this.offline[p.id]
        if (!p.isBot && !p.isBankrupt && since !== undefined && since + TAKEOVER_GRACE_MS > now) {
          wake = Math.min(wake, since + TAKEOVER_GRACE_MS)
        }
      }
      if (this.anyConnection() && chooseBotMove(state, id => this.isAutopiloted(id, now), { tradeAdvice: this.adviceFor })) {
        wake = Math.min(wake, Math.max(now + BOT_STEP_MS, this.botHoldUntil))
      }
    }
    return Math.max(wake, now + 1)
  }

  // ─── Persistence ─────────────────────────────────────────────────────────────

  // Called after every state change: refreshes the room TTL, persists, and re-arms the alarm.
  private commit() {
    this.expiresAt = this.clock() + ROOM_TTL_MS
    this.pending = this.pending.then(() => this.save().then(() => this.schedule())).catch(err => {
      console.error('Failed to persist room', err)
    })
  }

  private async save() {
    const state = this.gameState
    if (!state) {
      await this.room.storage.deleteAll()
      return
    }
    // Entries are written together so a crash can't leave state and offline map out of step
    await this.room.storage.put({
      state: { ...state, log: state.log.slice(-PERSISTED_LOG_ENTRIES) },
      offline: this.offline,
      expiresAt: this.expiresAt,
    })
  }

  private async schedule() {
    const now = this.clock()
    const wake = this.nextWake(now)
    if (wake === null) {
      await this.room.storage.deleteAlarm()
      return
    }
    // Never push an earlier pending alarm later: the handler recomputes everything when it fires
    const existing = await this.room.storage.getAlarm()
    if (existing !== null && existing > now && existing <= wake) return
    await this.room.storage.setAlarm(wake)
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private markConnected(playerId: string) {
    if (!this.gameState) return
    delete this.offline[playerId]
    this.announcedAutopilot.delete(playerId)
    this.gameState = setConnected(this.gameState, playerId, true)
  }

  private anyConnection(): boolean {
    return !this.room.getConnections()[Symbol.iterator]().next().done
  }

  private hasConnection(playerId: string, except?: Conn): boolean {
    return [...this.room.getConnections()].some(c => c !== except && c.id === playerId)
  }

  private sendState(conn: Conn) {
    this.send(conn, this.gameState ? { type: 'GAME_STATE', state: this.gameState } : { type: 'ROOM_EMPTY' })
  }

  // Full-state broadcast. With no game yet (everyone left) clients get nothing to render, which is fine.
  private broadcastState() {
    if (this.gameState) this.broadcast({ type: 'GAME_STATE', state: this.gameState })
  }

  private send(conn: Conn, msg: ServerMessage) {
    conn.send(JSON.stringify(msg))
  }

  private broadcast(msg: ServerMessage) {
    this.room.broadcast(JSON.stringify(msg))
  }
}
