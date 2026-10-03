// Deterministic positions so server and client render identically (no hydration mismatch)
const STARS = Array.from({ length: 110 }, (_, i) => ({
  size: 1 + (i % 3) * 0.7,
  left: (i * 37.31) % 100,
  top: (i * 61.73) % 100,
  anim: ['animate-twinkle-a', 'animate-twinkle-b', 'animate-twinkle-c'][i % 3],
}))

export function StarField() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-cosmic-void">
      <div className="absolute -inset-1/4 animate-nebula opacity-70 bg-[radial-gradient(ellipse_at_20%_25%,color-mix(in_srgb,var(--cosmic-nebula)_28%,transparent),transparent_55%),radial-gradient(ellipse_at_80%_70%,color-mix(in_srgb,var(--cosmic-nova)_18%,transparent),transparent_55%),radial-gradient(ellipse_at_55%_110%,color-mix(in_srgb,var(--cosmic-ion)_16%,transparent),transparent_50%)]" />
      {STARS.map((star, i) => (
        <span
          key={i}
          className={`absolute rounded-full bg-white ${star.anim}`}
          style={{ width: star.size, height: star.size, left: `${star.left}%`, top: `${star.top}%` }}
        />
      ))}
    </div>
  )
}
