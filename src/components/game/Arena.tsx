'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import type { GameAction, GameState } from '@/game/types'
import { getLegalActions } from '@/game/actions'
import { useGameStore } from '@/store/gameStore'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { Board2D } from './Board2D'
import { CenterConsole } from './CenterConsole'
import { PlayerRail } from './PlayerRail'
import { Inspector } from './Inspector'
import { GameLog } from './GameLog'
import { AuctionModal } from './AuctionModal'
import { TradeModal } from './TradeModal'
import { ErrorToast } from './ErrorToast'
import { CardModal } from './CardModal'
import { AssetsModal } from './AssetsModal'
import { TradeResultModal } from './TradeResultModal'
import { BankruptcyOverlay } from './BankruptcyOverlay'
import { EventToasts } from './EventToasts'
import { RotateHint } from './RotateHint'
import { SoundToggle, useSoundEffects } from './SoundEffects'
import { TransactionBurst } from './TransactionBurst'
import { GameOverSummary } from './GameOverSummary'

// three.js can't run on the server, so the 3D board is client-only and loads in its own chunk.
// The loading placeholder keeps the layout from jumping while it streams in.
const Board3D = dynamic(() => import('./board3d/Board3D'), {
  ssr: false,
  loading: () => (
    <div className="mx-auto grid aspect-[5/4] w-full max-w-[calc((100vh-7rem)*1.25)] place-items-center rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-void">
      <p className="animate-pulse font-display text-xs uppercase tracking-[0.4em] text-cosmic-nebula">Igniting the board…</p>
    </div>
  ),
})

// Online play: the viewer only ever acts as themself, and actions go to the server (which validates
// them) instead of the local reducer. Omitted = the hot-seat test bench.
export interface OnlineSession {
  viewerId: string
  roomId: string
  isConnected: boolean
  send: (action: GameAction) => void
  // Not seated in this game: sees everything, can do nothing
  spectating?: boolean
  // Present only for the host (the first human seat)
  hostControls?: { pause: () => void; resume: () => void; undo: () => void }
}

export function Arena({ state, online }: { state: GameState; online?: OnlineSession }) {
  const router = useRouter()
  const act = useGameStore(s => s.act)
  const chaos = useGameStore(s => s.chaos)
  const reset = useGameStore(s => s.reset)

  const [selected, setSelected] = useState<number | null>(null)
  const [tradeOpen, setTradeOpen] = useState(false)
  const [assetsOpen, setAssetsOpen] = useState(false)
  const [forcedDice, setForcedDice] = useState<[number, number] | null>(null)
  // 3D is the main view; 2D stays as a lightweight fallback (older devices, quick reading)
  const [view, setView] = useState<'3d' | '2d'>('3d')

  useSoundEffects(state)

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

  const board2D = (
    <Board2D state={state} selectedSquare={inspected} onSelectSquare={setSelected}>
      <CenterConsole
        state={state}
        legal={legal}
        forcedDice={online ? undefined : forcedDice}
        onForcedDice={online ? undefined : setForcedDice}
        onAct={action => dispatch(actingId, action)}
      />
    </Board2D>
  )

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
          <div role="group" aria-label="Board view" className="mr-1 flex overflow-hidden rounded-lg border border-[var(--cosmic-border)]">
            {(['3d', '2d'] as const).map(v => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${view === v ? 'bg-cosmic-nebula text-white' : 'text-slate-400 hover:text-white'}`}
              >
                {v}
              </button>
            ))}
          </div>
          <SoundToggle />
          {online ? (
            <>
              <span className={`font-mono text-[10px] uppercase tracking-widest ${online.isConnected ? 'text-cosmic-plasma' : 'text-cosmic-danger'}`}>
                {online.isConnected ? 'Connected' : 'Reconnecting…'}
              </span>
              {online.spectating && (
                <span className="rounded-full border border-cosmic-ion/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-cosmic-ion">Spectating</span>
              )}
              {online.hostControls && state.phase === 'playing' && (
                <>
                  <CosmicButton variant="ghost" size="sm" disabled={!!state.pausedAt} onClick={online.hostControls.undo}>
                    Undo
                  </CosmicButton>
                  <CosmicButton variant="ghost" size="sm" disabled={!!state.pausedAt} onClick={online.hostControls.pause}>
                    Pause
                  </CosmicButton>
                </>
              )}
              <CosmicButton variant="plasma" size="sm" disabled={state.phase !== 'playing' || (!!online && (!viewer || viewer.isBankrupt))} onClick={() => setAssetsOpen(true)}>
                Assets
              </CosmicButton>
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
              <CosmicButton variant="plasma" size="sm" disabled={state.phase !== 'playing' || (!!online && (!viewer || viewer.isBankrupt))} onClick={() => setAssetsOpen(true)}>
                Assets
              </CosmicButton>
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

      <RotateHint />

      <div className="grid flex-1 items-start gap-4 xl:grid-cols-[300px_minmax(0,1fr)_340px]">
        <aside className="order-2 xl:order-1">
          <PlayerRail state={state} onSelectSquare={setSelected} viewerId={online?.viewerId} />
        </aside>

        <section className="order-1 xl:order-2">
          {view === '3d' ? (
            // If WebGL dies the game keeps going on the 2D board rather than unmounting the page
            <ErrorBoundary fallback={board2D}>
              <Board3D state={state} selectedSquare={inspected} onSelectSquare={setSelected}>
                <CenterConsole
                  variant="hud"
                  state={state}
                  legal={legal}
                  forcedDice={online ? undefined : forcedDice}
                  onForcedDice={online ? undefined : setForcedDice}
                  onAct={action => dispatch(actingId, action)}
                />
              </Board3D>
            </ErrorBoundary>
          ) : (
            board2D
          )}
        </section>

        <aside className="order-3 flex flex-col gap-4 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]">
          <Inspector state={state} squareIndex={inspected} legal={legal} onAct={action => dispatch(actingId, action)} />
          <GameLog state={state} />
        </aside>
      </div>

      {state.turnPhase === 'auction' && <AuctionModal state={state} onAct={dispatch} viewerId={online?.viewerId} />}
      <TradeModal state={state} proposerId={actingId} open={tradeOpen} onClose={() => setTradeOpen(false)} onAct={dispatch} viewerId={online?.viewerId} />

      {assetsOpen && state.phase === 'playing' && (
        <AssetsModal state={state} playerId={actingId} legal={legal} onAct={action => dispatch(actingId, action)} onClose={() => setAssetsOpen(false)} />
      )}

      <CardModal state={state} />
      <TradeResultModal state={state} />

      {state.phase === 'game_over' && (
        <GameOverSummary
          state={state}
          actionLabel={online ? 'Back to lobby' : 'New game'}
          onAction={online ? () => router.push('/lobby') : reset}
        />
      )}

      {state.pausedAt && (
        <div role="alert" className="fixed inset-0 z-[160] grid place-items-center bg-cosmic-void/80 p-4 backdrop-blur-sm">
          <div className="text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.5em] text-cosmic-ion">Time dilation</p>
            <h2 className="mt-2 font-display text-2xl font-black uppercase tracking-[0.2em] text-white">Game paused</h2>
            {online?.hostControls ? (
              <CosmicButton variant="primary" className="mt-6" onClick={online.hostControls.resume}>Resume</CosmicButton>
            ) : (
              <p className="mt-3 text-sm text-slate-400">Waiting for the host to resume…</p>
            )}
          </div>
        </div>
      )}

      <EventToasts state={state} />
      <TransactionBurst state={state} />
      <BankruptcyOverlay state={state} />
      <ErrorToast />
    </main>
  )
}
