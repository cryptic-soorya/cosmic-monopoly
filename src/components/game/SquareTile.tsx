'use client'

import { memo } from 'react'
import type { Player, Square } from '@/game/types'
import { cn } from '@/lib/cn'
import { GROUP_BG, TOKEN_GLYPH, fmtMoney, playerStyle, squareSide, squareToGrid, type Asset } from './theme'
import { TokenOrb } from './TokenOrb'

export interface Occupant {
  player: Player
  index: number
}

interface SquareTileProps {
  square: Square
  asset?: Asset
  ownerIndex: number
  /** the owner, for the solid flag badge (colour alone was too easy to confuse with the group bands) */
  ownerPlayer?: Player
  occupants: Occupant[]
  currentId: string | null
  /** current rent on an owned, unmortgaged tile; replaces the price */
  rent?: number | null
  selected: boolean
  potValue?: number
  onSelect: (squareIndex: number) => void
}

const SPECIAL_GLYPH: Partial<Record<Square['type'], { glyph: string; color: string }>> = {
  go: { glyph: '➤', color: 'text-cosmic-plasma' },
  jail: { glyph: '⛓', color: 'text-cosmic-danger' },
  free_parking: { glyph: '✦', color: 'text-cosmic-star' },
  go_to_jail: { glyph: '⚠', color: 'text-cosmic-danger' },
  chance: { glyph: '?', color: 'text-cosmic-nova' },
  community_chest: { glyph: '◈', color: 'text-cosmic-ion' },
  tax: { glyph: '◆', color: 'text-cosmic-star' },
  railroad: { glyph: '⌬', color: 'text-slate-200' },
  utility: { glyph: '☄', color: 'text-cosmic-ion' },
}

// The color band always sits on the edge facing the board's center
const SIDE_LAYOUT: Record<string, string> = {
  bottom: 'flex-col',
  top: 'flex-col-reverse',
  left: 'flex-row-reverse',
  right: 'flex-row',
  corner: 'flex-col',
}

// Thick solid bar hugging the edge that faces away from the board's centre
const OWNER_STRIP: Record<string, string> = {
  bottom: 'inset-x-0 bottom-0 h-[5px]',
  top: 'inset-x-0 top-0 h-[5px]',
  left: 'inset-y-0 left-0 w-[5px]',
  right: 'inset-y-0 right-0 w-[5px]',
  corner: 'inset-x-0 bottom-0 h-[5px]',
}

function SquareTileBase({ square, asset, ownerIndex, ownerPlayer, occupants, currentId, rent, selected, potValue, onSelect }: SquareTileProps) {
  const side = squareSide(square.index)
  const { row, col } = squareToGrid(square.index)
  const isProperty = asset && 'colorGroup' in asset
  const special = SPECIAL_GLYPH[square.type]
  const owner = ownerIndex >= 0 ? playerStyle(ownerIndex) : null
  const buildings = isProperty ? (asset.hasHotel ? 5 : asset.houses) : 0
  const vertical = side === 'left' || side === 'right'

  return (
    <button
      type="button"
      onClick={() => onSelect(square.index)}
      aria-label={square.name}
      style={{ gridRow: row, gridColumn: col }}
      className={cn(
        'group relative flex min-h-0 min-w-0 overflow-hidden rounded-[3px] border text-left transition-all duration-200',
        'border-[var(--cosmic-border)] bg-cosmic-deep/80 hover:z-10 hover:scale-[1.06] hover:border-[var(--cosmic-border-bright)]',
        SIDE_LAYOUT[side],
        owner && `${owner.tint} ring-1 ring-inset ${owner.ring}`,
        selected && 'z-10 scale-[1.06] border-white shadow-[var(--glow-nebula)]',
        asset?.isMortgaged && 'saturate-50',
      )}
    >
      {/* solid owner strip on the outer edge, away from the colour band */}
      {owner && (
        <span className={cn('pointer-events-none absolute z-[1]', owner.dot, OWNER_STRIP[side])} />
      )}
      {/* mortgaged: hatched overlay instead of fading the tile, so the owner stays readable */}
      {asset?.isMortgaged && (
        <span className="pointer-events-none absolute inset-0 z-[1] bg-[repeating-linear-gradient(135deg,transparent_0_4px,rgb(0_0_0/0.5)_4px_8px)]" />
      )}
      {isProperty && (
        <span className={cn('relative flex shrink-0 items-center justify-center gap-px', GROUP_BG[asset.colorGroup], vertical ? 'w-[24%] flex-col' : 'h-[24%]')}>
          {buildings === 5 ? (
            <span className="size-2 rotate-45 rounded-[1px] bg-cosmic-danger shadow-[var(--glow-danger)]" />
          ) : (
            Array.from({ length: buildings }, (_, i) => (
              <span key={i} className="size-1.5 rounded-[1px] bg-cosmic-void/80 ring-1 ring-cosmic-plasma" />
            ))
          )}
        </span>
      )}

      <span className="relative flex min-h-0 min-w-0 flex-1 flex-col items-center justify-between p-[3px] text-center">
        {special && (
          <span className={cn('font-display leading-none', special.color, side === 'corner' ? 'text-[clamp(14px,2vw,26px)]' : 'text-[clamp(10px,1.2vw,16px)]')}>
            {special.glyph}
          </span>
        )}
        <span className="font-body text-[clamp(5.5px,0.62vw,9px)] font-semibold uppercase leading-[1.1] tracking-wide text-slate-200">
          {square.type === 'free_parking' && potValue ? `Pot ${fmtMoney(potValue)}` : square.name}
        </span>
        {asset && (rent != null ? (
          <span className="font-mono text-[clamp(5.5px,0.62vw,9px)] font-bold text-cosmic-danger">Rent {fmtMoney(rent)}</span>
        ) : (
          <span className="font-mono text-[clamp(5.5px,0.62vw,9px)] text-cosmic-star">{fmtMoney(asset.price)}</span>
        ))}
        {asset?.isMortgaged && (
          <span className="relative z-[2] rounded-sm bg-cosmic-danger px-0.5 font-mono text-[clamp(5px,0.55vw,8px)] font-bold uppercase leading-tight text-white">
            mortgaged
          </span>
        )}
        {owner && ownerPlayer && (
          <span
            title={`Owned by ${ownerPlayer.name}`}
            className={cn('absolute right-px top-px z-[2] grid size-[clamp(8px,1vw,14px)] place-items-center rounded-full font-bold leading-none text-cosmic-void text-[clamp(5px,0.6vw,9px)]', owner.dot)}
          >
            {TOKEN_GLYPH[ownerPlayer.token]}
          </span>
        )}

        {occupants.length > 0 && (
          <span className="absolute inset-x-0 bottom-0.5 flex flex-wrap items-center justify-center gap-px">
            {occupants.map(o => (
              <TokenOrb key={o.player.id} player={o.player} index={o.index} size="xs" arrive active={o.player.id === currentId} />
            ))}
          </span>
        )}
      </span>
    </button>
  )
}

export const SquareTile = memo(SquareTileBase)
