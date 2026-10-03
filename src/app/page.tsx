import Link from 'next/link'

// Deterministic so server and client render identically (no hydration mismatch)
const STARS = Array.from({ length: 80 }, (_, i) => ({
  size: 1 + (i % 3) * 0.75,
  left: (i * 1.618033) % 100,
  top: (i * 2.718281) % 100,
  opacity: 0.1 + (i % 7) * 0.1,
}))

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#020408] relative overflow-hidden">
      {/* Star field */}
      <div className="fixed inset-0 -z-10 pointer-events-none">
        {STARS.map((star, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white"
            style={{
              width: `${star.size}px`,
              height: `${star.size}px`,
              left: `${star.left}%`,
              top: `${star.top}%`,
              opacity: star.opacity,
            }}
          />
        ))}
      </div>

      <div className="flex flex-col items-center gap-6 z-10 text-center px-4">
        {/* Pulsing nebula dot */}
        <div className="w-4 h-4 rounded-full bg-[#8b5cf6] shadow-[0_0_30px_rgba(139,92,246,0.9)] animate-pulse" />

        <h1
          className="text-5xl md:text-7xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-[#8b5cf6] via-[#ec4899] to-[#06b6d4] uppercase leading-tight"
          style={{ fontFamily: "var(--font-orbitron, 'Orbitron', monospace)" }}
        >
          Cosmic Monopoly
        </h1>

        <p
          className="text-slate-400 text-base md:text-lg tracking-[0.3em] uppercase"
          style={{ fontFamily: "var(--font-inter, 'Inter', sans-serif)" }}
        >
          The universe is yours to own
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-4">
          <Link
            href="/lobby"
            className="px-8 py-3 bg-[#8b5cf6] text-white text-sm tracking-widest uppercase rounded-lg shadow-[0_0_20px_rgba(139,92,246,0.4)] hover:shadow-[0_0_30px_rgba(139,92,246,0.7)] transition-shadow font-semibold"
            style={{ fontFamily: "var(--font-orbitron, 'Orbitron', monospace)" }}
          >
            Play Now
          </Link>
          <button
            className="px-8 py-3 border border-[rgba(139,92,246,0.5)] text-[#8b5cf6] text-sm tracking-widest uppercase rounded-lg hover:border-[rgba(139,92,246,0.9)] transition-colors"
            style={{ fontFamily: "var(--font-orbitron, 'Orbitron', monospace)" }}
          >
            How to Play
          </button>
        </div>
      </div>
    </main>
  );
}
