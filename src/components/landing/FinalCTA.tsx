import Link from 'next/link'
import { cosmicButtonClass } from '@/components/ui/CosmicButton'
import { Reveal } from './Reveal'

export function FinalCTA() {
  return (
    <section className="relative overflow-hidden px-6 py-40 text-center">
      {/* slowly turning accretion-disc glow behind the copy */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[800px] -translate-x-1/2 -translate-y-1/2 animate-[spin_30s_linear_infinite] rounded-full bg-[conic-gradient(from_0deg,var(--cosmic-nebula),var(--cosmic-ion),var(--cosmic-nova),var(--cosmic-star),var(--cosmic-nebula))] opacity-30 blur-[90px] [mask-image:radial-gradient(circle,transparent_18%,black_40%,transparent_70%)]"
      />
      <Reveal className="relative flex flex-col items-center gap-8">
        <h2 className="font-display text-4xl font-black uppercase leading-tight tracking-wide text-white md:text-6xl">
          Ready to conquer
          <br />
          the cosmos?
        </h2>
        <p className="max-w-md text-slate-400">Spin up a room in seconds. No sign-up, just a code and your crew.</p>
        {/* Wrapped so Reveal animates the div: the button's own `transition-all` would fight GSAP's per-frame opacity writes */}
        <div>
          <Link href="/lobby" className={cosmicButtonClass('primary', 'lg', 'animate-ring px-10 py-5 text-base')}>
            Start game
          </Link>
        </div>
      </Reveal>
    </section>
  )
}
