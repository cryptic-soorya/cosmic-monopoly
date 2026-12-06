'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import type { Player } from '@/game/types'
import { DICE_SETTLE, TILE_HEIGHT, forwardPath, shouldWalk, squarePose, tokenSlot } from './layout'
import { playerColor, type CosmicPalette } from './palette'
import { glowTexture } from './glow'

interface Token3DProps {
  player: Player
  /** player index → colour (same order as the 2D board) */
  index: number
  /** position among tokens sharing this square, so they don't overlap */
  slot: number
  active: boolean
  palette: CosmicPalette
  reducedMotion: boolean
  /** increments on every roll: a move that follows a roll waits for the dice to land */
  rollCount: number
  /** told when this token starts (true) / finishes (false) a walk or jump, so the camera can follow */
  onMotion?: (playerId: string, moving: boolean) => void
}

const REST_Y = TILE_HEIGHT + 0.3 // orb hovers above the tile
const HOP_HEIGHT = 0.9
const STEP_TIME = 0.6 // seconds per square while walking
const TRAIL = 10 // afterimages in the motion trail

/** Where a token should stand on a square. Jailed players sit in the inner "cell" corner of Jail. */
function standPoint(square: number, slot: number, inJail: boolean): THREE.Vector3 {
  const pose = squarePose(square)
  const [x, z] = tokenSlot(slot, pose)
  if (square === 10 && inJail) return new THREE.Vector3(x + 0.32, REST_Y, z - 0.32) // toward board centre
  return new THREE.Vector3(x, REST_Y, z)
}

/**
 * A glowing orb that carries its own point light, so it tints the tiles around it.
 *
 * Movement is purely presentational: `player.position` in GameState is already final the moment
 * it arrives; this component just animates from where the orb *visibly* is to where it should be.
 * If a newer state arrives mid-hop, we kill the old timeline and continue from the current spot,
 * so animation can never fall behind or block the game.
 */
export function Token3D({ player, index, slot, active, palette, reducedMotion, rollCount, onMotion }: Token3DProps) {
  const color = playerColor(palette, index)
  const root = useRef<THREE.Group>(null) // moved by GSAP (hops)
  const bob = useRef<THREE.Group>(null) // moved by useFrame (idle float)
  const ring = useRef<THREE.Mesh>(null)
  const shown = useRef(player.position) // the square the orb is visibly on
  const timeline = useRef<gsap.core.Timeline | null>(null)
  const seenRoll = useRef(rollCount)
  const rolledAt = useRef(0) // performance.now() of the latest roll, so a re-run doesn't restart the wait
  const halo = useMemo(() => glowTexture(), [])
  // Motion trail: remember the last few positions and draw fading glows there.
  // (Our own version instead of drei's <Trail>, which starts its ribbon at the world origin
  // and draws a streak across the board on first render.)
  const trail = useRef<THREE.Sprite[]>([])
  const history = useRef<THREE.Vector3[]>([])

  // Place on first mount without animating
  const initial = useMemo(() => standPoint(player.position, slot, player.inJail), []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = root.current
    if (!g) return
    const target = player.position
    const end = standPoint(target, slot, player.inJail)
    timeline.current?.kill()
    g.userData.moving = false

    if (rollCount !== seenRoll.current) { seenRoll.current = rollCount; rolledAt.current = performance.now() }

    if (reducedMotion) {
      g.position.copy(end)
      shown.current = target
      onMotion?.(player.id, false)
      return
    }

    const from = shown.current
    const travels = from !== target
    // A move that follows a roll waits for the dice to land (minus however long we've already waited)
    const waited = (performance.now() - rolledAt.current) / 1000
    const wait = travels ? Math.max(0, DICE_SETTLE - waited) : 0

    const tl = gsap.timeline({
      delay: wait,
      onStart: () => { g.userData.moving = travels },
      onComplete: () => { g.userData.moving = false; onMotion?.(player.id, false) },
    })
    timeline.current = tl
    onMotion?.(player.id, travels) // true while the dice are in the air too: the camera shouldn't jump ahead

    if (!travels) {
      // same square, slot changed (someone arrived/left) → small slide
      tl.to(g.position, { x: end.x, y: end.y, z: end.z, duration: 0.3, ease: 'power2.out' })
    } else if (shouldWalk(from, target)) {
      // walk square by square: each hop = flat move + an up-then-down arc + a little landing squash
      const path = forwardPath(from, target)
      const step = Math.min(STEP_TIME, 7.5 / path.length) // long walks speed up a bit
      path.forEach((sq, n) => {
        const last = n === path.length - 1
        const p = last ? end : standPoint(sq, 0, false)
        const at = n * step
        tl.to(g.position, { x: p.x, z: p.z, duration: step, ease: 'none', onComplete: () => { shown.current = sq } }, at)
        tl.to(g.position, { y: REST_Y + HOP_HEIGHT, duration: step / 2, ease: 'power2.out' }, at)
        tl.to(g.position, { y: REST_Y, duration: step / 2, ease: 'power2.in' }, at + step / 2)
        if (!last) tl.fromTo(g.scale, { x: 1.14, y: 0.8, z: 1.14 }, { x: 1, y: 1, z: 1, duration: 0.14, ease: 'power2.out', immediateRender: false }, at + step)
      })
    } else {
      // teleport-style jump (Go To Jail, card moves, moving back): one big arc
      tl.to(g.position, { x: end.x, z: end.z, duration: 0.9, ease: 'power2.inOut', onComplete: () => { shown.current = target } }, 0)
      tl.to(g.position, { y: REST_Y + 3, duration: 0.45, ease: 'power2.out' }, 0)
      tl.to(g.position, { y: REST_Y, duration: 0.45, ease: 'bounce.out' }, 0.45)
    }
    // landing squash (immediateRender: false → the orb isn't squashed while it waits for the dice)
    tl.fromTo(g.scale, { x: 1.25, y: 0.75, z: 1.25 }, { x: 1, y: 1, z: 1, duration: 0.35, ease: 'elastic.out(1, 0.4)', immediateRender: false })

    return () => { tl.kill(); g.userData.moving = false }
  }, [player.position, player.inJail, slot, reducedMotion]) // eslint-disable-line react-hooks/exhaustive-deps

  // If this token disappears mid-move, don't leave the camera waiting for it
  useEffect(() => () => onMotion?.(player.id, false), []) // eslint-disable-line react-hooks/exhaustive-deps

  // Bankruptcy: the orb implodes
  useEffect(() => {
    if (!player.isBankrupt || !root.current) return
    const tween = gsap.to(root.current.scale, { x: 0, y: 0, z: 0, duration: reducedMotion ? 0 : 0.8, ease: 'back.in(2)' })
    return () => { tween.kill() }
  }, [player.isBankrupt, reducedMotion])

  useFrame(state => {
    const t = state.clock.elapsedTime
    const g = root.current
    if (g) {
      // push the current position; only remember it while the orb is actually moving
      const h = history.current
      const last = h[0]
      const moving = !last || last.distanceToSquared(g.position) > 0.0004
      if (moving) h.unshift(g.position.clone())
      else if (h.length) h.pop() // standing still → trail shrinks away
      if (h.length > TRAIL) h.length = TRAIL
      trail.current.forEach((sprite, n) => {
        const p = h[n + 1]
        sprite.visible = !!p
        if (!p) return
        sprite.position.copy(p)
        const k = 1 - n / TRAIL // 1 → 0 along the tail
        sprite.scale.setScalar(0.55 * k)
        if (sprite.material instanceof THREE.SpriteMaterial) sprite.material.opacity = 0.7 * k
      })
    }
    if (bob.current) bob.current.position.y = Math.sin(t * 2 + index) * 0.06 // idle float, offset per player
    if (ring.current) {
      // active player: an expanding, fading ring on the floor
      const p = (t * 0.8) % 1
      ring.current.scale.setScalar(0.6 + p * 1.2)
      const mat = ring.current.material
      if (mat instanceof THREE.MeshBasicMaterial) mat.opacity = active ? (1 - p) * 0.8 : 0
    }
  })

  return (
    <>
    {Array.from({ length: TRAIL }, (_, n) => (
      <sprite key={n} ref={el => { if (el) trail.current[n] = el }} visible={false}>
        <spriteMaterial map={halo} color={color} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
      </sprite>
    ))}
    <group ref={root} name={`token-${player.id}`} position={initial}>
      <group ref={bob}>
        <mesh>
          <sphereGeometry args={[0.17, 32, 32]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
        {/* bright core */}
        <mesh>
          <sphereGeometry args={[0.08, 16, 16]} />
          <meshBasicMaterial color="white" toneMapped={false} />
        </mesh>
        {/* soft halo — additive blending makes it "add light" instead of covering things */}
        <sprite scale={active ? 1.3 : 0.95}>
          <spriteMaterial map={halo} color={color} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
        </sprite>
        {/* the light it carries: tints nearby tiles in the player's colour */}
        <pointLight color={color} intensity={active ? 3 : 1.6} distance={2.8} decay={2} />
      </group>
      <mesh ref={ring} position={[0, -REST_Y + TILE_HEIGHT + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.22, 0.27, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
    </>
  )
}
