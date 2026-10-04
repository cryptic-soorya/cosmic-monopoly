import { Reveal } from './Reveal'

const STEPS = [
  { title: 'Gather your crew', body: 'Create a room, share the code, and add bots to fill any empty seats.' },
  { title: 'Roll and move', body: 'Roll two dice, hop around the 40-square ring and collect $200 every time you pass GO.' },
  { title: 'Claim and build', body: 'Buy unowned systems or send them to auction. Own a whole colour set to grow crystal houses and hotels.' },
  { title: 'Outlast everyone', body: 'Rents drain rivals. Mortgage, trade, or go under. The last player standing owns the galaxy.' },
]

export function HowToPlay() {
  return (
    <section id="how-to-play" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-32">
      <Reveal>
        <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-cosmic-ion">How to play</p>
        <h2 className="mt-4 font-display text-3xl font-bold uppercase leading-tight tracking-wide text-white md:text-5xl">
          Four steps to ruling the stars
        </h2>
      </Reveal>

      <Reveal stagger={0.15} className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <article key={s.title} className="rounded-2xl border border-[var(--cosmic-border)] bg-cosmic-deep/80 p-6">
            <span className="font-display text-3xl font-black text-cosmic-nebula">0{i + 1}</span>
            <h3 className="mt-4 font-display text-sm font-bold uppercase tracking-wider text-white">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{s.body}</p>
          </article>
        ))}
      </Reveal>
    </section>
  )
}
