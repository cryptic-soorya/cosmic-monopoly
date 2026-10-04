'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import type { GameState, LogEntry } from '@/game/types'
import { cn } from '@/lib/cn'
import { useUnseenLogEvent } from '@/hooks/useUnseenLogEvent'
import { playerIndexOf, playerStyle } from './theme'

const AUTO_DISMISS_S = 3.2
const isCardDraw = (e: LogEntry) => e.card !== undefined

const DECK = {
  chance: { label: 'Chance', accent: 'text-cosmic-nova', border: 'border-cosmic-nova/60', glow: 'shadow-[var(--glow-nova)]', glyph: '?' },
  community: { label: 'Community Chest', accent: 'text-cosmic-ion', border: 'border-cosmic-ion/60', glow: 'shadow-[0_0_20px_rgb(6_182_212/0.4)]', glyph: '✦' },
} as const

// Pops up whenever anyone (human or bot) draws a card. Tap anywhere or wait ~3s to dismiss.
export function CardModal({ state }: { state: GameState }) {
  const { entry, dismiss } = useUnseenLogEvent(state, isCardDraw)
  if (!entry?.card) return null
  // keyed on the entry so a second draw while one is showing replays the flip
  return <CardView key={entry.id} entry={entry} state={state} onDismiss={dismiss} />
}

function CardView({ entry, state, onDismiss }: { entry: LogEntry; state: GameState; onDismiss: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const timer = useRef<HTMLDivElement>(null)
  const deck = DECK[entry.card!.deck]
  const idx = playerIndexOf(state, entry.playerId)
  const drawer = idx >= 0 ? state.players[idx] : null

  useGSAP(
    () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reduce) {
        gsap.set(card.current, { rotationY: 0 })
        gsap.fromTo(timer.current, { scaleX: 1 }, { scaleX: 0, duration: AUTO_DISMISS_S, ease: 'none', onComplete: onDismiss })
        return
      }
      gsap.from(root.current, { opacity: 0, duration: 0.2 })
      // Rises from the board centre, flipping face-down → face-up
      gsap
        .timeline()
        .fromTo(card.current, { y: 90, scale: 0.6, rotationY: 180, opacity: 0 }, { y: 0, scale: 1, rotationY: 0, opacity: 1, duration: 0.7, ease: 'back.out(1.4)' })
        .fromTo(timer.current, { scaleX: 1 }, { scaleX: 0, duration: AUTO_DISMISS_S, ease: 'none', onComplete: onDismiss }, '>')
    },
    { scope: root },
  )

  return (
    <div ref={root} className="fixed inset-0 z-[180] grid cursor-pointer place-items-center bg-cosmic-void/60 p-4 backdrop-blur-[2px] [perspective:1000px]" onClick={onDismiss}>
      <div
        ref={card}
        role="dialog"
        aria-label={`${deck.label} card`}
        className={cn('relative w-full max-w-xs overflow-hidden rounded-2xl border bg-cosmic-surface p-6 text-center', deck.border, deck.glow)}
      >
        <span aria-hidden className={cn('pointer-events-none absolute -right-3 -top-6 select-none font-display text-8xl font-black opacity-10', deck.accent)}>
          {deck.glyph}
        </span>
        <p className={cn('font-mono text-[10px] uppercase tracking-[0.4em]', deck.accent)}>{deck.label}</p>
        {drawer && <p className={cn('mt-1 font-display text-xs font-bold uppercase tracking-widest', playerStyle(idx).text)}>{drawer.name} draws</p>}
        <p className="my-6 font-body text-base leading-relaxed text-white">{entry.card!.text}</p>
        <p className="font-mono text-[9px] uppercase tracking-widest text-slate-500">Tap to dismiss</p>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/5">
          <div ref={timer} className={cn('h-full origin-left', deck.accent, 'bg-current')} />
        </div>
      </div>
    </div>
  )
}
