'use client'

import { useEffect, useMemo, useState } from 'react'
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

export function Arena({ state }: { state: GameState }) {
  const act = useGameStore(s => s.act)
  const chaos = useGameStore(s => s.chaos)
  const reset = useGameStore(s => s.reset)
  const error = useGameStore(s => s.error)
  const setError = useGameStore(s => s.setError)

  const [selected, setSelected] = useState<number | null>(null)
  const [tradeOpen, setTradeOpen] = useState(false)
  const [forcedDice, setForcedDice] = useState<[number, number] | null>(null)

  const current = state.players[state.currentPlayerIndex]
  const legal = useMemo(() => getLegalActions(state, current.id), [state, current.id])

  // UI-only: auto-dismiss the error toast
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 3500)
    return () => clearTimeout(t)
  }, [error, setError])

  const dispatch = (playerId: string, action: GameAction): boolean =>
    act(playerId, action, action.type === 'ROLL_DICE' && forcedDice ? { dice: forcedDice } : undefined)

  const inspected = selected ?? current.position

  return (
    <main className="mx-auto flex min-h-screen max-w-[1800px] flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-cosmic-ion">Test bench · hot-seat</p>
          <p className="font-display text-lg font-black uppercase tracking-[0.25em] text-white">Cosmic Monopoly</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </header>

      <div className="grid flex-1 items-start gap-4 xl:grid-cols-[300px_minmax(0,1fr)_340px]">
        <aside className="order-2 xl:order-1">
          <PlayerRail state={state} onSelectSquare={setSelected} />
        </aside>

        <section className="order-1 xl:order-2">
          <Board2D state={state} selectedSquare={inspected} onSelectSquare={setSelected}>
            <CenterConsole
              state={state}
              legal={legal}
              forcedDice={forcedDice}
              onForcedDice={setForcedDice}
              onAct={action => dispatch(current.id, action)}
            />
          </Board2D>
        </section>

        <aside className="order-3 flex flex-col gap-4 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]">
          <Inspector state={state} squareIndex={inspected} legal={legal} onAct={action => dispatch(current.id, action)} />
          <GameLog state={state} />
        </aside>
      </div>

      {state.turnPhase === 'auction' && <AuctionModal state={state} onAct={dispatch} />}
      <TradeModal state={state} proposerId={current.id} open={tradeOpen} onClose={() => setTradeOpen(false)} onAct={dispatch} />

      {state.phase === 'game_over' && (
        <CosmicModal title="Universe conquered" eyebrow="Game over">
          <p className="mb-6 font-body text-slate-300">
            {state.players.find(p => p.id === state.winner)?.name ?? 'Nobody'} owns the cosmos.
          </p>
          <CosmicButton variant="primary" className="w-full" onClick={reset}>
            New game
          </CosmicButton>
        </CosmicModal>
      )}

      {error && (
        <div role="alert" className="fixed bottom-6 left-1/2 z-[300] -translate-x-1/2 animate-feed-in rounded-lg border border-cosmic-danger/60 bg-cosmic-deep px-4 py-2.5 font-mono text-xs text-cosmic-danger shadow-[var(--glow-danger)]">
          {error}
        </div>
      )}
    </main>
  )
}
