'use client'

import type { ColorGroup, GameAction, GameState } from '@/game/types'
import { getAsset } from '@/game/engine'
import { COLOR_GROUPS } from '@/game/board-data'
import { CosmicModal } from '@/components/ui/CosmicModal'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { cn } from '@/lib/cn'
import { GROUP_BG, GROUP_LABEL, fmtMoney, type Asset } from './theme'

interface AssetsModalProps {
  state: GameState
  playerId: string
  legal: GameAction[]
  onAct: (action: GameAction) => void
  onClose: () => void
}

const buildingLabel = (a: Asset) =>
  'houses' in a ? (a.hasHotel ? 'Hotel' : a.houses > 0 ? `${a.houses} house${a.houses > 1 ? 's' : ''}` : 'No houses') : ''

// One place to build, sell and mortgage: every property you own, grouped by colour.
// Buttons only appear when the rules allow the action right now (your turn, full colour set, enough cash…).
export function AssetsModal({ state, playerId, legal, onAct, onClose }: AssetsModalProps) {
  const player = state.players.find(p => p.id === playerId)
  if (!player) return null

  const isMyTurn = state.players[state.currentPlayerIndex]?.id === playerId
  const can = (type: GameAction['type'], squareId: string) =>
    legal.some(a => 'squareId' in a && a.type === type && a.squareId === squareId)

  const owned = player.properties.map(id => getAsset(state, id)).filter((a): a is Asset => !!a)
  const groups = (Object.keys(COLOR_GROUPS) as ColorGroup[])
    .map(group => ({ group, items: owned.filter(a => 'colorGroup' in a && a.colorGroup === group) }))
    .filter(g => g.items.length > 0)
  const others = owned.filter(a => !('colorGroup' in a))

  const managePhase = ['pre_roll', 'post_roll', 'awaiting_buy', 'debt'].includes(state.turnPhase)

  // Explains why a row has no build / mortgage buttons, mirroring the checks in engine.ts
  const hintFor = (a: Asset): string | null => {
    if (!isMyTurn) return 'Wait for your turn to build or mortgage'
    if (!managePhase) return 'Available before or after you roll'
    if (!('colorGroup' in a)) {
      return a.isMortgaged && player.cash < Math.ceil(a.mortgageValue * 1.1)
        ? `Need ${fmtMoney(Math.ceil(a.mortgageValue * 1.1))} to unmortgage`
        : null
    }
    const sets = (COLOR_GROUPS[a.colorGroup] ?? []).map(id => state.properties[id]).filter(Boolean)
    const label = GROUP_LABEL[a.colorGroup]
    const anyBuildings = sets.some(p => p.houses > 0 || p.hasHotel)
    if (a.isMortgaged) {
      const cost = Math.ceil(a.mortgageValue * 1.1)
      return player.cash < cost ? `Need ${fmtMoney(cost)} to unmortgage` : null
    }
    if (sets.some(p => p.ownerId !== playerId)) return `Own all ${sets.length} ${label} streets to build`
    if (sets.some(p => p.isMortgaged)) return `Unmortgage the other ${label} streets to build`
    const level = (p: typeof a) => (p.hasHotel ? 5 : p.houses)
    if (a.hasHotel) return anyBuildings ? 'Hotel built. Sell it first to mortgage' : null
    if (a.houses === 4 && sets.some(p => level(p) < 4)) return 'Build evenly: every street needs 4 houses before a hotel'
    if (level(a) > Math.min(...sets.map(level))) return 'Build evenly: another street in this set is next'
    const cost = a.houses === 4 ? a.hotelCost : a.houseCost
    if (player.cash < cost) return `Need ${fmtMoney(cost)} to build`
    return null
  }

  const row = (a: Asset, groupDone: boolean) => {
    const hasAction = ['BUILD_HOUSE', 'BUILD_HOTEL', 'SELL_HOUSE', 'SELL_HOTEL', 'MORTGAGE_PROPERTY', 'UNMORTGAGE_PROPERTY']
      .some(t => can(t as GameAction['type'], a.id))
    const hint = hintFor(a)
    const mortgageBlocked = !a.isMortgaged && !can('MORTGAGE_PROPERTY', a.id) && isMyTurn && managePhase && 'colorGroup' in a &&
      (a.houses > 0 || a.hasHotel || (COLOR_GROUPS[a.colorGroup] ?? []).some(id => state.properties[id]?.houses > 0 || state.properties[id]?.hasHotel))
    const note = mortgageBlocked ? 'Sell all houses in this set to mortgage it' : !can('BUILD_HOUSE', a.id) || !hasAction ? hint : null
    return (
    <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--cosmic-border)] bg-cosmic-void/50 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-xs font-bold uppercase tracking-wider text-white">{a.name}</p>
        <p className="font-mono text-[11px] text-slate-400">
          {a.isMortgaged ? 'Mortgaged' : buildingLabel(a) || 'Owned'}
          {'houseCost' in a && groupDone && !a.isMortgaged && ` · build ${fmtMoney(a.houseCost)}`}
        </p>
        {note && <p className="mt-0.5 font-body text-[11px] text-cosmic-star/80">{note}</p>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {can('BUILD_HOUSE', a.id) && <CosmicButton variant="plasma" size="sm" onClick={() => onAct({ type: 'BUILD_HOUSE', squareId: a.id })}>+ House</CosmicButton>}
        {can('BUILD_HOTEL', a.id) && <CosmicButton variant="plasma" size="sm" onClick={() => onAct({ type: 'BUILD_HOTEL', squareId: a.id })}>+ Hotel</CosmicButton>}
        {can('SELL_HOUSE', a.id) && <CosmicButton variant="ghost" size="sm" onClick={() => onAct({ type: 'SELL_HOUSE', squareId: a.id })}>− House</CosmicButton>}
        {can('SELL_HOTEL', a.id) && <CosmicButton variant="ghost" size="sm" onClick={() => onAct({ type: 'SELL_HOTEL', squareId: a.id })}>− Hotel</CosmicButton>}
        {can('MORTGAGE_PROPERTY', a.id) && <CosmicButton variant="ghost" size="sm" onClick={() => onAct({ type: 'MORTGAGE_PROPERTY', squareId: a.id })}>Mortgage +{fmtMoney(a.mortgageValue)}</CosmicButton>}
        {can('UNMORTGAGE_PROPERTY', a.id) && <CosmicButton variant="star" size="sm" onClick={() => onAct({ type: 'UNMORTGAGE_PROPERTY', squareId: a.id })}>Unmortgage</CosmicButton>}
      </div>
    </li>
    )
  }

  return (
    <CosmicModal title="Manage assets" eyebrow={`${player.name} · ${fmtMoney(player.cash)}`} onClose={onClose} wide>
      <p className="mb-4 font-body text-sm text-slate-400">
        {isMyTurn
          ? 'You can build once you own every property of a colour. Build evenly: one house on each before a second.'
          : 'Houses and hotels can only be bought or sold on your own turn.'}
      </p>
      {owned.length === 0 && <p className="font-mono text-sm text-slate-500">You don’t own anything yet.</p>}
      <div className="space-y-4">
        {groups.map(({ group, items }) => {
          const total = COLOR_GROUPS[group].length
          const complete = items.length === total
          return (
            <section key={group}>
              <h3 className="mb-2 flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-slate-300">
                <span className={cn('size-3 rounded-sm', GROUP_BG[group])} />
                {GROUP_LABEL[group]}
                <span className={complete ? 'text-cosmic-plasma' : 'text-slate-500'}>
                  {complete ? '· full set, ready to build' : `· ${items.length} of ${total} owned`}
                </span>
              </h3>
              <ul className="space-y-1.5">{items.map(a => row(a, complete))}</ul>
            </section>
          )
        })}
        {others.length > 0 && (
          <section>
            <h3 className="mb-2 font-mono text-[11px] uppercase tracking-widest text-slate-300">Gates &amp; utilities</h3>
            <ul className="space-y-1.5">{others.map(a => row(a, false))}</ul>
          </section>
        )}
      </div>
      <div className="mt-6 flex justify-end">
        <CosmicButton variant="ghost" onClick={onClose}>Done</CosmicButton>
      </div>
    </CosmicModal>
  )
}
