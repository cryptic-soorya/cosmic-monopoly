'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import type { GameState, LogEntry } from '@/game/types'
import { useUnseenLogEvent } from '@/hooks/useUnseenLogEvent'

const PARTICLES = 18
const SHOW_S = 1.4
const isTransaction = (e: LogEntry) => e.type === 'buy' || e.type === 'rent'

// A short burst of motes from the middle of the screen: gold when a property is claimed, red when rent is paid.
// Non-blocking (pointer-events-none) and skipped entirely under prefers-reduced-motion.
export function TransactionBurst({ state }: { state: GameState }) {
  const { entry, dismiss } = useUnseenLogEvent(state, isTransaction)
  if (!entry) return null
  return <Burst key={entry.id} kind={entry.type === 'buy' ? 'buy' : 'rent'} onDone={dismiss} />
}

function Burst({ kind, onDone }: { kind: 'buy' | 'rent'; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        onDone()
        return
      }
      const dots = gsap.utils.toArray<HTMLElement>('[data-particle]', root.current)
      gsap.fromTo(
        dots,
        { x: 0, y: 0, scale: 1, opacity: 1 },
        {
          x: () => gsap.utils.random(-220, 220),
          y: () => gsap.utils.random(-220, 220),
          scale: () => gsap.utils.random(0.3, 1.5),
          opacity: 0,
          duration: SHOW_S,
          ease: 'power2.out',
          stagger: { amount: 0.1, from: 'random' },
          onComplete: onDone,
        },
      )
    },
    { scope: root },
  )

  const tone = kind === 'buy' ? 'bg-cosmic-star shadow-[0_0_10px_var(--cosmic-star)]' : 'bg-cosmic-danger shadow-[0_0_10px_var(--cosmic-danger)]'
  return (
    <div ref={root} aria-hidden className="pointer-events-none fixed inset-0 z-[140] grid place-items-center">
      {Array.from({ length: PARTICLES }, (_, i) => (
        <span key={i} data-particle className={`absolute size-1.5 rounded-full ${tone}`} />
      ))}
    </div>
  )
}
