'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useCosmicPalette } from '@/components/game/board3d/palette'

const COUNT = 1400
const SPREAD = 28 // half-width of the field on x / y
const CAMERA_Z = 6
const FAR = -70 // where stars respawn
const NEAR = CAMERA_Z - 3 // stars respawn at FAR before they get close enough to the lens to blow up into big blobs
const CRUISE_SPEED = 14
const LAUNCH_SPEED = 90 // the opening "jump to hyperspace" burst that eases down to cruise

// Small seeded PRNG: the field is identical on every load (and render stays pure).
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function Stars({ animate }: { animate: boolean }) {
  const palette = useCosmicPalette()
  const points = useRef<THREE.Points>(null)
  const speed = useRef(animate ? LAUNCH_SPEED : 0)

  const { geometry, rand } = useMemo(() => {
    const rand = mulberry32(0xc0511c)
    const positions = new Float32Array(COUNT * 3)
    const colors = new Float32Array(COUNT * 3)
    // Mostly white with a few cosmic-tinted stars; the tints come from the tokens via the palette.
    const tints = [new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1), palette.ion, palette.nebula, palette.nova]
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = (rand() - 0.5) * SPREAD * 2
      positions[i * 3 + 1] = (rand() - 0.5) * SPREAD * 2
      positions[i * 3 + 2] = FAR + rand() * (NEAR - FAR)
      const tint = tints[Math.floor(rand() * tints.length)]
      colors.set([tint.r, tint.g, tint.b], i * 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return { geometry, rand }
  }, [palette])

  // Soft round sprite: without it every point renders as a hard square
  const sprite = useMemo(() => {
    const size = 64
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
      gradient.addColorStop(0, 'rgba(255,255,255,1)')
      gradient.addColorStop(0.35, 'rgba(255,255,255,0.6)')
      gradient.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, size, size)
    }
    return new THREE.CanvasTexture(canvas)
  }, [])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => sprite.dispose(), [sprite])

  useFrame((_, delta) => {
    if (!animate || !points.current) return
    speed.current += (CRUISE_SPEED - speed.current) * Math.min(1, delta * 1.2) // ease from launch burst to cruise
    const position = geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = position.array as Float32Array
    for (let i = 0; i < COUNT; i++) {
      const zi = i * 3 + 2
      arr[zi] += speed.current * delta
      if (arr[zi] > NEAR) {
        arr[zi] = FAR
        arr[i * 3] = (rand() - 0.5) * SPREAD * 2
        arr[i * 3 + 1] = (rand() - 0.5) * SPREAD * 2
      }
    }
    position.needsUpdate = true
  })

  return (
    <points ref={points} geometry={geometry} frustumCulled={false}>
      <pointsMaterial map={sprite} size={0.22} sizeAttenuation vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

interface WarpFieldProps {
  /** false = frozen (reduced motion, or the hero is scrolled out of view) */
  animate: boolean
}

/** Stars streaming toward the camera. Loaded client-only (`ssr: false`) by Hero. */
export default function WarpField({ animate }: WarpFieldProps) {
  return (
    <Canvas
      aria-hidden
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, CAMERA_Z], fov: 70, near: 0.1, far: 120 }}
      gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
      frameloop={animate ? 'always' : 'demand'}
    >
      <Stars animate={animate} />
    </Canvas>
  )
}
