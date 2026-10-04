'use client'

import type { GameState } from '@/game/types'
import { rankPlayers } from '@/game/ranking'
import { CosmicModal } from '@/components/ui/CosmicModal'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { cn } from '@/lib/cn'
import { TokenOrb } from './TokenOrb'
import { fmtMoney, playerStyle } from './theme'

export function GameOverSummary({ state, actionLabel, onAction }: { state: GameState; actionLabel: string; onAction: () => void }) {
  const standings = rankPlayers(state)
  const winner = standings[0]?.player

  return (
    <CosmicModal title="Universe conquered" eyebrow="Game over" wide>
      <p className="mb-5 font-body text-slate-300">
        {winner ? <><span className="font-bold text-cosmic-star">{winner.name}</span> owns the cosmos</> : 'Nobody owns the cosmos'} after {state.turnCount} {state.turnCount === 1 ? 'turn' : 'turns'}.
      </p>

      <ol className="mb-6 space-y-2">
        {standings.map(({ player, index, rank, worth }) => {
          const style = playerStyle(index)
          return (
            <li
              key={player.id}
              className={cn(
                'flex items-center gap-3 rounded-xl border bg-cosmic-surface/60 px-4 py-3',
                rank === 1 ? `${style.border} ${style.glow}` : 'border-[var(--cosmic-border)]',
                player.isBankrupt && 'opacity-60',
              )}
            >
              <span className={cn('w-6 text-center font-display text-lg font-black', rank === 1 ? 'text-cosmic-star' : 'text-slate-500')}>{rank}</span>
              <TokenOrb player={player} index={index} size="md" />
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-display text-xs font-bold uppercase tracking-widest', style.text)}>{player.name}</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                  {player.isBankrupt ? 'Collapsed' : `${player.properties.length} holdings · ${fmtMoney(player.cash)} cash`}
                </p>
              </div>
              <p className="font-mono text-sm font-bold text-cosmic-star">{player.isBankrupt ? '—' : fmtMoney(worth)}</p>
            </li>
          )
        })}
      </ol>

      <CosmicButton variant="primary" className="w-full" onClick={onAction}>
        {actionLabel}
      </CosmicButton>
    </CosmicModal>
  )
}
