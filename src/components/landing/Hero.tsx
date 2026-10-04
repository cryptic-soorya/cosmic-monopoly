'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { cosmicButtonClass } from '@/components/ui/CosmicButton'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { SplitTitle } from './SplitTitle'

gsap.registerPlugin(ScrollTrigger, useGSAP)

// three.js can't run on the server, so the star field is client-only and loads in its own chunk.
// Until it streams in, the CSS nebula behind it already makes the hero look intentional.
const WarpField = dynamic(() => import('./WarpField'), { ssr: false })

export function Hero() {
  const root = useRef<HTMLElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const [inView, setInView] = useState(true)

  // Stop rendering WebGL once the hero is scrolled out of view: the rest of the page doesn't need it.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Scrubbed exit: as you scroll away the copy drifts up and fades, the star field falls back.
  useGSAP(
    () => {
      if (reduced) return
      gsap
        .timeline({ scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } })
        .to(copy.current, { y: -140, opacity: 0, ease: 'none' }, 0)
        .to(field.current, { scale: 1.2, opacity: 0.2, ease: 'none' }, 0)
    },
    { scope: root, dependencies: [reduced] },
  )

  // Entrance for everything except the title (SplitTitle owns that one)
  useGSAP(
    () => {
      if (reduced) return
      gsap.from('[data-hero-in]', { y: 24, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.18, delay: 1.1 })
    },
    { scope: root, dependencies: [reduced] },
  )

  return (
    <section ref={root} className="relative flex min-h-screen items-center justify-center overflow-hidden px-6">
      <div aria-hidden className="pointer-events-none absolute -left-[10%] -top-[10%] size-[55vw] rounded-full bg-cosmic-nebula/30 blur-[140px]" />
      <div aria-hidden className="pointer-events-none absolute -right-[5%] top-[35%] size-[45vw] rounded-full bg-cosmic-ion/20 blur-[140px]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-[20%] left-[30%] size-[45vw] rounded-full bg-cosmic-nova/20 blur-[140px]" />

      <div ref={field} className="absolute inset-0">
        <WarpField animate={!reduced && inView} />
      </div>

      <div ref={copy} className="relative z-10 mx-auto flex max-w-4xl flex-col items-center gap-7 pt-16 text-center">
        {/* Title glow lives behind the text, not on it: each word is an overflow-hidden mask that would clip a text-shadow into a box */}
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-[38%] -z-10 h-56 w-[85%] -translate-x-1/2 rounded-full bg-cosmic-nebula/30 blur-[90px]" />
        <p data-hero-in className="font-mono text-[10px] uppercase tracking-[0.25em] text-cosmic-ion sm:text-[11px] sm:tracking-[0.4em]">
          ◆ Multiplayer · 2–5 players · AI rivals
        </p>

        <SplitTitle
          lines={['Cosmic', 'Monopoly']}
          delay={0.4}
          className="font-display text-5xl font-black uppercase leading-[1.05] tracking-[0.12em] text-white sm:text-7xl md:text-8xl"
        />

        <p data-hero-in className="max-w-xl text-base leading-relaxed text-slate-400 md:text-lg">
          The universe is yours to own. Roll the dice, claim star systems and bankrupt your friends across a glowing 3D galaxy.
        </p>

        <div data-hero-in className="mt-2 flex flex-col gap-4 sm:flex-row">
          <Link href="/lobby" className={cosmicButtonClass('primary', 'lg')}>
            Play now
          </Link>
          <a href="#how-to-play" className={cosmicButtonClass('ghost', 'lg')}>
            How to play
          </a>
        </div>
      </div>

      <div aria-hidden className="absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">
        Scroll
        <span className="h-10 w-px origin-top animate-pulse bg-gradient-to-b from-cosmic-ion to-transparent" />
      </div>
    </section>
  )
}
