'use client'

import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import gsap from 'gsap'
import * as THREE from 'three'
import { azimuthForSquare, shortestAngle, squarePose } from './layout'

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
}

interface View { azimuth: number; polar: number; radius: number; tx: number; tz: number }

/**
 * A director on top of OrbitControls. The user can always orbit/zoom; while `follow` is on,
 * game events glide the camera to useful framings. Grabbing the board cancels any glide.
 */
export function CameraRig({ focusSquare, turnKey, zoomSquare, rollCount, follow, reducedMotion, resetKey }: CameraRigProps) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree(s => s.camera)
  const tween = useRef<gsap.core.Tween | null>(null)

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

  // New turn → face the active player's side of the board
  useEffect(() => {
    if (!follow || zoomSquare !== null) return
    glide({ azimuth: azimuthForSquare(focusSquare), polar: DEFAULT_VIEW.polar, radius: DEFAULT_VIEW.radius, tx: 0, tz: 0 })
  }, [turnKey, follow]) // eslint-disable-line react-hooks/exhaustive-deps

  // Buy decision → lean in toward the tile; when it's resolved, pull back to the overview
  useEffect(() => {
    if (!follow) return
    if (zoomSquare === null) {
      glide({ polar: DEFAULT_VIEW.polar, radius: DEFAULT_VIEW.radius, tx: 0, tz: 0 }, 1.1)
      return
    }
    const p = squarePose(zoomSquare)
    glide({ azimuth: azimuthForSquare(zoomSquare), polar: THREE.MathUtils.degToRad(42), radius: 10.5, tx: p.x * 0.55, tz: p.z * 0.55 }, 1.2)
  }, [zoomSquare, follow]) // eslint-disable-line react-hooks/exhaustive-deps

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
      const jitter = Math.sin(v.shake * 60) * 0.12 * (1 - v.shake) // decaying wobble
      c.target.set(v.tx + jitter, 0, v.tz)
      camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(v.radius, v.polar, v.azimuth)))
      c.update()
    }
    const tl = gsap.timeline({ onUpdate: apply })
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
      onStart={() => tween.current?.kill()} // the user grabbed the camera: stop directing
    />
  )
}
