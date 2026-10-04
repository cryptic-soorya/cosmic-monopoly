// Easy bot: no strategy and no API. Buys whatever it can afford, never builds, never trades,
// always pays its way out of jail.
import type { BotPolicy } from './common'
import { priceOf } from './common'

export const easyPolicy: BotPolicy = {
  wantsToBuy: (state, player, squareId) => player.cash > priceOf(state, squareId),
  maxBid: (state, _player, squareId) => priceOf(state, squareId),
  leavesJail: () => true,
  manage: () => null,
  evaluateTrade: () => 'reject',
  proposeTrade: () => null,
}
