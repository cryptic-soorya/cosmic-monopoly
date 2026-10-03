import { createInitialState, createPlayer, buyProperty, closeAuction } from './engine'
import { applyAction, getLegalActions } from './actions'
import type { GameState, GameAction, Player, TradeOffer } from './types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makePlayer(id: string, overrides: Partial<Player> = {}): Player {
  return createPlayer(id, `Player ${id}`, 'ship', 1500, overrides)
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  const players = overrides.players ?? [makePlayer('p1'), makePlayer('p2')]
  return { ...createInitialState('test-room', players), ...overrides }
}

// Apply an action that must succeed
function must(state: GameState, playerId: string, action: GameAction, dice?: [number, number]): GameState {
  const r = applyAction(state, playerId, action, { dice })
  if (!r.ok) throw new Error(`expected ok, got error: ${r.error}`)
  return r.state
}

function errorOf(state: GameState, playerId: string, action: GameAction, dice?: [number, number]): string {
  const r = applyAction(state, playerId, action, { dice })
  if (r.ok) throw new Error('expected failure but action succeeded')
  return r.error
}

const offer = (over: Partial<Omit<TradeOffer, 'id' | 'status'>> = {}): Omit<TradeOffer, 'id' | 'status'> => ({
  fromPlayerId: 'p1',
  toPlayerId: 'p2',
  giving: { properties: [], cash: 0, getOutOfJailCards: 0 },
  receiving: { properties: [], cash: 0, getOutOfJailCards: 0 },
  ...over,
})

// ─── B1: landing resolves exactly once ───────────────────────────────────────

describe('B1: rolling resolves the landing exactly once', () => {
  test('landing on $200 tax charges $200 once', () => {
    const s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [1, 3]) // square 4: Stellar Tax
    expect(s.players[0].cash).toBe(1300)
  })

  test('rent is charged once', () => {
    let s = makeState()
    s = buyProperty(s, 'p2', 'dust-nebula') // base rent $4
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    expect(s.players[0].cash).toBe(1496)
    expect(s.players[1].cash).toBe(1500 - 60 + 4)
  })
})

// ─── B2: buying ──────────────────────────────────────────────────────────────

describe('B2: purchase rules', () => {
  test('cannot buy a property from anywhere', () => {
    expect(errorOf(makeState(), 'p1', { type: 'BUY_PROPERTY', squareId: 'event-horizon' })).toMatch(/Not allowed/)
  })

  test('cannot buy a different property than the one you stand on', () => {
    const s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [1, 2]) // dust-nebula, awaiting_buy
    expect(s.turnPhase).toBe('awaiting_buy')
    expect(errorOf(s, 'p1', { type: 'BUY_PROPERTY', squareId: 'event-horizon' })).toMatch(/not standing/)
  })

  test('buying the pending square works and ends the turn flow', () => {
    let s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [1, 2])
    s = must(s, 'p1', { type: 'BUY_PROPERTY', squareId: 'dust-nebula' })
    expect(s.properties['dust-nebula'].ownerId).toBe('p1')
    expect(s.players[0].cash).toBe(1440)
    expect(s.turnPhase).toBe('post_roll')
  })

  test('cannot buy when you cannot afford it', () => {
    const state = makeState({ players: [makePlayer('p1', { cash: 10 }), makePlayer('p2')] })
    const s = must(state, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    expect(errorOf(s, 'p1', { type: 'BUY_PROPERTY', squareId: 'dust-nebula' })).toMatch(/afford/)
  })

  test('landing on an owned property does not offer a purchase', () => {
    let s = makeState()
    s = buyProperty(s, 'p2', 'dust-nebula')
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    expect(s.turnPhase).toBe('post_roll')
  })
})

// ─── B3: trade authorization ─────────────────────────────────────────────────

describe('B3: trades are validated', () => {
  const withEH = () => buyProperty(makeState(), 'p2', 'event-horizon')

  test('proposer cannot accept their own trade', () => {
    let s = must(withEH(), 'p1', {
      type: 'PROPOSE_TRADE',
      offer: offer({ receiving: { properties: ['event-horizon'], cash: 0, getOutOfJailCards: 0 } }),
    })
    const tradeId = s.activeTrade!.id
    expect(errorOf(s, 'p1', { type: 'RESPOND_TO_TRADE', tradeId, response: 'accept' })).toMatch(/recipient/)
    expect(s.properties['event-horizon'].ownerId).toBe('p2')
    s = must(s, 'p2', { type: 'RESPOND_TO_TRADE', tradeId, response: 'accept' })
    expect(s.properties['event-horizon'].ownerId).toBe('p1')
    expect(s.activeTrade).toBeNull()
  })

  test('cannot propose a trade on behalf of someone else', () => {
    const s = withEH()
    expect(errorOf(s, 'p1', {
      type: 'PROPOSE_TRADE',
      offer: offer({ fromPlayerId: 'p2', toPlayerId: 'p1', giving: { properties: ['event-horizon'], cash: 0, getOutOfJailCards: 0 } }),
    })).toMatch(/from yourself/)
  })

  test('cannot offer a property you do not own', () => {
    expect(errorOf(makeState(), 'p1', {
      type: 'PROPOSE_TRADE',
      offer: offer({ giving: { properties: ['event-horizon'], cash: 0, getOutOfJailCards: 0 } }),
    })).toMatch(/does not own/)
  })

  test('cannot ask for a property the other player does not own', () => {
    expect(errorOf(makeState(), 'p1', {
      type: 'PROPOSE_TRADE',
      offer: offer({ receiving: { properties: ['event-horizon'], cash: 0, getOutOfJailCards: 0 } }),
    })).toMatch(/does not own/)
  })

  test.each([
    ['negative cash', { properties: [], cash: -100, getOutOfJailCards: 0 }],
    ['fractional cash', { properties: [], cash: 1.5, getOutOfJailCards: 0 }],
    ['more cash than owned', { properties: [], cash: 99999, getOutOfJailCards: 0 }],
    ['jail cards not held', { properties: [], cash: 0, getOutOfJailCards: 1 }],
  ])('rejects %s', (_label, giving) => {
    expect(applyAction(makeState(), 'p1', { type: 'PROPOSE_TRADE', offer: offer({ giving }) }).ok).toBe(false)
  })

  test('rejects an empty trade', () => {
    expect(errorOf(makeState(), 'p1', { type: 'PROPOSE_TRADE', offer: offer() })).toMatch(/empty/)
  })

  test('cannot trade a street whose color group has buildings', () => {
    let s = makeState()
    s = buyProperty(s, 'p1', 'void-outpost')
    s = buyProperty(s, 'p1', 'dust-nebula')
    s = { ...s, properties: { ...s.properties, 'dust-nebula': { ...s.properties['dust-nebula'], houses: 1 } } }
    expect(errorOf(s, 'p1', {
      type: 'PROPOSE_TRADE',
      offer: offer({ giving: { properties: ['void-outpost'], cash: 0, getOutOfJailCards: 0 } }),
    })).toMatch(/buildings/)
  })

  test('rejecting clears the trade; proposer can cancel', () => {
    let s = must(makeState(), 'p1', { type: 'PROPOSE_TRADE', offer: offer({ giving: { properties: [], cash: 100, getOutOfJailCards: 0 } }) })
    const tradeId = s.activeTrade!.id
    expect(must(s, 'p2', { type: 'RESPOND_TO_TRADE', tradeId, response: 'reject' }).activeTrade).toBeNull()
    expect(errorOf(s, 'p2', { type: 'CANCEL_TRADE' })).toMatch(/cancel/)
    s = must(s, 'p1', { type: 'CANCEL_TRADE' })
    expect(s.activeTrade).toBeNull()
  })

  test('accept is revalidated against current state', () => {
    let s = must(makeState(), 'p1', { type: 'PROPOSE_TRADE', offer: offer({ giving: { properties: [], cash: 1000, getOutOfJailCards: 0 } }) })
    const tradeId = s.activeTrade!.id
    s = { ...s, players: s.players.map(p => (p.id === 'p1' ? { ...p, cash: 10 } : p)) }
    expect(errorOf(s, 'p2', { type: 'RESPOND_TO_TRADE', tradeId, response: 'accept' })).toMatch(/afford/)
  })

  test('only one pending trade at a time', () => {
    const s = must(makeState(), 'p1', { type: 'PROPOSE_TRADE', offer: offer({ giving: { properties: [], cash: 10, getOutOfJailCards: 0 } }) })
    expect(errorOf(s, 'p2', {
      type: 'PROPOSE_TRADE',
      offer: offer({ fromPlayerId: 'p2', toPlayerId: 'p1', giving: { properties: [], cash: 10, getOutOfJailCards: 0 } }),
    })).toMatch(/already pending/)
  })
})

// ─── B4: turn phases ─────────────────────────────────────────────────────────

describe('B4: turn-phase validation', () => {
  test('cannot end turn before rolling', () => {
    expect(errorOf(makeState(), 'p1', { type: 'END_TURN' })).toMatch(/Not allowed/)
  })

  test('cannot roll twice (non-doubles)', () => {
    const s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [4, 6]) // jail square, nothing to buy
    expect(s.turnPhase).toBe('post_roll')
    expect(errorOf(s, 'p1', { type: 'ROLL_DICE' })).toMatch(/Not allowed/)
  })

  test('END_TURN passes the turn and resets the phase', () => {
    let s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [4, 6])
    s = must(s, 'p1', { type: 'END_TURN' })
    expect(s.currentPlayerIndex).toBe(1)
    expect(s.turnPhase).toBe('pre_roll')
  })

  test('other players cannot act on your turn', () => {
    expect(errorOf(makeState(), 'p2', { type: 'ROLL_DICE' })).toMatch(/Not your turn/)
  })

  test('no actions in the lobby or after game over', () => {
    expect(errorOf(makeState({ phase: 'lobby' }), 'p1', { type: 'ROLL_DICE' })).toMatch(/not in progress/)
    expect(errorOf(makeState({ phase: 'game_over', turnPhase: 'game_over' }), 'p1', { type: 'ROLL_DICE' })).toMatch(/not in progress/)
  })

  test('unknown or bankrupt players cannot act', () => {
    expect(errorOf(makeState(), 'ghost', { type: 'ROLL_DICE' })).toMatch(/Unknown/)
  })

  test('building and mortgaging are blocked outside your turn', () => {
    const s = buyProperty(makeState(), 'p2', 'void-outpost')
    expect(errorOf(s, 'p2', { type: 'MORTGAGE_PROPERTY', squareId: 'void-outpost' })).toMatch(/Not your turn/)
  })
})

// ─── Doubles ─────────────────────────────────────────────────────────────────

describe('doubles', () => {
  test('doubles with nothing to buy lets you roll again and blocks END_TURN', () => {
    let s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [5, 5]) // square 10: just visiting
    expect(s.turnPhase).toBe('pre_roll')
    expect(errorOf(s, 'p1', { type: 'END_TURN' })).toMatch(/Not allowed/)
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [4, 6]) // 10 -> 20 free parking
    expect(s.turnPhase).toBe('post_roll')
  })

  test('doubles then buying returns to pre_roll', () => {
    let s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [3, 3]) // square 6, unowned
    expect(s.turnPhase).toBe('awaiting_buy')
    s = must(s, 'p1', { type: 'BUY_PROPERTY', squareId: 'pulsar-ridge' })
    expect(s.turnPhase).toBe('pre_roll')
  })

  test('three doubles sends to jail and ends the turn flow', () => {
    let s = makeState()
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [5, 5]) // 10
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 1]) // 12 utility (unowned)
    s = must(s, 'p1', { type: 'DECLINE_PROPERTY' })
    // auction is on; both players pass so it closes unsold
    s = must(s, 'p1', { type: 'PASS_AUCTION' })
    s = must(s, 'p2', { type: 'PASS_AUCTION' })
    expect(s.turnPhase).toBe('pre_roll')
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [2, 2])
    expect(s.players[0].inJail).toBe(true)
    expect(s.turnPhase).toBe('post_roll')
  })
})

// ─── B7: decline → auction ───────────────────────────────────────────────────

describe('B7: auctions', () => {
  const atAuction = () => {
    const s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [1, 2]) // dust-nebula
    return must(s, 'p1', { type: 'DECLINE_PROPERTY' })
  }

  test('declining starts an auction', () => {
    const s = atAuction()
    expect(s.turnPhase).toBe('auction')
    expect(s.activeAuction!.squareId).toBe('dust-nebula')
    expect(s.activeAuction!.participants).toEqual(['p1', 'p2'])
  })

  test('declining with auctions disabled just continues the turn', () => {
    const state = makeState({ settings: { ...makeState().settings, auctionEnabled: false } })
    let s = must(state, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    s = must(s, 'p1', { type: 'DECLINE_PROPERTY' })
    expect(s.activeAuction).toBeNull()
    expect(s.turnPhase).toBe('post_roll')
    expect(s.properties['dust-nebula'].ownerId).toBeNull()
  })

  test('any participant (not just the roller) can bid; roller cannot roll/end turn mid-auction', () => {
    let s = atAuction()
    s = must(s, 'p2', { type: 'PLACE_BID', amount: 30 })
    expect(s.activeAuction!.currentBidderId).toBe('p2')
    expect(errorOf(s, 'p1', { type: 'END_TURN' })).toMatch(/Not allowed/)
  })

  test('bids must exceed the current bid, be integers, and be affordable', () => {
    let s = atAuction()
    s = must(s, 'p2', { type: 'PLACE_BID', amount: 30 })
    expect(applyAction(s, 'p1', { type: 'PLACE_BID', amount: 30 }).ok).toBe(false)
    expect(applyAction(s, 'p1', { type: 'PLACE_BID', amount: 40.5 }).ok).toBe(false)
    expect(applyAction(s, 'p1', { type: 'PLACE_BID', amount: 99999 }).ok).toBe(false)
  })

  test('auction ends when everyone else passes; winner pays and the turn continues', () => {
    let s = atAuction()
    s = must(s, 'p2', { type: 'PLACE_BID', amount: 40 })
    s = must(s, 'p1', { type: 'PASS_AUCTION' })
    expect(s.activeAuction).toBeNull()
    expect(s.properties['dust-nebula'].ownerId).toBe('p2')
    expect(s.players[1].cash).toBe(1460)
    expect(s.players[1].properties).toContain('dust-nebula')
    expect(s.turnPhase).toBe('post_roll')
  })

  test('high bidder cannot pass', () => {
    let s = atAuction()
    s = must(s, 'p2', { type: 'PLACE_BID', amount: 40 })
    expect(applyAction(s, 'p2', { type: 'PASS_AUCTION' }).ok).toBe(false)
  })

  test('everyone passing leaves the property unsold', () => {
    let s = atAuction()
    s = must(s, 'p1', { type: 'PASS_AUCTION' })
    s = must(s, 'p2', { type: 'PASS_AUCTION' })
    expect(s.properties['dust-nebula'].ownerId).toBeNull()
    expect(s.turnPhase).toBe('post_roll')
  })

  test('server timeout (closeAuction) awards the current high bidder', () => {
    let s = atAuction()
    s = must(s, 'p1', { type: 'PLACE_BID', amount: 1 })
    s = closeAuction(s)
    expect(s.properties['dust-nebula'].ownerId).toBe('p1')
    expect(s.activeAuction).toBeNull()
  })

  test('no trading during an auction', () => {
    const s = atAuction()
    expect(errorOf(s, 'p1', { type: 'PROPOSE_TRADE', offer: offer({ giving: { properties: [], cash: 10, getOutOfJailCards: 0 } }) })).toMatch(/auction/)
  })

  test('doubles + declined + unsold still gives the extra roll', () => {
    let s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [3, 3])
    s = must(s, 'p1', { type: 'DECLINE_PROPERTY' })
    s = must(s, 'p1', { type: 'PASS_AUCTION' })
    s = must(s, 'p2', { type: 'PASS_AUCTION' })
    expect(s.turnPhase).toBe('pre_roll')
  })
})

// ─── Jail ────────────────────────────────────────────────────────────────────

describe('jail via applyAction', () => {
  const jailed = () => makeState({ players: [makePlayer('p1', { position: 10, inJail: true }), makePlayer('p2')] })

  test('pay the fine, then roll normally', () => {
    let s = must(jailed(), 'p1', { type: 'PAY_JAIL_FINE' })
    expect(s.players[0].inJail).toBe(false)
    expect(s.players[0].cash).toBe(1450)
    expect(s.turnPhase).toBe('pre_roll')
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [4, 6]) // 10 -> 20
    expect(s.players[0].position).toBe(20)
  })

  test('use a jail card', () => {
    const state = makeState({ players: [makePlayer('p1', { position: 10, inJail: true, getOutOfJailCards: 1 }), makePlayer('p2')] })
    const s = must(state, 'p1', { type: 'USE_JAIL_CARD' })
    expect(s.players[0].inJail).toBe(false)
    expect(s.players[0].getOutOfJailCards).toBe(0)
  })

  test('failed jail roll ends the turn; jail doubles do not grant an extra roll', () => {
    let s = must(jailed(), 'p1', { type: 'ROLL_DICE' }, [1, 2])
    expect(s.players[0].inJail).toBe(true)
    expect(s.turnPhase).toBe('post_roll')

    s = must(jailed(), 'p1', { type: 'ROLL_DICE' }, [4, 4]) // 10 -> 18 Ion Current (unowned)
    expect(s.players[0].inJail).toBe(false)
    expect(s.turnPhase).toBe('awaiting_buy')
    s = must(s, 'p1', { type: 'BUY_PROPERTY', squareId: 'ion-current' })
    expect(s.turnPhase).toBe('post_roll')
  })

  test('cannot pay the fine when not in jail', () => {
    expect(errorOf(makeState(), 'p1', { type: 'PAY_JAIL_FINE' })).toMatch(/not in jail/)
  })
})

// ─── Bankruptcy ──────────────────────────────────────────────────────────────

describe('bankruptcy via applyAction', () => {
  test('going bankrupt on rent auto-advances to the next active player', () => {
    let state = makeState({
      players: [makePlayer('p1', { cash: 1 }), makePlayer('p2'), makePlayer('p3')],
    })
    state = buyProperty(state, 'p2', 'dust-nebula')
    state = must(state, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    expect(state.turnPhase).toBe('debt') // can't pay → debt, not instant bankruptcy
    const s = must(state, 'p1', { type: 'DECLARE_BANKRUPTCY' })
    expect(s.players[0].isBankrupt).toBe(true)
    expect(s.currentPlayerIndex).toBe(1)
    expect(s.turnPhase).toBe('pre_roll')
  })

  test('last opponent bankrupt ends the game', () => {
    let state = buyProperty(makeState({ players: [makePlayer('p1', { cash: 1 }), makePlayer('p2')] }), 'p2', 'dust-nebula')
    state = must(state, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    state = must(state, 'p1', { type: 'DECLARE_BANKRUPTCY' })
    expect(state.phase).toBe('game_over')
    expect(state.turnPhase).toBe('game_over')
    expect(state.winner).toBe('p2')
  })

  test('DECLARE_BANKRUPTCY hands the turn on', () => {
    const state = makeState({ players: [makePlayer('p1'), makePlayer('p2'), makePlayer('p3')] })
    const s = must(state, 'p1', { type: 'DECLARE_BANKRUPTCY' })
    expect(s.players[0].isBankrupt).toBe(true)
    expect(s.currentPlayerIndex).toBe(1)
  })
})

// ─── getLegalActions ─────────────────────────────────────────────────────────

describe('getLegalActions', () => {
  const types = (actions: GameAction[]) => actions.map(a => a.type)

  test('pre_roll: current player may roll, not end turn', () => {
    const t = types(getLegalActions(makeState(), 'p1'))
    expect(t).toContain('ROLL_DICE')
    expect(t).not.toContain('END_TURN')
    expect(t).not.toContain('BUY_PROPERTY')
  })

  test('pre_roll: other players have no turn actions', () => {
    expect(getLegalActions(makeState(), 'p2')).toEqual([])
  })

  test('awaiting_buy offers buy and decline for the pending square', () => {
    const s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [1, 2])
    const legal = getLegalActions(s, 'p1')
    expect(legal).toContainEqual({ type: 'BUY_PROPERTY', squareId: 'dust-nebula' })
    expect(types(legal)).toContain('DECLINE_PROPERTY')
    expect(types(legal)).not.toContain('ROLL_DICE')
  })

  test('post_roll offers END_TURN', () => {
    const s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [4, 6])
    expect(types(getLegalActions(s, 'p1'))).toContain('END_TURN')
  })

  test('auction: everyone may bid or pass, nobody may roll', () => {
    let s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [1, 2])
    s = must(s, 'p1', { type: 'DECLINE_PROPERTY' })
    for (const id of ['p1', 'p2']) {
      const t = types(getLegalActions(s, id))
      expect(t).toContain('PLACE_BID')
      expect(t).toContain('PASS_AUCTION')
      expect(t).not.toContain('ROLL_DICE')
    }
  })

  test('mortgage is offered for owned property', () => {
    const s = buyProperty(makeState(), 'p1', 'void-outpost')
    expect(getLegalActions(s, 'p1')).toContainEqual({ type: 'MORTGAGE_PROPERTY', squareId: 'void-outpost' })
  })

  test('recipient sees accept/reject, proposer sees cancel', () => {
    const s = must(makeState(), 'p1', { type: 'PROPOSE_TRADE', offer: offer({ giving: { properties: [], cash: 10, getOutOfJailCards: 0 } }) })
    expect(types(getLegalActions(s, 'p2'))).toEqual(expect.arrayContaining(['RESPOND_TO_TRADE']))
    expect(types(getLegalActions(s, 'p1'))).toContain('CANCEL_TRADE')
    expect(types(getLegalActions(s, 'p1'))).not.toContain('RESPOND_TO_TRADE')
  })

  test('every legal action actually applies', () => {
    let s = must(makeState(), 'p1', { type: 'ROLL_DICE' }, [1, 2])
    s = buyProperty(s, 'p1', 'void-outpost')
    for (const id of ['p1', 'p2']) {
      for (const a of getLegalActions(s, id)) {
        expect(applyAction(s, id, a, { dice: [1, 2] }).ok).toBe(true)
      }
    }
  })
})
