'use client'

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import gsap from 'gsap'
import * as THREE from 'three'
import { azimuthForPoint, azimuthForSquare, shortestAngle, squarePose } from './layout'

export const DEFAULT_VIEW = { polar: THREE.MathUtils.degToRad(43), radius: 19.5 }

interface CameraRigProps {
  /** square the camera should face (the active player's position) */
  focusSquare: number
  /** changes when a new turn starts → orbit to the new player's side */
  turnKey: string
  /** square being offered for purchase → zoom toward it */
  zoomSquare: number | null
  /** increments on every roll → pull back + shake */
  rollCount: number
  follow: boolean
  reducedMotion: boolean
  /** bump to snap back to the default view */
  resetKey: number
  /** id of the active player: their token is what the camera follows while it moves */
  tokenId: string
  /** the active token is moving (or about to, once the dice land): hold other camera moves back */
  busy: boolean
}

// While a token walks the camera leans in and tracks it
const FOLLOW = { polar: THREE.MathUtils.degToRad(48), radius: 13, lead: 0.72 }

interface View { azimuth: number; polar: number; radius: number; tx: number; tz: number }

/**
 * A director on top of OrbitControls. The user can always orbit/zoom; while `follow` is on,
 * game events glide the camera to useful framings. Grabbing the board cancels any glide.
 */
export function CameraRig({ focusSquare, turnKey, zoomSquare, rollCount, follow, reducedMotion, resetKey, tokenId, busy }: CameraRigProps) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree(s => s.camera)
  const tween = useRef<gsap.core.Animation | null>(null)
  const scene = useThree(s => s.scene)
  const grabbed = useRef(false) // the user is dragging: never fight them

  /** Read the camera's current position as (azimuth, polar, radius) around the orbit target. */
  const currentView = (): View | null => {
    const c = controls.current
    if (!c) return null
    const offset = camera.position.clone().sub(c.target)
    const s = new THREE.Spherical().setFromVector3(offset)
    return { azimuth: s.theta, polar: s.phi, radius: s.radius, tx: c.target.x, tz: c.target.z }
  }

  /** Glide from the current view to `to` (any fields left out stay as they are). */
  const glide = (to: Partial<View>, duration = 1.4, ease = 'power3.inOut') => {
    const c = controls.current
    const from = currentView()
    if (!c || !from) return
    tween.current?.kill()
    const v = { ...from }
    const target: View = { ...from, ...to }
    target.azimuth = shortestAngle(from.azimuth, target.azimuth) // never spin the long way round
    const apply = () => {
      c.target.set(v.tx, 0, v.tz)
      camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(v.radius, v.polar, v.azimuth)))
      c.update()
    }
    if (reducedMotion) { Object.assign(v, target); apply(); return }
    tween.current = gsap.to(v, { ...target, duration, ease, onUpdate: apply })
  }

  // New turn → face the active player's side (if their token is still travelling, the effect below handles it)
  useEffect(() => {
    if (!follow || zoomSquare !== null || busy) return
    glide({ azimuth: azimuthForSquare(focusSquare), polar: DEFAULT_VIEW.polar, radius: DEFAULT_VIEW.radius, tx: 0, tz: 0 })
  }, [turnKey, follow]) // eslint-disable-line react-hooks/exhaustive-deps

  // The token has landed (or a buy decision opened/closed): frame the tile it's offering, else settle on the overview.
  // Waiting for `busy` to clear is what stops the camera zooming to a tile before the piece has got there.
  useEffect(() => {
    if (!follow || busy) return
    if (zoomSquare === null) {
      glide({ azimuth: azimuthForSquare(focusSquare), polar: DEFAULT_VIEW.polar, radius: DEFAULT_VIEW.radius, tx: 0, tz: 0 }, 1.1)
      return
    }
    // aim most of the way at the tile (not the board centre) and come in close, facing it from the middle
    const p = squarePose(zoomSquare)
    glide({ azimuth: azimuthForPoint(p.x, p.z), polar: THREE.MathUtils.degToRad(46), radius: 9, tx: p.x * 0.8, tz: p.z * 0.8 }, 1.2)
  }, [zoomSquare, follow, busy]) // eslint-disable-line react-hooks/exhaustive-deps

  // While the active token walks: track it every frame. Exponential smoothing (1 - e^(-k·dt)) keeps the
  // motion frame-rate independent and means the camera trails the piece slightly instead of being glued to it.
  const following = useRef(false)
  useFrame((_, dt) => {
    const c = controls.current
    const token = follow && !reducedMotion && !grabbed.current ? scene.getObjectByName(`token-${tokenId}`) : undefined
    if (!c || !token || !token.userData.moving) { following.current = false; return }
    if (!following.current) { following.current = true; tween.current?.kill() } // take over from any glide/shake
    const from = currentView()
    if (!from) return
    const k = 1 - Math.exp(-3.2 * Math.min(dt, 0.1))
    const { x, z } = token.position
    const az = from.azimuth + (shortestAngle(from.azimuth, azimuthForPoint(x, z)) - from.azimuth) * k
    const v: View = {
      azimuth: az,
      polar: from.polar + (FOLLOW.polar - from.polar) * k,
      radius: from.radius + (FOLLOW.radius - from.radius) * k,
      tx: from.tx + (x * FOLLOW.lead - from.tx) * k,
      tz: from.tz + (z * FOLLOW.lead - from.tz) * k,
    }
    c.target.set(v.tx, 0, v.tz)
    camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(v.radius, v.polar, v.azimuth)))
    c.update()
  })

  // Dice roll → quick pull back + a little shake (the camera "feels" the impact)
  const firstRoll = useRef(rollCount)
  useEffect(() => {
    if (firstRoll.current === rollCount) return
    firstRoll.current = rollCount
    if (!follow || reducedMotion) return
    const from = currentView()
    if (!from) return
    tween.current?.kill()
    const c = controls.current
    const v = { ...from, shake: 0 }
    const apply = () => {
      if (!c) return
      const jitter = Math.sin(v.shake * 60) * 0.05 * (1 - v.shake) // decaying wobble
      c.target.set(v.tx + jitter, 0, v.tz)
      camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(v.radius, v.polar, v.azimuth)))
      c.update()
    }
    const tl = gsap.timeline({ onUpdate: apply })
    tween.current = tl
    tl.to(v, { radius: from.radius + 2.5, duration: 0.35, ease: 'power2.out' })
      .to(v, { shake: 1, duration: 0.6, ease: 'none' }, 0.25)
      .to(v, { radius: from.radius, duration: 0.8, ease: 'power2.inOut' }, 0.5)
    return () => { tl.kill() }
  }, [rollCount]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Reset view" button
  useEffect(() => {
    if (resetKey === 0) return
    glide({ azimuth: azimuthForSquare(focusSquare), polar: DEFAULT_VIEW.polar, radius: DEFAULT_VIEW.radius, tx: 0, tz: 0 }, 1)
  }, [resetKey]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={7}
      maxDistance={26}
      minPolarAngle={THREE.MathUtils.degToRad(12)}
      maxPolarAngle={THREE.MathUtils.degToRad(72)} // never go under the board
      onStart={() => { grabbed.current = true; tween.current?.kill() }} // the user grabbed the camera: stop directing
      onEnd={() => { grabbed.current = false }}
    />
  )
}
