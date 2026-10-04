// Minimal "someone has to play this seat" policy, used for bots and for humans whose
// connection dropped past the grace period. Pure: picks from getLegalActions, so it can never
// make an illegal move. Phase 3 replaces the per-difficulty decisions; the seat-selection and
// pacing plumbing around it stays.
import type { GameAction, GameState } from './types'
import { getLegalActions } from './actions'
import { getAsset } from './engine'

export interface AutopilotMove {
  playerId: string
  action: GameAction
}

// Cash the autopilot keeps in reserve after buying or bidding
const CASH_BUFFER = 150
const JAIL_FINE_MIN_CASH = 500

function pick(legal: GameAction[], type: GameAction['type']): GameAction | undefined {
  return legal.find(a => a.type === type)
}

/**
 * The next move for any autopiloted seat, or null when every seat that needs to act is a human
 * in control. `isControlled` decides which seats the autopilot may play for.
 */
export function chooseAutopilotMove(state: GameState, isControlled: (playerId: string) => boolean): AutopilotMove | null {
  if (state.phase !== 'playing') return null
  const current = state.players[state.currentPlayerIndex]
  if (!current) return null

  // Trade responses can come from a seat that isn't the current player
  const trade = state.activeTrade
  if (trade && isControlled(trade.toPlayerId)) {
    const reject = getLegalActions(state, trade.toPlayerId).find(
      a => a.type === 'RESPOND_TO_TRADE' && a.response === 'reject',
    )
    if (reject) return { playerId: trade.toPlayerId, action: reject }
  }

  if (state.turnPhase === 'auction' && state.activeAuction) {
    const auction = state.activeAuction
    const price = getAsset(state, auction.squareId)?.price ?? 0
    // Everyone who can still act, controlled seats only; the high bidder can't pass or outbid themselves
    for (const id of auction.participants) {
      if (!isControlled(id) || id === auction.currentBidderId) continue
      const player = state.players.find(p => p.id === id)
      const legal = getLegalActions(state, id)
      const bid = legal.find(a => a.type === 'PLACE_BID')
      if (player && bid?.type === 'PLACE_BID' && bid.amount <= price && player.cash - bid.amount >= CASH_BUFFER) {
        return { playerId: id, action: bid }
      }
      const pass = pick(legal, 'PASS_AUCTION')
      if (pass) return { playerId: id, action: pass }
    }
    return null
  }

  if (!isControlled(current.id)) return null
  const legal = getLegalActions(state, current.id)
  const act = (action: GameAction | undefined): AutopilotMove | null =>
    action ? { playerId: current.id, action } : null

  switch (state.turnPhase) {
    case 'pre_roll':
      if (current.inJail) {
        const card = pick(legal, 'USE_JAIL_CARD')
        if (card) return act(card)
        if (current.cash >= JAIL_FINE_MIN_CASH) return act(pick(legal, 'PAY_JAIL_FINE') ?? pick(legal, 'ROLL_DICE'))
      }
      return act(pick(legal, 'ROLL_DICE'))

    case 'awaiting_buy': {
      const buy = legal.find(a => a.type === 'BUY_PROPERTY')
      const price = buy?.type === 'BUY_PROPERTY' ? getAsset(state, buy.squareId)?.price ?? Infinity : Infinity
      if (buy && current.cash - price >= CASH_BUFFER) return act(buy)
      return act(pick(legal, 'DECLINE_PROPERTY'))
    }

    case 'post_roll':
      return act(pick(legal, 'END_TURN'))

    case 'debt':
      // Raise cash cheapest-first: buildings, then mortgages; give up only when nothing is left to sell
      return act(
        pick(legal, 'SELL_HOTEL') ?? pick(legal, 'SELL_HOUSE') ?? pick(legal, 'MORTGAGE_PROPERTY') ?? pick(legal, 'DECLARE_BANKRUPTCY'),
      )

    default:
      return null
  }
}
