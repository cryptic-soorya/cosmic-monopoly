// Hard bot: Medium's heuristics for routine play, a more aggressive buyer, and Gemini consulted
// (through our /api/ai-move proxy, never directly) for trade offers. The advisor is the only
// async piece; every failure path falls back to the Medium heuristic so a game can't stall on it.
import type { GameState, Player, TradeOffer } from '../types'
import type { BotPolicy, TradeDecision } from './common'
import { COLOR_GROUPS } from '../board-data'
import { netWorth } from '../engine'
import { priceOf, tradeScore } from './common'
import { mediumPolicy } from './medium'
import { createTradeProposer } from './trading'

const LIQUID_BUY_MIN_CASH = 100 // "buy always if liquid"
const BID_PREMIUM = 1.1

export const hardPolicy: BotPolicy = {
  ...mediumPolicy,
  wantsToBuy: (state, player, squareId) => player.cash - priceOf(state, squareId) >= LIQUID_BUY_MIN_CASH,
  maxBid: (state, player, squareId) => Math.round(mediumPolicy.maxBid(state, player, squareId) * BID_PREMIUM),
  // Dares to run leaner and asks more often than Medium
  proposeTrade: createTradeProposer({ cashReserve: 100, cooldownTurns: 3 }),
}

// ─── Gemini trade advice ─────────────────────────────────────────────────────

export const MIN_CALL_INTERVAL_MS = 3000
const REQUEST_TIMEOUT_MS = 4000
const CACHE_LIMIT = 50
// Gemini can say ACCEPT to anything, including a robbery. The heuristic score has the last word:
// a trade it rates this badly is rejected whatever the model says.
export const ACCEPT_FLOOR = -50

export interface TradeAdvice {
  decision: TradeDecision
  reason: string
  source: 'gemini' | 'cache' | 'heuristic'
}

export interface TradeAdvisor {
  advise(state: GameState, trade: TradeOffer): Promise<TradeAdvice>
}

export interface AdvisorConfig {
  /** Full URL of the Next.js /api/ai-move route. */
  endpoint: string
  secret: string
  fetchFn?: typeof fetch
  now?: () => number
}

// Player names are free text and end up inside the prompt, so keep them to harmless characters
function clean(text: string): string {
  return text.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 20) || 'Player'
}

function describeSide(state: GameState, side: TradeOffer['giving']): string {
  const parts = [
    ...side.properties.map(id => clean(state.properties[id]?.name ?? state.railroads[id]?.name ?? state.utilities[id]?.name ?? id)),
    ...(side.cash ? [`$${side.cash}`] : []),
    ...(side.getOutOfJailCards ? [`${side.getOutOfJailCards} jail card`] : []),
  ]
  return parts.length ? parts.join(', ') : 'nothing'
}

/** Per color group the bot touches: "orange 2/3". A few tokens, but it shows where monopolies are close. */
function describeSets(state: GameState, bot: Player): string {
  const owned = new Set(bot.properties)
  const sets = Object.entries(COLOR_GROUPS)
    .map(([group, ids]) => ({ group, have: ids.filter(id => owned.has(id)).length, of: ids.length }))
    .filter(s => s.have > 0)
    .map(s => `${s.group} ${s.have}/${s.of}`)
  const rails = bot.properties.filter(id => state.railroads[id]).length
  if (rails) sets.push(`rail ${rails}/4`)
  return sets.join(', ') || 'none'
}

/** Under ~120 tokens. Only what the decision needs: our position, the two sides, who is winning. */
export function buildTradePrompt(state: GameState, bot: Player, trade: TradeOffer): string {
  const proposer = state.players.find(p => p.id === trade.fromPlayerId)
  const worth = state.players
    .filter(p => !p.isBankrupt)
    .map(p => `${p.id === bot.id ? 'you' : clean(p.name)} ${netWorth(state, p.id)}`)
    .join(', ')
  return [
    `Monopoly. You are ${clean(bot.name)}.`,
    `Cash $${bot.cash}. Sets: ${describeSets(state, bot)}.`,
    `${clean(proposer?.name ?? 'Opponent')} offers you: ${describeSide(state, trade.giving)}.`,
    `They want from you: ${describeSide(state, trade.receiving)}.`,
    `Net worth: ${worth}.`,
    'Reply ACCEPT or REJECT, then one sentence why.',
  ].join('\n')
}

/** The model must start with ACCEPT or REJECT; anything else is treated as a failed call. */
export function parseDecision(text: string): { decision: TradeDecision; reason: string } | null {
  const match = /^\W*(ACCEPT|REJECT)\b[\s:,.-]*([\s\S]*)$/i.exec(text.trim())
  if (!match) return null
  return { decision: match[1].toUpperCase() === 'ACCEPT' ? 'accept' : 'reject', reason: match[2].trim().slice(0, 200) }
}

export function createTradeAdvisor(config: AdvisorConfig): TradeAdvisor {
  const fetchFn = config.fetchFn ?? fetch
  const now = config.now ?? Date.now
  const cache = new Map<string, TradeAdvice>()
  let lastCall = -Infinity

  const heuristic = (state: GameState, bot: Player, trade: TradeOffer, reason: string): TradeAdvice => ({
    decision: mediumPolicy.evaluateTrade(state, bot, trade),
    reason,
    source: 'heuristic',
  })

  return {
    async advise(state, trade) {
      const bot = state.players.find(p => p.id === trade.toPlayerId)
      if (!bot) return { decision: 'reject', reason: 'unknown player', source: 'heuristic' }

      const prompt = buildTradePrompt(state, bot, trade)
      const cached = cache.get(prompt)
      if (cached) return { ...cached, source: 'cache' }

      // At most one Gemini call per 3 seconds per room; in between, play it Medium
      const t = now()
      if (t - lastCall < MIN_CALL_INTERVAL_MS) return heuristic(state, bot, trade, 'thinking it over')
      lastCall = t

      try {
        const res = await fetchFn(config.endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-partykit-secret': config.secret },
          body: JSON.stringify({ prompt }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
        if (!res.ok) return heuristic(state, bot, trade, 'sticking to the numbers')
        // The route has already parsed the model's reply; re-run it through the same parser so
        // a malformed body from anything else on that URL can't smuggle in a decision
        const body = (await res.json()) as { decision?: unknown; reasoning?: unknown }
        const parsed = parseDecision(`${String(body.decision)} ${String(body.reasoning ?? '')}`)
        if (!parsed) return heuristic(state, bot, trade, 'sticking to the numbers')

        const vetoed = parsed.decision === 'accept' && tradeScore(state, bot, trade) < ACCEPT_FLOOR
        const advice: TradeAdvice = vetoed
          ? { decision: 'reject', reason: 'the numbers do not add up', source: 'gemini' }
          : { ...parsed, source: 'gemini' }
        if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
        cache.set(prompt, advice)
        return advice
      } catch {
        return heuristic(state, bot, trade, 'sticking to the numbers')
      }
    },
  }
}
