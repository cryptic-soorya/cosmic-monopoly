'use client'

import { useState } from 'react'
import { CosmicButton } from '@/components/ui/CosmicButton'

// The board and its HUD read best wide. CSS alone decides when this shows (small + portrait), so there is no
// resize listener; the only state is whether the viewer has waved it away.
export function RotateHint() {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null
  return (
    <div
      role="note"
      className="hidden items-center justify-between gap-3 rounded-lg border border-[var(--cosmic-border-bright)] bg-cosmic-deep/90 px-3 py-2 max-md:portrait:flex"
    >
      <p className="font-mono text-[11px] text-slate-300">Rotate your device to landscape for the best view.</p>
      <CosmicButton variant="ghost" size="sm" onClick={() => setDismissed(true)}>Got it</CosmicButton>
    </div>
  )
}
