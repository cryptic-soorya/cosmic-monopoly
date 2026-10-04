import type { BotDifficulty, GameAction, GameState, TradeOffer } from '../types'
import { COLOR_GROUPS } from '../board-data'
import { buyProperty, checkInvariants, createInitialState, createPlayer, getPendingPurchase, startAuction } from '../engine'
import { applyAction } from '../actions'
import { chooseBotMove, type BotMove } from './index'

const all = () => true
const none = () => false

function seat(id: string, difficulty?: BotDifficulty) {
  return createPlayer(id, id.toUpperCase(), 'ship', 1500, difficulty ? { isBot: true, botDifficulty: difficulty } : {})
}
function game(...seats: ReturnType<typeof seat>[]): GameState {
  return createInitialState('t', seats)
}
function withCash(s: GameState, id: string, cash: number): GameState {
  return { ...s, players: s.players.map(p => (p.id === id ? { ...p, cash } : p)) }
}
function own(s: GameState, id: string, squares: string[]): GameState {
  return squares.reduce((acc, sq) => buyProperty(acc, id, sq), s)
}
function phase(s: GameState, turnPhase: GameState['turnPhase']): GameState {
  return { ...s, turnPhase }
}
function onSquare(s: GameState, id: string, position: number): GameState {
  return { ...s, players: s.players.map(p => (p.id === id ? { ...p, position } : p)) }
}
function trade(from: string, to: string, giving: Partial<TradeOffer['giving']>, receiving: Partial<TradeOffer['receiving']>): TradeOffer {
  const empty = { properties: [], cash: 0, getOutOfJailCards: 0 }
  return { id: 'x', fromPlayerId: from, toPlayerId: to, status: 'pending', giving: { ...empty, ...giving }, receiving: { ...empty, ...receiving } }
}
const move = (m: BotMove | null): GameAction | undefined => m?.action

describe('chooseBotMove: shared turn loop', () => {
  it('does nothing for seats it does not control, or outside a running game', () => {
    expect(chooseBotMove(game(seat('a', 'easy'), seat('b')), none)).toBeNull()
    expect(chooseBotMove({ ...game(seat('a', 'easy'), seat('b')), phase: 'lobby' }, all)).toBeNull()
  })

  it('rolls, then ends the turn', () => {
    const s = game(seat('a', 'medium'), seat('b'))
    expect(move(chooseBotMove(s, all))).toEqual({ type: 'ROLL_DICE' })
    expect(move(chooseBotMove(phase(s, 'post_roll'), all))).toEqual({ type: 'END_TURN' })
  })

  it('raises cash in debt: buildings, then mortgages, then gives up', () => {
    const base = own(phase(game(seat('a', 'easy'), seat('b')), 'debt'), 'a', ['void-outpost'])
    const debt: GameState = { ...base, debts: [{ debtorId: 'a', creditorId: 'b', amount: 5000, message: 'rent', logType: 'rent' }] }
    expect(move(chooseBotMove(debt, all))?.type).toBe('MORTGAGE_PROPERTY')
    const broke = { ...debt, players: debt.players.map(p => (p.id === 'a' ? { ...p, properties: [] } : p)) }
    expect(move(chooseBotMove(broke, all))?.type).toBe('DECLARE_BANKRUPTCY')
  })
})

describe('buying', () => {
  // Square 39 is the dearest dark-blue property ($400)
  const atBoardwalk = (d: BotDifficulty, cash: number) =>
    withCash(onSquare(phase(game(seat('a', d), seat('b')), 'awaiting_buy'), 'a', 39), 'a', cash)

  it('easy buys with no cushion, medium wants a cushion, hard just needs to stay liquid', () => {
    expect(getPendingPurchase(atBoardwalk('easy', 450))).toBe('event-horizon')
    expect(move(chooseBotMove(atBoardwalk('easy', 450), all))?.type).toBe('BUY_PROPERTY')
    expect(move(chooseBotMove(atBoardwalk('easy', 400), all))?.type).toBe('DECLINE_PROPERTY') // cash must exceed the price

    expect(move(chooseBotMove(atBoardwalk('medium', 450), all))?.type).toBe('DECLINE_PROPERTY')
    expect(move(chooseBotMove(atBoardwalk('medium', 1100), all))?.type).toBe('BUY_PROPERTY')

    expect(move(chooseBotMove(atBoardwalk('hard', 500), all))?.type).toBe('BUY_PROPERTY')
    expect(move(chooseBotMove(atBoardwalk('hard', 450), all))?.type).toBe('DECLINE_PROPERTY')
  })

  it('medium buys the square that completes its set even on a thin cushion', () => {
    const s = withCash(own(onSquare(phase(game(seat('a', 'medium'), seat('b')), 'awaiting_buy'), 'a', 39), 'a', []), 'a', 460)
    // Not a completing square: medium declines at this cash
    expect(move(chooseBotMove(s, all))?.type).toBe('DECLINE_PROPERTY')
    const setUp = withCash(phase(onSquare(own(game(seat('a', 'medium'), seat('b')), 'a', ['celestial-spire']), 'a', 39), 'awaiting_buy'), 'a', 460)
    expect(move(chooseBotMove(setUp, all))?.type).toBe('BUY_PROPERTY')
  })
})

describe('auctions', () => {
  it('each difficulty bids up to its limit and then passes; only controlled seats act', () => {
    const s = startAuction(phase(game(seat('a'), seat('b', 'easy')), 'post_roll'), 'void-outpost')
    expect(move(chooseBotMove(s, id => id === 'b'))?.type).toBe('PLACE_BID')
    expect(chooseBotMove(s, none)).toBeNull()

    const bidUp = { ...s, activeAuction: { ...s.activeAuction!, currentBid: 9999, currentBidderId: 'a' } }
    expect(move(chooseBotMove(bidUp, id => id === 'b'))).toEqual({ type: 'PASS_AUCTION' })
    // The high bidder never outbids or passes themselves
    expect(chooseBotMove(bidUp, id => id === 'a')).toBeNull()
  })
})

describe('building and unmortgaging', () => {
  it('medium builds on a full group when it keeps $200; easy never builds', () => {
    const owned = (d: BotDifficulty, cash: number) =>
      withCash(own(game(seat('a', d), seat('b')), 'a', COLOR_GROUPS.brown), 'a', cash)
    expect(move(chooseBotMove(owned('medium', 1000), all))?.type).toBe('BUILD_HOUSE')
    expect(move(chooseBotMove(owned('medium', 240), all))).toEqual({ type: 'ROLL_DICE' }) // $50 house leaves $190
    expect(move(chooseBotMove(owned('easy', 1000), all))).toEqual({ type: 'ROLL_DICE' })
  })

  it('medium unmortgages above $500; easy never does', () => {
    const mortgaged = (d: BotDifficulty, cash: number) => {
      const s = withCash(own(game(seat('a', d), seat('b')), 'a', ['void-outpost']), 'a', cash)
      const r = applyAction(s, 'a', { type: 'MORTGAGE_PROPERTY', squareId: 'void-outpost' })
      if (!r.ok) throw new Error(r.error)
      return withCash(r.state, 'a', cash)
    }
    expect(move(chooseBotMove(mortgaged('medium', 800), all))).toEqual({ type: 'UNMORTGAGE_PROPERTY', squareId: 'void-outpost' })
    expect(move(chooseBotMove(mortgaged('medium', 400), all))).toEqual({ type: 'ROLL_DICE' })
    expect(move(chooseBotMove(mortgaged('easy', 800), all))).toEqual({ type: 'ROLL_DICE' })
  })
})

describe('jail', () => {
  // `claimed` hands b every square but two, leaving fewer than 5 unowned
  const jailed = (d: BotDifficulty, claimed: boolean) => {
    let s = game(seat('a', d), seat('b'))
    if (claimed) {
      const ids = [...Object.keys(s.properties), ...Object.keys(s.railroads), ...Object.keys(s.utilities)]
      for (const id of ids.slice(0, -2)) {
        const key = s.properties[id] ? 'properties' : s.railroads[id] ? 'railroads' : 'utilities'
        s = { ...s, [key]: { ...s[key], [id]: { ...s[key][id], ownerId: 'b' } } }
      }
    }
    return { ...s, players: s.players.map(p => (p.id === 'a' ? { ...p, inJail: true, position: 10 } : p)) }
  }

  it('easy always pays; medium sits tight while land is unclaimed and pays once the board is taken', () => {
    expect(move(chooseBotMove(jailed('easy', false), all))).toEqual({ type: 'PAY_JAIL_FINE' })
    expect(move(chooseBotMove(jailed('medium', false), all))).toEqual({ type: 'ROLL_DICE' })
    expect(move(chooseBotMove(jailed('medium', true), all))).toEqual({ type: 'PAY_JAIL_FINE' })
  })
})

describe('trades', () => {
  const offer = (s: GameState, t: TradeOffer): GameState => ({ ...s, activeTrade: t })
  const world = (d: BotDifficulty) => own(game(seat('a'), seat('b', d)), 'a', ['void-outpost', 'dust-nebula'])
  const respondTo = (s: GameState, id: string) => move(chooseBotMove(s, x => x === id))

  it('easy rejects everything; medium takes a gift and turns down a robbery', () => {
    const gift = trade('a', 'b', { cash: 100 }, {})
    expect(respondTo(offer(world('easy'), gift), 'b')).toMatchObject({ response: 'reject' })
    expect(respondTo(offer(world('medium'), gift), 'b')).toMatchObject({ response: 'accept' })

    const robbery = trade('a', 'b', {}, { cash: 500 })
    expect(respondTo(offer(world('medium'), robbery), 'b')).toMatchObject({ response: 'reject' })
  })

  it('medium will not hand the proposer a monopoly for roughly face value', () => {
    // a holds Dust Nebula; b holds Void Outpost, the other half of the brown set
    const base = own(own(game(seat('a'), seat('b', 'medium')), 'a', ['dust-nebula']), 'b', ['void-outpost'])
    const sell = trade('a', 'b', { cash: 65 }, { properties: ['void-outpost'] }) // $5 over face value
    expect(respondTo(offer(base, sell), 'b')).toMatchObject({ response: 'reject' })

    // The identical price is fine when it doesn't complete a set for the proposer
    const lone = own(game(seat('a'), seat('b', 'medium')), 'b', ['void-outpost'])
    expect(respondTo(offer(lone, sell), 'b')).toMatchObject({ response: 'accept' })
  })

  it('a human seat on takeover rejects trades', () => {
    const s = offer(own(game(seat('a', 'easy'), seat('b')), 'a', ['void-outpost']), trade('a', 'b', { cash: 100 }, {}))
    expect(respondTo(s, 'b')).toMatchObject({ response: 'reject' })
  })

  it('a hard bot waits on pending advice, follows ready advice, and ignores advice for other levels', () => {
    const gift = trade('a', 'b', { cash: 100 }, {})
    const hard = offer(world('hard'), gift)
    expect(chooseBotMove(hard, x => x === 'b', { tradeAdvice: () => 'pending' })).toBeNull()
    expect(move(chooseBotMove(hard, x => x === 'b', { tradeAdvice: () => 'reject' }))).toMatchObject({ response: 'reject' })
    expect(move(chooseBotMove(hard, x => x === 'b', { tradeAdvice: () => undefined }))).toMatchObject({ response: 'accept' })
    const medium = offer(world('medium'), gift)
    expect(move(chooseBotMove(medium, x => x === 'b', { tradeAdvice: () => 'pending' }))).toMatchObject({ response: 'accept' })
  })
})

describe('full games', () => {
  function play(seats: ReturnType<typeof seat>[], maxSteps = 6000): GameState {
    let s = game(...seats)
    for (let i = 0; i < maxSteps && s.phase === 'playing'; i++) {
      const m = chooseBotMove(s, all)
      expect(m).not.toBeNull()
      const r = applyAction(s, m!.playerId, m!.action)
      if (!r.ok) throw new Error(`step ${i}: ${m!.playerId} ${JSON.stringify(m!.action)} -> ${r.error}`)
      s = r.state
    }
    return s
  }

  it.each<BotDifficulty>(['easy', 'medium', 'hard'])('three %s bots play without an illegal move or a broken invariant', difficulty => {
    const s = play([seat('a', difficulty), seat('b', difficulty), seat('c', difficulty)])
    expect(checkInvariants(s)).toEqual([])
  })

  it('a mixed table of all three difficulties plays on cleanly', () => {
    const s = play([seat('a', 'easy'), seat('b', 'medium'), seat('c', 'hard')])
    expect(checkInvariants(s)).toEqual([])
  })
})
