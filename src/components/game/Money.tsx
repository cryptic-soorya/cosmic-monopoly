'use client'

import { useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { fmtMoney } from './theme'

// Counts up/down to the new value. React only ever renders the initial text; GSAP owns the
// text afterwards, so there is no flash of the final value before the tween starts.
export function Money({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [initial] = useState(value)
  const shown = useRef(value)

  useGSAP(
    () => {
      const el = ref.current
      if (!el || shown.current === value) return
      const counter = { v: shown.current }
      gsap.to(counter, {
        v: value,
        duration: 0.7,
        ease: 'power2.out',
        onUpdate: () => {
          shown.current = counter.v
          el.textContent = fmtMoney(Math.round(counter.v))
        },
        onComplete: () => {
          shown.current = value
          el.textContent = fmtMoney(value)
        },
      })
      gsap.fromTo(el, { scale: 1.25 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' })
    },
    { dependencies: [value] },
  )

  return (
    <span ref={ref} className={className}>
      {fmtMoney(initial)}
    </span>
  )
}
