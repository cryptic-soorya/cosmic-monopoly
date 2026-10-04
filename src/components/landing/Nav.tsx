import Link from 'next/link'
import { cosmicButtonClass } from '@/components/ui/CosmicButton'

export function Nav() {
  return (
    <header className="fixed inset-x-0 top-0 z-[var(--z-ui)] flex items-center justify-between px-6 py-4 backdrop-blur-md">
      <Link href="/" className="flex items-center gap-3">
        <span aria-hidden className="size-4 rounded-full bg-cosmic-nebula shadow-[var(--glow-nebula)]" />
        <span className="font-display text-sm font-bold uppercase tracking-[0.25em] text-white">Cosmic Monopoly</span>
      </Link>
      <nav className="flex items-center gap-5">
        <a href="#how-to-play" className="hidden text-sm text-slate-400 transition-colors hover:text-white sm:block">
          How to play
        </a>
        <Link href="/lobby" className={cosmicButtonClass('primary', 'sm')}>
          Play now
        </Link>
      </nav>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--cosmic-border)] px-6 py-8 font-mono text-xs text-slate-500">
      <span>Cosmic Monopoly</span>
      <span>Built with Next.js · Three.js · GSAP · Partykit</span>
    </footer>
  )
}
