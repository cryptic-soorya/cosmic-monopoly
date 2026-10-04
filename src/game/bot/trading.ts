// How the Medium and Hard bots start trades. The only deal they look for is the one that finishes
// a colour set: they own every square of a group but one, and a single other player holds the last.
// They offer cash (plus, if cash alone isn't enough, a spare square) priced so that a heuristic bot
// in the owner's seat would accept, so a human sees a fair offer rather than a lowball.
import type { GameState, Player } from '../types'
import type { TradeProposal } from './common'
import { COLOR_GROUPS } from '../board-data'
import { getAsset } from '../engine'
import { completesSet, isPriorityGroup, priceOf, tradeScore } from './common'

export interface ProposerConfig {
  /** Cash the bot keeps after paying. */
  cashReserve: number
  /** Turns to wait after its last offer (accepted or not) before asking again. */
  cooldownTurns: number
}

const CASH_STEP = 10
const MIN_TURN = 3 // nothing worth completing exists before everyone has had a few turns

export function createTradeProposer(config: ProposerConfig) {
  return (state: GameState, bot: Player): TradeProposal | null => {
    if (bot.inJail || state.turnCount < MIN_TURN) return null
    const last = state.lastProposedTurn?.[bot.id]
    if (last !== undefined && state.turnCount - last < config.cooldownTurns) return null

    const owned = new Set(bot.properties)
    const targets = Object.values(COLOR_GROUPS)
      .map(ids => ({ ids, missing: ids.filter(id => !owned.has(id)) }))
      .filter(g => g.missing.length === 1 && g.ids.length > 1)
      .map(g => ({ squareId: g.missing[0], ownerId: getAsset(state, g.missing[0])?.ownerId ?? null }))
      .filter(t => t.ownerId && t.ownerId !== bot.id && !state.players.find(p => p.id === t.ownerId)?.isBankrupt)
      // Orange/red first, then the dearest square (it is the most valuable set)
      .sort((a, b) => Number(isPriorityGroup(state, b.squareId)) - Number(isPriorityGroup(state, a.squareId)) || priceOf(state, b.squareId) - priceOf(state, a.squareId))

    for (const { squareId, ownerId } of targets) {
      const owner = state.players.find(p => p.id === ownerId)
      if (!owner) continue
      const maxCash = bot.cash - config.cashReserve
      // Cash only first, then cash plus each spare square (cheapest first)
      for (const spare of [null, ...spareSquares(state, bot, owner)]) {
        const offer = cheapestFairOffer(state, bot, owner, squareId, spare, maxCash)
        if (offer) return offer
      }
    }
    return null
  }
}

// Squares the bot can part with: the only one it holds in its group (so no set is broken up), and
// handing it over must not finish a set for the other player.
function spareSquares(state: GameState, bot: Player, owner: Player): string[] {
  return bot.properties
    .filter(id => {
      const prop = state.properties[id]
      if (!prop) return false
      const groupMates = (COLOR_GROUPS[prop.colorGroup] ?? []).filter(m => bot.properties.includes(m))
      return groupMates.length === 1 && !completesSet(state, owner, id)
    })
    .sort((a, b) => priceOf(state, a) - priceOf(state, b))
}

function cheapestFairOffer(
  state: GameState,
  bot: Player,
  owner: Player,
  squareId: string,
  spare: string | null,
  maxCash: number,
): TradeProposal | null {
  const properties = spare ? [spare] : []
  const start = Math.max(0, Math.floor((priceOf(state, squareId) - (spare ? priceOf(state, spare) : 0)) / CASH_STEP) * CASH_STEP)
  for (let cash = start; cash <= maxCash; cash += CASH_STEP) {
    const offer: TradeProposal = {
      fromPlayerId: bot.id,
      toPlayerId: owner.id,
      giving: { properties, cash, getOutOfJailCards: 0 },
      receiving: { properties: [squareId], cash: 0, getOutOfJailCards: 0 },
    }
    if (tradeScore(state, owner, { ...offer, id: 'probe', status: 'pending' }) > 0) return offer
  }
  return null
}
