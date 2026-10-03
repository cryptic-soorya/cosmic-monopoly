'use client'

import { useState } from 'react'
import type { GameAction, GameState } from '@/game/types'
import { getAsset } from '@/game/engine'
import { CosmicModal } from '@/components/ui/CosmicModal'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { Money } from './Money'
import { TokenOrb } from './TokenOrb'
import { cn } from '@/lib/cn'
import { fmtMoney, playerIndexOf, playerStyle } from './theme'

interface AuctionModalProps {
  state: GameState
  onAct: (playerId: string, action: GameAction) => boolean
}

export function AuctionModal({ state, onAct }: AuctionModalProps) {
  const auction = state.activeAuction
  const [bidderId, setBidderId] = useState<string | null>(null)
  const [custom, setCustom] = useState('')
  if (!auction) return null

  const asset = getAsset(state, auction.squareId)
  const bidder = state.players.find(p => p.id === (bidderId ?? auction.participants[0])) ?? state.players[0]
  const leaderIdx = playerIndexOf(state, auction.currentBidderId)
  const leader = leaderIdx >= 0 ? state.players[leaderIdx] : null
  const isLeader = auction.currentBidderId === bidder.id

  const bid = (amount: number) => onAct(bidder.id, { type: 'PLACE_BID', amount })

  return (
    <CosmicModal title={asset?.name ?? 'Auction'} eyebrow="Live auction · hot-seat bidding">
      <div className="mb-5 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Current bid</p>
        <Money value={auction.currentBid} className="font-mono text-5xl font-bold text-cosmic-star" />
        <p className={cn('mt-1 font-mono text-xs', leader ? playerStyle(leaderIdx).text : 'text-slate-600')}>
          {leader ? `Held by ${leader.name}` : `No bids · list price ${asset ? fmtMoney(asset.price) : ''}`}
        </p>
      </div>

      <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Bidding as</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {auction.participants.map(id => {
          const idx = playerIndexOf(state, id)
          const p = state.players[idx]
          return (
            <button
              key={id}
              type="button"
              onClick={() => setBidderId(id)}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors',
                id === bidder.id ? `${playerStyle(idx).border} bg-white/10 text-white` : 'border-[var(--cosmic-border)] text-slate-400 hover:text-white',
              )}
            >
              <TokenOrb player={p} index={idx} size="xs" />
              {p.name} · {fmtMoney(p.cash)}
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[10, 50, 100].map(inc => (
          <CosmicButton key={inc} variant="star" size="sm" disabled={isLeader} onClick={() => bid(auction.currentBid + inc)}>
            +{inc}
          </CosmicButton>
        ))}
      </div>

      <form
        className="mt-2 flex gap-2"
        onSubmit={e => {
          e.preventDefault()
          const amount = Number(custom)
          if (Number.isFinite(amount) && amount > 0) bid(Math.floor(amount))
          setCustom('')
        }}
      >
        <input
          inputMode="numeric"
          value={custom}
          onChange={e => setCustom(e.target.value.replace(/\D/g, ''))}
          placeholder="Custom bid"
          className="min-w-0 flex-1 rounded-lg border border-[var(--cosmic-border)] bg-cosmic-void px-3 py-2 font-mono text-sm text-white outline-none focus:border-[var(--cosmic-border-bright)]"
        />
        <CosmicButton type="submit" variant="primary" size="sm" disabled={!custom || isLeader}>Bid</CosmicButton>
      </form>

      <CosmicButton
        variant="ghost"
        className="mt-4 w-full"
        disabled={isLeader}
        onClick={() => onAct(bidder.id, { type: 'PASS_AUCTION' })}
      >
        {bidder.name} passes
      </CosmicButton>
    </CosmicModal>
  )
}
