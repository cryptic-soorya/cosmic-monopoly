'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import type { GameState, LogEntry } from '@/game/types'
import { cn } from '@/lib/cn'
import { useUnseenLogEvent } from '@/hooks/useUnseenLogEvent'

const AUTO_DISMISS_S = 10

type Outcome = 'accepted' | 'declined' | 'expired' | 'withdrawn'

// The engine logs one 'trade' entry per outcome; a proposal is the only one containing "offers".
function outcomeOf(e: LogEntry): Outcome | null {
  if (e.type !== 'trade') return null
  if (e.message.startsWith('Trade accepted')) return 'accepted'
  if (e.message.includes('said NO')) return 'declined'
  if (e.message.includes('expired')) return 'expired'
  if (e.message.includes('withdrew')) return 'withdrawn'
  return null
}
const isTradeResult = (e: LogEntry) => outcomeOf(e) !== null

const LOOK: Record<Outcome, { glyph: string; title: string; tone: string; border: string; bar: string }> = {
  accepted: { glyph: '✓', title: 'Deal done!', tone: 'text-cosmic-plasma', border: 'border-cosmic-plasma/60', bar: 'bg-cosmic-plasma' },
  declined: { glyph: '✕', title: 'Trade declined', tone: 'text-cosmic-danger', border: 'border-cosmic-danger/60', bar: 'bg-cosmic-danger' },
  expired: { glyph: '…', title: 'No answer', tone: 'text-slate-300', border: 'border-slate-500/60', bar: 'bg-slate-400' },
  withdrawn: { glyph: '↩', title: 'Offer taken back', tone: 'text-slate-300', border: 'border-slate-500/60', bar: 'bg-slate-400' },
}

// Big, slow-to-leave notice for how a trade ended (accepted / declined / expired / withdrawn).
// Derived from the synced log, so it shows for humans and bots alike. Tap to dismiss.
export function TradeResultModal({ state }: { state: GameState }) {
  const { entry, dismiss } = useUnseenLogEvent(state, isTradeResult)
  if (!entry) return null
  return <ResultView key={entry.id} entry={entry} state={state} onDismiss={dismiss} />
}

function ResultView({ entry, state, onDismiss }: { entry: LogEntry; state: GameState; onDismiss: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const timer = useRef<HTMLDivElement>(null)
  const outcome = outcomeOf(entry)!
  const look = LOOK[outcome]

  // What the deal was: the most recent proposal before this result
  const at = state.log.findIndex(e => e.id === entry.id)
  const proposal = state.log
    .slice(0, at)
    .reverse()
    .find(e => e.type === 'trade' && e.message.includes(' offers '))

  useGSAP(
    () => {
      gsap.from(root.current, { opacity: 0, duration: 0.25 })
      gsap.fromTo(timer.current, { scaleX: 1 }, { scaleX: 0, duration: AUTO_DISMISS_S, ease: 'none', onComplete: onDismiss })
    },
    { scope: root },
  )

  return (
    <div ref={root} className="fixed inset-0 z-[190] grid cursor-pointer place-items-center bg-cosmic-void/60 p-4 backdrop-blur-[2px]" onClick={onDismiss}>
      <div role="alert" className={cn('relative w-full max-w-sm overflow-hidden rounded-2xl border bg-cosmic-surface p-6 text-center', look.border)}>
        <p aria-hidden className={cn('font-display text-6xl font-black', look.tone)}>{look.glyph}</p>
        <h2 className={cn('mt-2 font-display text-xl font-bold uppercase tracking-widest', look.tone)}>{look.title}</h2>
        <p className="mt-3 font-body text-base leading-relaxed text-white">{entry.message}</p>
        {outcome === 'accepted' && proposal && <p className="mt-3 font-body text-sm leading-relaxed text-slate-400">{proposal.message}</p>}
        <p className="mt-5 font-mono text-[9px] uppercase tracking-widest text-slate-500">Tap to close</p>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/5">
          <div ref={timer} className={cn('h-full origin-left', look.bar)} />
        </div>
      </div>
    </div>
  )
}
