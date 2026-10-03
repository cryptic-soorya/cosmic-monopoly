'use client'

import type { GameState } from '@/game/types'
import { getAsset } from '@/game/engine'
import { SQUARES } from '@/game/board-data'
import { cn } from '@/lib/cn'
import { Money } from './Money'
import { TokenOrb } from './TokenOrb'
import { GROUP_BG, fmtMoney, netWorth, playerStyle } from './theme'

interface PlayerRailProps {
  state: GameState
  onSelectSquare: (squareIndex: number) => void
  viewerId?: string // online play: marks the viewer's own panel
}

export function PlayerRail({ state, onSelectSquare, viewerId }: PlayerRailProps) {
  return (
    <div className="flex flex-col gap-3">
      {state.players.map((player, index) => {
        const style = playerStyle(index)
        const isCurrent = index === state.currentPlayerIndex && !player.isBankrupt
        return (
          <section
            key={player.id}
            className={cn(
              'rounded-xl border bg-cosmic-deep/70 p-3 backdrop-blur transition-all duration-300',
              isCurrent ? `${style.border} ${style.glow}` : 'border-[var(--cosmic-border)]',
              player.isBankrupt && 'opacity-35 grayscale',
            )}
          >
            <header className="flex items-center gap-3">
              <TokenOrb player={player} index={index} size="md" active={isCurrent} />
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-display text-xs font-bold uppercase tracking-widest', style.text)}>{player.name}{player.id === viewerId && <span className="ml-2 text-[9px] text-slate-500">(you)</span>}</p>
                <Money value={player.cash} className="font-mono text-base font-bold text-white" />
              </div>
              <div className="flex flex-col items-end gap-1">
                {!player.connected && !player.isBot && !player.isBankrupt && <Badge tone="danger">Offline</Badge>}
                {player.isBankrupt && <Badge tone="danger">Collapsed</Badge>}
                {player.inJail && <Badge tone="danger">Jailed</Badge>}
                {player.getOutOfJailCards > 0 && <Badge tone="plasma">{`Escape ×${player.getOutOfJailCards}`}</Badge>}
              </div>
            </header>

            <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-slate-500">
              Net worth ≈ <span className="text-cosmic-star">{fmtMoney(netWorth(state, player))}</span>
              {' · '}
              {SQUARES[player.position].name}
            </p>

            <ul className="mt-2 flex flex-wrap gap-1">
              {player.properties.length === 0 && <li className="font-mono text-[10px] text-slate-600">No holdings</li>}
              {player.properties.map(id => {
                const asset = getAsset(state, id)
                if (!asset) return null
                const swatch = 'colorGroup' in asset ? GROUP_BG[asset.colorGroup] : asset.id.includes('warp-gate') ? 'bg-white' : 'bg-cosmic-ion'
                const buildings = 'houses' in asset ? (asset.hasHotel ? 5 : asset.houses) : 0
                return (
                  <li key={id}>
                    <button
                      type="button"
                      title={`${asset.name}${asset.isMortgaged ? ' (mortgaged)' : ''}`}
                      onClick={() => onSelectSquare(asset.squareIndex)}
                      className={cn(
                        'relative grid size-6 place-items-center rounded-[4px] border border-white/10 transition-transform hover:scale-125',
                        swatch,
                        asset.isMortgaged && 'opacity-30',
                      )}
                    >
                      {buildings > 0 && (
                        <span className="font-mono text-[9px] font-bold leading-none text-cosmic-void">{buildings === 5 ? 'H' : buildings}</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function Badge({ tone, children }: { tone: 'danger' | 'plasma'; children: string }) {
  return (
    <span
      className={cn(
        'rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider',
        tone === 'danger' ? 'border-cosmic-danger/50 text-cosmic-danger' : 'border-cosmic-plasma/50 text-cosmic-plasma',
      )}
    >
      {children}
    </span>
  )
}
