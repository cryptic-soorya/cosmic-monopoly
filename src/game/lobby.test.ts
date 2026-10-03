import {
  joinRoom, leaveRoom, removePlayer, addBot, configureLobby, startGame, setConnected, getHostId,
  type LobbyResult,
} from './lobby'
import { checkInvariants } from './engine'
import type { GameSettings, GameState } from './types'

function must(result: LobbyResult): GameState {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`)
  if (!result.state) throw new Error('expected a state')
  return result.state
}

function lobbyWith(...names: string[]): GameState {
  let state: GameState | null = null
  names.forEach((name, i) => {
    state = must(joinRoom(state, 'room', `p${i + 1}`, name, 'ship'))
  })
  return state!
}

describe('joinRoom', () => {
  it('creates a lobby on first join and makes that player the host', () => {
    const state = must(joinRoom(null, 'room', 'p1', 'Ada', 'planet'))
    expect(state.phase).toBe('lobby')
    expect(state.players).toHaveLength(1)
    expect(getHostId(state)).toBe('p1')
  })

  it('trims names, rejects blank ones and unknown tokens', () => {
    expect(must(joinRoom(null, 'room', 'p1', '  Ada  ', 'ship')).players[0].name).toBe('Ada')
    expect(joinRoom(null, 'room', 'p1', '   ', 'ship').ok).toBe(false)
    // @ts-expect-error runtime validation of wire data
    expect(joinRoom(null, 'room', 'p1', 'Ada', 'submarine').ok).toBe(false)
  })

  it('gives a duplicate token to the first free one', () => {
    const state = lobbyWith('Ada', 'Bob')
    expect(state.players.map(p => p.token)).toEqual(['ship', 'planet'])
  })

  it('treats a second JOIN from the same id as a reconnect, not a new seat', () => {
    const state = lobbyWith('Ada', 'Bob')
    const again = must(joinRoom(setConnected(state, 'p2', false), 'room', 'p2', 'Whoever', 'comet'))
    expect(again.players).toHaveLength(2)
    expect(again.players[1].name).toBe('Bob')
    expect(again.players[1].connected).toBe(true)
  })

  it('rejects joins when full', () => {
    const full = must(configureLobby(lobbyWith('Ada', 'Bob'), 'p1', { maxPlayers: 2 }))
    const result = joinRoom(full, 'room', 'p3', 'Cy', 'comet')
    expect(result).toEqual({ ok: false, error: 'Room is full' })
    const roomy = must(configureLobby(full, 'p1', { maxPlayers: 3 }))
    expect(must(joinRoom(roomy, 'room', 'p3', 'Cy', 'comet')).players).toHaveLength(3)
  })

  it('locks the room after start: strangers rejected, existing players may reconnect (B6)', () => {
    const started = must(startGame(lobbyWith('Ada', 'Bob'), 'p1'))
    expect(joinRoom(started, 'room', 'p3', 'Cy', 'comet').ok).toBe(false)
    const back = must(joinRoom(setConnected(started, 'p2', false), 'room', 'p2', 'Bob', 'planet'))
    expect(back.players[1].connected).toBe(true)
  })
})

describe('leaveRoom / removePlayer / host', () => {
  it('passes host to the next human when the host leaves', () => {
    const state = must(leaveRoom(lobbyWith('Ada', 'Bob', 'Cy'), 'p1'))
    expect(getHostId(state)).toBe('p2')
  })

  it('never makes a bot the host', () => {
    let state = must(addBot(lobbyWith('Ada', 'Bob'), 'p1', 'easy'))
    state = must(leaveRoom(state, 'p1'))
    expect(getHostId(state)).toBe('p2')
  })

  it('empties the room when the last human leaves, even with bots seated', () => {
    const state = must(addBot(lobbyWith('Ada'), 'p1', 'easy'))
    expect(leaveRoom(state, 'p1')).toEqual({ ok: true, state: null })
  })

  it('cannot leave a game in progress', () => {
    const started = must(startGame(lobbyWith('Ada', 'Bob'), 'p1'))
    expect(leaveRoom(started, 'p2').ok).toBe(false)
  })

  it('only the host can remove players, and not themselves', () => {
    const state = lobbyWith('Ada', 'Bob', 'Cy')
    expect(removePlayer(state, 'p2', 'p3').ok).toBe(false)
    expect(removePlayer(state, 'p1', 'p1').ok).toBe(false)
    expect(removePlayer(state, 'p1', 'nobody').ok).toBe(false)
    expect(must(removePlayer(state, 'p1', 'p3')).players.map(p => p.id)).toEqual(['p1', 'p2'])
  })
})

describe('addBot', () => {
  it('is host-only and respects capacity', () => {
    const state = lobbyWith('Ada', 'Bob')
    expect(addBot(state, 'p2', 'easy').ok).toBe(false)
    let full = must(configureLobby(state, 'p1', { maxPlayers: 2 }))
    expect(addBot(full, 'p1', 'easy')).toEqual({ ok: false, error: 'Room is full' })
    full = must(configureLobby(full, 'p1', { maxPlayers: 5 }))
    expect(must(addBot(full, 'p1', 'hard')).players).toHaveLength(3)
  })

  it('creates uniquely named, uniquely tokened bots with the requested difficulty', () => {
    let state = lobbyWith('Ada')
    for (const d of ['easy', 'medium', 'hard'] as const) state = must(addBot(state, 'p1', d))
    const bots = state.players.filter(p => p.isBot)
    expect(bots.map(b => b.botDifficulty)).toEqual(['easy', 'medium', 'hard'])
    expect(new Set(state.players.map(p => p.id)).size).toBe(4)
    expect(new Set(state.players.map(p => p.name)).size).toBe(4)
    expect(new Set(state.players.map(p => p.token)).size).toBe(4)
  })

  it('does not reuse a bot id after a middle bot is removed', () => {
    let state = lobbyWith('Ada')
    state = must(addBot(state, 'p1', 'easy'))
    state = must(addBot(state, 'p1', 'easy'))
    state = must(removePlayer(state, 'p1', 'bot-1'))
    state = must(addBot(state, 'p1', 'easy'))
    expect(new Set(state.players.map(p => p.id)).size).toBe(3)
  })

  it('rejects an unknown difficulty', () => {
    // @ts-expect-error runtime validation of wire data
    expect(addBot(lobbyWith('Ada'), 'p1', 'godlike').ok).toBe(false)
  })
})

describe('configureLobby', () => {
  const state = lobbyWith('Ada', 'Bob')

  it('is host-only', () => {
    expect(configureLobby(state, 'p2', { auctionEnabled: false }).ok).toBe(false)
  })

  it('applies valid settings', () => {
    const next = must(configureLobby(state, 'p1', {
      auctionEnabled: false, freeParkingJackpot: true, maxTurnMinutes: 30, startingCash: 1000,
    }))
    expect(next.settings).toMatchObject({
      auctionEnabled: false, freeParkingJackpot: true, maxTurnMinutes: 30, startingCash: 1000,
    })
  })

  it.each([
    [{ maxPlayers: 1 }], [{ maxPlayers: 6 }], [{ maxPlayers: 2.5 }],
    [{ startingCash: 50 }], [{ startingCash: 1e9 }], [{ startingCash: NaN }],
    [{ maxTurnMinutes: 45 }],
  ])('rejects %j', patch => {
    expect(configureLobby(state, 'p1', patch).ok).toBe(false)
  })

  it('rejects wrongly typed wire values', () => {
    const bad = { auctionEnabled: 'yes' } as unknown as Partial<GameSettings>
    expect(configureLobby(state, 'p1', bad).ok).toBe(false)
  })

  it('cannot lower capacity below the current player count', () => {
    expect(configureLobby(lobbyWith('Ada', 'Bob', 'Cy'), 'p1', { maxPlayers: 2 }).ok).toBe(false)
  })

  it('speed mode presets starting cash; an explicit value in the same patch wins', () => {
    const speed = must(configureLobby(state, 'p1', { speedMode: true }))
    expect(speed.settings.startingCash).toBe(2000)
    expect(must(configureLobby(speed, 'p1', { speedMode: false })).settings.startingCash).toBe(1500)
    expect(must(configureLobby(state, 'p1', { speedMode: true, startingCash: 800 })).settings.startingCash).toBe(800)
  })

  it('does not change state after the game starts', () => {
    const started = must(startGame(state, 'p1'))
    expect(configureLobby(started, 'p1', { auctionEnabled: false }).ok).toBe(false)
  })
})

describe('startGame', () => {
  it('is host-only and needs 2 players', () => {
    expect(startGame(lobbyWith('Ada'), 'p1')).toEqual({ ok: false, error: 'Need at least 2 players' })
    expect(startGame(lobbyWith('Ada', 'Bob'), 'p2').ok).toBe(false)
    expect(startGame(null, 'p1').ok).toBe(false)
  })

  it('lets a human start against a bot', () => {
    const state = must(addBot(lobbyWith('Ada'), 'p1', 'easy'))
    expect(must(startGame(state, 'p1')).phase).toBe('playing')
  })

  it('seeds every player with the configured starting cash and resets the clock', () => {
    const configured = must(configureLobby(lobbyWith('Ada', 'Bob'), 'p1', { startingCash: 3000 }))
    const started = must(startGame(configured, 'p1', 1234))
    expect(started.players.map(p => p.cash)).toEqual([3000, 3000])
    expect(started.startedAt).toBe(1234)
    expect(started.phase).toBe('playing')
    expect(started.turnPhase).toBe('pre_roll')
    expect(started.currentPlayerIndex).toBe(0)
  })

  it('produces a state that satisfies the engine invariants', () => {
    const started = must(startGame(must(addBot(lobbyWith('Ada', 'Bob'), 'p1', 'medium')), 'p1'))
    expect(checkInvariants(started)).toEqual([])
  })

  it('cannot be started twice', () => {
    const started = must(startGame(lobbyWith('Ada', 'Bob'), 'p1'))
    expect(startGame(started, 'p1').ok).toBe(false)
  })
})
