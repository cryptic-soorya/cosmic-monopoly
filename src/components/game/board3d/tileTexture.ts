import * as THREE from 'three'
import type { Square } from '@/game/types'
import type { CosmicPalette } from './palette'
import { fmtMoney } from '../theme'

// Draws a square's label (glyph, name, price) onto an offscreen <canvas> and wraps it in a
// THREE.CanvasTexture. 40 tiny canvases are far cheaper than 40 image files and stay in sync
// with board-data.ts automatically.

const PX_PER_UNIT = 256 // texture resolution: 256px per world unit keeps text sharp when zoomed in

// Same glyphs as the 2D board's SquareTile, so both views read the same
const GLYPH: Partial<Record<Square['type'], { glyph: string; color: Exclude<keyof CosmicPalette['css'], 'group'> }>> = {
  go: { glyph: '➤', color: 'plasma' },
  jail: { glyph: '⛓', color: 'danger' },
  free_parking: { glyph: '✦', color: 'star' },
  go_to_jail: { glyph: '⚠', color: 'danger' },
  chance: { glyph: '?', color: 'nova' },
  community_chest: { glyph: '◈', color: 'ion' },
  tax: { glyph: '◆', color: 'star' },
  railroad: { glyph: '⌬', color: 'text' },
  utility: { glyph: '☄', color: 'ion' },
}

export interface TileLabel {
  square: Square
  price?: number
  /** current rent owed by visitors; replaces the price on owned tiles */
  rent?: number
  pot?: number
  /** fraction of the tile depth taken by the colour band (drawn as 3D geometry, so we leave it empty) */
  bandFraction: number
}

/** Greedy word-wrap: returns lines that each fit `maxWidth` in the current ctx font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth || !line) line = test
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

export function makeTileTexture(label: TileLabel, width: number, depth: number, palette: CosmicPalette): THREE.CanvasTexture {
  const w = Math.round(width * PX_PER_UNIT)
  const h = Math.round(depth * PX_PER_UNIT)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')

  const { square } = label
  const corner = square.index % 10 === 0
  const special = GLYPH[square.type]
  const pad = w * 0.08
  // content area starts below the colour band (top of the texture = inner edge of the tile)
  let y = h * label.bandFraction + h * 0.06

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'

  if (special) {
    const size = corner ? w * 0.36 : w * 0.3
    ctx.font = `700 ${size}px ${palette.fonts.display}, system-ui, sans-serif`
    ctx.fillStyle = palette.css[special.color]
    ctx.shadowColor = palette.css[special.color]
    ctx.shadowBlur = size * 0.35 // soft glow behind the glyph
    ctx.fillText(special.glyph, w / 2, y)
    ctx.shadowBlur = 0
    y += size * 1.15
  }

  // Name — uppercase, wrapped, same style as the 2D tiles
  const nameSize = corner ? w * 0.085 : w * 0.115
  ctx.font = `600 ${nameSize}px ${palette.fonts.body}, system-ui, sans-serif`
  ctx.fillStyle = palette.css.text
  const name = square.type === 'free_parking' && label.pot ? `Pot ${fmtMoney(label.pot)}` : square.name
  const lines = wrap(ctx, name.toUpperCase(), w - pad * 2).slice(0, 3)
  for (const line of lines) {
    ctx.fillText(line, w / 2, y)
    y += nameSize * 1.18
  }

  if (label.rent !== undefined) {
    const rentSize = w * 0.13
    ctx.font = `700 ${rentSize}px ${palette.fonts.mono}, ui-monospace, monospace`
    ctx.fillStyle = palette.css.danger
    ctx.textBaseline = 'bottom'
    ctx.fillText(`RENT ${fmtMoney(label.rent)}`, w / 2, h - h * 0.06)
  } else if (label.price !== undefined) {
    const priceSize = w * 0.13
    ctx.font = `700 ${priceSize}px ${palette.fonts.mono}, ui-monospace, monospace`
    ctx.fillStyle = palette.css.star
    ctx.textBaseline = 'bottom'
    ctx.fillText(fmtMoney(label.price), w / 2, h - h * 0.06)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace // canvas pixels are sRGB; without this text looks washed out
  texture.anisotropy = 8 // keeps text crisp at grazing camera angles
  return texture
}
