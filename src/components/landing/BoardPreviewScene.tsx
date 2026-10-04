'use client'

import { useMemo, useRef, type MutableRefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { INITIAL_PROPERTIES, SQUARES } from '@/game/board-data'
import type { Square } from '@/game/types'
import { BOARD, TILE_HEIGHT, squarePose } from '@/components/game/board3d/layout'
import { useCosmicPalette, type CosmicPalette } from '@/components/game/board3d/palette'

// How far apart (in "progress" units, 0–1) the first and last tile start lighting up, and how long each takes.
const LIGHT_SPAN = 0.8
const LIGHT_DURATION = 0.12

const smoothstep = (t: number): number => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Which cosmic colour a square glows with: property groups use their group colour, specials use the token that fits them. */
function accentFor(square: Square, palette: CosmicPalette): THREE.Color {
  switch (square.type) {
    case 'property': {
      const group = square.propertyId ? INITIAL_PROPERTIES[square.propertyId]?.colorGroup : undefined
      return group ? palette.group[group] : palette.nebula
    }
    case 'railroad':
      return palette.nebula
    case 'utility':
      return palette.plasma
    case 'chance':
      return palette.nova
    case 'community_chest':
      return palette.ion
    case 'tax':
      return palette.danger
    default:
      return palette.star // GO, jail, free parking, go-to-jail
  }
}

interface BoardProps {
  progress: MutableRefObject<number>
}

function PreviewBoard({ progress }: BoardProps) {
  const palette = useCosmicPalette()
  const group = useRef<THREE.Group>(null)
  const materials = useRef<(THREE.MeshStandardMaterial | null)[]>([])
  const tiles = useMemo(() => SQUARES.map(square => ({ square, pose: squarePose(square.index), accent: accentFor(square, palette) })), [palette])

  useFrame(() => {
    const p = progress.current
    if (group.current) {
      const eased = 1 - Math.pow(1 - p, 3)
      group.current.rotation.y = THREE.MathUtils.lerp(-1.4, 0.55, eased)
      group.current.rotation.x = THREE.MathUtils.lerp(0.5, 0, eased)
      group.current.scale.setScalar(THREE.MathUtils.lerp(0.55, 0.9, eased))
    }
    // Tiles light in board order (GO → clockwise), each ramping over LIGHT_DURATION
    tiles.forEach((_, i) => {
      const material = materials.current[i]
      if (!material) return
      const start = (i / tiles.length) * LIGHT_SPAN
      material.emissiveIntensity = 0.03 + smoothstep((p - start) / LIGHT_DURATION) * 0.85
    })
  })

  return (
    <group ref={group}>
      <mesh position={[0, -TILE_HEIGHT, 0]}>
        <boxGeometry args={[BOARD, TILE_HEIGHT * 1.5, BOARD]} />
        <meshStandardMaterial color={palette.deep} roughness={0.9} />
      </mesh>
      {tiles.map(({ square, pose, accent }, i) => (
        // width/depth are laid out for the bottom row; rotationY turns the tile to face its own side
        <mesh key={square.index} position={[pose.x, TILE_HEIGHT / 2, pose.z]} rotation={[0, pose.rotationY, 0]}>
          <boxGeometry args={[pose.width * 0.92, TILE_HEIGHT, pose.depth * 0.92]} />
          <meshStandardMaterial
            ref={m => {
              materials.current[i] = m
            }}
            color={palette.surface}
            emissive={accent}
            emissiveIntensity={0.04}
            roughness={0.5}
            metalness={0.2}
          />
        </mesh>
      ))}
    </group>
  )
}

const CAMERA_HEIGHT = 14

/** Pulls the camera back on narrow (portrait) viewports so the whole ring still fits. */
function FitCamera() {
  useFrame(({ camera, size }) => {
    const aspect = size.width / size.height
    const k = Math.min(2.6, Math.max(1, 1.15 / aspect)) // 1 on desktop, up to 2.6 on a phone
    camera.position.set(0, CAMERA_HEIGHT * k, CAMERA_HEIGHT * k)
    camera.lookAt(0, 0, 0)
  })
  return null
}

/** Flat 3D board whose rotation, scale and tile glow are all driven by `progress` (0–1, written by ScrollTrigger). */
export default function BoardPreviewScene({ progress }: BoardProps) {
  return (
    <Canvas aria-hidden dpr={[1, 1.75]} camera={{ position: [0, CAMERA_HEIGHT, CAMERA_HEIGHT], fov: 38 }} gl={{ alpha: true }}>
      <FitCamera />
      <ambientLight intensity={0.5} />
      <pointLight position={[0, 9, 4]} intensity={40} />
      <PreviewBoard progress={progress} />
    </Canvas>
  )
}
