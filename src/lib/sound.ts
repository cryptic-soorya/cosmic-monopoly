import { useSyncExternalStore } from 'react'

// Tiny synthesised sound set (Web Audio, no asset files). Off by default: browsers block audio until a
// gesture anyway, and an unexpected noise is worse than a missing one. The choice is remembered per browser.
export type Cue = 'roll' | 'buy' | 'rent' | 'card' | 'build' | 'trade' | 'jail' | 'bankrupt'

const STORAGE_KEY = 'cosmic-sound'

let enabled = false
let loaded = false
let ctx: AudioContext | null = null
const listeners = new Set<() => void>()

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try {
    enabled = localStorage.getItem(STORAGE_KEY) === 'on'
  } catch {
    // storage blocked (private window): stay off
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setSoundEnabled(on: boolean) {
  load()
  enabled = on
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    // not persisted; still applies for this page
  }
  listeners.forEach(l => l())
  if (on) playCue('trade') // confirmation blip, and it unlocks the AudioContext inside the click gesture
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      load()
      return enabled
    },
    () => false,
  )
}

// [frequency Hz, start offset s, duration s]
const NOTES: Record<Cue, [number, number, number][]> = {
  roll: [[220, 0, 0.05], [260, 0.07, 0.05], [200, 0.14, 0.05], [300, 0.21, 0.07]],
  buy: [[523, 0, 0.12], [784, 0.1, 0.22]],
  rent: [[392, 0, 0.12], [262, 0.1, 0.22]],
  card: [[880, 0, 0.1], [1175, 0.08, 0.1], [1568, 0.16, 0.16]],
  build: [[330, 0, 0.08], [415, 0.08, 0.08], [523, 0.16, 0.14]],
  trade: [[600, 0, 0.08], [800, 0.08, 0.1]],
  jail: [[130, 0, 0.3], [98, 0.2, 0.4]],
  bankrupt: [[330, 0, 0.2], [247, 0.18, 0.2], [165, 0.36, 0.5]],
}

export function playCue(cue: Cue) {
  load()
  if (!enabled || typeof window === 'undefined') return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const start = ctx.currentTime
    for (const [freq, offset, length] of NOTES[cue]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = cue === 'jail' || cue === 'bankrupt' ? 'sawtooth' : 'triangle'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, start + offset)
      gain.gain.exponentialRampToValueAtTime(0.12, start + offset + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + length)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start + offset)
      osc.stop(start + offset + length + 0.02)
    }
  } catch {
    // no audio device or blocked: sound is a nicety, never an error
  }
}
