import { createInitialState, createPlayer, declareBankruptcy } from './engine'
import { applyAction } from './actions'
import { rankPlayers } from './ranking'
import type { GameState } from './types'

const mk = (n: number): GameState =>
  createInitialState('r', Array.from({ length: n }, (_, i) => createPlayer(`p${i + 1}`, `P${i + 1}`, 'ship', 1500)))

describe('rankPlayers', () => {
  it('puts the winner first, survivors by net worth, then the fallen latest-first', () => {
    let s = mk(4)
    s = declareBankruptcy(s, 'p2') // falls first
    s = declareBankruptcy(s, 'p3') // falls second
    s = { ...s, players: s.players.map(p => (p.id === 'p4' ? { ...p, cash: 3000 } : p)) }
    const order = rankPlayers(s).map(r => r.player.id)
    // p1 (1500) and p4 (3000) survive; p3 fell after p2 so ranks above it
    expect(order).toEqual(['p4', 'p1', 'p3', 'p2'])
  })

  it('ranks the declared winner first even if someone else is richer', () => {
    let s = mk(2)
    s = { ...s, winner: 'p1', players: s.players.map(p => (p.id === 'p2' ? { ...p, cash: 9000 } : p)) }
    expect(rankPlayers(s)[0].player.id).toBe('p1')
  })

  it('assigns 1-based ranks and keeps the seat index for colouring', () => {
    const r = rankPlayers(declareBankruptcy(mk(3), 'p1'))
    expect(r.map(x => x.rank)).toEqual([1, 2, 3])
    expect(r[r.length - 1]).toMatchObject({ index: 0 })
  })
})

describe('structured card log entries', () => {
  it('records deck and text on a drawn card so the UI never parses messages', () => {
    const s = mk(2)
    // Square 4 + roll 1+2 lands on Chance (square 7)
    const landed = applyAction({ ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, position: 4 } : p)) }, 'p1', { type: 'ROLL_DICE' }, { dice: [1, 2] })
    expect(landed.ok).toBe(true)
    if (landed.ok) {
      const entry = [...landed.state.log].reverse().find(e => e.card)
      expect(entry?.card).toEqual({ deck: 'chance', text: expect.any(String) })
      expect(entry?.message).toContain(entry!.card!.text)
    }
  })
})
