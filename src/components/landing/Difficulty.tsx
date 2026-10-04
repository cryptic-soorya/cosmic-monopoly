import { Reveal } from './Reveal'

const TIERS = [
  {
    level: 'Easy',
    name: 'Casual Cosmonaut',
    body: 'Plays random legal moves. Buys what it can afford and never builds. A friendly first opponent.',
    accent: 'border-cosmic-plasma/40 text-cosmic-plasma hover:shadow-[var(--glow-plasma)]',
  },
  {
    level: 'Medium',
    name: 'Space Veteran',
    body: 'Plays by the numbers. Weighs returns before buying, builds once it owns a full colour set.',
    accent: 'border-cosmic-star/40 text-cosmic-star hover:shadow-[var(--glow-star)]',
  },
  {
    level: 'Hard',
    name: 'Galactic Overlord',
    body: 'Buys aggressively, builds with a plan, and negotiates trades with an AI that reads the whole board.',
    accent: 'border-cosmic-danger/40 text-cosmic-danger hover:shadow-[var(--glow-danger)]',
  },
]

export function Difficulty() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-32">
      <Reveal>
        <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-cosmic-nova">Pick your rival</p>
        <h2 className="mt-4 font-display text-3xl font-bold uppercase leading-tight tracking-wide text-white md:text-5xl">
          Three kinds of opponent
        </h2>
      </Reveal>

      <Reveal from="left" stagger={0.2} className="mt-14 grid gap-5">
        {TIERS.map((t, i) => (
          <article
            key={t.level}
            className={`flex flex-col gap-4 rounded-2xl border bg-cosmic-deep/80 p-8 transition-shadow duration-300 md:flex-row md:items-center md:gap-10 ${t.accent}`}
          >
            <span className="font-display text-5xl font-black opacity-40 md:w-24">0{i + 1}</span>
            <div className="md:w-72">
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">{t.level}</p>
              <h3 className="mt-1 font-display text-xl font-bold uppercase tracking-wider">{t.name}</h3>
            </div>
            <p className="flex-1 text-sm leading-relaxed text-slate-400">{t.body}</p>
          </article>
        ))}
      </Reveal>
    </section>
  )
}
