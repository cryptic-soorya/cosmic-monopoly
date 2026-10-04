import type { ReactNode } from 'react'
import { Reveal } from './Reveal'

// Small decorative icons. Colours come from the Tailwind theme tokens (cosmic-*), never raw hex.
function OrbitIcon() {
  const orbs = [0, 72, 144, 216, 288]
  return (
    <svg viewBox="0 0 64 64" className="size-14" aria-hidden>
      <rect x="22" y="22" width="20" height="20" rx="3" className="fill-cosmic-surface stroke-cosmic-nebula" strokeWidth="1.5" />
      <g className="origin-center animate-[spin_14s_linear_infinite]">
        {orbs.map(deg => (
          <circle key={deg} r="3.2" cx={32 + 24 * Math.cos((deg * Math.PI) / 180)} cy={32 + 24 * Math.sin((deg * Math.PI) / 180)} className="fill-cosmic-star" />
        ))}
      </g>
    </svg>
  )
}

function BrainIcon() {
  return (
    <svg viewBox="0 0 64 64" className="size-14" aria-hidden>
      <rect x="16" y="20" width="32" height="26" rx="6" className="fill-cosmic-surface stroke-cosmic-nova" strokeWidth="1.5" />
      <circle cx="26" cy="33" r="3.5" className="fill-cosmic-nova" />
      <circle cx="38" cy="33" r="3.5" className="fill-cosmic-nova" />
      <path d="M32 20v-7" className="stroke-cosmic-nova" strokeWidth="1.5" />
      <circle cx="32" cy="11" r="3" className="animate-pulse fill-cosmic-ion" />
      <path d="M26 41h12" className="stroke-cosmic-nova" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function LinkedPlanetsIcon() {
  return (
    <svg viewBox="0 0 64 64" className="size-14" aria-hidden>
      <path d="M18 32h28" className="stroke-cosmic-ion" strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="16" cy="32" r="10" className="fill-cosmic-surface stroke-cosmic-ion" strokeWidth="1.5" />
      <circle cx="48" cy="32" r="10" className="fill-cosmic-surface stroke-cosmic-plasma" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="2.6" className="animate-pulse fill-cosmic-star" />
    </svg>
  )
}

const FEATURES: { title: string; body: string; icon: ReactNode; accent: string }[] = [
  {
    title: '5-Player Battles',
    body: 'Fill a room with up to five players. Trade, auction and bankrupt each other across the galaxy.',
    icon: <OrbitIcon />,
    accent: 'hover:border-cosmic-star/60 hover:shadow-[var(--glow-star)]',
  },
  {
    title: 'AI Opponents',
    body: 'Three bot tiers fill empty seats. The hardest one negotiates trades with a language model.',
    icon: <BrainIcon />,
    accent: 'hover:border-cosmic-nova/60 hover:shadow-[var(--glow-nova)]',
  },
  {
    title: 'Real-time Play',
    body: 'Share a room code and play live. Drop out mid-game and a bot holds your seat until you return.',
    icon: <LinkedPlanetsIcon />,
    accent: 'hover:border-cosmic-ion/60 hover:shadow-[var(--glow-ion)]',
  },
]

export function Features() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-32">
      <Reveal>
        <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-cosmic-nebula">Why Cosmic Monopoly</p>
        <h2 className="mt-4 max-w-2xl font-display text-3xl font-bold uppercase leading-tight tracking-wide text-white md:text-5xl">
          A board game that feels like a launch
        </h2>
      </Reveal>

      <Reveal from="bottom-left" stagger={0.18} className="mt-14 grid gap-6 md:grid-cols-3">
        {FEATURES.map(f => (
          <article
            key={f.title}
            className={`rounded-2xl border border-[var(--cosmic-border)] bg-cosmic-deep/80 p-8 backdrop-blur transition-[border-color,box-shadow,translate] duration-300 hover:-translate-y-1 ${f.accent}`}
          >
            {f.icon}
            <h3 className="mt-6 font-display text-lg font-bold uppercase tracking-wider text-white">{f.title}</h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">{f.body}</p>
          </article>
        ))}
      </Reveal>
    </section>
  )
}
