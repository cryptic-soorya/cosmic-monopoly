'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { cn } from '@/lib/cn'

// Pip layouts on a 3×3 grid (indexes 0–8, row-major)
const PIPS: Record<number, number[]> = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
}

function Die({ value, dim }: { value: number; dim: boolean }) {
  const pips = PIPS[value] ?? []
  return (
    <div
      data-die
      className={cn(
        'grid size-14 grid-cols-3 grid-rows-3 gap-1 rounded-xl border p-2 transition-opacity',
        'border-[var(--cosmic-border-bright)] bg-gradient-to-br from-cosmic-surface to-cosmic-deep shadow-[var(--glow-nebula)]',
        dim && 'opacity-40',
      )}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={cn('rounded-full', pips.includes(i) ? 'bg-white shadow-[0_0_6px_white]' : 'bg-transparent')} />
      ))}
    </div>
  )
}

interface DiceProps {
  dice: [number, number]
  rollCount: number
  hasRolled: boolean
}

export function Dice({ dice, rollCount, hasRolled }: DiceProps) {
  const scope = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      if (rollCount === 0) return
      gsap.fromTo(
        '[data-die]',
        { rotation: -540, scale: 0.3, y: -40, opacity: 0.2 },
        { rotation: 0, scale: 1, y: 0, opacity: 1, duration: 0.8, ease: 'back.out(1.7)', stagger: 0.09 },
      )
    },
    { scope, dependencies: [rollCount] },
  )

  return (
    <div ref={scope} className="flex items-center gap-4">
      <Die value={dice[0]} dim={!hasRolled} />
      <Die value={dice[1]} dim={!hasRolled} />
    </div>
  )
}
