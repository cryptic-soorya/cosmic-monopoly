'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import type { GameState, LogEntry } from '@/game/types'
import { useUnseenLogEvent } from '@/hooks/useUnseenLogEvent'
import { TokenOrb } from './TokenOrb'
import { playerIndexOf } from './theme'

const SHOW_S = 3.6
const PARTICLES = 28
const isBankruptcy = (e: LogEntry) => e.type === 'bankrupt' && e.playerId !== null

// Full-screen "eliminated" moment: the player's orb implodes, then bursts into particles.
export function BankruptcyOverlay({ state }: { state: GameState }) {
  const { entry, dismiss } = useUnseenLogEvent(state, isBankruptcy)
  const idx = entry ? playerIndexOf(state, entry.playerId) : -1
  if (!entry || idx < 0) return null
  return <Collapse key={entry.id} state={state} entry={entry} index={idx} onDone={dismiss} />
}

function Collapse({ state, entry, index, onDone }: { state: GameState; entry: LogEntry; index: number; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const orb = useRef<HTMLDivElement>(null)
  const burst = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const player = state.players[index]

  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.delayedCall(SHOW_S, onDone)
        return
      }
      const dots = gsap.utils.toArray<HTMLElement>('[data-particle]', burst.current)
      gsap
        .timeline({ onComplete: onDone })
        .from(root.current, { opacity: 0, duration: 0.25 })
        .fromTo(orb.current, { scale: 1.6 }, { scale: 0.05, rotation: 540, duration: 1, ease: 'power3.in' })
        .set(orb.current, { opacity: 0 })
        .fromTo(
          dots,
          { x: 0, y: 0, scale: 1, opacity: 1 },
          {
            x: () => gsap.utils.random(-260, 260),
            y: () => gsap.utils.random(-260, 260),
            scale: () => gsap.utils.random(0.2, 1.4),
            opacity: 0,
            duration: 1.1,
            ease: 'power2.out',
            stagger: { amount: 0.1, from: 'random' },
          },
          '<',
        )
        .from(text.current, { opacity: 0, y: 24, duration: 0.5, ease: 'power2.out' }, '<0.1')
        .to(root.current, { opacity: 0, duration: 0.5 }, SHOW_S - 0.5)
    },
    { scope: root },
  )

  return (
    <div ref={root} className="fixed inset-0 z-[210] grid cursor-pointer place-items-center bg-cosmic-void/85 p-4 backdrop-blur-sm" onClick={onDone} role="alert">
      <div className="relative flex flex-col items-center gap-8">
        <div className="relative grid size-24 place-items-center">
          <div ref={orb}>
            <TokenOrb player={player} index={index} size="md" />
          </div>
          <div ref={burst} aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
            {Array.from({ length: PARTICLES }, (_, i) => (
              <span key={i} data-particle className="absolute size-1.5 rounded-full bg-cosmic-danger shadow-[0_0_10px_var(--cosmic-danger)]" />
            ))}
          </div>
        </div>
        <div ref={text} className="text-center">
          <p className="font-mono text-[10px] uppercase tracking-[0.5em] text-cosmic-danger">Signal lost</p>
          <h2 className="mt-2 font-display text-3xl font-black uppercase tracking-[0.2em] text-white">{player.name} has been eliminated</h2>
          <p className="mt-3 font-body text-sm text-slate-400">{entry.message}</p>
        </div>
      </div>
    </div>
  )
}
