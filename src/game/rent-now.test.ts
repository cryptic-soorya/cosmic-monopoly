import { createInitialState, createPlayer, buyProperty, getRentNow } from './engine'
import { COLOR_GROUPS } from './board-data'

const players = () => [createPlayer('p1', 'A', 'ship', 1500), createPlayer('p2', 'B', 'planet', 1500)]

describe('getRentNow', () => {
  it('is null for unowned and utility squares', () => {
    const s = createInitialState('r', players())
    const [first] = COLOR_GROUPS.brown
    expect(getRentNow(s, first)).toBeNull()
  })
  it('doubles base rent once the owner holds the full colour group', () => {
    let s = createInitialState('r', players())
    const [a, b] = COLOR_GROUPS.brown
    s = buyProperty(s, 'p1', a)
    const base = s.properties[a].rents[0]
    expect(getRentNow(s, a)).toBe(base)
    s = buyProperty(s, 'p1', b)
    expect(getRentNow(s, a)).toBe(base * 2)
  })
  it('is null for a mortgaged property', () => {
    let s = createInitialState('r', players())
    const [a] = COLOR_GROUPS.brown
    s = buyProperty(s, 'p1', a)
    s = { ...s, properties: { ...s.properties, [a]: { ...s.properties[a], isMortgaged: true } } }
    expect(getRentNow(s, a)).toBeNull()
  })
})
