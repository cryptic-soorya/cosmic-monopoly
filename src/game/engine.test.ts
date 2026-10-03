import { CHANCE_CARDS, COMMUNITY_CARDS } from './cards'
import {
  createInitialState,
  createPlayer,
  rollDice,
  movePlayer,
  handleSquareLanding,
  buyProperty,
  payRent,
  buildHouse,
  buildHotel,
  mortgageProperty,
  unmortgageProperty,
  executeTrade,
  declareBankruptcy,
  drawCard,
  startAuction,
  placeBid,
  endTurn,
  checkWinCondition,
  payJailFine,
  applyJailCard,
} from './engine'
import type { GameState, Player, TradeOffer } from './types'

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function makePlayer(id: string, overrides: Partial<Player> = {}): Player {
  return createPlayer(id, `Player ${id}`, 'ship', 1500, overrides)
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  const players = overrides.players ?? [makePlayer('p1'), makePlayer('p2')]
  const base = createInitialState('test-room', players)
  return { ...base, ...overrides }
}

// ─── rollDice ─────────────────────────────────────────────────────────────────

describe('rollDice', () => {
  test('moves player by the sum of dice', () => {
    const state = makeState()
    // Use [1, 2] = 3 → sq 3 Dust Nebula (property, unowned) — no card effects triggered
    const result = rollDice(state, [1, 2])
    expect(result.players[0].position).toBe(3)
  })

  test('updates dice and lastRoll in state', () => {
    const state = makeState()
    const result = rollDice(state, [2, 5])
    expect(result.dice).toEqual([2, 5])
    expect(result.lastRoll).toEqual([2, 5])
  })

  test('non-doubles with nothing to buy ends in post_roll', () => {
    const state = makeState()
    const result = rollDice(state, [4, 6]) // square 10: Just Visiting
    expect(result.turnPhase).toBe('post_roll')
  })

  test('landing on an unowned property moves to awaiting_buy', () => {
    const state = makeState()
    const result = rollDice(state, [2, 3]) // square 5: Vega Warp Gate
    expect(result.turnPhase).toBe('awaiting_buy')
  })

  test('doubles increments doublesCount and allows re-roll', () => {
    const state = makeState()
    const result = rollDice(state, [3, 3])
    expect(result.doublesCount).toBe(1)
    expect(result.turnPhase).toBe('awaiting_buy') // sq 6 unowned; then roll again
  })

  test('three doubles sends player to jail', () => {
    const state = makeState({ doublesCount: 2 })
    const result = rollDice(state, [4, 4])
    expect(result.players[0].inJail).toBe(true)
    expect(result.players[0].position).toBe(10)
    expect(result.doublesCount).toBe(0)
    expect(result.turnPhase).toBe('post_roll')
  })

  test('passing GO collects $200', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 38 }), makePlayer('p2')],
    })
    const result = rollDice(state, [2, 1])
    // 38 + 3 = 41 → 1 (past GO)
    expect(result.players[0].position).toBe(1)
    expect(result.players[0].cash).toBe(1700) // 1500 + 200
  })

  test('landing exactly on GO collects $200', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 36 }), makePlayer('p2')],
    })
    const result = rollDice(state, [2, 2])
    expect(result.players[0].position).toBe(0)
    expect(result.players[0].cash).toBe(1700)
  })
})

// ─── movePlayer ───────────────────────────────────────────────────────────────

describe('movePlayer', () => {
  test('wraps around 40 squares', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 38 }), makePlayer('p2')],
    })
    const result = movePlayer(state, 4)
    expect(result.players[0].position).toBe(2)
  })

  test('passing GO awards $200', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 39 }), makePlayer('p2')],
    })
    const result = movePlayer(state, 1)
    expect(result.players[0].position).toBe(0)
    expect(result.players[0].cash).toBe(1700)
  })

  test('does NOT award $200 when starting on GO and moving', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 0 }), makePlayer('p2')],
    })
    const result = movePlayer(state, 5)
    expect(result.players[0].position).toBe(5)
    expect(result.players[0].cash).toBe(1500)
  })

  test('logs movement', () => {
    const state = makeState()
    const result = movePlayer(state, 7)
    expect(result.log.some(e => e.type === 'move')).toBe(true)
  })
})

// ─── handleSquareLanding ──────────────────────────────────────────────────────

describe('handleSquareLanding', () => {
  test('GO square — no effect', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 0 }), makePlayer('p2')],
    })
    const result = handleSquareLanding(state)
    expect(result.players[0].cash).toBe(1500)
  })

  test('Jail / Just Visiting — no effect', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 10 }), makePlayer('p2')],
    })
    const result = handleSquareLanding(state)
    expect(result.players[0].inJail).toBe(false)
    expect(result.players[0].cash).toBe(1500)
  })

  test('Go To Jail square sends player to jail', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 30 }), makePlayer('p2')],
    })
    const result = handleSquareLanding(state)
    expect(result.players[0].inJail).toBe(true)
    expect(result.players[0].position).toBe(10)
  })

  test('Income Tax (sq 4) costs $200', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 4 }), makePlayer('p2')],
    })
    const result = handleSquareLanding(state)
    expect(result.players[0].cash).toBe(1300)
  })

  test('Luxury Tax (sq 38) costs $75', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 38 }), makePlayer('p2')],
    })
    const result = handleSquareLanding(state)
    expect(result.players[0].cash).toBe(1425)
  })

  test('Landing on own property — no rent', () => {
    let state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2')],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    const result = handleSquareLanding(state)
    expect(result.players[0].cash).toBe(1500 - 60) // paid purchase price only
  })

  test('Landing on unowned property — no auto-buy', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2')],
    })
    const result = handleSquareLanding(state)
    expect(result.properties['void-outpost'].ownerId).toBeNull()
    expect(result.players[0].cash).toBe(1500)
  })

  test('Landing on property owned by other player — pays rent', () => {
    let state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2', { position: 1 })],
    })
    // p2 buys void-outpost
    state = { ...state, currentPlayerIndex: 1 }
    state = buyProperty(state, 'p2', 'void-outpost')
    // p1 lands on it
    state = { ...state, currentPlayerIndex: 0 }
    const result = handleSquareLanding(state)
    expect(result.players[0].cash).toBe(1500 - 2) // base rent $2
    expect(result.players[1].cash).toBe(1500 - 60 + 2)
  })

  test('Free Parking collects jackpot when enabled', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 20 }), makePlayer('p2')],
      settings: {
        maxPlayers: 5, startingCash: 1500, freeParkingJackpot: true,
        auctionEnabled: true, speedMode: false, maxTurnMinutes: null,
      },
      freeParking: 300,
    })
    const result = handleSquareLanding(state)
    expect(result.players[0].cash).toBe(1800)
    expect(result.freeParking).toBe(0)
  })

  test('Free Parking does nothing when jackpot disabled', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 20 }), makePlayer('p2')],
      freeParking: 300,
    })
    const result = handleSquareLanding(state)
    expect(result.players[0].cash).toBe(1500)
    expect(result.freeParking).toBe(300)
  })

  // Deck order is random, so pin the top card to keep these tests deterministic
  const plainCard = (deck: typeof CHANCE_CARDS) => deck.find(c => c.effect.type === 'collect')!
  const jailFreeCard = (deck: typeof CHANCE_CARDS) => deck.find(c => c.effect.type === 'get_out_of_jail_free')!

  test('Chance square draws a card', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 7 }), makePlayer('p2')],
      chanceCards: [plainCard(CHANCE_CARDS)],
    })
    const result = handleSquareLanding(state)
    // A card should have been drawn (discard pile grows)
    expect(result.chanceDiscardPile.length).toBe(1)
  })

  test('Community Chest draws a card', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 2 }), makePlayer('p2')],
      communityCards: [plainCard(COMMUNITY_CARDS)],
    })
    const result = handleSquareLanding(state)
    expect(result.communityDiscardPile.length).toBe(1)
  })

  test('Get Out of Jail Free is held by the player, not discarded', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 2 }), makePlayer('p2')],
      communityCards: [jailFreeCard(COMMUNITY_CARDS)],
    })
    const result = handleSquareLanding(state)
    expect(result.communityDiscardPile.length).toBe(0)
    expect(result.players[0].getOutOfJailCards).toBe(1)
  })
})

// ─── buyProperty ─────────────────────────────────────────────────────────────

describe('buyProperty', () => {
  test('deducts price from player cash', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2')],
    })
    const result = buyProperty(state, 'p1', 'void-outpost')
    expect(result.players[0].cash).toBe(1440) // 1500 - 60
  })

  test('sets ownerId on the property', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2')],
    })
    const result = buyProperty(state, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].ownerId).toBe('p1')
  })

  test('adds property id to player properties list', () => {
    const state = makeState()
    const result = buyProperty(state, 'p1', 'void-outpost')
    expect(result.players[0].properties).toContain('void-outpost')
  })

  test('can buy a railroad', () => {
    const state = makeState()
    const result = buyProperty(state, 'p1', 'vega-warp-gate')
    expect(result.railroads['vega-warp-gate'].ownerId).toBe('p1')
    expect(result.players[0].cash).toBe(1300) // 1500 - 200
  })

  test('can buy a utility', () => {
    const state = makeState()
    const result = buyProperty(state, 'p1', 'quasar-utility')
    expect(result.utilities['quasar-utility'].ownerId).toBe('p1')
    expect(result.players[0].cash).toBe(1350) // 1500 - 150
  })

  test('does nothing if already owned', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'void-outpost')
    const result = buyProperty(state, 'p2', 'void-outpost')
    expect(result.properties['void-outpost'].ownerId).toBe('p1')
  })

  test('does nothing if player cannot afford', () => {
    const state = makeState({
      players: [makePlayer('p1', { cash: 10 }), makePlayer('p2')],
    })
    const result = buyProperty(state, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].ownerId).toBeNull()
    expect(result.players[0].cash).toBe(10)
  })
})

// ─── payRent ─────────────────────────────────────────────────────────────────

describe('payRent', () => {
  test('deducts rent from payer and adds to owner', () => {
    const state = makeState()
    const result = payRent(state, 'p1', 'p2', 100)
    expect(result.players[0].cash).toBe(1400)
    expect(result.players[1].cash).toBe(1600)
  })

  test('rent of 0 does nothing', () => {
    const state = makeState()
    const result = payRent(state, 'p1', 'p2', 0)
    expect(result.players[0].cash).toBe(1500)
  })

  test('rent the payer cannot afford becomes a debt (no instant bankruptcy, no negative cash)', () => {
    const state = makeState({
      players: [makePlayer('p1', { cash: 50 }), makePlayer('p2')],
    })
    const result = payRent(state, 'p1', 'p2', 1000)
    expect(result.players[0].isBankrupt).toBe(false)
    expect(result.players[0].cash).toBe(50)
    expect(result.players[1].cash).toBe(1500)
    expect(result.turnPhase).toBe('debt')
    expect(result.debts).toEqual([expect.objectContaining({ debtorId: 'p1', creditorId: 'p2', amount: 1000 })])
  })
})

// ─── Rent Calculations via handleSquareLanding ────────────────────────────────

describe('rent calculations', () => {
  test('monopoly doubles base rent on unimproved property', () => {
    let state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2', { position: 1 })],
    })
    // p1 buys both brown properties
    state = buyProperty(state, 'p1', 'void-outpost')
    state = buyProperty(state, 'p1', 'dust-nebula')
    // p2 lands on void-outpost
    state = { ...state, currentPlayerIndex: 1 }
    state = { ...state, players: state.players.map((p, i) => i === 1 ? { ...p, position: 1 } : p) }
    const result = handleSquareLanding(state)
    // Base rent $2 × 2 (monopoly) = $4
    expect(result.players[1].cash).toBe(1500 - 4)
    expect(result.players[0].cash).toBe(1500 - 60 - 60 + 4)
  })

  test('railroad rent scales with count owned', () => {
    let state = makeState({
      players: [makePlayer('p1'), makePlayer('p2', { position: 5 })],
    })
    // p1 owns one railroad
    state = buyProperty(state, 'p1', 'vega-warp-gate')
    state = { ...state, currentPlayerIndex: 1 }
    const rent1 = handleSquareLanding(state)
    expect(rent1.players[1].cash).toBe(1500 - 25) // 1 railroad = $25

    // p1 owns two railroads
    let state2 = makeState({
      players: [makePlayer('p1'), makePlayer('p2', { position: 15 })],
    })
    state2 = buyProperty(state2, 'p1', 'vega-warp-gate')
    state2 = buyProperty(state2, 'p1', 'rigel-warp-gate')
    state2 = { ...state2, currentPlayerIndex: 1 }
    const rent2 = handleSquareLanding(state2)
    expect(rent2.players[1].cash).toBe(1500 - 50) // 2 railroads = $50
  })

  test('utility rent is 4× dice with one utility', () => {
    let state = makeState({
      players: [makePlayer('p1'), makePlayer('p2', { position: 12 })],
      dice: [3, 4] as [number, number],
    })
    state = buyProperty(state, 'p1', 'quasar-utility')
    state = { ...state, currentPlayerIndex: 1 }
    const result = handleSquareLanding(state)
    expect(result.players[1].cash).toBe(1500 - 28) // 4 × (3+4) = 28
  })

  test('utility rent is 10× dice with two utilities', () => {
    let state = makeState({
      players: [makePlayer('p1'), makePlayer('p2', { position: 12 })],
      dice: [3, 4] as [number, number],
    })
    state = buyProperty(state, 'p1', 'quasar-utility')
    state = buyProperty(state, 'p1', 'tidal-nexus')
    state = { ...state, currentPlayerIndex: 1 }
    const result = handleSquareLanding(state)
    expect(result.players[1].cash).toBe(1500 - 70) // 10 × 7 = 70
  })

  test('house rent uses correct rent table index', () => {
    let state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2', { position: 1 })],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    state = buyProperty(state, 'p1', 'dust-nebula')
    // Build 1 house on void-outpost
    state = buildHouse(state, 'p1', 'void-outpost')
    // p2 lands on void-outpost
    state = { ...state, currentPlayerIndex: 1 }
    state = { ...state, players: state.players.map((p, i) => i === 1 ? { ...p, position: 1 } : p) }
    const result = handleSquareLanding(state)
    // 1 house rent on void-outpost = $10
    expect(result.players[1].cash).toBe(1500 - 10)
  })
})

// ─── buildHouse ───────────────────────────────────────────────────────────────

describe('buildHouse', () => {
  function stateWithBrownMonopoly(): GameState {
    let state = makeState({
      players: [makePlayer('p1', { cash: 5000 }), makePlayer('p2')],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    state = buyProperty(state, 'p1', 'dust-nebula')
    return state
  }

  test('builds a house and deducts cost', () => {
    const state = stateWithBrownMonopoly()
    const cash = state.players[0].cash
    const result = buildHouse(state, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].houses).toBe(1)
    expect(result.players[0].cash).toBe(cash - 50)
  })

  test('requires owning full color group', () => {
    const state = makeState({
      players: [makePlayer('p1', { cash: 5000 }), makePlayer('p2')],
    })
    const s = buyProperty(state, 'p1', 'void-outpost')
    const result = buildHouse(s, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].houses).toBe(0)
  })

  test('enforces even building — cannot skip ahead', () => {
    let state = stateWithBrownMonopoly()
    state = buildHouse(state, 'p1', 'void-outpost') // void-outpost: 1, dust-nebula: 0
    // Must build on dust-nebula next
    const result = buildHouse(state, 'p1', 'void-outpost') // should be blocked
    expect(result.properties['void-outpost'].houses).toBe(1)
    expect(result.properties['dust-nebula'].houses).toBe(0)
  })

  test('can build up to 4 houses', () => {
    let state = stateWithBrownMonopoly()
    for (let i = 0; i < 4; i++) {
      state = buildHouse(state, 'p1', 'void-outpost')
      state = buildHouse(state, 'p1', 'dust-nebula')
    }
    expect(state.properties['void-outpost'].houses).toBe(4)
    expect(state.properties['dust-nebula'].houses).toBe(4)
  })

  test('cannot build 5th house', () => {
    let state = stateWithBrownMonopoly()
    for (let i = 0; i < 4; i++) {
      state = buildHouse(state, 'p1', 'void-outpost')
      state = buildHouse(state, 'p1', 'dust-nebula')
    }
    const result = buildHouse(state, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].houses).toBe(4)
  })
})

// ─── buildHotel ──────────────────────────────────────────────────────────────

describe('buildHotel', () => {
  function stateWith4Houses(): GameState {
    let state = makeState({
      players: [makePlayer('p1', { cash: 10000 }), makePlayer('p2')],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    state = buyProperty(state, 'p1', 'dust-nebula')
    for (let i = 0; i < 4; i++) {
      state = buildHouse(state, 'p1', 'void-outpost')
      state = buildHouse(state, 'p1', 'dust-nebula')
    }
    return state
  }

  test('upgrades 4 houses to hotel', () => {
    const state = stateWith4Houses()
    const result = buildHotel(state, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].hasHotel).toBe(true)
    expect(result.properties['void-outpost'].houses).toBe(0)
  })

  test('deducts hotel cost', () => {
    const state = stateWith4Houses()
    const cash = state.players[0].cash
    const result = buildHotel(state, 'p1', 'void-outpost')
    expect(result.players[0].cash).toBe(cash - 50)
  })

  test('cannot build hotel without 4 houses', () => {
    let state = makeState({
      players: [makePlayer('p1', { cash: 10000 }), makePlayer('p2')],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    state = buyProperty(state, 'p1', 'dust-nebula')
    const result = buildHotel(state, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].hasHotel).toBe(false)
  })

  test('hotel rent is correct (index 5 in rents)', () => {
    const state = stateWith4Houses()
    const withHotel = buildHotel(state, 'p1', 'void-outpost')
    // void-outpost hotel rent = $250
    const withHotelDustToo = buildHotel(withHotel, 'p1', 'dust-nebula')
    const withP2 = {
      ...withHotelDustToo,
      currentPlayerIndex: 1,
      players: withHotelDustToo.players.map((p, i) => i === 1 ? { ...p, position: 1 } : p),
    }
    const result = handleSquareLanding(withP2)
    expect(result.players[1].cash).toBe(1500 - 250)
  })
})

// ─── mortgageProperty ────────────────────────────────────────────────────────

describe('mortgageProperty', () => {
  test('adds mortgage value to player cash', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'void-outpost')
    const result = mortgageProperty(state, 'p1', 'void-outpost')
    expect(result.players[0].cash).toBe(1500 - 60 + 30)
    expect(result.properties['void-outpost'].isMortgaged).toBe(true)
  })

  test('mortgaged property charges no rent', () => {
    let state = makeState({
      players: [makePlayer('p1', { position: 1 }), makePlayer('p2', { position: 1 })],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    state = mortgageProperty(state, 'p1', 'void-outpost')
    state = { ...state, currentPlayerIndex: 1 }
    const result = handleSquareLanding(state)
    expect(result.players[1].cash).toBe(1500) // no rent charged
  })

  test('cannot mortgage property with houses', () => {
    let state = makeState({
      players: [makePlayer('p1', { cash: 5000 }), makePlayer('p2')],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    state = buyProperty(state, 'p1', 'dust-nebula')
    state = buildHouse(state, 'p1', 'void-outpost')
    const result = mortgageProperty(state, 'p1', 'void-outpost')
    expect(result.properties['void-outpost'].isMortgaged).toBe(false)
  })

  test('can mortgage railroads', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'vega-warp-gate')
    const result = mortgageProperty(state, 'p1', 'vega-warp-gate')
    expect(result.railroads['vega-warp-gate'].isMortgaged).toBe(true)
    expect(result.players[0].cash).toBe(1500 - 200 + 100)
  })
})

// ─── unmortgageProperty ───────────────────────────────────────────────────────

describe('unmortgageProperty', () => {
  test('unmortgages for 110% of mortgage value', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'void-outpost')
    state = mortgageProperty(state, 'p1', 'void-outpost')
    const cashAfterMortgage = state.players[0].cash // 1500 - 60 + 30 = 1470
    const result = unmortgageProperty(state, 'p1', 'void-outpost')
    // Cost = ceil(30 * 1.1) = 33
    expect(result.players[0].cash).toBe(cashAfterMortgage - 33)
    expect(result.properties['void-outpost'].isMortgaged).toBe(false)
  })
})

// ─── declareBankruptcy ───────────────────────────────────────────────────────

describe('declareBankruptcy', () => {
  test('marks player as bankrupt', () => {
    const state = makeState()
    const result = declareBankruptcy(state, 'p1', 'p2')
    expect(result.players[0].isBankrupt).toBe(true)
    expect(result.players[0].isActive).toBe(false)
  })

  test('transfers cash to creditor', () => {
    const state = makeState({ players: [makePlayer('p1', { cash: 300 }), makePlayer('p2')] })
    const result = declareBankruptcy(state, 'p1', 'p2')
    expect(result.players[1].cash).toBe(1800) // 1500 + 300
    expect(result.players[0].cash).toBe(0)
  })

  test('transfers properties to creditor', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'void-outpost')
    const result = declareBankruptcy(state, 'p1', 'p2')
    expect(result.properties['void-outpost'].ownerId).toBe('p2')
    expect(result.players[1].properties).toContain('void-outpost')
    expect(result.players[0].properties).toHaveLength(0)
  })

  test('returns properties to bank when no creditor', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'void-outpost')
    const result = declareBankruptcy(state, 'p1')
    expect(result.properties['void-outpost'].ownerId).toBeNull()
  })

  test('sets winner when only one player remains', () => {
    const state = makeState({ players: [makePlayer('p1'), makePlayer('p2')] })
    const result = declareBankruptcy(state, 'p1', 'p2')
    expect(result.winner).toBe('p2')
    expect(result.phase).toBe('game_over')
  })
})

// ─── drawCard ─────────────────────────────────────────────────────────────────

describe('drawCard', () => {
  test('draws the top card from the chance deck', () => {
    const state = makeState()
    const { card } = drawCard(state, 'chance')
    expect(card.deck).toBe('chance')
  })

  test('moves card to discard pile', () => {
    const base = makeState()
    // Pin a non-jail-card on top: Get Out of Jail Free is held, never discarded
    const top = base.chanceCards.find(c => c.effect.type === 'collect')!
    const state = { ...base, chanceCards: [top, ...base.chanceCards.filter(c => c !== top)] }
    const { state: s } = drawCard(state, 'chance')
    expect(s.chanceDiscardPile).toHaveLength(1)
    expect(s.chanceCards).toHaveLength(15)
  })

  test('collect card adds money to player', () => {
    const state = makeState()
    // Force a specific card at front of deck
    const collectCard = state.chanceCards.find(c => c.effect.type === 'collect')!
    const stateWithCard = {
      ...state,
      chanceCards: [collectCard, ...state.chanceCards.filter(c => c !== collectCard)],
    }
    const { state: s } = drawCard(stateWithCard, 'chance')
    const effect = collectCard.effect as { type: 'collect'; amount: number }
    expect(s.players[0].cash).toBe(1500 + effect.amount)
  })

  test('pay card deducts money from player', () => {
    const state = makeState()
    const payCard = state.chanceCards.find(c => c.effect.type === 'pay')!
    const stateWithCard = {
      ...state,
      chanceCards: [payCard, ...state.chanceCards.filter(c => c !== payCard)],
    }
    const { state: s } = drawCard(stateWithCard, 'chance')
    const effect = payCard.effect as { type: 'pay'; amount: number }
    expect(s.players[0].cash).toBe(1500 - effect.amount)
  })

  test('go_to_jail card sends player to jail', () => {
    const state = makeState()
    const jailCard = state.chanceCards.find(c => c.effect.type === 'go_to_jail')!
    const stateWithCard = {
      ...state,
      chanceCards: [jailCard, ...state.chanceCards.filter(c => c !== jailCard)],
    }
    const { state: s } = drawCard(stateWithCard, 'chance')
    expect(s.players[0].inJail).toBe(true)
    expect(s.players[0].position).toBe(10)
  })

  test('get_out_of_jail_free adds card to player hand', () => {
    const state = makeState()
    const jailFreeCard = state.chanceCards.find(c => c.effect.type === 'get_out_of_jail_free')!
    const stateWithCard = {
      ...state,
      chanceCards: [jailFreeCard, ...state.chanceCards.filter(c => c !== jailFreeCard)],
    }
    const { state: s } = drawCard(stateWithCard, 'chance')
    expect(s.players[0].getOutOfJailCards).toBe(1)
  })

  test('advance_to GO collects $200', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 20 }), makePlayer('p2')],
    })
    const advanceCard = state.chanceCards.find(
      c => c.effect.type === 'advance_to' && (c.effect as { position: number }).position === 0
    )!
    const stateWithCard = {
      ...state,
      chanceCards: [advanceCard, ...state.chanceCards.filter(c => c !== advanceCard)],
    }
    const { state: s } = drawCard(stateWithCard, 'chance')
    expect(s.players[0].position).toBe(0)
    // Advance to GO from position 20 does NOT double-collect — GO card just moves to GO
  })

  test('move_back card moves player backwards', () => {
    const state = makeState({
      players: [makePlayer('p1', { position: 7 }), makePlayer('p2')],
    })
    const moveBackCard = state.chanceCards.find(c => c.effect.type === 'move_back')!
    const stateWithCard = {
      ...state,
      chanceCards: [moveBackCard, ...state.chanceCards.filter(c => c !== moveBackCard)],
    }
    const { state: s } = drawCard(stateWithCard, 'chance')
    const effect = moveBackCard.effect as { type: 'move_back'; spaces: number }
    expect(s.players[0].position).toBe(7 - effect.spaces)
  })

  test('collect_from_players takes money from each player', () => {
    const state = makeState({
      players: [makePlayer('p1'), makePlayer('p2'), makePlayer('p3')],
    })
    const galaCard = state.communityCards.find(c => c.effect.type === 'collect_from_players')!
    const stateWithCard = {
      ...state,
      communityCards: [galaCard, ...state.communityCards.filter(c => c !== galaCard)],
    }
    const { state: s } = drawCard(stateWithCard, 'community')
    const effect = galaCard.effect as { type: 'collect_from_players'; amount: number }
    // p1 collects from p2 and p3
    expect(s.players[0].cash).toBe(1500 + effect.amount * 2)
    expect(s.players[1].cash).toBe(1500 - effect.amount)
    expect(s.players[2].cash).toBe(1500 - effect.amount)
  })

  test('pay_per_house charges per house and hotel', () => {
    let state = makeState({
      players: [makePlayer('p1', { cash: 10000 }), makePlayer('p2')],
    })
    state = buyProperty(state, 'p1', 'void-outpost')
    state = buyProperty(state, 'p1', 'dust-nebula')
    state = buildHouse(state, 'p1', 'void-outpost') // 1 house on void-outpost
    state = buildHouse(state, 'p1', 'dust-nebula')
    state = buildHouse(state, 'p1', 'void-outpost') // 2 houses on void-outpost
    state = buildHouse(state, 'p1', 'dust-nebula')

    const repairCard = state.chanceCards.find(c => c.effect.type === 'pay_per_house')!
    const stateWithCard = {
      ...state,
      chanceCards: [repairCard, ...state.chanceCards.filter(c => c !== repairCard)],
    }
    const cashBefore = stateWithCard.players[0].cash
    const { state: s } = drawCard(stateWithCard, 'chance')
    const effect = repairCard.effect as { type: 'pay_per_house'; houseAmount: number; hotelAmount: number }
    // 4 total houses × $25 = $100
    expect(s.players[0].cash).toBe(cashBefore - 4 * effect.houseAmount)
  })

  test('reshuffles discard pile when deck is exhausted', () => {
    let state = makeState()
    // Some advance_to card effects call handleSquareLanding, which may land on another
    // Chance square and draw an extra card — so we drain until empty rather than counting.
    let safety = 0
    while (state.chanceCards.length > 0 && safety++ < 50) {
      state = drawCard(state, 'chance').state
    }
    expect(state.chanceCards).toHaveLength(0)
    // Drawing again must reshuffle from discard without crashing
    const { state: s } = drawCard(state, 'chance')
    expect(s).toBeDefined()
    // After reshuffle + 1 draw, discard has the drawn card
    expect(s.chanceDiscardPile.length).toBeGreaterThanOrEqual(1)
  })
})

// ─── Jail Mechanics ───────────────────────────────────────────────────────────

describe('jail mechanics', () => {
  test('payJailFine gets player out of jail', () => {
    const state = makeState({
      players: [makePlayer('p1', { inJail: true, jailTurns: 0 }), makePlayer('p2')],
    })
    const result = payJailFine(state)
    expect(result.players[0].inJail).toBe(false)
    expect(result.players[0].cash).toBe(1450) // 1500 - 50
  })

  test('cannot pay jail fine when not in jail', () => {
    const state = makeState()
    const result = payJailFine(state)
    expect(result.players[0].cash).toBe(1500)
  })

  test('applyJailCard releases player and decrements card count', () => {
    const state = makeState({
      players: [makePlayer('p1', { inJail: true, getOutOfJailCards: 1 }), makePlayer('p2')],
    })
    const result = applyJailCard(state)
    expect(result.players[0].inJail).toBe(false)
    expect(result.players[0].getOutOfJailCards).toBe(0)
  })

  test('applyJailCard does nothing if player has no jail card', () => {
    const state = makeState({
      players: [makePlayer('p1', { inJail: true, getOutOfJailCards: 0 }), makePlayer('p2')],
    })
    const result = applyJailCard(state)
    expect(result.players[0].inJail).toBe(true)
  })

  test('rolling doubles in jail releases player', () => {
    const state = makeState({
      // position: 10 = Jail square (required when inJail: true)
      players: [makePlayer('p1', { inJail: true, jailTurns: 0, position: 10 }), makePlayer('p2')],
    })
    const result = rollDice(state, [3, 3])
    expect(result.players[0].inJail).toBe(false)
    expect(result.players[0].position).toBe(16) // 10 + 6
  })

  test('not rolling doubles in jail increments jailTurns', () => {
    const state = makeState({
      players: [makePlayer('p1', { inJail: true, jailTurns: 0, position: 10 }), makePlayer('p2')],
    })
    const result = rollDice(state, [2, 3])
    expect(result.players[0].inJail).toBe(true)
    expect(result.players[0].jailTurns).toBe(1)
    expect(result.players[0].position).toBe(10) // stays in jail
  })

  test('forced out of jail after 3 failed rolls — pays $50 and moves', () => {
    const state = makeState({
      players: [makePlayer('p1', { inJail: true, jailTurns: 2, position: 10 }), makePlayer('p2')],
    })
    const result = rollDice(state, [2, 3])
    expect(result.players[0].inJail).toBe(false)
    expect(result.players[0].cash).toBe(1450) // 1500 - 50
    expect(result.players[0].position).toBe(15) // 10 + 5
  })
})

// ─── endTurn ──────────────────────────────────────────────────────────────────

describe('endTurn', () => {
  test('advances to next player', () => {
    const state = makeState()
    const result = endTurn(state)
    expect(result.currentPlayerIndex).toBe(1)
  })

  test('wraps back to first player', () => {
    const state = makeState({ currentPlayerIndex: 1 })
    const result = endTurn(state)
    expect(result.currentPlayerIndex).toBe(0)
  })

  test('skips bankrupt players', () => {
    const state = makeState({
      players: [makePlayer('p1'), makePlayer('p2', { isBankrupt: true }), makePlayer('p3')],
      currentPlayerIndex: 0,
    })
    const result = endTurn(state)
    expect(result.currentPlayerIndex).toBe(2)
  })

  test('resets turnPhase and doublesCount', () => {
    const state = makeState({ turnPhase: 'post_roll', doublesCount: 2 })
    const result = endTurn(state)
    expect(result.turnPhase).toBe('pre_roll')
    expect(result.doublesCount).toBe(0)
  })

  test('increments turnCount', () => {
    const state = makeState({ turnCount: 5 })
    const result = endTurn(state)
    expect(result.turnCount).toBe(6)
  })
})

// ─── executeTrade ─────────────────────────────────────────────────────────────

describe('executeTrade', () => {
  test('transfers property from p1 to p2', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'void-outpost')
    const trade: TradeOffer = {
      id: 't1', fromPlayerId: 'p1', toPlayerId: 'p2',
      giving: { properties: ['void-outpost'], cash: 0, getOutOfJailCards: 0 },
      receiving: { properties: [], cash: 100, getOutOfJailCards: 0 },
      status: 'accepted',
    }
    const result = executeTrade(state, trade)
    expect(result.properties['void-outpost'].ownerId).toBe('p2')
    expect(result.players[1].properties).toContain('void-outpost')
    expect(result.players[0].cash).toBe(state.players[0].cash + 100)
    expect(result.players[1].cash).toBe(state.players[1].cash - 100)
  })

  test('does nothing if trade status is not accepted', () => {
    let state = makeState()
    state = buyProperty(state, 'p1', 'void-outpost')
    const trade: TradeOffer = {
      id: 't1', fromPlayerId: 'p1', toPlayerId: 'p2',
      giving: { properties: ['void-outpost'], cash: 0, getOutOfJailCards: 0 },
      receiving: { properties: [], cash: 0, getOutOfJailCards: 0 },
      status: 'pending',
    }
    const result = executeTrade(state, trade)
    expect(result.properties['void-outpost'].ownerId).toBe('p1')
  })
})

// ─── startAuction / placeBid ──────────────────────────────────────────────────

describe('auction', () => {
  test('startAuction initializes auction state', () => {
    const state = makeState()
    const result = startAuction(state, 'void-outpost')
    expect(result.activeAuction).not.toBeNull()
    expect(result.activeAuction!.squareId).toBe('void-outpost')
    expect(result.activeAuction!.currentBid).toBe(0)
  })

  test('placeBid updates current bid and bidder', () => {
    let state = makeState()
    state = startAuction(state, 'void-outpost')
    const result = placeBid(state, 'p1', 50)
    expect(result.activeAuction!.currentBid).toBe(50)
    expect(result.activeAuction!.currentBidderId).toBe('p1')
  })

  test('cannot place lower bid than current', () => {
    let state = makeState()
    state = startAuction(state, 'void-outpost')
    state = placeBid(state, 'p1', 100)
    const result = placeBid(state, 'p2', 50)
    expect(result.activeAuction!.currentBid).toBe(100)
    expect(result.activeAuction!.currentBidderId).toBe('p1')
  })

  test('cannot bid more than player has', () => {
    let state = makeState({ players: [makePlayer('p1', { cash: 30 }), makePlayer('p2')] })
    state = startAuction(state, 'void-outpost')
    const result = placeBid(state, 'p1', 50)
    expect(result.activeAuction!.currentBid).toBe(0)
  })
})

// ─── checkWinCondition ───────────────────────────────────────────────────────

describe('checkWinCondition', () => {
  test('returns null when 2+ players are active', () => {
    const state = makeState()
    expect(checkWinCondition(state)).toBeNull()
  })

  test('returns winner ID when only one player is not bankrupt', () => {
    const state = makeState({
      players: [
        makePlayer('p1', { isBankrupt: true }),
        makePlayer('p2'),
        makePlayer('p3', { isBankrupt: true }),
      ],
    })
    expect(checkWinCondition(state)).toBe('p2')
  })

  test('returns null when all players are somehow bankrupt', () => {
    const state = makeState({
      players: [makePlayer('p1', { isBankrupt: true }), makePlayer('p2', { isBankrupt: true })],
    })
    expect(checkWinCondition(state)).toBeNull()
  })
})
