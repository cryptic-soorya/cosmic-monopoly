import {
  createInitialState, createPlayer, buyProperty, buildHouse, buildHotel, sellHouse, sellHotel,
  mortgageProperty, declareBankruptcy, drawCard, applyJailCard, checkInvariants, checkTimeLimit,
  netWorth, HOUSE_SUPPLY, HOTEL_SUPPLY,
} from './engine'
import { applyAction, getLegalActions } from './actions'
import { COLOR_GROUPS } from './board-data'
import { CHANCE_CARDS } from './cards'
import type { GameAction, GameState, Player } from './types'

// Phase 1.6 regression tests: debt, selling, supply limits, mortgage-keeping on bankruptcy,
// jail-card recycling, settings wiring, game time limit.

function makePlayer(id: string, overrides: Partial<Player> = {}): Player {
  return createPlayer(id, `Player ${id}`, 'ship', 1500, overrides)
}
function makeState(overrides: Partial<GameState> = {}): GameState {
  const players = overrides.players ?? [makePlayer('p1'), makePlayer('p2')]
  return { ...createInitialState('test-room', players), ...overrides }
}
function must(state: GameState, playerId: string, action: GameAction, dice?: [number, number]): GameState {
  const r = applyAction(state, playerId, action, { dice })
  if (!r.ok) throw new Error(`expected ok, got error: ${r.error}`)
  return r.state
}
function errorOf(state: GameState, playerId: string, action: GameAction): string {
  const r = applyAction(state, playerId, action)
  if (r.ok) throw new Error('expected failure but action succeeded')
  return r.error
}
function ownGroup(state: GameState, playerId: string, group: keyof typeof COLOR_GROUPS): GameState {
  let s = state
  for (const id of COLOR_GROUPS[group]) s = buyProperty(s, playerId, id)
  return s
}
function withCash(state: GameState, playerId: string, cash: number): GameState {
  return { ...state, players: state.players.map(p => (p.id === playerId ? { ...p, cash } : p)) }
}
function moveTo(state: GameState, playerId: string, position: number): GameState {
  return { ...state, players: state.players.map(p => (p.id === playerId ? { ...p, position } : p)) }
}
const groupIds = (g: keyof typeof COLOR_GROUPS) => COLOR_GROUPS[g]

// p1 sits on Dust Nebula (square 3) owned by p2, with almost no cash: landing → rent debt
function rentDebtState(cash = 1): GameState {
  let s = makeState({ players: [makePlayer('p1', { cash }), makePlayer('p2'), makePlayer('p3')] })
  s = buyProperty(s, 'p2', 'dust-nebula')
  return must(s, 'p1', { type: 'ROLL_DICE' }, [1, 2])
}

// ─── Debt phase ───────────────────────────────────────────────────────────────

describe('debt phase', () => {
  test('unaffordable rent enters the debt phase and moves no money', () => {
    const s = rentDebtState(1)
    expect(s.turnPhase).toBe('debt')
    expect(s.players[0].cash).toBe(1)
    expect(s.debts).toHaveLength(1)
    expect(checkInvariants(s)).toEqual([])
  })

  test('while in debt: no roll, no end turn, no building', () => {
    const s = rentDebtState(1)
    expect(applyAction(s, 'p1', { type: 'ROLL_DICE' }).ok).toBe(false)
    expect(applyAction(s, 'p1', { type: 'END_TURN' }).ok).toBe(false)
    expect(applyAction(s, 'p1', { type: 'BUILD_HOUSE', squareId: 'dust-nebula' }).ok).toBe(false)
  })

  test('mortgaging enough assets settles the debt automatically and resumes the turn', () => {
    let s = makeState({ players: [makePlayer('p1'), makePlayer('p2')] })
    s = buyProperty(s, 'p2', 'dust-nebula') // rent 4
    s = buyProperty(s, 'p1', 'vega-warp-gate') // mortgage value 100
    s = withCash(s, 'p1', 1)
    const p2Cash = s.players[1].cash
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    expect(s.turnPhase).toBe('debt')
    s = must(s, 'p1', { type: 'MORTGAGE_PROPERTY', squareId: 'vega-warp-gate' })
    expect(s.debts).toHaveLength(0)
    expect(s.turnPhase).toBe('post_roll')
    expect(s.players[0].cash).toBe(1 + 100 - 4)
    expect(s.players[1].cash).toBe(p2Cash + 4)
    expect(checkInvariants(s)).toEqual([])
  })

  test('selling houses raises cash toward the debt, settling it once enough', () => {
    const [b0, b1] = groupIds('brown')
    let s = ownGroup(makeState({ players: [makePlayer('p1', { cash: 5000 }), makePlayer('p2')] }), 'p1', 'brown')
    s = buildHouse(s, 'p1', b0)
    s = buildHouse(s, 'p1', b1)
    s = withCash(moveTo(s, 'p1', 36), 'p1', 0)
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 1]) // square 38: $75 luxury tax
    expect(s.turnPhase).toBe('debt')
    expect(s.debts[0]).toMatchObject({ amount: 75, creditorId: null })
    s = must(s, 'p1', { type: 'SELL_HOUSE', squareId: b0 }) // +25
    s = must(s, 'p1', { type: 'SELL_HOUSE', squareId: b1 }) // +25 → 50, still short
    expect(s.turnPhase).toBe('debt')
    expect(s.players[0].cash).toBe(50)
    s = must(s, 'p1', { type: 'MORTGAGE_PROPERTY', squareId: b0 }) // +30 → pays $75, 5 left
    expect(s.debts).toHaveLength(0)
    expect(s.turnPhase).toBe('pre_roll') // [1,1] was doubles: roll again once the debt is cleared
    expect(s.players[0].cash).toBe(5)
    expect(checkInvariants(s)).toEqual([])
  })

  test('bankruptcy while in debt to a player gives that player the assets', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 1 }), makePlayer('p2'), makePlayer('p3')] })
    s = buyProperty(s, 'p2', 'dust-nebula')
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    s = must(s, 'p1', { type: 'DECLARE_BANKRUPTCY' })
    expect(s.players[1].cash).toBe(1441) // 1500 - 60 for Dust Nebula + p1's last $1
    expect(s.debts).toHaveLength(0)
    expect(s.currentPlayerIndex).toBe(1)
  })

  test('tax the player cannot pay becomes a bank debt; cash never goes negative', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 10 }), makePlayer('p2')] })
    s = { ...s, players: s.players.map(p => (p.id === 'p1' ? { ...p, position: 36 } : p)) }
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 1]) // 38 luxury tax $75
    expect(s.turnPhase).toBe('debt')
    expect(s.players[0].cash).toBe(10)
    expect(s.debts[0].creditorId).toBeNull()
  })

  test('pay-each-player card the payer cannot afford is a split debt, paid out evenly once covered', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 20 }), makePlayer('p2'), makePlayer('p3')] })
    s = buyProperty(withCash(s, 'p1', 500), 'p1', 'vega-warp-gate')
    s = withCash(s, 'p1', 20)
    const card = {
      id: 'x', deck: 'chance' as const, text: 'pay', effect: { type: 'pay_to_players' as const, amount: 50 },
    }
    s = { ...s, chanceCards: [card, ...s.chanceCards] }
    s = drawCard(s, 'chance').state
    expect(s.debts[0]).toMatchObject({ amount: 100, creditorId: null, splitAmong: ['p2', 'p3'] })
    expect(s.turnPhase).toBe('debt')
    s = must(s, 'p1', { type: 'MORTGAGE_PROPERTY', squareId: 'vega-warp-gate' }) // 20 + 100 = 120 ≥ 100
    expect(s.debts).toHaveLength(0)
    expect(s.players.map(p => p.cash)).toEqual([20, 1550, 1550])
  })

  test('collect-from-players: a poor payer pays what they have, never negative', () => {
    let s = makeState({ players: [makePlayer('p1'), makePlayer('p2', { cash: 4 })] })
    const card = {
      id: 'y', deck: 'community' as const, text: 'collect', effect: { type: 'collect_from_players' as const, amount: 10 },
    }
    s = { ...s, communityCards: [card, ...s.communityCards] }
    const { state } = drawCard(s, 'community')
    expect(state.players[1].cash).toBe(0)
    expect(state.players[0].cash).toBe(1504)
  })
})

// ─── Selling & building rules ─────────────────────────────────────────────────

describe('sell houses / hotels', () => {
  const brown = groupIds('brown')
  function builtBrown(houses: [number, number]): GameState {
    let s = ownGroup(makeState({ players: [makePlayer('p1', { cash: 5000 }), makePlayer('p2')] }), 'p1', 'brown')
    for (let i = 0; i < Math.max(...houses); i++) {
      if (i < houses[0]) s = buildHouse(s, 'p1', brown[0])
      if (i < houses[1]) s = buildHouse(s, 'p1', brown[1])
    }
    return s
  }

  test('selling a house refunds half the cost', () => {
    const s = builtBrown([1, 1])
    const cash = s.players[0].cash
    const sold = sellHouse(s, 'p1', brown[0])
    expect(sold.properties[brown[0]].houses).toBe(0)
    expect(sold.players[0].cash).toBe(cash + 25)
  })

  test('must sell evenly: cannot sell from the less-built property', () => {
    const s = builtBrown([2, 1])
    expect(sellHouse(s, 'p1', brown[1])).toBe(s)
    expect(sellHouse(s, 'p1', brown[0])).not.toBe(s)
  })

  test('cannot sell what you do not own or have not built', () => {
    const s = builtBrown([0, 0])
    expect(sellHouse(s, 'p1', brown[0])).toBe(s)
    expect(sellHouse(s, 'p2', brown[0])).toBe(s)
    expect(errorOf(makeState(), 'p1', { type: 'SELL_HOUSE', squareId: brown[0] })).toBeTruthy()
  })

  test('selling a hotel leaves 4 houses', () => {
    let s = builtBrown([4, 4])
    s = buildHotel(s, 'p1', brown[0])
    expect(s.properties[brown[0]].hasHotel).toBe(true)
    const sold = sellHotel(s, 'p1', brown[0])
    expect(sold.properties[brown[0]]).toMatchObject({ houses: 4, hasHotel: false })
  })

  test('hotel needs every property in the group at 4+ (even building)', () => {
    const s = builtBrown([4, 3])
    expect(buildHotel(s, 'p1', brown[0])).toBe(s)
  })

  test('a hotel does not block siblings from building (hotel counts as level 5)', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 9000 }), makePlayer('p2')] })
    s = ownGroup(s, 'p1', 'light_blue') // 3 properties
    const [a, b, c] = groupIds('light_blue')
    for (let i = 0; i < 4; i++) for (const id of [a, b, c]) s = buildHouse(s, 'p1', id)
    s = buildHotel(s, 'p1', a)
    s = sellHouse(s, 'p1', a) === s ? s : s // no-op; hotel is not a house
    expect(checkInvariants(s)).toEqual([])
    // c sold down to 3 then rebuilt — must be allowed even though a has `houses: 0`
    s = sellHouse(s, 'p1', c)
    s = sellHouse(s, 'p1', b)
    s = buildHouse(s, 'p1', b)
    expect(s.properties[b].houses).toBe(4)
  })

  test('cannot build while any property in the group is mortgaged', () => {
    let s = ownGroup(makeState({ players: [makePlayer('p1', { cash: 5000 }), makePlayer('p2')] }), 'p1', 'brown')
    s = mortgageProperty(s, 'p1', brown[1])
    expect(buildHouse(s, 'p1', brown[0])).toBe(s)
  })

  test('cannot mortgage a property while its colour group has buildings', () => {
    const s = builtBrown([1, 0])
    expect(mortgageProperty(s, 'p1', brown[1])).toBe(s)
    const cleared = sellHouse(s, 'p1', brown[0])
    expect(mortgageProperty(cleared, 'p1', brown[1])).not.toBe(cleared)
  })
})

describe('house / hotel supply', () => {
  test('bank runs out of houses at 32', () => {
    // Fill the supply artificially across several groups, then try to build one more
    let s = makeState({ players: [makePlayer('p1', { cash: 50000 }), makePlayer('p2')] })
    s = ownGroup(s, 'p1', 'brown')
    const props = { ...s.properties }
    let remaining = HOUSE_SUPPLY
    for (const id of Object.keys(props)) {
      if (COLOR_GROUPS.brown.includes(id)) continue
      const h = Math.min(4, remaining)
      props[id] = { ...props[id], houses: h }
      remaining -= h
      if (remaining === 0) break
    }
    s = { ...s, properties: props }
    expect(buildHouse(s, 'p1', COLOR_GROUPS.brown[0])).toBe(s)
    expect(applyAction(s, 'p1', { type: 'BUILD_HOUSE', squareId: COLOR_GROUPS.brown[0] }).ok).toBe(false)
  })

  test('bank runs out of hotels at 12', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 50000 }), makePlayer('p2')] })
    s = ownGroup(s, 'p1', 'brown')
    for (const id of COLOR_GROUPS.brown) {
      s = { ...s, properties: { ...s.properties, [id]: { ...s.properties[id], houses: 4 } } }
    }
    const props = { ...s.properties }
    let n = 0
    for (const id of Object.keys(props)) {
      if (COLOR_GROUPS.brown.includes(id) || n >= HOTEL_SUPPLY) continue
      props[id] = { ...props[id], hasHotel: true }
      n++
    }
    s = { ...s, properties: props }
    expect(buildHotel(s, 'p1', COLOR_GROUPS.brown[0])).toBe(s)
  })

  test('selling a hotel needs 4 spare houses in the bank', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 50000 }), makePlayer('p2')] })
    s = ownGroup(s, 'p1', 'brown')
    const [a, b] = COLOR_GROUPS.brown
    s = { ...s, properties: { ...s.properties, [a]: { ...s.properties[a], hasHotel: true, houses: 0 }, [b]: { ...s.properties[b], houses: 4 } } }
    // Use up the whole supply elsewhere
    const props = { ...s.properties }
    let remaining = HOUSE_SUPPLY - 4
    for (const id of Object.keys(props)) {
      if (id === a || id === b) continue
      const h = Math.min(4, remaining)
      props[id] = { ...props[id], houses: h }
      remaining -= h
      if (remaining === 0) break
    }
    s = { ...s, properties: props }
    expect(sellHotel(s, 'p1', a)).toBe(s)
  })
})

// ─── Bankruptcy transfer ──────────────────────────────────────────────────────

describe('bankruptcy keeps mortgages', () => {
  test('creditor inherits a mortgaged property and pays 10% interest', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 100 }), makePlayer('p2')] })
    s = buyProperty(s, 'p1', 'dust-nebula') // mortgage value 30
    s = mortgageProperty(s, 'p1', 'dust-nebula')
    const p2Before = s.players[1].cash
    const after = declareBankruptcy(s, 'p1', 'p2')
    expect(after.properties['dust-nebula'].ownerId).toBe('p2')
    expect(after.properties['dust-nebula'].isMortgaged).toBe(true)
    // inherits p1's cash (100 - 60 + 30) then pays ceil(30*0.1)=3 interest
    expect(after.players[1].cash).toBe(p2Before + s.players[0].cash - 3)
    expect(checkInvariants(after)).toEqual([])
  })

  test('assets going back to the bank are unmortgaged and stripped of buildings', () => {
    let s = ownGroup(makeState({ players: [makePlayer('p1', { cash: 5000 }), makePlayer('p2')] }), 'p1', 'brown')
    s = buildHouse(s, 'p1', COLOR_GROUPS.brown[0])
    const after = declareBankruptcy(s, 'p1')
    for (const id of COLOR_GROUPS.brown) {
      expect(after.properties[id]).toMatchObject({ ownerId: null, houses: 0, isMortgaged: false })
    }
  })

  test('creditor cannot be charged more interest than they have', () => {
    let s = makeState({ players: [makePlayer('p1', { cash: 0 }), makePlayer('p2', { cash: 0 })] })
    s = { ...s, players: s.players.map(p => ({ ...p, cash: 500 })) }
    s = buyProperty(s, 'p1', 'dust-nebula')
    s = mortgageProperty(s, 'p1', 'dust-nebula')
    s = { ...s, players: s.players.map(p => (p.id === 'p2' ? { ...p, cash: 0 } : { ...p, cash: 0 })) }
    const after = declareBankruptcy(s, 'p1', 'p2')
    expect(after.players[1].cash).toBe(0)
  })
})

// ─── Jail card recycling ──────────────────────────────────────────────────────

describe('Get Out of Jail Free recycling', () => {
  const jailCard = CHANCE_CARDS.find(c => c.effect.type === 'get_out_of_jail_free')!

  function holdingChanceJailCard(): GameState {
    let s = makeState()
    s = { ...s, chanceCards: s.chanceCards.filter(c => c.id !== jailCard.id) }
    return {
      ...s,
      players: s.players.map(p => (p.id === 'p1' ? { ...p, inJail: true, getOutOfJailCards: 1, position: 10 } : p)),
    }
  }

  test('using the card returns it to its discard pile (decks stay at 16)', () => {
    const s = holdingChanceJailCard()
    expect(checkInvariants(s)).toEqual([])
    const used = applyJailCard(s)
    expect(used.players[0].getOutOfJailCards).toBe(0)
    expect(used.chanceDiscardPile.map(c => c.id)).toContain(jailCard.id)
    expect(checkInvariants(used)).toEqual([])
  })

  test('card is not lost when its holder goes bankrupt to the bank', () => {
    const after = declareBankruptcy(holdingChanceJailCard(), 'p1')
    expect(after.chanceDiscardPile.map(c => c.id)).toContain(jailCard.id)
    expect(checkInvariants(after)).toEqual([])
  })

  test('card moves with the bankrupt player to a creditor', () => {
    const after = declareBankruptcy(holdingChanceJailCard(), 'p1', 'p2')
    expect(after.players[1].getOutOfJailCards).toBe(1)
    expect(checkInvariants(after)).toEqual([])
  })

  test('card is reshuffled back into play once the deck runs dry', () => {
    let s = holdingChanceJailCard()
    s = applyJailCard(s)
    const all = [...s.chanceCards, ...s.chanceDiscardPile]
    expect(all.filter(c => c.id === jailCard.id)).toHaveLength(1)
    expect(all).toHaveLength(CHANCE_CARDS.length)
  })
})

// ─── Settings ─────────────────────────────────────────────────────────────────

describe('settings wiring', () => {
  const two = () => [makePlayer('p1'), makePlayer('p2')]

  test('default start leaves player cash alone', () => {
    expect(createInitialState('r', two()).players.map(p => p.cash)).toEqual([1500, 1500])
  })
  test('explicit startingCash seeds every player', () => {
    const s = createInitialState('r', two(), { startingCash: 3000 })
    expect(s.players.map(p => p.cash)).toEqual([3000, 3000])
    expect(s.settings.startingCash).toBe(3000)
  })
  test('speed mode starts at $2000', () => {
    const s = createInitialState('r', two(), { speedMode: true })
    expect(s.players.map(p => p.cash)).toEqual([2000, 2000])
    expect(s.settings.startingCash).toBe(2000)
  })
  test('explicit startingCash beats speed mode', () => {
    expect(createInitialState('r', two(), { speedMode: true, startingCash: 1000 }).players[0].cash).toBe(1000)
  })
  test('auctionEnabled=false: declining just moves on', () => {
    const s = createInitialState('r', two(), { auctionEnabled: false })
    const rolled = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    const declined = must(rolled, 'p1', { type: 'DECLINE_PROPERTY' })
    expect(declined.turnPhase).toBe('post_roll')
    expect(declined.activeAuction).toBeNull()
  })
})

describe('game time limit', () => {
  const limited = (): GameState => {
    const s = createInitialState('r', [makePlayer('p1'), makePlayer('p2')], { maxTurnMinutes: 30 })
    return { ...s, startedAt: 1_000_000 }
  }

  test('does nothing before the limit, and when no limit is set', () => {
    expect(checkTimeLimit(limited(), 1_000_000 + 29 * 60_000).phase).toBe('playing')
    const unlimited = { ...limited(), settings: { ...limited().settings, maxTurnMinutes: null } }
    expect(checkTimeLimit(unlimited, 1_000_000 + 9999 * 60_000).phase).toBe('playing')
  })

  test('after the limit the player with the highest net worth wins', () => {
    let s = limited()
    s = buyProperty(s, 'p2', 'dust-nebula')
    s = { ...s, players: s.players.map(p => (p.id === 'p1' ? { ...p, cash: 1600 } : p)) }
    expect(netWorth(s, 'p1')).toBe(1600)
    expect(netWorth(s, 'p2')).toBe(1500 - 60 + 60)
    const over = checkTimeLimit(s, 1_000_000 + 30 * 60_000)
    expect(over.phase).toBe('game_over')
    expect(over.winner).toBe('p1')
    expect(over.turnPhase).toBe('game_over')
  })

  test('applyAction ends the game once the clock has expired', () => {
    const r = applyAction(limited(), 'p1', { type: 'ROLL_DICE' }, { dice: [4, 6], now: 1_000_000 + 31 * 60_000 })
    expect(r.ok && r.state.phase).toBe('game_over')
  })

  test('net worth counts mortgaged assets at mortgage value and buildings at cost', () => {
    let s = ownGroup(makeState({ players: [makePlayer('p1'), makePlayer('p2')] }), 'p1', 'brown')
    s = withCash(s, 'p1', 0)
    expect(netWorth(s, 'p1')).toBe(120) // 60 + 60
    const mortgaged = mortgageProperty(s, 'p1', COLOR_GROUPS.brown[0])
    expect(netWorth(mortgaged, 'p1')).toBe(30 + 60 + 30) // mortgage value + other street + cash raised
    const built = buildHouse(withCash(s, 'p1', 50), 'p1', COLOR_GROUPS.brown[0])
    expect(netWorth(built, 'p1')).toBe(120 + 50) // house valued at its $50 cost
  })
})

// ─── Legal actions ────────────────────────────────────────────────────────────

describe('getLegalActions in debt', () => {
  test('debtor may mortgage, sell and give up — never roll or end the turn', () => {
    let s = makeState({ players: [makePlayer('p1'), makePlayer('p2')] })
    s = buyProperty(s, 'p2', 'dust-nebula')
    s = withCash(buyProperty(s, 'p1', 'vega-warp-gate'), 'p1', 1)
    s = must(s, 'p1', { type: 'ROLL_DICE' }, [1, 2])
    const types = getLegalActions(s, 'p1').map(a => a.type)
    expect(types).toContain('MORTGAGE_PROPERTY')
    expect(types).toContain('DECLARE_BANKRUPTCY')
    expect(types).not.toContain('ROLL_DICE')
    expect(types).not.toContain('END_TURN')
    expect(getLegalActions(s, 'p2')).toEqual([])
  })
})
