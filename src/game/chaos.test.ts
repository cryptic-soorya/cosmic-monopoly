import { runChaos } from './chaos'
import { createInitialState, createPlayer } from './engine'

// Small seeded PRNG so any failure is reproducible
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('chaos runner', () => {
  it.each(Array.from({ length: 25 }, (_, i) => i + 1))('seed %i: every offered legal action applies cleanly', seed => {
    const players = ['A', 'B', 'C', 'D'].slice(0, 2 + (seed % 3)).map((n, i) => createPlayer(`p${i}`, n, 'ship'))
    const run = runChaos(createInitialState('t', players), 1500, mulberry32(seed))
    expect(run.rejected).toEqual([])
    expect(run.applied).toBeGreaterThan(0)
    for (const p of run.state.players) expect(Number.isFinite(p.cash)).toBe(true)
  })
})
