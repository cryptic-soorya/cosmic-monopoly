'use client'

import { useState } from 'react'
import type { GameState, LogEntry } from '@/game/types'
import { cn } from '@/lib/cn'
import { LOG_STYLE, playerIndexOf, playerStyle } from './theme'

const TOAST_TYPES: ReadonlySet<LogEntry['type']> = new Set(['buy', 'rent', 'trade', 'build', 'jail'])
const MAX_VISIBLE = 4

// Brief pop-ups for the events that matter at a glance. Derived from the synced log, so hot-seat,
// online and bot turns all toast the same way. Entries that already existed at mount are skipped,
// so a refresh or reconnect never replays history. Each toast fades itself out with a CSS animation.
export function EventToasts({ state }: { state: GameState }) {
  const [startId] = useState(() => state.log.at(-1)?.id ?? null)

  const startIdx = startId ? state.log.findIndex(e => e.id === startId) : -1
  const fresh = state.log.slice(startIdx + 1).filter(e => TOAST_TYPES.has(e.type)).slice(-MAX_VISIBLE)

  return (
    <div aria-live="polite" className="pointer-events-none fixed right-4 top-4 z-[150] flex w-[min(22rem,calc(100vw-2rem))] flex-col items-end gap-2">
      {fresh.map(entry => {
        const style = LOG_STYLE[entry.type]
        const idx = playerIndexOf(state, entry.playerId)
        return (
          <div
            key={entry.id}
            className="flex w-full animate-toast gap-2 rounded-lg border border-[var(--cosmic-border-bright)] bg-cosmic-deep/95 px-3 py-2 font-body text-xs shadow-[var(--glow-nebula)] backdrop-blur motion-reduce:animate-none"
          >
            <span className={cn('shrink-0 font-mono', style.color)}>{style.glyph}</span>
            <span className={cn(idx >= 0 ? playerStyle(idx).text : 'text-slate-200')}>{entry.message}</span>
          </div>
        )
      })}
    </div>
  )
}
