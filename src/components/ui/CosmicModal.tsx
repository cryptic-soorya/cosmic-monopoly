'use client'

import { useRef, type ReactNode } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { cn } from '@/lib/cn'

interface CosmicModalProps {
  title: string
  eyebrow?: string
  children: ReactNode
  onClose?: () => void
  wide?: boolean
}

export function CosmicModal({ title, eyebrow, children, onClose, wide }: CosmicModalProps) {
  const panel = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    gsap.from(backdrop.current, { opacity: 0, duration: 0.25 })
    gsap.from(panel.current, { opacity: 0, y: 30, scale: 0.94, duration: 0.45, ease: 'back.out(1.5)' })
  })

  return (
    <div className="fixed inset-0 z-[200] grid place-items-center p-4">
      <div ref={backdrop} className="absolute inset-0 bg-cosmic-void/80 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-label={title}
        className={cn(
          'relative max-h-[90dvh] w-full overflow-y-auto rounded-2xl border border-[var(--cosmic-border-bright)]',
          'bg-cosmic-deep/95 p-4 shadow-[var(--glow-nebula)] sm:p-6',
          wide ? 'max-w-3xl' : 'max-w-md',
        )}
      >
        {eyebrow && <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.3em] text-cosmic-ion">{eyebrow}</p>}
        <h2 className="mb-5 font-display text-xl font-bold uppercase tracking-widest text-white">{title}</h2>
        {children}
      </div>
    </div>
  )
}
