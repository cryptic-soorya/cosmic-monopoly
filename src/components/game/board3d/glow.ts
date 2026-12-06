import * as THREE from 'three'

// A soft white radial gradient used for every glow sprite (token halos, dice glints, centre core).
// Sprites tint it with their own colour, so one tiny texture serves the whole scene.
// Our stand-in for bloom post-processing: much cheaper, and no extra dependency.

let cached: THREE.CanvasTexture | null = null

export function glowTexture(): THREE.CanvasTexture {
  if (cached) return cached
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  cached = new THREE.CanvasTexture(canvas)
  cached.colorSpace = THREE.SRGBColorSpace
  return cached
}

let beamCached: THREE.CanvasTexture | null = null

/** A vertical fade (opaque at the bottom, transparent at the top) for light beams. */
export function beamTexture(): THREE.CanvasTexture {
  if (beamCached) return beamCached
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  const g = ctx.createLinearGradient(0, 128, 0, 0)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.25)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 4, 128)
  beamCached = new THREE.CanvasTexture(canvas)
  beamCached.colorSpace = THREE.SRGBColorSpace
  return beamCached
}
