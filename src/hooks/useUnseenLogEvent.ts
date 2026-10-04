import { useState } from 'react'
import type { GameState, LogEntry } from '@/game/types'

// One-shot UI events (card draws, eliminations) are derived from the synced game log: the newest
// matching entry is "unseen" until the viewer dismisses it. The cursor starts at whatever the log
// already holds, so a refresh or reconnect never replays old events. Pure render-time derivation —
// no effect, no extra network message, identical for hot-seat, online and bot turns.
export function useUnseenLogEvent(
  state: GameState,
  matches: (entry: LogEntry) => boolean,
): { entry: LogEntry | null; dismiss: () => void } {
  const latest = findLatest(state.log, matches)
  const [seenId, setSeenId] = useState<string | null>(latest?.id ?? null)

  const entry = latest && latest.id !== seenId ? latest : null
  return { entry, dismiss: () => latest && setSeenId(latest.id) }
}

function findLatest(log: LogEntry[], matches: (entry: LogEntry) => boolean): LogEntry | null {
  for (let i = log.length - 1; i >= 0; i--) if (matches(log[i])) return log[i]
  return null
}
