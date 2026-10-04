'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Edges, RoundedBox } from '@react-three/drei'
import gsap from 'gsap'
import * as THREE from 'three'
import { TILE_HEIGHT, dieRotationFor } from './layout'
import type { CosmicPalette } from './palette'

interface Dice3DProps {
  dice: [number, number]
  /** increments every time someone rolls (count of 'roll' log entries) → triggers the tumble */
  rollCount: number
  palette: CosmicPalette
  reducedMotion: boolean
}

const SIZE = 0.62
const REST_Y = TILE_HEIGHT + SIZE / 2
// Where the two dice settle: just in front of the centre logo
const SPOTS: [number, number][] = [[-0.6, 2.3], [0.6, 2.45]]

// Face layout must match dieRotationFor(): +Y=1, -Y=6, +Z=2, -Z=5, +X=3, -X=4
type Face = { value: number; normal: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3 }
const FACES: Face[] = [
  { value: 1, normal: new THREE.Vector3(0, 1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1) },
  { value: 6, normal: new THREE.Vector3(0, -1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1) },
  { value: 2, normal: new THREE.Vector3(0, 0, 1), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 1, 0) },
  { value: 5, normal: new THREE.Vector3(0, 0, -1), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 1, 0) },
  { value: 3, normal: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 0, 1), v: new THREE.Vector3(0, 1, 0) },
  { value: 4, normal: new THREE.Vector3(-1, 0, 0), u: new THREE.Vector3(0, 0, 1), v: new THREE.Vector3(0, 1, 0) },
]
// pip positions on a face, in units of `step`
const PIP_LAYOUT: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
}

function pipPositions(): THREE.Vector3[] {
  const step = SIZE * 0.25
  const out: THREE.Vector3[] = []
  for (const f of FACES) {
    for (const [a, b] of PIP_LAYOUT[f.value]) {
      out.push(f.normal.clone().multiplyScalar(SIZE / 2 + 0.001).addScaledVector(f.u, a * step).addScaledVector(f.v, b * step))
    }
  }
  return out
}

function Die({ value, spot, rollCount, palette, reducedMotion, delay }: {
  value: number; spot: [number, number]; rollCount: number; palette: CosmicPalette; reducedMotion: boolean; delay: number
}) {
  const ref = useRef<THREE.Group>(null)
  const pips = useMemo(() => pipPositions(), [])
  const body = useMemo(() => palette.surface.clone().lerp(palette.nebula, 0.45), [palette])
  const lastRoll = useRef(rollCount)

  useEffect(() => {
    const g = ref.current
    if (!g) return
    g.rotation.order = 'YXZ' // tilt (X/Z) picks the top face, then Y spins freely — see dieRotationFor
    const [rx, , rz] = dieRotationFor(value)
    const yaw = (spot[0] < 0 ? -0.35 : 0.3) // slight angle so the two dice don't look identical

    // First mount, or nothing new rolled: just sit showing the current value
    if (lastRoll.current === rollCount || reducedMotion) {
      lastRoll.current = rollCount
      g.rotation.set(rx, yaw, rz)
      g.position.set(spot[0], REST_Y, spot[1])
      return
    }
    lastRoll.current = rollCount

    // Tumble: start high & off to the side, spin several full turns, land exactly on `value`.
    // Adding whole turns (2π·n) to the final angles never changes which face ends up on top.
    const turns = () => Math.PI * 2 * (2 + Math.floor(Math.random() * 2))
    const tl = gsap.timeline({ delay })
    tl.set(g.position, { x: spot[0] - 2.2, y: REST_Y + 3.2, z: spot[1] + 1.4 })
    tl.set(g.rotation, { x: rx - turns(), y: yaw - turns(), z: rz + turns() })
    tl.to(g.position, { x: spot[0], z: spot[1], duration: 0.9, ease: 'power2.out' }, 0)
    tl.to(g.position, { y: REST_Y, duration: 0.9, ease: 'bounce.out' }, 0)
    tl.to(g.rotation, { x: rx, y: yaw, z: rz, duration: 1.0, ease: 'power3.out' }, 0)
    return () => { tl.kill() }
  }, [rollCount, value, spot, palette, reducedMotion, delay])

  return (
    <group ref={ref} position={[spot[0], REST_Y, spot[1]]}>
      <RoundedBox args={[SIZE, SIZE, SIZE]} radius={0.09} smoothness={4}>
        {/* nebula-tinted glass that glows a little, so the dice read against the dark board */}
        <meshPhysicalMaterial color={body} emissive={palette.nebula} emissiveIntensity={0.45} metalness={0.2} roughness={0.2} clearcoat={1} clearcoatRoughness={0.1} />
        <Edges color={palette.ion} />
      </RoundedBox>
      {pips.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.052, 12, 12]} />
          <meshBasicMaterial color="white" toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

export function Dice3D({ dice, rollCount, palette, reducedMotion }: Dice3DProps) {
  return (
    <>
      <Die value={dice[0]} spot={SPOTS[0]} rollCount={rollCount} palette={palette} reducedMotion={reducedMotion} delay={0} />
      <Die value={dice[1]} spot={SPOTS[1]} rollCount={rollCount} palette={palette} reducedMotion={reducedMotion} delay={0.08} />
    </>
  )
}
