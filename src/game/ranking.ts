import type { GameState, Player } from './types'
import { netWorth } from './engine'

export interface Standing {
  player: Player
  index: number // seat index in state.players (drives the player colour)
  rank: number
  worth: number
}

// Winner first; survivors by net worth (a time-limit ending has several); then the eliminated,
// latest casualty first — the order comes from the log since players don't store when they fell.
export function rankPlayers(state: GameState): Standing[] {
  const fallOrder = state.log.filter(e => e.type === 'bankrupt' && e.playerId).map(e => e.playerId)
  const tier = (p: Player) => (p.id === state.winner ? 0 : p.isBankrupt ? 2 : 1)

  return state.players
    .map((player, index) => ({ player, index, worth: netWorth(state, player.id) }))
    .sort((a, b) => {
      const t = tier(a.player) - tier(b.player)
      if (t !== 0) return t
      if (tier(a.player) === 2) return fallOrder.indexOf(b.player.id) - fallOrder.indexOf(a.player.id)
      return b.worth - a.worth
    })
    .map((entry, i) => ({ ...entry, rank: i + 1 }))
}
