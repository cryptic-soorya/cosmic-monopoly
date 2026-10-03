'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import type { Player } from '@/game/types'
import { cn } from '@/lib/cn'
import { playerStyle, TOKEN_GLYPH } from './theme'

interface TokenOrbProps {
  player: Player
  index: number
  size?: 'xs' | 'sm' | 'md'
  arrive?: boolean
  active?: boolean
}

const SIZES = { xs: 'size-3.5 text-[7px]', sm: 'size-5 text-[9px]', md: 'size-8 text-sm' }

export function TokenOrb({ player, index, size = 'sm', arrive = false, active = false }: TokenOrbProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const style = playerStyle(index)

  // Tokens remount on every tile they land on, so the entrance doubles as the "arrival" pop
  useGSAP(() => {
    if (!arrive) return
    gsap.fromTo(ref.current, { scale: 2.2, opacity: 0.2 }, { scale: 1, opacity: 1, duration: 0.55, ease: 'back.out(2.2)' })
  })

  return (
    <span
      ref={ref}
      title={player.name}
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-bold text-cosmic-void',
        style.dot,
        style.glow,
        SIZES[size],
        active && 'animate-ring',
        player.inJail && 'outline-2 outline-dashed outline-offset-1 outline-white/70',
      )}
    >
      {TOKEN_GLYPH[player.token]}
    </span>
  )
}
