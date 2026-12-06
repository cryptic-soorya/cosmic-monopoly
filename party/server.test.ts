import type * as Party from 'partykit/server'
import GameRoom, { BOT_STEP_MS, LOBBY_GRACE_MS, ROOM_TTL_MS, TAKEOVER_GRACE_MS } from './server'
import { startAuction } from '../src/game/engine'
import type { ClientMessage, GameState, ServerMessage } from '../src/game/types'

class MockConnection {
  sent: ServerMessage[] = []
  constructor(readonly id: string, private room: MockRoom) {}
  send(data: string) { this.sent.push(JSON.parse(data)) }
  last<T extends ServerMessage['type']>(type: T) {
    return [...this.sent].reverse().find((m): m is Extract<ServerMessage, { type: T }> => m.type === type)
  }
}

class MockStorage {
  data = new Map<string, unknown>()
  alarm: number | null = null
  async get(key: string) { return this.data.get(key) }
  async put(entries: Record<string, unknown>) { Object.entries(entries).forEach(([k, v]) => this.data.set(k, structuredClone(v))) }
  async deleteAll() { this.data.clear() }
  async setAlarm(at: number) { this.alarm = at }
  async getAlarm() { return this.alarm }
  async deleteAlarm() { this.alarm = null }
}

class MockRoom {
  id = 'room-1'
  env: Record<string, string> = {}
  storage = new MockStorage()
  conns = new Set<MockConnection>()
  broadcast(data: string) { this.conns.forEach(c => c.send(data)) }
  getConnections() { return this.conns.values() }
}

function setup(existing?: MockRoom) {
  const room = existing ?? new MockRoom()
  const server = new GameRoom(room as unknown as Party.Room)
  let now = Date.now()
  server.clock = () => now
  const advance = (ms: number) => { now += ms }
  // Fires the room's alarm the way Partykit would, then waits for the writes it queued
  const alarm = async () => { await server.onAlarm(); await server.flush() }
  const connect = (id: string) => {
    const conn = new MockConnection(id, room)
    room.conns.add(conn)
    server.onConnect(conn as unknown as Party.Connection)
    return conn
  }
  const disconnect = (conn: MockConnection) => {
    room.conns.delete(conn)
    server.onClose(conn as unknown as Party.Connection)
  }
  const send = (conn: MockConnection, msg: ClientMessage) =>
    server.onMessage(JSON.stringify(msg), conn as unknown as Party.Connection)
  return { server, room, connect, disconnect, send, advance, alarm, flush: () => server.flush() }
}

const state = (s: ReturnType<typeof setup>): GameState => s.server.gameState!

describe('GameRoom lobby', () => {
  it('two clients join the same room and see each other', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'ship' })
    expect(a.last('GAME_STATE')!.state.players.map(p => p.name)).toEqual(['Alice', 'Bob'])
    expect(b.last('GAME_STATE')!.state.players).toHaveLength(2)
  })

  it('uses the connection id as the playerId, ignoring anything in the payload', () => {
    const t = setup()
    const a = t.connect('alice')
    t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    expect(state(t).players[0].id).toBe('alice')
  })

  it('tells a connection to an empty room that it is empty, so clients can stop waiting', () => {
    const t = setup()
    expect(t.connect('alice').last('ROOM_EMPTY')).toBeDefined()
  })

  it('a late connection receives the current state', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const watcher = t.connect('watcher')
    expect(watcher.last('GAME_STATE')!.state.players).toHaveLength(1)
  })

  it('reports lobby rule violations to the sender only', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'ship' })
    const before = a.sent.length
    t.send(b, { type: 'START_GAME' })
    expect(b.last('ERROR')!.message).toMatch(/host/i)
    expect(a.sent.length).toBe(before)
  })

  it('host configures, adds a bot and starts; everyone sees the game begin', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'CONFIGURE', settings: { startingCash: 2500 } })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    const s = a.last('GAME_STATE')!.state
    expect(s.phase).toBe('playing')
    expect(s.players.map(p => p.cash)).toEqual([2500, 2500])
  })

  it('malformed or unknown messages produce an ERROR instead of crashing', () => {
    const t = setup()
    const a = t.connect('alice')
    t.server.onMessage('not json', a as unknown as Party.Connection)
    expect(a.last('ERROR')!.message).toMatch(/malformed/i)
    t.server.onMessage(JSON.stringify({ type: 'DROP_TABLES' }), a as unknown as Party.Connection)
    expect(a.last('ERROR')!.message).toMatch(/unknown/i)
  })

  it('keeps a lobby seat through a short disconnect and frees it (host passes on) after the grace period', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'ship' })
    t.disconnect(a)
    expect(state(t).players.map(p => [p.id, p.connected])).toEqual([['alice', false], ['bob', true]])

    t.advance(LOBBY_GRACE_MS + 1)
    await t.alarm()
    expect(state(t).players.map(p => p.id)).toEqual(['bob'])
    t.send(b, { type: 'ADD_BOT', difficulty: 'easy' }) // bob is host now
    expect(b.last('ERROR')).toBeUndefined()
  })

  it('lets a refreshing host reclaim the lobby (and host) within the grace period', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'ship' })
    t.disconnect(a)
    t.advance(LOBBY_GRACE_MS / 2)
    const a2 = t.connect('alice')
    t.advance(LOBBY_GRACE_MS)
    await t.alarm()
    expect(state(t).players.map(p => [p.id, p.connected])).toEqual([['alice', true], ['bob', true]])
    t.send(a2, { type: 'START_GAME' })
    expect(a2.last('ERROR')).toBeUndefined()
  })

  it('resets the room once the last human has been gone past the grace period', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.disconnect(a)
    t.advance(LOBBY_GRACE_MS + 1)
    await t.alarm()
    expect(t.server.gameState).toBeNull()
    expect(t.room.storage.data.size).toBe(0)
    expect(t.room.storage.alarm).toBeNull()
  })

  it('keeps the seat when one of two tabs with the same id closes', () => {
    const t = setup()
    const tab1 = t.connect('alice'); t.send(tab1, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const tab2 = t.connect('alice')
    t.disconnect(tab1)
    expect(state(t).players).toHaveLength(1)
    expect(state(t).players[0].connected).toBe(true)
    expect(tab2).toBeDefined()
  })
})

describe('GameRoom in a running game', () => {
  function started() {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'planet' })
    t.send(a, { type: 'START_GAME' })
    return { ...t, a, b }
  }

  it('disconnect keeps the seat (marked offline) and reconnect restores it without JOIN', () => {
    const t = started()
    t.disconnect(t.b)
    expect(state(t).players.map(p => p.connected)).toEqual([true, false])
    const b2 = t.connect('bob')
    expect(state(t).players.map(p => p.connected)).toEqual([true, true])
    expect(b2.last('GAME_STATE')!.state.players[1].name).toBe('Bob')
  })

  it('rejects strangers trying to join a started game', () => {
    const t = started()
    const c = t.connect('carol')
    t.send(c, { type: 'JOIN', playerName: 'Carol', token: 'comet' })
    expect(c.last('ERROR')!.message).toMatch(/started/i)
    expect(state(t).players).toHaveLength(2)
  })

  it('dispatches actions through the engine as the connection id and enforces turn order', () => {
    const t = started()
    t.send(t.b, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    expect(t.b.last('ERROR')).toBeDefined() // not bob's turn
    t.send(t.a, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    expect(t.a.last('ACTION_RESULT')).toBeDefined()
    expect(t.b.last('ACTION_RESULT')).toBeDefined()
  })

  it('only seated players can chat', () => {
    const t = started()
    const c = t.connect('carol')
    t.send(c, { type: 'CHAT', message: 'hi' })
    expect(t.a.last('CHAT')).toBeUndefined()
    t.send(t.a, { type: 'CHAT', message: '  hello  ' })
    expect(t.b.last('CHAT')).toEqual({ type: 'CHAT', playerId: 'alice', message: 'hello' })
  })
})

describe('GameRoom host controls', () => {
  function started() {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'planet' })
    t.send(a, { type: 'START_GAME' })
    return { ...t, a, b }
  }

  it('only the host can pause; a paused game rejects actions until resumed', () => {
    const t = started()
    t.send(t.b, { type: 'PAUSE' })
    expect(t.b.last('ERROR')!.message).toMatch(/host/i)
    t.send(t.a, { type: 'PAUSE' })
    expect(state(t).pausedAt).toBeDefined()
    t.send(t.a, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    expect(t.a.last('ERROR')!.message).toMatch(/paused/i)
    t.send(t.a, { type: 'RESUME' })
    expect(state(t).pausedAt).toBeUndefined()
    t.send(t.a, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    expect(t.a.last('ACTION_RESULT')).toBeDefined()
  })

  it('freezes bots while paused', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    t.server.gameState = { ...state(t), currentPlayerIndex: 1 }
    t.send(a, { type: 'PAUSE' })
    const logLength = state(t).log.length
    t.advance(BOT_STEP_MS * 3)
    await t.alarm()
    expect(state(t).log).toHaveLength(logLength)
  })

  it('host can undo a human action inside the window, but not afterwards', () => {
    const t = started()
    const before = state(t).turnPhase
    const logBefore = state(t).log.length
    t.send(t.a, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    // Not turnPhase: a doubles roll legitimately leaves the phase at pre_roll
    expect(state(t).log.length).toBeGreaterThan(logBefore)
    t.send(t.b, { type: 'UNDO' })
    expect(t.b.last('ERROR')!.message).toMatch(/host/i)
    t.send(t.a, { type: 'UNDO' })
    expect(state(t).turnPhase).toBe(before)

    t.send(t.a, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    t.advance(6_000)
    t.send(t.a, { type: 'UNDO' })
    expect(t.a.last('ERROR')!.message).toMatch(/late/i)
  })

  it('lets a late arrival watch the running game without being able to act', () => {
    const t = started()
    const watcher = t.connect('watcher')
    expect(watcher.last('GAME_STATE')!.state.phase).toBe('playing')
    t.send(watcher, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    expect(watcher.last('ERROR')).toBeDefined()
  })
})

describe('GameRoom game start', () => {
  it('ignores a repeated START_GAME from a seated player instead of erroring', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    t.send(a, { type: 'START_GAME' })
    expect(a.last('ERROR')).toBeUndefined()
  })

  it('logs the start and tells everyone who rolls first', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    expect(state(t).log.at(-1)?.message).toMatch(/Alice rolls first/)
  })
})

describe('GameRoom persistence', () => {
  it('persists after every change and restores on restart, with humans offline until they reconnect', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    t.send(a, { type: 'ACTION', action: { type: 'ROLL_DICE' } })
    await t.flush()

    // New process, same storage, no live sockets
    t.room.conns.clear()
    const t2 = setup(t.room)
    await t2.server.onStart()
    expect(t2.server.gameState?.phase).toBe('playing')
    expect(t2.server.gameState?.turnPhase).toBe(state(t).turnPhase)
    expect(t2.server.gameState?.players.map(p => p.connected)).toEqual([false, true])

    t2.connect('alice')
    expect(t2.server.gameState?.players[0].connected).toBe(true)
    expect(t2.server.offline).toEqual({})
  })

  it('caps the persisted log so the value stays under the storage limit', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    const s = state(t)
    t.server.gameState = { ...s, log: Array.from({ length: 500 }, (_, i) => ({ ...s.log[0], id: `l${i}` })) }
    t.send(a, { type: 'REQUEST_STATE' })
    t.send(a, { type: 'CHAT', message: 'x' })
    t.disconnect(a) // any commit
    await t.flush()
    expect((t.room.storage.data.get('state') as GameState).log.length).toBe(100)
    expect(state(t).log.length).toBe(500) // memory keeps everything
  })

  it('deletes a room nobody is connected to after 24h, but never one with a live player', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    await t.flush()

    t.advance(ROOM_TTL_MS + 1)
    await t.alarm()
    expect(t.server.gameState).not.toBeNull() // alice is still connected

    t.disconnect(a)
    await t.flush()
    t.advance(ROOM_TTL_MS + 1)
    await t.alarm()
    expect(t.server.gameState).toBeNull()
    expect(t.room.storage.data.size).toBe(0)
  })
})

describe('GameRoom auction timeout', () => {
  it('closes an expired auction from the alarm', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'planet' })
    t.send(a, { type: 'START_GAME' })
    t.server.gameState = startAuction({ ...state(t), turnPhase: 'post_roll' }, 'void-outpost')
    t.send(b, { type: 'REQUEST_STATE' })
    t.send(a, { type: 'ACTION', action: { type: 'PLACE_BID', amount: 10 } })
    await t.flush()
    const endTime = state(t).activeAuction!.endTime

    t.advance(0)
    await t.alarm()
    expect(state(t).turnPhase).toBe('auction') // not expired yet

    t.advance(Math.max(0, endTime - Date.now()) + 60_000)
    await t.alarm()
    expect(state(t).activeAuction).toBeNull()
    expect(state(t).properties['void-outpost'].ownerId).toBe('alice')
    expect(state(t).players[0].cash).toBe(1490)
    expect(a.last('GAME_STATE')!.state.activeAuction).toBeNull()
  })
})

describe('GameRoom autopilot', () => {
  function withBot() {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'easy' })
    t.send(a, { type: 'START_GAME' })
    return { ...t, a }
  }

  it('plays a bot seat step by step on alarms until the turn returns to the human', async () => {
    const t = withBot()
    t.server.gameState = { ...state(t), currentPlayerIndex: 1 }
    t.send(t.a, { type: 'REQUEST_STATE' })
    t.send(t.a, { type: 'CHAT', message: 'hi' })
    t.disconnect(t.connect('ghost')) // any commit re-arms the alarm
    await t.flush()
    expect(t.room.storage.alarm).not.toBeNull()

    let steps = 0
    while (state(t).currentPlayerIndex === 1 && steps++ < 100) {
      t.advance(BOT_STEP_MS)
      await t.alarm()
    }
    expect(state(t).currentPlayerIndex).toBe(0)
    expect(steps).toBeGreaterThan(1) // one broadcast per step, not one mega-update
    expect(state(t).players[1].isBot).toBe(true)
  })

  it('lets a bot take over a dropped human only after the grace period, and the human can reclaim', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'planet' })
    t.send(a, { type: 'START_GAME' })
    t.server.gameState = { ...state(t), currentPlayerIndex: 1 }
    t.disconnect(b)
    await t.flush()

    // Within the grace period nothing moves, but the alarm is armed for when it ends
    t.advance(TAKEOVER_GRACE_MS - 1000)
    await t.alarm()
    expect(state(t).turnPhase).toBe('pre_roll')
    expect(t.room.storage.alarm).toBeLessThanOrEqual(Date.now() + TAKEOVER_GRACE_MS + 60_000)

    t.advance(1001)
    await t.alarm()
    expect(state(t).log.some(l => /autopilot/.test(l.message))).toBe(true)
    expect(state(t).turnPhase).not.toBe('pre_roll')

    // Bob comes back mid-takeover: his seat is his again
    const b2 = t.connect('bob')
    const before = state(t).log.length
    t.advance(BOT_STEP_MS)
    await t.alarm()
    if (state(t).currentPlayerIndex === 1) expect(state(t).log.length).toBe(before)
    expect(b2.last('GAME_STATE')!.state.players[1].connected).toBe(true)
  })

  it('pauses bots while nobody is connected', async () => {
    const t = withBot()
    t.server.gameState = { ...state(t), currentPlayerIndex: 1 }
    t.disconnect(t.a)
    await t.flush()
    const before = JSON.stringify(state(t).log)
    t.advance(BOT_STEP_MS * 5)
    await t.alarm()
    expect(JSON.stringify(state(t).log)).toBe(before)
    expect(state(t).currentPlayerIndex).toBe(1)
  })
})

describe('GameRoom trade offer expiry', () => {
  it('withdraws an unanswered offer from the alarm after 60 seconds', async () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'planet' })
    t.send(a, { type: 'START_GAME' })
    const empty = { properties: [], cash: 0, getOutOfJailCards: 0 }
    t.send(a, { type: 'ACTION', action: { type: 'PROPOSE_TRADE', offer: { fromPlayerId: 'alice', toPlayerId: 'bob', giving: { ...empty, cash: 10 }, receiving: empty } } })
    await t.flush()
    expect(state(t).activeTrade?.expiresAt).toBeGreaterThan(Date.now())

    t.advance(30_000)
    await t.alarm()
    expect(state(t).activeTrade).not.toBeNull() // still open

    t.advance(31_000)
    await t.alarm()
    expect(state(t).activeTrade).toBeNull()
    expect(b.last('GAME_STATE')!.state.log.some(l => /expired/.test(l.message))).toBe(true)
  })
})

describe('GameRoom hard bot trades', () => {
  function withHardBot(env: Record<string, string>) {
    const t = setup()
    Object.assign(t.room.env, env)
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.send(a, { type: 'ADD_BOT', difficulty: 'hard' })
    t.send(a, { type: 'START_GAME' })
    const botId = state(t).players[1].id
    // A free $100 gift: the Medium heuristic accepts it, so a REJECT can only have come from Gemini
    t.server.gameState = {
      ...state(t),
      activeTrade: {
        id: 'tr1', fromPlayerId: 'alice', toPlayerId: botId, status: 'pending',
        giving: { properties: [], cash: 100, getOutOfJailCards: 0 },
        receiving: { properties: [], cash: 0, getOutOfJailCards: 0 },
      },
    }
    t.disconnect(t.connect('ghost')) // any commit re-arms the alarm
    return { ...t, a }
  }
  const gemini = (decision: string, reasoning = 'Not interested.') =>
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ decision, reasoning })))
  afterEach(() => jest.restoreAllMocks())

  it('waits for Gemini, then follows its verdict and logs the reasoning', async () => {
    const spy = gemini('REJECT')
    const t = withHardBot({ APP_URL: 'http://app.test/', PARTYKIT_SECRET: 's3cret' })
    await t.flush()

    t.advance(BOT_STEP_MS)
    await t.alarm() // asks Gemini; the bot answers only once the verdict is in
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0]).toBe('http://app.test/api/ai-move')

    await t.flush()
    t.advance(BOT_STEP_MS)
    await t.alarm()
    expect(state(t).activeTrade).toBeNull()
    expect(state(t).players[0].cash).toBe(1500) // rejected: nothing changed hands
    expect(state(t).log.some(l => /weighs the offer: Not interested/.test(l.message))).toBe(true)
  })

  it('plays by heuristic, without calling out, when the AI proxy is not configured', async () => {
    const spy = gemini('REJECT')
    const t = withHardBot({})
    await t.flush()
    t.advance(BOT_STEP_MS)
    await t.alarm()
    expect(spy).not.toHaveBeenCalled()
    expect(state(t).activeTrade).toBeNull()
    expect(state(t).players[0].cash).toBe(1400) // the gift was accepted
  })
})
