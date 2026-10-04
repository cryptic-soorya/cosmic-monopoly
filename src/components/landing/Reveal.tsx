'use client'

import { useRef, type ReactNode } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { cn } from '@/lib/cn'

gsap.registerPlugin(ScrollTrigger, useGSAP)

export type RevealFrom = 'bottom' | 'left' | 'bottom-left'

const OFFSETS: Record<RevealFrom, { x: number; y: number }> = {
  bottom: { x: 0, y: 60 },
  left: { x: -120, y: 0 },
  'bottom-left': { x: -80, y: 70 },
}

interface RevealProps {
  children: ReactNode
  className?: string
  from?: RevealFrom
  /** seconds between each direct child starting */
  stagger?: number
}

/**
 * Wrap anything in <Reveal>: its direct children fly in one after another when it scrolls into view.
 * `start: 'top 85%'` fires once the wrapper's top edge is 85% of the way down the viewport.
 * With reduced motion the children simply stay put, fully visible.
 */
export function Reveal({ children, className, from = 'bottom', stagger = 0.14 }: RevealProps) {
  const root = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()

  useGSAP(
    () => {
      if (reduced || !root.current) return
      gsap.from(root.current.children, {
        ...OFFSETS[from],
        opacity: 0,
        duration: 1,
        ease: 'power4.out',
        stagger,
        scrollTrigger: { trigger: root.current, start: 'top 85%', once: true },
      })
    },
    { scope: root, dependencies: [reduced, from, stagger] },
  )

  return (
    <div ref={root} className={cn(className)}>
      {children}
    </div>
  )
}
