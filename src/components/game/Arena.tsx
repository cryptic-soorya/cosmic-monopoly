'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { GameAction, GameState } from '@/game/types'
import { getLegalActions } from '@/game/actions'
import { useGameStore } from '@/store/gameStore'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { CosmicModal } from '@/components/ui/CosmicModal'
import { Board2D } from './Board2D'
import { CenterConsole } from './CenterConsole'
import { PlayerRail } from './PlayerRail'
import { Inspector } from './Inspector'
import { GameLog } from './GameLog'
import { AuctionModal } from './AuctionModal'
import { TradeModal } from './TradeModal'
import { ErrorToast } from './ErrorToast'

// Online play: the viewer only ever acts as themself, and actions go to the server (which validates
// them) instead of the local reducer. Omitted = the hot-seat test bench.
export interface OnlineSession {
  viewerId: string
  roomId: string
  isConnected: boolean
  send: (action: GameAction) => void
}

export function Arena({ state, online }: { state: GameState; online?: OnlineSession }) {
  const router = useRouter()
  const act = useGameStore(s => s.act)
  const chaos = useGameStore(s => s.chaos)
  const reset = useGameStore(s => s.reset)

  const [selected, setSelected] = useState<number | null>(null)
  const [tradeOpen, setTradeOpen] = useState(false)
  const [forcedDice, setForcedDice] = useState<[number, number] | null>(null)

  const current = state.players[state.currentPlayerIndex]
  // Hot-seat acts as whoever's turn it is; online only ever as the viewer
  const actingId = online?.viewerId ?? current.id
  const legal = useMemo(() => getLegalActions(state, actingId), [state, actingId])
  const viewer = online ? state.players.find(p => p.id === online.viewerId) : undefined

  const dispatch = (playerId: string, action: GameAction): boolean => {
    if (online) {
      online.send(action) // rejections come back as ERROR messages and surface in the toast
      return true
    }
    return act(playerId, action, action.type === 'ROLL_DICE' && forcedDice ? { dice: forcedDice } : undefined)
  }

  const inspected = selected ?? current.position

  return (
    <main className="mx-auto flex min-h-screen max-w-[1800px] flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-cosmic-ion">
            {online ? `Room ${online.roomId}` : 'Test bench · hot-seat'}
          </p>
          <p className="font-display text-lg font-black uppercase tracking-[0.25em] text-white">Cosmic Monopoly</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {online ? (
            <>
              <span className={`font-mono text-[10px] uppercase tracking-widest ${online.isConnected ? 'text-cosmic-plasma' : 'text-cosmic-danger'}`}>
                {online.isConnected ? 'Connected' : 'Reconnecting…'}
              </span>
              <CosmicButton variant="ghost" size="sm" disabled={state.phase !== 'playing' || !viewer || viewer.isBankrupt} onClick={() => setTradeOpen(true)}>
                Trade
              </CosmicButton>
            </>
          ) : (
            <>
              <span className="mr-1 font-mono text-[10px] uppercase tracking-widest text-slate-500">Chaos</span>
              {[1, 25, 200].map(n => (
                <CosmicButton key={n} variant="ghost" size="sm" disabled={state.phase !== 'playing'} onClick={() => chaos(n)}>
                  ×{n}
                </CosmicButton>
              ))}
              <CosmicButton variant="ghost" size="sm" disabled={state.phase !== 'playing'} onClick={() => setTradeOpen(true)}>
                Trade
              </CosmicButton>
              <CosmicButton variant="danger" size="sm" onClick={reset}>
                New game
              </CosmicButton>
            </>
          )}
        </div>
      </header>

      <div className="grid flex-1 items-start gap-4 xl:grid-cols-[300px_minmax(0,1fr)_340px]">
        <aside className="order-2 xl:order-1">
          <PlayerRail state={state} onSelectSquare={setSelected} viewerId={online?.viewerId} />
        </aside>

        <section className="order-1 xl:order-2">
          <Board2D state={state} selectedSquare={inspected} onSelectSquare={setSelected}>
            <CenterConsole
              state={state}
              legal={legal}
              forcedDice={online ? undefined : forcedDice}
              onForcedDice={online ? undefined : setForcedDice}
              onAct={action => dispatch(actingId, action)}
            />
          </Board2D>
        </section>

        <aside className="order-3 flex flex-col gap-4 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]">
          <Inspector state={state} squareIndex={inspected} legal={legal} onAct={action => dispatch(actingId, action)} />
          <GameLog state={state} />
        </aside>
      </div>

      {state.turnPhase === 'auction' && <AuctionModal state={state} onAct={dispatch} viewerId={online?.viewerId} />}
      <TradeModal state={state} proposerId={actingId} open={tradeOpen} onClose={() => setTradeOpen(false)} onAct={dispatch} viewerId={online?.viewerId} />

      {state.phase === 'game_over' && (
        <CosmicModal title="Universe conquered" eyebrow="Game over">
          <p className="mb-6 font-body text-slate-300">
            {state.players.find(p => p.id === state.winner)?.name ?? 'Nobody'} owns the cosmos.
          </p>
          {online ? (
            <CosmicButton variant="primary" className="w-full" onClick={() => router.push('/lobby')}>
              Back to lobby
            </CosmicButton>
          ) : (
            <CosmicButton variant="primary" className="w-full" onClick={reset}>
              New game
            </CosmicButton>
          )}
        </CosmicModal>
      )}

      <ErrorToast />
    </main>
  )
}
