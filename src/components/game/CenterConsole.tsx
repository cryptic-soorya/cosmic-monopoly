'use client'

import { useState } from 'react'
import type { GameAction, GameState } from '@/game/types'
import { getAsset, getPendingPurchase } from '@/game/engine'
import { SQUARES } from '@/game/board-data'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { cn } from '@/lib/cn'
import { Dice } from './Dice'
import { Money } from './Money'
import { TokenOrb } from './TokenOrb'
import { fmtMoney, playerStyle } from './theme'

interface CenterConsoleProps {
  state: GameState
  legal: GameAction[]
  // Debug-only dice override; omit both to hide the control (online play)
  forcedDice?: [number, number] | null
  onForcedDice?: (dice: [number, number] | null) => void
  onAct: (action: GameAction) => void
  // 'board' fills the centre of the 2D board (default); 'hud' is a compact bar under the 3D board,
  // which draws its own title and dice in the scene
  variant?: 'board' | 'hud'
}

function statusLine(state: GameState): string {
  const current = state.players[state.currentPlayerIndex]
  const square = SQUARES[current.position]
  switch (state.turnPhase) {
    case 'pre_roll':
      if (current.inJail) return `${current.name} is held in the Singularity — roll doubles, pay, or use a card`
      return state.doublesCount > 0 ? 'Doubles! Roll again' : `${current.name}, the dice await`
    case 'awaiting_buy': {
      const pending = getPendingPurchase(state)
      const asset = pending ? getAsset(state, pending) : undefined
      return asset ? `Unclaimed: ${asset.name} — ${fmtMoney(asset.price)}` : `Landed on ${square.name}`
    }
    case 'auction':
      return 'Auction in progress'
    case 'post_roll':
      return `Landed on ${square.name} — manage assets or end turn`
    case 'debt': {
      const owed = state.debts.reduce((n, d) => n + d.amount, 0)
      return `${current.name} owes ${fmtMoney(owed)} (has ${fmtMoney(current.cash)}) — mortgage, sell buildings or trade; otherwise declare bankruptcy`
    }
    case 'game_over':
      return 'Game over'
  }
}

const has = (legal: GameAction[], type: GameAction['type']) => legal.some(a => a.type === type)

export function CenterConsole({ state, legal, forcedDice, onForcedDice, onAct, variant = 'board' }: CenterConsoleProps) {
  const [confirmBankrupt, setConfirmBankrupt] = useState(false)
  const current = state.players[state.currentPlayerIndex]
  const style = playerStyle(state.currentPlayerIndex)
  const pending = getPendingPurchase(state)
  const pendingAsset = pending ? getAsset(state, pending) : undefined
  const rollCount = state.log.filter(l => l.type === 'roll').length
  const lastEvent = state.log[state.log.length - 1]

  const canRoll = has(legal, 'ROLL_DICE')
  const canEnd = has(legal, 'END_TURN')

  // Shared by both layouts so the action logic lives in one place
  const buttons = (
      <div className="flex flex-wrap items-center justify-center gap-2">
        {canRoll && (
          <CosmicButton variant="primary" size="lg" onClick={() => onAct({ type: 'ROLL_DICE' })}>
            {current.inJail ? 'Roll for doubles' : 'Roll dice'}
          </CosmicButton>
        )}
        {has(legal, 'BUY_PROPERTY') && pending && pendingAsset && (
          <CosmicButton variant="star" size="lg" onClick={() => onAct({ type: 'BUY_PROPERTY', squareId: pending })}>
            Acquire · {fmtMoney(pendingAsset.price)}
          </CosmicButton>
        )}
        {has(legal, 'DECLINE_PROPERTY') && !has(legal, 'BUY_PROPERTY') && pending && pendingAsset && (
          <CosmicButton variant="star" size="lg" disabled title="Not enough cash">
            Need {fmtMoney(Math.max(0, pendingAsset.price - current.cash))} more
          </CosmicButton>
        )}
        {has(legal, 'DECLINE_PROPERTY') && (
          <CosmicButton variant="ghost" onClick={() => onAct({ type: 'DECLINE_PROPERTY' })}>
            {state.settings.auctionEnabled ? 'Decline → auction' : 'Decline'}
          </CosmicButton>
        )}
        {has(legal, 'PAY_JAIL_FINE') && (
          <CosmicButton variant="star" onClick={() => onAct({ type: 'PAY_JAIL_FINE' })}>
            Pay $50 fine
          </CosmicButton>
        )}
        {has(legal, 'USE_JAIL_CARD') && (
          <CosmicButton variant="plasma" onClick={() => onAct({ type: 'USE_JAIL_CARD' })}>
            Use escape card
          </CosmicButton>
        )}
        {canEnd && (
          <CosmicButton variant="plasma" size="lg" onClick={() => onAct({ type: 'END_TURN' })}>
            End turn
          </CosmicButton>
        )}
        {has(legal, 'DECLARE_BANKRUPTCY') &&
          (confirmBankrupt ? (
            <CosmicButton
              variant="danger"
              size="sm"
              onClick={() => {
                setConfirmBankrupt(false)
                onAct({ type: 'DECLARE_BANKRUPTCY' })
              }}
            >
              Confirm collapse
            </CosmicButton>
          ) : (
            <CosmicButton variant="danger" size="sm" onClick={() => setConfirmBankrupt(true)}>
              Bankrupt
            </CosmicButton>
          ))}
      </div>
  )

  const diceOverride = (
    <>
        {onForcedDice && (
        <label className="flex shrink-0 items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">
          Dice
          <select
            value={forcedDice ? `${forcedDice[0]}-${forcedDice[1]}` : 'random'}
            onChange={e => {
              if (e.target.value === 'random') return onForcedDice(null)
              const [a, b] = e.target.value.split('-').map(Number)
              onForcedDice([a, b])
            }}
            className="rounded border border-[var(--cosmic-border)] bg-cosmic-deep px-1 py-0.5 text-slate-300"
          >
            <option value="random">random</option>
            {[1, 2, 3, 4, 5, 6].flatMap(a => [1, 2, 3, 4, 5, 6].filter(b => b >= a).map(b => (
              <option key={`${a}-${b}`} value={`${a}-${b}`}>{a} + {b}{a === b ? ' (doubles)' : ''}</option>
            )))}
          </select>
        </label>
        )}
    </>
  )

  if (variant === 'hud') {
    return (
      <div className="flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className={cn('flex items-center gap-3 rounded-xl border bg-cosmic-deep/70 px-3 py-2', style.border)}>
            <TokenOrb player={current} index={state.currentPlayerIndex} size="md" active />
            <div className="text-left">
              <p className={cn('font-display text-xs font-bold uppercase tracking-widest', style.text)}>{current.name}</p>
              <Money value={current.cash} className="font-mono text-base font-bold text-white" />
            </div>
          </div>
          <div className="min-w-48 flex-1 text-left">
            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-slate-500">
              Turn {state.turnCount + 1} · <span className="text-cosmic-star">Pot {fmtMoney(state.freeParking)}</span>
              {state.lastRoll && <> · Rolled {state.lastRoll[0]} + {state.lastRoll[1]}</>}
            </p>
            <p aria-live="polite" className="text-balance font-body text-sm text-slate-300">{statusLine(state)}</p>
          </div>
          {buttons}
        </div>
        <div className="flex w-full items-end justify-between gap-2">
          <p className="min-w-0 truncate text-left font-mono text-[10px] text-slate-500">{lastEvent?.message ?? 'Awaiting first move'}</p>
          {diceOverride}
        </div>
      </div>
    )
  }

  return (
    <div className="flex size-full flex-col items-center justify-between gap-2 p-[3%] text-center">
      <div className="flex w-full items-start justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-slate-500">
        <span>Turn {state.turnCount + 1}</span>
        <span className="text-cosmic-star">Pot {fmtMoney(state.freeParking)}</span>
      </div>

      <div className="flex flex-col items-center gap-1">
        <h1 className="bg-gradient-to-r from-cosmic-nebula via-cosmic-nova to-cosmic-ion bg-clip-text font-display text-[clamp(18px,3.2vw,40px)] font-black uppercase tracking-[0.25em] text-transparent">
          Cosmic
        </h1>
        <p className="font-display text-[clamp(7px,0.8vw,11px)] uppercase tracking-[0.6em] text-slate-500">Monopoly</p>
      </div>

      <div className={cn('flex items-center gap-3 rounded-xl border bg-cosmic-deep/70 px-4 py-2 backdrop-blur', style.border)}>
        <TokenOrb player={current} index={state.currentPlayerIndex} size="md" active />
        <div className="text-left">
          <p className={cn('font-display text-sm font-bold uppercase tracking-widest', style.text)}>{current.name}</p>
          <Money value={current.cash} className="font-mono text-lg font-bold text-white" />
        </div>
      </div>

      <Dice dice={state.dice} rollCount={rollCount} hasRolled={state.lastRoll !== null && (state.turnPhase !== 'pre_roll' || state.doublesCount > 0)} />

      <p aria-live="polite" className="min-h-8 max-w-[90%] text-balance font-body text-[clamp(10px,1vw,14px)] text-slate-300">
        {statusLine(state)}
      </p>

      {buttons}

      <div className="flex w-full items-end justify-between gap-2">
        <p className="min-w-0 truncate text-left font-mono text-[10px] text-slate-500">{lastEvent?.message ?? 'Awaiting first move'}</p>
        {diceOverride}
      </div>
    </div>
  )
}
