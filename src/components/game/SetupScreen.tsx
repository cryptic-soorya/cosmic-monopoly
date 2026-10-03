'use client'

import { useState } from 'react'
import { useGameStore } from '@/store/gameStore'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { cn } from '@/lib/cn'
import { playerStyle } from './theme'

const DEFAULT_NAMES = ['Astra', 'Nova', 'Orion', 'Lyra', 'Vega', 'Kepler']

export function SetupScreen() {
  const startLocalGame = useGameStore(s => s.startLocalGame)
  const [count, setCount] = useState(3)
  const [names, setNames] = useState<string[]>(DEFAULT_NAMES)
  const [cash, setCash] = useState(1500)
  const [auction, setAuction] = useState(true)
  const [jackpot, setJackpot] = useState(false)

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-deep/80 p-8 shadow-[var(--glow-nebula)] backdrop-blur-md">
        <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-cosmic-ion">Test bench · hot-seat</p>
        <h1 className="mt-2 bg-gradient-to-r from-cosmic-nebula via-cosmic-nova to-cosmic-ion bg-clip-text font-display text-3xl font-black uppercase tracking-[0.2em] text-transparent">
          Cosmic Monopoly
        </h1>
        <p className="mt-2 font-body text-sm text-slate-400">
          One browser, every seat. Plays through the same validated reducer the multiplayer server will use.
        </p>

        <h2 className="mb-2 mt-7 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Pilots</h2>
        <div className="mb-3 flex gap-2">
          {[2, 3, 4, 5, 6].map(n => (
            <button
              key={n}
              type="button"
              onClick={() => setCount(n)}
              className={cn(
                'size-9 rounded-lg border font-mono text-sm transition-all',
                n === count ? 'border-cosmic-nebula bg-cosmic-nebula/25 text-white shadow-[var(--glow-nebula)]' : 'border-[var(--cosmic-border)] text-slate-400 hover:text-white',
              )}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {names.slice(0, count).map((name, i) => (
            <label key={i} className="flex items-center gap-3">
              <span className={cn('size-3 shrink-0 rounded-full', playerStyle(i).dot, playerStyle(i).glow)} />
              <input
                value={name}
                maxLength={14}
                onChange={e => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                className="min-w-0 flex-1 rounded-lg border border-[var(--cosmic-border)] bg-cosmic-void px-3 py-2 font-body text-sm text-white outline-none focus:border-[var(--cosmic-border-bright)]"
              />
            </label>
          ))}
        </div>

        <h2 className="mb-2 mt-7 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Rules</h2>
        <div className="flex flex-wrap gap-2">
          {[1500, 2000].map(c => (
            <Chip key={c} on={cash === c} onClick={() => setCash(c)}>{c === 1500 ? '$1500 standard' : '$2000 speed'}</Chip>
          ))}
          <Chip on={auction} onClick={() => setAuction(!auction)}>Auctions</Chip>
          <Chip on={jackpot} onClick={() => setJackpot(!jackpot)}>Free Parking jackpot</Chip>
        </div>

        <CosmicButton
          variant="primary"
          size="lg"
          className="mt-8 w-full"
          onClick={() =>
            startLocalGame({
              names: names.slice(0, count).map((n, i) => n.trim() || DEFAULT_NAMES[i]),
              startingCash: cash,
              auctionEnabled: auction,
              freeParkingJackpot: jackpot,
            })
          }
        >
          Ignite universe
        </CosmicButton>
      </div>
    </main>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'rounded-lg border px-3 py-1.5 font-mono text-xs transition-all',
        on ? 'border-cosmic-ion bg-cosmic-ion/15 text-white shadow-[var(--glow-ion)]' : 'border-[var(--cosmic-border)] text-slate-500 hover:text-slate-300',
      )}
    >
      {children}
    </button>
  )
}
