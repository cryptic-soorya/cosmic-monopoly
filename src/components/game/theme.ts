import type { ColorGroup, GameState, LogEntry, Player, Property, Railroad, TokenType, Utility } from '@/game/types'
import { SQUARES } from '@/game/board-data'
import { getAsset } from '@/game/engine'

export type Asset = Property | Railroad | Utility

// Full literal class names so Tailwind's scanner can see them (no dynamic string building)
export const GROUP_BG: Record<ColorGroup, string> = {
  brown: 'bg-[var(--group-brown)]',
  light_blue: 'bg-[var(--group-light_blue)]',
  pink: 'bg-[var(--group-pink)]',
  orange: 'bg-[var(--group-orange)]',
  red: 'bg-[var(--group-red)]',
  yellow: 'bg-[var(--group-yellow)]',
  green: 'bg-[var(--group-green)]',
  dark_blue: 'bg-[var(--group-dark_blue)]',
}

export const GROUP_LABEL: Record<ColorGroup, string> = {
  brown: 'Brown', light_blue: 'Light Blue', pink: 'Pink', orange: 'Orange',
  red: 'Red', yellow: 'Yellow', green: 'Green', dark_blue: 'Dark Blue',
}

interface PlayerStyle {
  dot: string
  text: string
  ring: string
  tint: string
  border: string
  glow: string
}

export const PLAYER_STYLES: PlayerStyle[] = [
  { dot: 'bg-cosmic-nebula', text: 'text-cosmic-nebula', ring: 'ring-cosmic-nebula', tint: 'bg-cosmic-nebula/15', border: 'border-cosmic-nebula', glow: 'shadow-[var(--glow-nebula)]' },
  { dot: 'bg-cosmic-star', text: 'text-cosmic-star', ring: 'ring-cosmic-star', tint: 'bg-cosmic-star/15', border: 'border-cosmic-star', glow: 'shadow-[var(--glow-star)]' },
  { dot: 'bg-cosmic-nova', text: 'text-cosmic-nova', ring: 'ring-cosmic-nova', tint: 'bg-cosmic-nova/15', border: 'border-cosmic-nova', glow: 'shadow-[var(--glow-nova)]' },
  { dot: 'bg-cosmic-ion', text: 'text-cosmic-ion', ring: 'ring-cosmic-ion', tint: 'bg-cosmic-ion/15', border: 'border-cosmic-ion', glow: 'shadow-[var(--glow-ion)]' },
  { dot: 'bg-cosmic-plasma', text: 'text-cosmic-plasma', ring: 'ring-cosmic-plasma', tint: 'bg-cosmic-plasma/15', border: 'border-cosmic-plasma', glow: 'shadow-[var(--glow-plasma)]' },
  { dot: 'bg-cosmic-danger', text: 'text-cosmic-danger', ring: 'ring-cosmic-danger', tint: 'bg-cosmic-danger/15', border: 'border-cosmic-danger', glow: 'shadow-[var(--glow-danger)]' },
]

export const playerStyle = (index: number): PlayerStyle => PLAYER_STYLES[index % PLAYER_STYLES.length]

// Same order as PLAYER_STYLES — the 3D board reads these CSS variables to colour tokens and owned tiles.
export const PLAYER_COLOR_VARS = [
  '--cosmic-nebula', '--cosmic-star', '--cosmic-nova', '--cosmic-ion', '--cosmic-plasma', '--cosmic-danger',
] as const

export const TOKEN_GLYPH: Record<TokenType, string> = {
  ship: '▲', planet: '●', rocket: '◆', satellite: '■', comet: '✦',
}

export const LOG_STYLE: Record<LogEntry['type'], { glyph: string; color: string }> = {
  roll: { glyph: '⚀', color: 'text-cosmic-ion' },
  move: { glyph: '➤', color: 'text-slate-400' },
  buy: { glyph: '◈', color: 'text-cosmic-star' },
  rent: { glyph: '$', color: 'text-cosmic-danger' },
  card: { glyph: '✧', color: 'text-cosmic-nova' },
  trade: { glyph: '⇄', color: 'text-cosmic-ion' },
  build: { glyph: '▲', color: 'text-cosmic-plasma' },
  bankrupt: { glyph: '✖', color: 'text-cosmic-danger' },
  jail: { glyph: '⛓', color: 'text-cosmic-danger' },
  system: { glyph: '•', color: 'text-slate-500' },
}

export type Side = 'corner' | 'bottom' | 'left' | 'top' | 'right'

export function squareSide(index: number): Side {
  if (index % 10 === 0) return 'corner'
  if (index < 10) return 'bottom'
  if (index < 20) return 'left'
  if (index < 30) return 'top'
  return 'right'
}

// 11×11 grid, GO at bottom-right, travelling clockwise (bottom → left → top → right)
export function squareToGrid(index: number): { row: number; col: number } {
  if (index <= 10) return { row: 11, col: 11 - index }
  if (index <= 20) return { row: 11 - (index - 10), col: 1 }
  if (index <= 30) return { row: 1, col: 1 + (index - 20) }
  return { row: 1 + (index - 30), col: 11 }
}

export function assetAt(state: GameState, squareIndex: number): Asset | undefined {
  const id = SQUARES[squareIndex].propertyId
  return id ? getAsset(state, id) : undefined
}

export function playerIndexOf(state: GameState, playerId: string | null): number {
  return playerId ? state.players.findIndex(p => p.id === playerId) : -1
}

export const fmtMoney = (n: number): string => `$${n.toLocaleString('en-US')}`

export function netWorth(state: GameState, player: Player): number {
  return player.properties.reduce((sum, id) => {
    const asset = getAsset(state, id)
    if (!asset) return sum
    const base = asset.isMortgaged ? asset.mortgageValue : asset.price
    if (!('houses' in asset)) return sum + base
    const buildings = asset.hasHotel ? 5 : asset.houses
    return sum + base + buildings * asset.houseCost
  }, player.cash)
}
