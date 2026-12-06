'use client'

import type { GameAction, GameState } from '@/game/types'
import { SQUARES } from '@/game/board-data'
import { getRentNow } from '@/game/engine'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { cn } from '@/lib/cn'
import { GROUP_BG, GROUP_LABEL, assetAt, fmtMoney, playerIndexOf, playerStyle } from './theme'

interface InspectorProps {
  state: GameState
  squareIndex: number
  legal: GameAction[]
  onAct: (action: GameAction) => void
}

const RENT_LABELS = ['Base', '1 house', '2 houses', '3 houses', '4 houses', 'Hotel']
const RAIL_RENTS = [25, 50, 100, 200]

export function Inspector({ state, squareIndex, legal, onAct }: InspectorProps) {
  const square = SQUARES[squareIndex]
  const asset = assetAt(state, squareIndex)
  const ownerIdx = playerIndexOf(state, asset?.ownerId ?? null)
  const owner = ownerIdx >= 0 ? state.players[ownerIdx] : null
  const squareId = square.propertyId

  const canDo = (type: GameAction['type']) =>
    !!squareId && legal.some(a => 'squareId' in a && a.type === type && a.squareId === squareId)

  const property = asset && 'colorGroup' in asset ? asset : null
  const rentNow = squareId ? getRentNow(state, squareId) : null
  const level = property ? (property.hasHotel ? 5 : property.houses) : -1

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--cosmic-border)] bg-cosmic-deep/70 backdrop-blur">
      {property && <div className={cn('h-2', GROUP_BG[property.colorGroup])} />}
      <div className="p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-cosmic-ion">
          #{squareIndex} · {property ? GROUP_LABEL[property.colorGroup] : square.type.replace(/_/g, ' ')}
        </p>
        <h3 className="mt-1 font-display text-base font-bold uppercase tracking-widest text-white">{square.name}</h3>

        {asset ? (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-xs">
              <dt className="text-slate-500">Price</dt>
              <dd className="text-right text-cosmic-star">{fmtMoney(asset.price)}</dd>
              <dt className="text-slate-500">Mortgage</dt>
              <dd className="text-right text-slate-300">{fmtMoney(asset.mortgageValue)}</dd>
              {property && (
                <>
                  <dt className="text-slate-500">Build cost</dt>
                  <dd className="text-right text-cosmic-plasma">{fmtMoney(property.houseCost)}</dd>
                </>
              )}
              {rentNow != null && (
                <>
                  <dt className="font-bold text-cosmic-danger">Rent now</dt>
                  <dd className="text-right font-bold text-cosmic-danger">{fmtMoney(rentNow)}</dd>
                </>
              )}
              <dt className="text-slate-500">Owner</dt>
              <dd className={cn('text-right', owner ? playerStyle(ownerIdx).text : 'text-slate-600')}>
                {owner ? owner.name : 'Unclaimed'}
                {asset.isMortgaged && ' · mortgaged'}
              </dd>
            </dl>

            {property && (
              <ul className="mt-3 space-y-0.5 font-mono text-[11px]">
                {property.rents.map((rent, i) => (
                  <li
                    key={i}
                    className={cn(
                      'flex justify-between rounded px-2 py-0.5',
                      i === level ? 'bg-cosmic-nebula/25 text-white' : 'text-slate-500',
                    )}
                  >
                    <span>{RENT_LABELS[i]}</span>
                    <span>{fmtMoney(rent)}</span>
                  </li>
                ))}
              </ul>
            )}
            {!property && squareId && (
              <p className="mt-3 font-mono text-[11px] text-slate-500">
                {squareId.includes('warp-gate')
                  ? `Rent ${RAIL_RENTS.map(fmtMoney).join(' / ')} by gates owned`
                  : 'Rent 4× dice (1 utility) or 10× dice (both)'}
              </p>
            )}

            {(canDo('BUILD_HOUSE') || canDo('BUILD_HOTEL') || canDo('SELL_HOUSE') || canDo('SELL_HOTEL') || canDo('MORTGAGE_PROPERTY') || canDo('UNMORTGAGE_PROPERTY')) && squareId && (
              <div className="mt-4 flex flex-wrap gap-2">
                {canDo('BUILD_HOUSE') && (
                  <CosmicButton variant="plasma" size="sm" onClick={() => onAct({ type: 'BUILD_HOUSE', squareId })}>+ House</CosmicButton>
                )}
                {canDo('BUILD_HOTEL') && (
                  <CosmicButton variant="plasma" size="sm" onClick={() => onAct({ type: 'BUILD_HOTEL', squareId })}>+ Hotel</CosmicButton>
                )}
                {canDo('SELL_HOUSE') && (
                  <CosmicButton variant="ghost" size="sm" onClick={() => onAct({ type: 'SELL_HOUSE', squareId })}>− House</CosmicButton>
                )}
                {canDo('SELL_HOTEL') && (
                  <CosmicButton variant="ghost" size="sm" onClick={() => onAct({ type: 'SELL_HOTEL', squareId })}>− Hotel</CosmicButton>
                )}
                {canDo('MORTGAGE_PROPERTY') && (
                  <CosmicButton variant="ghost" size="sm" onClick={() => onAct({ type: 'MORTGAGE_PROPERTY', squareId })}>Mortgage</CosmicButton>
                )}
                {canDo('UNMORTGAGE_PROPERTY') && (
                  <CosmicButton variant="star" size="sm" onClick={() => onAct({ type: 'UNMORTGAGE_PROPERTY', squareId })}>Unmortgage</CosmicButton>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="mt-3 font-mono text-xs text-slate-500">Not an ownable square.</p>
        )}
      </div>
    </section>
  )
}
