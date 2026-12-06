'use client'

import type { ReactNode } from 'react'
import type { GameState } from '@/game/types'
import { getRentNow } from '@/game/engine'
import { SQUARES } from '@/game/board-data'
import { assetAt, playerIndexOf } from './theme'
import { SquareTile, type Occupant } from './SquareTile'

interface Board2DProps {
  state: GameState
  selectedSquare: number
  onSelectSquare: (squareIndex: number) => void
  children: ReactNode // rendered in the board's center
}

export function Board2D({ state, selectedSquare, onSelectSquare, children }: Board2DProps) {
  const currentId = state.players[state.currentPlayerIndex]?.id ?? null

  const occupantsBySquare = new Map<number, Occupant[]>()
  state.players.forEach((player, index) => {
    if (player.isBankrupt) return
    const list = occupantsBySquare.get(player.position) ?? []
    list.push({ player, index })
    occupantsBySquare.set(player.position, list)
  })

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[calc(100vh-7rem)] rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-void/60 p-1.5 shadow-[var(--glow-nebula)] backdrop-blur-sm">
      <div className="grid size-full grid-cols-[1.45fr_repeat(9,1fr)_1.45fr] grid-rows-[1.45fr_repeat(9,1fr)_1.45fr] gap-[2px]">
        {SQUARES.map(square => {
          const asset = assetAt(state, square.index)
          return (
            <SquareTile
              key={square.index}
              square={square}
              asset={asset}
              ownerIndex={playerIndexOf(state, asset?.ownerId ?? null)}
              ownerPlayer={state.players.find(p => p.id === asset?.ownerId)}
              occupants={occupantsBySquare.get(square.index) ?? []}
              currentId={currentId}
              rent={square.propertyId ? getRentNow(state, square.propertyId) : null}
              selected={selectedSquare === square.index}
              potValue={square.type === 'free_parking' ? state.freeParking : undefined}
              onSelect={onSelectSquare}
            />
          )
        })}

        <div className="relative z-0 col-start-2 col-end-11 row-start-2 row-end-11 overflow-hidden rounded-xl border border-[var(--cosmic-border)] bg-[radial-gradient(circle_at_50%_40%,color-mix(in_srgb,var(--cosmic-nebula)_18%,transparent),transparent_70%)]">
          {children}
        </div>
      </div>
    </div>
  )
}
