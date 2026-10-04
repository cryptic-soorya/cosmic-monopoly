'use client'

import { useRef } from 'react'
import dynamic from 'next/dynamic'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { SQUARES } from '@/game/board-data'
import { useReducedMotion } from '@/hooks/useReducedMotion'

gsap.registerPlugin(ScrollTrigger, useGSAP)

const BoardPreviewScene = dynamic(() => import('./BoardPreviewScene'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center">
      <p className="animate-pulse font-display text-xs uppercase tracking-[0.4em] text-cosmic-nebula">Igniting the board…</p>
    </div>
  ),
})

const TOTAL = SQUARES.length

/**
 * Pinned section: while you scroll, the board rotates into view and its 40 tiles light up one by one.
 * ScrollTrigger writes `progress`; the 3D scene reads it every frame. Nothing here goes through React
 * state, so scrolling never re-renders.
 */
export function BoardPreview() {
  const root = useRef<HTMLElement>(null)
  const counter = useRef<HTMLSpanElement>(null)
  const progress = useRef(0)
  const reduced = useReducedMotion()

  useGSAP(
    () => {
      if (reduced) {
        progress.current = 1 // static, fully lit board
        if (counter.current) counter.current.textContent = String(TOTAL)
        return
      }
      ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: '+=160%',
        pin: true,
        scrub: true,
        onUpdate: self => {
          progress.current = self.progress
          if (counter.current) counter.current.textContent = String(Math.round(self.progress * TOTAL))
        },
      })
    },
    { scope: root, dependencies: [reduced] },
  )

  return (
    <section ref={root} className="relative h-screen overflow-hidden">
      <div className="absolute inset-0">
        <BoardPreviewScene progress={progress} />
      </div>

      <div className="pointer-events-none relative z-10 flex h-full flex-col items-center px-6 pt-24 text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-cosmic-ion">The board</p>
        {/* sits in the empty middle of the ring so it never covers a tile */}
        <div className="my-auto pb-24">
          <p className="font-display text-6xl font-black text-white md:text-8xl">
            <span ref={counter} className="text-cosmic-star [text-shadow:var(--glow-star)]">
              0
            </span>
          </p>
          <p className="mt-3 font-display text-sm uppercase tracking-[0.3em] text-slate-300 md:text-lg">cosmic squares await</p>
        </div>
      </div>
    </section>
  )
}
