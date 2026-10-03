'use client'

import { useState } from 'react'
import type { GameAction, GameState, TradeOffer } from '@/game/types'
import { getAsset } from '@/game/engine'
import { CosmicModal } from '@/components/ui/CosmicModal'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { cn } from '@/lib/cn'
import { GROUP_BG, fmtMoney, playerIndexOf, playerStyle } from './theme'

interface TradeModalProps {
  state: GameState
  proposerId: string
  open: boolean
  onClose: () => void
  onAct: (playerId: string, action: GameAction) => boolean
  // Online play: only the recipient may respond and only the proposer may withdraw. Omitted = hot-seat.
  viewerId?: string
}

type Side = TradeOffer['giving']
const emptySide = (): Side => ({ properties: [], cash: 0, getOutOfJailCards: 0 })

function describe(state: GameState, side: Side): string {
  const parts = side.properties.map(id => getAsset(state, id)?.name ?? id)
  if (side.cash > 0) parts.push(fmtMoney(side.cash))
  if (side.getOutOfJailCards > 0) parts.push(`${side.getOutOfJailCards}× escape card`)
  return parts.length ? parts.join(', ') : 'nothing'
}

export function TradeModal({ state, proposerId, open, onClose, onAct, viewerId }: TradeModalProps) {
  const trade = state.activeTrade
  const others = state.players.filter(p => p.id !== proposerId && !p.isBankrupt)
  const [toId, setToId] = useState<string | null>(null)
  const [giving, setGiving] = useState<Side>(emptySide)
  const [receiving, setReceiving] = useState<Side>(emptySide)

  if (trade) {
    const from = state.players[playerIndexOf(state, trade.fromPlayerId)]
    const to = state.players[playerIndexOf(state, trade.toPlayerId)]
    return (
      <CosmicModal title="Trade proposal" eyebrow={`${from.name} → ${to.name}`}>
        <div className="space-y-3 font-mono text-sm">
          <p><span className="text-cosmic-nova">{from.name} gives:</span> <span className="text-white">{describe(state, trade.giving)}</span></p>
          <p><span className="text-cosmic-ion">{to.name} gives:</span> <span className="text-white">{describe(state, trade.receiving)}</span></p>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-2">
          {(viewerId === undefined || viewerId === to.id) && (
            <>
              <CosmicButton variant="plasma" size="sm" onClick={() => onAct(to.id, { type: 'RESPOND_TO_TRADE', tradeId: trade.id, response: 'accept' })}>
                {viewerId === undefined ? `${to.name} accepts` : 'Accept'}
              </CosmicButton>
              <CosmicButton variant="danger" size="sm" onClick={() => onAct(to.id, { type: 'RESPOND_TO_TRADE', tradeId: trade.id, response: 'reject' })}>
                {viewerId === undefined ? 'Rejects' : 'Reject'}
              </CosmicButton>
            </>
          )}
          {(viewerId === undefined || viewerId === from.id) && (
            <CosmicButton variant="ghost" size="sm" onClick={() => onAct(from.id, { type: 'CANCEL_TRADE' })}>
              Withdraw
            </CosmicButton>
          )}
          {viewerId !== undefined && viewerId !== to.id && viewerId !== from.id && (
            <p className="col-span-3 text-center font-mono text-xs text-slate-500">Waiting for {to.name} to answer</p>
          )}
        </div>
      </CosmicModal>
    )
  }

  if (!open) return null

  const proposer = state.players[playerIndexOf(state, proposerId)]
  const target = others.find(p => p.id === toId) ?? others[0]
  if (!target) return null

  const toggle = (side: Side, set: (s: Side) => void, id: string) =>
    set({ ...side, properties: side.properties.includes(id) ? side.properties.filter(p => p !== id) : [...side.properties, id] })

  const propose = () => {
    const ok = onAct(proposer.id, {
      type: 'PROPOSE_TRADE',
      offer: { fromPlayerId: proposer.id, toPlayerId: target.id, giving, receiving },
    })
    if (ok) {
      setGiving(emptySide())
      setReceiving(emptySide())
    }
  }

  const column = (label: string, ownerId: string, side: Side, set: (s: Side) => void, tone: string) => {
    const owner = state.players[playerIndexOf(state, ownerId)]
    return (
      <div className="min-w-0">
        <p className={cn('mb-2 font-display text-[11px] font-bold uppercase tracking-widest', tone)}>{label}</p>
        <ul className="mb-3 flex max-h-40 flex-col gap-1 overflow-y-auto">
          {owner.properties.length === 0 && <li className="font-mono text-[11px] text-slate-600">No holdings</li>}
          {owner.properties.map(id => {
            const asset = getAsset(state, id)
            if (!asset) return null
            const picked = side.properties.includes(id)
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => toggle(side, set, id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md border px-2 py-1 text-left font-mono text-[11px] transition-colors',
                    picked ? 'border-cosmic-nebula bg-cosmic-nebula/20 text-white' : 'border-[var(--cosmic-border)] text-slate-400 hover:text-white',
                  )}
                >
                  <span className={cn('size-2.5 shrink-0 rounded-sm', 'colorGroup' in asset ? GROUP_BG[asset.colorGroup] : 'bg-slate-300')} />
                  <span className="truncate">{asset.name}</span>
                </button>
              </li>
            )
          })}
        </ul>
        <label className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
          Cash
          <input
            inputMode="numeric"
            value={side.cash || ''}
            placeholder="0"
            onChange={e => set({ ...side, cash: Number(e.target.value.replace(/\D/g, '')) })}
            className="w-24 rounded border border-[var(--cosmic-border)] bg-cosmic-void px-2 py-1 text-white outline-none focus:border-[var(--cosmic-border-bright)]"
          />
        </label>
        {owner.getOutOfJailCards > 0 && (
          <label className="mt-2 flex items-center gap-2 font-mono text-[11px] text-slate-400">
            Escape cards
            <input
              type="number"
              min={0}
              max={owner.getOutOfJailCards}
              value={side.getOutOfJailCards}
              onChange={e => set({ ...side, getOutOfJailCards: Math.max(0, Number(e.target.value)) })}
              className="w-16 rounded border border-[var(--cosmic-border)] bg-cosmic-void px-2 py-1 text-white"
            />
          </label>
        )}
      </div>
    )
  }

  return (
    <CosmicModal title="Open a trade" eyebrow={`${proposer.name} proposes`} onClose={onClose} wide>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Trade with</span>
        {others.map(p => {
          const idx = playerIndexOf(state, p.id)
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => { setToId(p.id); setReceiving(emptySide()) }}
              className={cn(
                'rounded-lg border px-3 py-1 font-mono text-xs transition-colors',
                p.id === target.id ? `${playerStyle(idx).border} bg-white/10 text-white` : 'border-[var(--cosmic-border)] text-slate-400 hover:text-white',
              )}
            >
              {p.name}
            </button>
          )
        })}
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        {column(`${proposer.name} gives`, proposer.id, giving, setGiving, 'text-cosmic-nova')}
        {column(`${target.name} gives`, target.id, receiving, setReceiving, 'text-cosmic-ion')}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <CosmicButton variant="ghost" onClick={onClose}>Close</CosmicButton>
        <CosmicButton variant="primary" onClick={propose}>Send proposal</CosmicButton>
      </div>
    </CosmicModal>
  )
}
