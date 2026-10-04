import type { GameState } from './types'
import { createInitialState, createPlayer, startAuction, getPendingPurchase, checkInvariants } from './engine'
import { applyAction } from './actions'
import { chooseAutopilotMove } from './autopilot'

const all = () => true
const none = () => false

function game(): GameState {
  return createInitialState('t', [
    createPlayer('a', 'A', 'ship'),
    createPlayer('b', 'B', 'planet', 1500, { isBot: true, botDifficulty: 'easy' }),
  ])
}

describe('chooseAutopilotMove', () => {
  it('does nothing for seats it does not control', () => {
    expect(chooseAutopilotMove(game(), none)).toBeNull()
  })

  it('rolls, buys when it keeps a cash buffer, otherwise declines, then ends the turn', () => {
    const s = game()
    expect(chooseAutopilotMove(s, all)?.action).toEqual({ type: 'ROLL_DICE' })

    const onProp: GameState = { ...s, turnPhase: 'awaiting_buy', players: s.players.map((p, i) => (i === 0 ? { ...p, position: 1 } : p)) }
    const id = getPendingPurchase(onProp)!
    expect(chooseAutopilotMove(onProp, all)?.action).toEqual({ type: 'BUY_PROPERTY', squareId: id })

    const poor: GameState = { ...onProp, players: onProp.players.map((p, i) => (i === 0 ? { ...p, cash: 100 } : p)) }
    expect(chooseAutopilotMove(poor, all)?.action).toEqual({ type: 'DECLINE_PROPERTY' })

    expect(chooseAutopilotMove({ ...s, turnPhase: 'post_roll' }, all)?.action).toEqual({ type: 'END_TURN' })
  })

  it('rejects trades aimed at its seat even when it is not the current player', () => {
    const s = game()
    const traded: GameState = {
      ...s,
      activeTrade: {
        id: 'x', fromPlayerId: 'a', toPlayerId: 'b', status: 'pending',
        giving: { properties: [], cash: 10, getOutOfJailCards: 0 },
        receiving: { properties: [], cash: 0, getOutOfJailCards: 0 },
      },
    }
    const move = chooseAutopilotMove(traded, id => id === 'b')
    expect(move).toEqual({ playerId: 'b', action: { type: 'RESPOND_TO_TRADE', tradeId: 'x', response: 'reject' } })
  })

  it('bids in auctions for its controlled seats only, up to face value, and otherwise passes', () => {
    const s = startAuction({ ...game(), turnPhase: 'post_roll' }, 'void-outpost')
    const first = chooseAutopilotMove(s, id => id === 'b')
    expect(first?.playerId).toBe('b')
    expect(first?.action.type).toBe('PLACE_BID')

    const bidUp = { ...s, activeAuction: { ...s.activeAuction!, currentBid: 9999, currentBidderId: 'a' } }
    expect(chooseAutopilotMove(bidUp, id => id === 'b')?.action).toEqual({ type: 'PASS_AUCTION' })
    // The high bidder never outbids or passes themselves
    expect(chooseAutopilotMove(bidUp, id => id === 'a')).toBeNull()
  })

  it('plays bots against each other to the end without breaking invariants', () => {
    let s = createInitialState('sim', ['a', 'b', 'c'].map(id => createPlayer(id, id, 'ship', 1500, { isBot: true, botDifficulty: 'easy' })))
    for (let i = 0; i < 4000 && s.phase === 'playing'; i++) {
      const move = chooseAutopilotMove(s, all)
      expect(move).not.toBeNull()
      const r = applyAction(s, move!.playerId, move!.action)
      expect(r.ok).toBe(true)
      if (r.ok) s = r.state
    }
    expect(checkInvariants(s)).toEqual([])
  })
})
