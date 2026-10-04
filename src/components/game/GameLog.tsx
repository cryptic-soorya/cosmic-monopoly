import type { GameState } from '@/game/types'
import { cn } from '@/lib/cn'
import { LOG_STYLE, playerIndexOf, playerStyle } from './theme'

// Newest first, so the latest event is always visible without any scroll management
export function GameLog({ state, limit = 60 }: { state: GameState; limit?: number }) {
  const entries = state.log.slice(-limit).reverse()

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-[var(--cosmic-border)] bg-cosmic-deep/70 backdrop-blur">
      <h3 className="border-b border-[var(--cosmic-border)] px-4 py-2.5 font-display text-[11px] font-bold uppercase tracking-[0.3em] text-slate-400">
        Transmission log
      </h3>
      <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
        {entries.length === 0 && <li className="font-mono text-[11px] text-slate-600">Silence in the void…</li>}
        {entries.map((entry, i) => {
          const log = LOG_STYLE[entry.type]
          const idx = playerIndexOf(state, entry.playerId)
          return (
            <li
              key={entry.id}
              className={cn('flex gap-2 font-body text-xs leading-snug', i === 0 ? 'animate-feed-in font-semibold text-white' : 'text-slate-400')}
            >
              <span className={cn('w-3 shrink-0 text-center font-mono', log.color)}>{log.glyph}</span>
              {/* every line carries its player's colour; older lines are dimmed rather than uncoloured */}
              <span className={cn(idx >= 0 && playerStyle(idx).text, i > 0 && 'opacity-70')}>{entry.message}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
