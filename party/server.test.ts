import type * as Party from 'partykit/server'
import GameRoom from './server'
import type { ClientMessage, GameState, ServerMessage } from '../src/game/types'

class MockConnection {
  sent: ServerMessage[] = []
  constructor(readonly id: string, private room: MockRoom) {}
  send(data: string) { this.sent.push(JSON.parse(data)) }
  last<T extends ServerMessage['type']>(type: T) {
    return [...this.sent].reverse().find((m): m is Extract<ServerMessage, { type: T }> => m.type === type)
  }
}

class MockRoom {
  id = 'room-1'
  conns = new Set<MockConnection>()
  broadcast(data: string) { this.conns.forEach(c => c.send(data)) }
  getConnections() { return this.conns.values() }
}

function setup() {
  const room = new MockRoom()
  const server = new GameRoom(room as unknown as Party.Room)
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
  return { server, connect, disconnect, send }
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

  it('frees a lobby seat on disconnect and hands host to the next human', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    const b = t.connect('bob'); t.send(b, { type: 'JOIN', playerName: 'Bob', token: 'ship' })
    t.disconnect(a)
    expect(state(t).players.map(p => p.id)).toEqual(['bob'])
    t.send(b, { type: 'ADD_BOT', difficulty: 'easy' }) // bob is host now
    expect(b.last('ERROR')).toBeUndefined()
  })

  it('resets the room when the last human leaves', () => {
    const t = setup()
    const a = t.connect('alice'); t.send(a, { type: 'JOIN', playerName: 'Alice', token: 'ship' })
    t.disconnect(a)
    expect(t.server.gameState).toBeNull()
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
