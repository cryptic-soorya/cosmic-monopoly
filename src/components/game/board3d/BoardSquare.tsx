'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Edges, useCursor } from '@react-three/drei'
import * as THREE from 'three'
import type { Square } from '@/game/types'
import type { Asset } from '../theme'
import { TILE_HEIGHT, squarePose } from './layout'
import { makeTileTexture } from './tileTexture'
import { playerColor, type CosmicPalette } from './palette'
import { beamTexture } from './glow'

interface BoardSquareProps {
  square: Square
  asset?: Asset
  ownerIndex: number
  selected: boolean
  pot?: number
  rent?: number
  palette: CosmicPalette
  fontsReady: boolean
  onSelect: (index: number) => void
}

const BAND = 0.24 // colour band = 24% of tile depth, same proportion as the 2D board
const GAP = 0.035 // gap between tiles so the board reads as separate squares

/**
 * One of the 40 squares: a raised tile, a glowing colour band (properties only), a canvas-drawn
 * label, an owner outline, and crystal houses/hotels that grow out of the band.
 *
 * Everything animated here is presentational: we lerp toward targets derived from props each
 * frame, so a new GameState can arrive at any time and the tile just eases into it.
 */
function BoardSquareBase({ square, asset, ownerIndex, selected, pot, rent, palette, fontsReady, onSelect }: BoardSquareProps) {
  const pose = useMemo(() => squarePose(square.index), [square.index])
  const isProperty = !!asset && 'colorGroup' in asset
  const mortgaged = asset?.isMortgaged ?? false
  const buildings = isProperty ? (asset.hasHotel ? 5 : asset.houses) : 0
  const owner = ownerIndex >= 0 ? playerColor(palette, ownerIndex) : null

  const [hovered, setHovered] = useState(false)
  useCursor(hovered) // pointer cursor over clickable tiles

  // ── Label texture (rebuilt only when what it shows changes) ──────────────────
  const texture = useMemo(
    () => makeTileTexture({ square, price: asset?.price, rent, pot, bandFraction: isProperty ? BAND : 0 }, pose.width, pose.depth, palette),
    // fontsReady isn't read inside, but it must re-run the draw once web fonts finish loading,
    // otherwise the first draw uses fallback fonts
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [square, asset?.price, rent, pot, isProperty, pose.width, pose.depth, palette, fontsReady],
  )
  useEffect(() => () => texture.dispose(), [texture]) // free GPU memory when replaced

  // ── Animated values ──────────────────────────────────────────────────────────
  const group = useRef<THREE.Group>(null)
  const baseMat = useRef<THREE.MeshStandardMaterial>(null)
  const flash = useRef(0) // spikes to 1 when ownership changes, then decays → "colour floods in"
  const firstRender = useRef(true)
  useEffect(() => {
    // presentation only: skip the very first render so loading a saved game doesn't flash every tile
    if (firstRender.current) { firstRender.current = false; return }
    if (ownerIndex >= 0) flash.current = 1
  }, [ownerIndex])

  useFrame((_, dt) => {
    const g = group.current
    const m = baseMat.current
    if (!g || !m) return
    const lift = selected ? 0.22 : hovered ? 0.08 : 0
    g.position.y = THREE.MathUtils.damp(g.position.y, lift, 10, dt)
    flash.current = Math.max(0, flash.current - dt * 0.8)
    const target = owner ? 0.07 + flash.current * 1.4 : 0
    m.emissiveIntensity = THREE.MathUtils.damp(m.emissiveIntensity, target, 6, dt)
  })

  const w = pose.width - GAP
  const d = pose.depth - GAP
  const bandDepth = d * BAND

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation() // only the top-most tile under the pointer handles the click
    onSelect(square.index)
  }

  return (
    <group position={[pose.x, 0, pose.z]} rotation={[0, pose.rotationY, 0]}>
      <group
        ref={group}
        onClick={onClick}
        onPointerOver={e => { e.stopPropagation(); setHovered(true) }}
        onPointerOut={() => setHovered(false)}
      >
        {/* tile body */}
        <mesh position={[0, TILE_HEIGHT / 2, 0]} receiveShadow>
          <boxGeometry args={[w, TILE_HEIGHT, d]} />
          <meshStandardMaterial
            ref={baseMat}
            color={pose.corner ? palette.surface : palette.deep}
            emissive={owner ?? palette.void}
            emissiveIntensity={0}
            metalness={0.35}
            roughness={0.55}
            transparent={mortgaged}
            opacity={mortgaged ? 0.7 : 1}
          />
          {/* crisp outline in the owner's colour (the selection has its own, much brighter marker below) */}
          {owner && <Edges color={owner} lineWidth={1.5} />}
        </mesh>

        {/* solid owner bar on the outer edge (local +z faces away from the board centre) */}
        {owner && (
          <mesh position={[0, TILE_HEIGHT + 0.03, d / 2 - 0.07]}>
            <boxGeometry args={[w, 0.06, 0.14]} />
            <meshBasicMaterial color={owner} toneMapped={false} />
          </mesh>
        )}

        {/* mortgaged: a red cross over the tile */}
        {mortgaged && (
          <group position={[0, TILE_HEIGHT + 0.05, 0]}>
            {[Math.PI / 4, -Math.PI / 4].map(r => (
              <mesh key={r} rotation={[0, r, 0]}>
                <boxGeometry args={[Math.min(w, d) * 1.25, 0.02, 0.05]} />
                <meshBasicMaterial color={palette.danger} toneMapped={false} />
              </mesh>
            ))}
          </group>
        )}

        {selected && <SelectionMarker width={w} depth={d} color={palette.ion} />}

        {/* printed label */}
        <mesh position={[0, TILE_HEIGHT + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial map={texture} transparent opacity={mortgaged ? 0.4 : 1} toneMapped={false} depthWrite={false} />
        </mesh>

        {/* glowing colour band on the inner edge (local -z = toward the board centre) */}
        {isProperty && (
          <mesh position={[0, TILE_HEIGHT + 0.012, -d / 2 + bandDepth / 2]}>
            <boxGeometry args={[w, 0.024, bandDepth]} />
            <meshStandardMaterial
              color={palette.group[asset.colorGroup]}
              emissive={palette.group[asset.colorGroup]}
              emissiveIntensity={mortgaged ? 0.15 : 0.9}
              toneMapped={false}
            />
          </mesh>
        )}

        {/* houses / hotel crystals growing out of the band */}
        {isProperty && <Buildings count={buildings} width={w} z={-d / 2 + bandDepth / 2} palette={palette} />}
      </group>
    </group>
  )
}

/**
 * Makes the selected tile impossible to miss on a dark board: a glowing frame, a pulsing fill, a
 * light beam rising from the tile and a bobbing arrow above it. WebGL ignores line widths above 1px,
 * so the frame is built from thin boxes instead. Everything is unlit (meshBasicMaterial) so it
 * stays bright regardless of the scene lighting, and it eases in via `appear`.
 */
function SelectionMarker({ width, depth, color }: { width: number; depth: number; color: THREE.Color }) {
  const root = useRef<THREE.Group>(null)
  const fill = useRef<THREE.MeshBasicMaterial>(null)
  const beam = useRef<THREE.MeshBasicMaterial>(null)
  const arrow = useRef<THREE.Mesh>(null)
  const appear = useRef(0)
  const beamMap = useMemo(() => beamTexture(), [])
  const T = 0.07 // frame thickness
  const Y = TILE_HEIGHT + 0.03

  useFrame((state, dt) => {
    appear.current = THREE.MathUtils.damp(appear.current, 1, 8, dt)
    const t = state.clock.elapsedTime
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2)
    if (root.current) root.current.scale.set(1, appear.current, 1)
    if (fill.current) fill.current.opacity = (0.14 + pulse * 0.14) * appear.current
    if (beam.current) beam.current.opacity = (0.5 + pulse * 0.25) * appear.current
    if (arrow.current) {
      arrow.current.position.y = 1.5 + Math.sin(t * 2.6) * 0.14
      arrow.current.rotation.y = t * 1.6
    }
  })

  const edge = (x: number, z: number, w: number, d: number, key: string) => (
    <mesh key={key} position={[x, Y, z]}>
      <boxGeometry args={[w, 0.04, d]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  )

  return (
    <group ref={root}>
      {edge(0, -depth / 2 + T / 2, width, T, 'n')}
      {edge(0, depth / 2 - T / 2, width, T, 's')}
      {edge(-width / 2 + T / 2, 0, T, depth, 'w')}
      {edge(width / 2 - T / 2, 0, T, depth, 'e')}

      {/* pulsing wash over the whole tile */}
      <mesh position={[0, TILE_HEIGHT + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial ref={fill} color={color} transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>

      {/* beam of light */}
      <mesh position={[0, TILE_HEIGHT + 1.0, 0]}>
        <cylinderGeometry args={[Math.min(width, depth) * 0.32, Math.min(width, depth) * 0.42, 2, 24, 1, true]} />
        <meshBasicMaterial ref={beam} map={beamMap} color={color} transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>

      {/* a little diamond floating above, pointing down at the tile */}
      <mesh ref={arrow} position={[0, 1.5, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.14, 0.32, 4]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 1–4 small green crystals, or one tall red crystal for a hotel. They grow in when built. */
function Buildings({ count, width, z, palette }: { count: number; width: number; z: number; palette: CosmicPalette }) {
  if (count === 0) return null
  if (count === 5) return <Crystal position={[0, 0, z]} scale={[0.16, 0.5, 0.16]} color={palette.danger} />
  const spacing = width / 5
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Crystal key={i} position={[(i - (count - 1) / 2) * spacing, 0, z]} scale={[0.08, 0.2, 0.08]} color={palette.plasma} />
      ))}
    </>
  )
}

function Crystal({ position, scale, color }: { position: [number, number, number]; scale: [number, number, number]; color: THREE.Color }) {
  const ref = useRef<THREE.Mesh>(null)
  const grown = useRef(0)
  useFrame((state, dt) => {
    const m = ref.current
    if (!m) return
    grown.current = THREE.MathUtils.damp(grown.current, 1, 5, dt) // grow from 0 → full size on mount
    m.scale.set(scale[0] * grown.current, scale[1] * grown.current, scale[2] * grown.current)
    m.position.y = TILE_HEIGHT + scale[1] * grown.current
    m.rotation.y = state.clock.elapsedTime * 0.6 // slow spin so the facets catch the light
  })
  return (
    <mesh ref={ref} position={position}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} metalness={0.2} roughness={0.15} toneMapped={false} />
    </mesh>
  )
}

export const BoardSquare = memo(BoardSquareBase)
