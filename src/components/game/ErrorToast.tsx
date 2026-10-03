'use client'

import { useEffect } from 'react'
import { useGameStore } from '@/store/gameStore'

// Shows the store's latest error (rejected action, lobby rule, ...) and auto-dismisses it.
export function ErrorToast() {
  const error = useGameStore(s => s.error)
  const setError = useGameStore(s => s.setError)

  // UI-only timer, no game logic
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 3500)
    return () => clearTimeout(t)
  }, [error, setError])

  if (!error) return null
  return (
    <div role="alert" className="fixed bottom-6 left-1/2 z-[300] -translate-x-1/2 animate-feed-in rounded-lg border border-cosmic-danger/60 bg-cosmic-deep px-4 py-2.5 font-mono text-xs text-cosmic-danger shadow-[var(--glow-danger)]">
      {error}
    </div>
  )
}
