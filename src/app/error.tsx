'use client'

import Link from 'next/link'
import { CosmicButton, cosmicButtonClass } from '@/components/ui/CosmicButton'

// Route-level error boundary: anything that throws while rendering a page lands here instead of a blank screen.
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="max-w-md text-center" role="alert">
        <div className="mx-auto mb-4 size-4 rounded-full bg-cosmic-danger shadow-[var(--glow-danger)]" />
        <h1 className="font-display text-lg font-black uppercase tracking-[0.25em] text-white">Signal lost</h1>
        <p className="mt-3 text-sm text-slate-400">Something went wrong in deep space. Your seat is kept for a short while, so retrying usually puts you back in the game.</p>
        {error.digest && <p className="mt-2 font-mono text-[10px] text-slate-500">ref {error.digest}</p>}
        <div className="mt-6 flex justify-center gap-3">
          <CosmicButton variant="primary" onClick={reset}>Try again</CosmicButton>
          <Link href="/lobby" className={cosmicButtonClass('ghost')}>Back to lobby</Link>
        </div>
      </div>
    </main>
  )
}
