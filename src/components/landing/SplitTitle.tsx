'use client'

import { useRef } from 'react'
import { gsap } from 'gsap'
import { useGSAP } from '@gsap/react'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { cn } from '@/lib/cn'

gsap.registerPlugin(useGSAP)

interface SplitTitleProps {
  /** one entry per visual line */
  lines: string[]
  className?: string
  /** seconds before the first letter starts */
  delay?: number
}

/**
 * Headline whose letters rise one by one out of a clipped mask. Each word is `overflow-hidden`, so a
 * letter starting at y: 110% is invisible until it slides up into the word's box. The accessible
 * name is the plain text; the animated spans are aria-hidden.
 */
export function SplitTitle({ lines, className, delay = 0.3 }: SplitTitleProps) {
  const root = useRef<HTMLHeadingElement>(null)
  const reduced = useReducedMotion()

  useGSAP(
    () => {
      if (reduced) return
      gsap.from('[data-char]', {
        yPercent: 110,
        rotate: 8,
        duration: 0.9,
        ease: 'power4.out',
        stagger: 0.03,
        delay,
      })
    },
    { scope: root, dependencies: [reduced, delay] },
  )

  return (
    <h1 ref={root} aria-label={lines.join(' ')} className={cn(className)}>
      {lines.map(line => (
        <span key={line} aria-hidden className="block">
          {line.split(' ').map((word, w) => (
            <span key={w} className="inline-block overflow-hidden whitespace-nowrap align-top pb-[0.08em] mr-[0.25em] last:mr-0">
              {word.split('').map((ch, c) => (
                <span key={c} data-char className="inline-block">
                  {ch}
                </span>
              ))}
            </span>
          ))}
        </span>
      ))}
    </h1>
  )
}
