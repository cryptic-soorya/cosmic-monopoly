'use client'

import { useState } from 'react'
import type { BotDifficulty, GameSettings, GameState } from '@/game/types'
import { getHostId, MIN_PLAYERS } from '@/game/lobby'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { Chip } from '@/components/ui/Chip'
import { cn } from '@/lib/cn'
import { playerStyle } from './theme'

interface LobbyScreenProps {
  state: GameState
  selfId: string
  isConnected: boolean
  onConfigure: (settings: Partial<GameSettings>) => void
  onAddBot: (difficulty: BotDifficulty) => void
  onRemove: (playerId: string) => void
  onStart: () => void
  onLeave: () => void
}

const CASH_OPTIONS = [1000, 1500, 2000, 3000]
const TIME_OPTIONS: (number | null)[] = [null, 30, 60]

export function LobbyScreen({ state, selfId, isConnected, onConfigure, onAddBot, onRemove, onStart, onLeave }: LobbyScreenProps) {
  const [copied, setCopied] = useState(false)
  const { settings } = state
  const hostId = getHostId(state)
  const isHost = hostId === selfId
  const full = state.players.length >= settings.maxPlayers
  const canStart = isHost && isConnected && state.players.length >= MIN_PLAYERS

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked (insecure context); the link is still in the address bar
    }
  }

  return (
    <div className="w-full max-w-2xl rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-deep/80 p-8 shadow-[var(--glow-nebula)] backdrop-blur-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-cosmic-ion">Launch bay</p>
          <h1 className="mt-1 font-display text-3xl font-black uppercase tracking-[0.2em] text-white">{state.roomId}</h1>
        </div>
        <CosmicButton variant="ghost" size="sm" onClick={copyLink}>{copied ? 'Copied!' : 'Copy invite link'}</CosmicButton>
      </div>

      <h2 className="mb-2 mt-7 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">
        Pilots · {state.players.length}/{settings.maxPlayers}
      </h2>
      <ul className="space-y-2">
        {state.players.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3 rounded-lg border border-[var(--cosmic-border)] bg-cosmic-void/60 px-3 py-2">
            <span className={cn('size-3 shrink-0 rounded-full', playerStyle(i).dot, playerStyle(i).glow)} />
            <span className="min-w-0 flex-1 truncate font-body text-sm text-white">
              {p.name}
              {p.id === selfId && <span className="ml-2 font-mono text-[10px] text-slate-500">(you)</span>}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{p.token}</span>
            {!p.connected && <span className="font-mono text-[10px] uppercase tracking-wider text-cosmic-danger">Offline</span>}
            {p.id === hostId && <span className="font-mono text-[10px] uppercase tracking-wider text-cosmic-star">Host</span>}
            {p.isBot && <span className="font-mono text-[10px] uppercase tracking-wider text-cosmic-nova">Bot · {p.botDifficulty}</span>}
            {isHost && p.id !== selfId && (
              <CosmicButton variant="danger" size="sm" onClick={() => onRemove(p.id)}>Remove</CosmicButton>
            )}
          </li>
        ))}
      </ul>

      {isHost && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Add bot</span>
          {(['easy', 'medium', 'hard'] as const).map(d => (
            <CosmicButton key={d} variant="ghost" size="sm" disabled={full} onClick={() => onAddBot(d)}>{d}</CosmicButton>
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-7 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Rules</h2>
      <div className="space-y-3">
        <Row label="Seats">
          {[2, 3, 4, 5].map(n => (
            <Chip key={n} on={settings.maxPlayers === n} disabled={!isHost || n < state.players.length} onClick={() => onConfigure({ maxPlayers: n })}>
              {String(n)}
            </Chip>
          ))}
        </Row>
        <Row label="Cash">
          {CASH_OPTIONS.map(c => (
            <Chip key={c} on={settings.startingCash === c} disabled={!isHost} onClick={() => onConfigure({ startingCash: c })}>{`$${c}`}</Chip>
          ))}
          <Chip on={settings.speedMode} disabled={!isHost} onClick={() => onConfigure({ speedMode: !settings.speedMode })}>Speed mode</Chip>
        </Row>
        <Row label="Time limit">
          {TIME_OPTIONS.map(t => (
            <Chip key={String(t)} on={settings.maxTurnMinutes === t} disabled={!isHost} onClick={() => onConfigure({ maxTurnMinutes: t })}>
              {t === null ? 'Unlimited' : `${t} min`}
            </Chip>
          ))}
        </Row>
        <Row label="House rules">
          <Chip on={settings.auctionEnabled} disabled={!isHost} onClick={() => onConfigure({ auctionEnabled: !settings.auctionEnabled })}>Auctions</Chip>
          <Chip on={settings.freeParkingJackpot} disabled={!isHost} onClick={() => onConfigure({ freeParkingJackpot: !settings.freeParkingJackpot })}>Free Parking jackpot</Chip>
        </Row>
      </div>

      <div className="mt-8 flex gap-3">
        <CosmicButton variant="ghost" onClick={onLeave}>Leave</CosmicButton>
        {isHost ? (
          <CosmicButton variant="primary" size="lg" className="flex-1" disabled={!canStart} onClick={onStart}>
            {state.players.length < MIN_PLAYERS ? 'Waiting for a second pilot' : 'Ignite universe'}
          </CosmicButton>
        ) : (
          <p className="flex flex-1 items-center justify-center font-mono text-xs text-slate-500">Waiting for the host to start…</p>
        )}
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-24 shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
      {children}
    </div>
  )
}
