'use client'

import { useSyncExternalStore } from 'react'

/**
 * Respect the OS "reduce motion" setting. useSyncExternalStore is React's built-in way to subscribe
 * to something outside React (here, a media query) without the effect + setState dance.
 * The server snapshot is `false`, so SSR output always renders the full-motion markup.
 */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(REDUCED_MOTION)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(REDUCED_MOTION).matches, () => false)
}
