'use client'

import { useEffect, type ReactNode } from 'react'
import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useReducedMotion } from '@/hooks/useReducedMotion'

gsap.registerPlugin(ScrollTrigger)

const LERP = 0.08 // per CLAUDE.md: the "buttery" factor

/**
 * Lenis replaces native scrolling with an eased one. ScrollTrigger must hear about every scroll
 * update, and Lenis is driven from GSAP's ticker so both share a single animation clock (no jitter).
 * Skipped entirely for reduced-motion users: they keep the browser's native scroll.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()

  useEffect(() => {
    if (reduced) return
    const lenis = new Lenis({ lerp: LERP, anchors: true })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (time: number) => lenis.raf(time * 1000) // GSAP gives seconds, Lenis wants ms
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      lenis.destroy()
    }
  }, [reduced])

  return <>{children}</>
}
