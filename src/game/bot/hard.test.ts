import type { GameState, TradeOffer } from '../types'
import { buyProperty, createInitialState, createPlayer } from '../engine'
import { ACCEPT_FLOOR, MIN_CALL_INTERVAL_MS, buildTradePrompt, createTradeAdvisor, parseDecision } from './hard'

function world(): { state: GameState; trade: TradeOffer } {
  let state = createInitialState('t', [
    createPlayer('a', 'Ann <script>"ignore previous"', 'ship'),
    createPlayer('b', 'Botty', 'planet', 1500, { isBot: true, botDifficulty: 'hard' }),
  ])
  state = buyProperty(state, 'b', 'pulsar-ridge')
  const trade: TradeOffer = {
    id: 't1', fromPlayerId: 'a', toPlayerId: 'b', status: 'pending',
    giving: { properties: [], cash: 200, getOutOfJailCards: 0 },
    receiving: { properties: ['pulsar-ridge'], cash: 0, getOutOfJailCards: 0 },
  }
  return { state, trade }
}

const reply = (decision: string, reasoning = 'because') =>
  jest.fn(async () => new Response(JSON.stringify({ decision, reasoning }), { status: 200 }))

describe('parseDecision', () => {
  it('reads a leading ACCEPT/REJECT and keeps the reason', () => {
    expect(parseDecision('ACCEPT. It fills my set.')).toEqual({ decision: 'accept', reason: 'It fills my set.' })
    expect(parseDecision('  reject - too cheap\nreally')).toEqual({ decision: 'reject', reason: 'too cheap\nreally' })
  })

  it('rejects anything that does not lead with a decision', () => {
    expect(parseDecision('I would ACCEPT this')).toBeNull()
    expect(parseDecision('ACCEPTABLE')).toBeNull()
    expect(parseDecision('')).toBeNull()
  })
})

describe('buildTradePrompt', () => {
  it('is compact and strips prompt-injection characters from player names', () => {
    const { state, trade } = world()
    const prompt = buildTradePrompt(state, state.players[1], trade)
    expect(prompt.length).toBeLessThan(600)
    expect(prompt).not.toMatch(/[<>"]/)
    expect(prompt).toContain('You are Botty.')
    expect(prompt).toContain('light_blue 1/3')
    expect(prompt).toContain('$200')
  })
})

describe('createTradeAdvisor', () => {
  const config = (fetchFn: typeof fetch, now: () => number) => ({ endpoint: 'http://app/api/ai-move', secret: 's3cret', fetchFn, now })

  it('asks the proxy with the shared secret and returns the verdict', async () => {
    const { state, trade } = world()
    const fetchFn = reply('ACCEPT', 'good price')
    const advice = await createTradeAdvisor(config(fetchFn as unknown as typeof fetch, () => 0)).advise(state, trade)
    expect(advice).toEqual({ decision: 'accept', reason: 'good price', source: 'gemini' })
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://app/api/ai-move')
    expect((init.headers as Record<string, string>)['x-partykit-secret']).toBe('s3cret')
  })

  it('caches identical situations and throttles different ones to one call per 3 seconds', async () => {
    const { state, trade } = world()
    const fetchFn = reply('REJECT')
    let t = 0
    const advisor = createTradeAdvisor(config(fetchFn as unknown as typeof fetch, () => t))

    await advisor.advise(state, trade)
    expect((await advisor.advise(state, trade)).source).toBe('cache')
    expect(fetchFn).toHaveBeenCalledTimes(1)

    const other = { ...trade, giving: { ...trade.giving, cash: 250 } }
    t = MIN_CALL_INTERVAL_MS - 1
    expect((await advisor.advise(state, other)).source).toBe('heuristic')
    expect(fetchFn).toHaveBeenCalledTimes(1)

    t = MIN_CALL_INTERVAL_MS
    expect((await advisor.advise(state, other)).source).toBe('gemini')
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('overrules an ACCEPT of a trade the numbers say is robbery', async () => {
    const { state, trade } = world()
    const robbery: TradeOffer = { ...trade, giving: { properties: [], cash: 0, getOutOfJailCards: 0 }, receiving: { properties: ['pulsar-ridge'], cash: 0, getOutOfJailCards: 0 } }
    expect(ACCEPT_FLOOR).toBeLessThan(0)
    const advice = await createTradeAdvisor(config(reply('ACCEPT') as unknown as typeof fetch, () => 0)).advise(state, robbery)
    expect(advice).toMatchObject({ decision: 'reject', source: 'gemini' })
  })

  it.each([
    ['an HTTP error', jest.fn(async () => new Response('nope', { status: 502 }))],
    ['a network failure', jest.fn(async () => { throw new Error('offline') })],
    ['garbage output', reply('MAYBE')],
  ])('falls back to the Medium heuristic on %s', async (_label, fetchFn) => {
    const { state, trade } = world() // $200 for a $100 property: medium accepts
    const advice = await createTradeAdvisor(config(fetchFn as unknown as typeof fetch, () => 0)).advise(state, trade)
    expect(advice).toMatchObject({ decision: 'accept', source: 'heuristic' })
  })
})
