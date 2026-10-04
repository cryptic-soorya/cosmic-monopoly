'use client'

import { useEffect, useRef } from 'react'
import type { GameState, LogEntry } from '@/game/types'
import { playCue, setSoundEnabled, useSoundEnabled, type Cue } from '@/lib/sound'
import { CosmicButton } from '@/components/ui/CosmicButton'

const CUE_FOR: Partial<Record<LogEntry['type'], Cue>> = {
  roll: 'roll',
  buy: 'buy',
  rent: 'rent',
  card: 'card',
  build: 'build',
  trade: 'trade',
  jail: 'jail',
  bankrupt: 'bankrupt',
}
const MAX_CUES_PER_UPDATE = 3

// Plays a cue for each new log entry. Like the toasts it reads the synced log, so every client hears
// the same events (including other players' and bots' turns) and a refresh never replays history.
export function useSoundEffects(state: GameState) {
  const lastId = useRef<string | null>(state.log.at(-1)?.id ?? null)

  useEffect(() => {
    const log = state.log
    const idx = lastId.current ? log.findIndex(e => e.id === lastId.current) : -1
    const fresh = log.slice(idx + 1)
    lastId.current = log.at(-1)?.id ?? null
    const cues = fresh.flatMap(e => CUE_FOR[e.type] ?? []).slice(-MAX_CUES_PER_UPDATE)
    cues.forEach((cue, i) => setTimeout(() => playCue(cue), i * 350))
  }, [state.log])
}

export function SoundToggle() {
  const on = useSoundEnabled()
  return (
    <CosmicButton variant="ghost" size="sm" aria-pressed={on} onClick={() => setSoundEnabled(!on)}>
      Sound {on ? 'on' : 'off'}
    </CosmicButton>
  )
}
