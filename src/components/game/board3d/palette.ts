'use client'

import { useMemo } from 'react'
import * as THREE from 'three'
import type { ColorGroup } from '@/game/types'
import { PLAYER_COLOR_VARS } from '../theme'

// WebGL can't read CSS variables, so we resolve the cosmic tokens once at runtime and hand
// three.js real colours. cosmic-tokens.css stays the single source of truth — change a token
// there and the 3D board follows.

const GROUPS: ColorGroup[] = ['brown', 'light_blue', 'pink', 'orange', 'red', 'yellow', 'green', 'dark_blue']

export interface CosmicPalette {
  void: THREE.Color
  deep: THREE.Color
  surface: THREE.Color
  nebula: THREE.Color
  star: THREE.Color
  nova: THREE.Color
  ion: THREE.Color
  plasma: THREE.Color
  danger: THREE.Color
  group: Record<ColorGroup, THREE.Color>
  player: THREE.Color[]
  /** CSS colour strings, for drawing tile textures on a 2D canvas */
  css: { group: Record<ColorGroup, string>; star: string; nova: string; ion: string; plasma: string; danger: string; nebula: string; text: string; muted: string }
  fonts: { display: string; body: string; mono: string }
}

function readVar(styles: CSSStyleDeclaration, name: string): string {
  return styles.getPropertyValue(name).trim()
}

export function resolvePalette(): CosmicPalette {
  const styles = getComputedStyle(document.documentElement)
  const color = (name: string) => new THREE.Color(readVar(styles, name))
  const group = Object.fromEntries(GROUPS.map(g => [g, color(`--group-${g}`)])) as Record<ColorGroup, THREE.Color>
  const groupCss = Object.fromEntries(GROUPS.map(g => [g, readVar(styles, `--group-${g}`)])) as Record<ColorGroup, string>

  // next/font exposes the real (hashed) family names via --font-orbitron etc.; the tokens are the fallback
  const family = (fontVar: string, tokenVar: string) => readVar(styles, fontVar) || readVar(styles, tokenVar)

  return {
    void: color('--cosmic-void'),
    deep: color('--cosmic-deep'),
    surface: color('--cosmic-surface'),
    nebula: color('--cosmic-nebula'),
    star: color('--cosmic-star'),
    nova: color('--cosmic-nova'),
    ion: color('--cosmic-ion'),
    plasma: color('--cosmic-plasma'),
    danger: color('--cosmic-danger'),
    group,
    player: PLAYER_COLOR_VARS.map(color),
    css: {
      group: groupCss,
      star: readVar(styles, '--cosmic-star'),
      nova: readVar(styles, '--cosmic-nova'),
      ion: readVar(styles, '--cosmic-ion'),
      plasma: readVar(styles, '--cosmic-plasma'),
      danger: readVar(styles, '--cosmic-danger'),
      nebula: readVar(styles, '--cosmic-nebula'),
      // Tailwind's slate-200 / slate-500 — the same text colours the 2D tiles use
      text: 'rgb(226 232 240)',
      muted: 'rgb(100 116 139)',
    },
    fonts: {
      display: family('--font-orbitron', '--font-display'),
      body: family('--font-inter', '--font-body'),
      mono: family('--font-jetbrains', '--font-mono'),
    },
  }
}

/** Board3D is client-only (ssr: false), so `document` always exists here. */
export function useCosmicPalette(): CosmicPalette {
  return useMemo(() => resolvePalette(), [])
}

export const playerColor = (palette: CosmicPalette, index: number): THREE.Color =>
  palette.player[((index % palette.player.length) + palette.player.length) % palette.player.length]
