'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox, Edges } from '@react-three/drei'
import * as THREE from 'three'
import { BOARD, CORNER } from './layout'
import type { CosmicPalette } from './palette'
import { glowTexture } from './glow'

const INNER = BOARD - CORNER * 2 // size of the empty middle of the board

/** The slab everything sits on, plus a glowing nebula vortex and the title in the middle. */
export function BoardCenter({ palette, fontsReady }: { palette: CosmicPalette; fontsReady: boolean }) {
  return (
    <group>
      {/* the board slab */}
      <RoundedBox args={[BOARD + 0.5, 0.4, BOARD + 0.5]} radius={0.15} smoothness={4} position={[0, -0.2, 0]}>
        <meshStandardMaterial color={palette.void} metalness={0.7} roughness={0.35} />
        <Edges color={palette.nebula} />
      </RoundedBox>
      {/* inner plate */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[INNER - 0.1, INNER - 0.1]} />
        <meshStandardMaterial color={palette.deep} metalness={0.4} roughness={0.7} />
      </mesh>
      <Nebula palette={palette} />
      <Title palette={palette} fontsReady={fontsReady} />
    </group>
  )
}

/**
 * ~1800 particles on a spiral, coloured nebula → nova → ion, slowly rotating.
 * Points + additive blending = thousands of glowing specks in a single draw call.
 */
function Nebula({ palette }: { palette: CosmicPalette }) {
  const ref = useRef<THREE.Points>(null)
  const { positions, colors } = useMemo(() => {
    const count = 1800
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const stops = [palette.nebula, palette.nova, palette.ion]
    const c = new THREE.Color()
    // seeded pseudo-random so the vortex looks the same every load (and in every client)
    let seed = 42
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < count; i++) {
      const arm = i % 3
      const r = Math.pow(rand(), 0.7) * (INNER / 2 - 0.4)
      const angle = r * 1.1 + (arm * Math.PI * 2) / 3 + (rand() - 0.5) * 0.6
      positions[i * 3] = Math.cos(angle) * r
      positions[i * 3 + 1] = 0.05 + rand() * 0.25 * (1 - r / (INNER / 2))
      positions[i * 3 + 2] = Math.sin(angle) * r
      c.copy(stops[arm]).lerp(new THREE.Color('white'), Math.max(0, 0.6 - r / 3))
      colors.set([c.r, c.g, c.b], i * 3)
    }
    return { positions, colors }
  }, [palette])

  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.05 })

  return (
    <group>
      <points ref={ref}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.06} vertexColors transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation toneMapped={false} />
      </points>
      {/* bright core glow */}
      <sprite position={[0, 0.3, 0]} scale={[3.2, 3.2, 1]}>
        <spriteMaterial map={glowTexture()} color={palette.nebula} blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={0.55} toneMapped={false} />
      </sprite>
    </group>
  )
}

/** "COSMIC / MONOPOLY" lying flat on the board, drawn to a canvas texture like the tiles. */
function Title({ palette, fontsReady }: { palette: CosmicPalette; fontsReady: boolean }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 320
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('2D canvas unavailable')
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // same gradient as the 2D centre title: nebula → nova → ion
    const grad = ctx.createLinearGradient(160, 0, 864, 0)
    grad.addColorStop(0, palette.css.nebula)
    grad.addColorStop(0.5, palette.css.nova)
    grad.addColorStop(1, palette.css.ion)
    ctx.font = `900 150px ${palette.fonts.display}, system-ui, sans-serif`
    ctx.fillStyle = grad
    ctx.shadowColor = palette.css.nebula
    ctx.shadowBlur = 40
    ctx.fillText('COSMIC', 512, 130)
    ctx.shadowBlur = 0
    ctx.font = `600 46px ${palette.fonts.display}, system-ui, sans-serif`
    ctx.fillStyle = palette.css.muted
    ctx.fillText('M O N O P O L Y', 512, 250)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [palette, fontsReady]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => texture.dispose(), [texture])

  return (
    <mesh position={[0, 0.02, -0.9]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[6.4, 2]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}
