'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import * as THREE from 'three'
import type { GameState } from '@/game/types'
import { SQUARES } from '@/game/board-data'
import { getPendingPurchase, getAsset, getRentNow } from '@/game/engine'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { assetAt, playerIndexOf } from '../theme'
import { BoardSquare } from './BoardSquare'
import { BoardCenter } from './BoardCenter'
import { Token3D } from './Token3D'
import { Dice3D } from './Dice3D'
import { CameraRig, DEFAULT_VIEW } from './CameraRig'
import { useCosmicPalette } from './palette'
import { useReducedMotion } from '@/hooks/useReducedMotion'

interface Board3DProps {
  state: GameState
  selectedSquare: number
  onSelectSquare: (squareIndex: number) => void
  /** the turn controls (CenterConsole in its "hud" variant), shown under the 3D view */
  children: ReactNode
}

/** Canvas text needs the web fonts loaded first, or tiles get drawn in a fallback font. */
function useFontsReady(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    document.fonts.ready.then(() => { if (alive) setReady(true) })
    return () => { alive = false }
  }, [])
  return ready
}

// Initial camera: DEFAULT_VIEW expressed as an xyz position (azimuth 0 = looking from the GO side)
const START = new THREE.Vector3().setFromSpherical(new THREE.Spherical(DEFAULT_VIEW.radius, DEFAULT_VIEW.polar, 0))

/**
 * Phase 4 — the 3D board. A pure *view* of GameState: it never changes game state, only reads it.
 * Same props as Board2D so Arena can swap between them.
 */
export default function Board3D({ state, selectedSquare, onSelectSquare, children }: Board3DProps) {
  const palette = useCosmicPalette()
  const fontsReady = useFontsReady()
  const reducedMotion = useReducedMotion()
  const [follow, setFollow] = useState(true)
  const [resetKey, setResetKey] = useState(0)
  const [contextLost, setContextLost] = useState(false)
  // Which tokens are mid-walk (or waiting for the dice to land). The camera follows / holds back on this.
  const [moving, setMoving] = useState<Record<string, boolean>>({})
  const onMotion = useCallback((id: string, isMoving: boolean) => {
    setMoving(prev => (!!prev[id] === isMoving ? prev : { ...prev, [id]: isMoving }))
  }, [])

  // A lost GPU context can't be drawn into. Throwing while rendering hands over to Arena's error boundary,
  // which keeps the game going on the 2D board.
  if (contextLost) throw new Error('WebGL context lost')

  const current = state.players[state.currentPlayerIndex]
  const rollCount = state.log.filter(l => l.type === 'roll').length // same signal the 2D dice use
  const pending = state.turnPhase === 'awaiting_buy' ? getPendingPurchase(state) : null
  const zoomSquare = pending ? getAsset(state, pending)?.squareIndex ?? null : null

  // Which slot each token takes on its square, so tokens sharing a square spread out
  const slots = useMemo(() => {
    const seen = new Map<number, number>()
    return state.players.map(p => {
      const n = seen.get(p.position) ?? 0
      if (!p.isBankrupt) seen.set(p.position, n + 1)
      return n
    })
  }, [state.players])

  return (
    <div className="mx-auto flex w-full max-w-[calc((100vh-7rem)*1.25)] flex-col gap-3">
      <div className="relative aspect-[5/4] w-full overflow-hidden rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-void shadow-[var(--glow-nebula)]">
        <Canvas
          camera={{ position: START.toArray(), fov: 40, near: 0.1, far: 200 }}
          dpr={[1, 2]} // crisp on Retina, but capped so 4K screens don't melt the GPU
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', event => {
              event.preventDefault()
              setContextLost(true)
            })
          }}
          onPointerMissed={() => onSelectSquare(current.position)} // click empty space → back to "current square"
        >
          <color attach="background" args={[palette.void]} />
          <fog attach="fog" args={[palette.void, 22, 48]} />

          <ambientLight intensity={0.35} />
          <hemisphereLight args={[palette.nebula, palette.void, 0.5]} />
          <directionalLight position={[6, 12, 8]} intensity={1.1} />

          <Stars radius={60} depth={30} count={2500} factor={3} fade speed={0.6} />

          <BoardCenter palette={palette} fontsReady={fontsReady} />

          {SQUARES.map(square => {
            const asset = assetAt(state, square.index)
            return (
              <BoardSquare
                key={square.index}
                square={square}
                asset={asset}
                ownerIndex={playerIndexOf(state, asset?.ownerId ?? null)}
                selected={selectedSquare === square.index}
                pot={square.type === 'free_parking' ? state.freeParking : undefined}
                rent={square.propertyId ? getRentNow(state, square.propertyId) ?? undefined : undefined}
                palette={palette}
                fontsReady={fontsReady}
                onSelect={onSelectSquare}
              />
            )
          })}

          {state.players.map((player, index) => (
            <Token3D
              key={player.id}
              player={player}
              index={index}
              slot={slots[index]}
              active={index === state.currentPlayerIndex && state.phase === 'playing'}
              palette={palette}
              reducedMotion={reducedMotion}
              rollCount={rollCount}
              onMotion={onMotion}
            />
          ))}

          <Dice3D dice={state.dice} rollCount={rollCount} palette={palette} reducedMotion={reducedMotion} />

          <CameraRig
            focusSquare={current.position}
            turnKey={`${state.turnCount}:${state.currentPlayerIndex}`}
            zoomSquare={zoomSquare}
            rollCount={rollCount}
            follow={follow}
            reducedMotion={reducedMotion}
            resetKey={resetKey}
            tokenId={current.id}
            busy={!!moving[current.id]}
          />
        </Canvas>

        {/* camera controls, top-right */}
        <div className="pointer-events-none absolute right-3 top-3 flex gap-2">
          <CosmicButton variant="ghost" size="sm" className="pointer-events-auto" onClick={() => setFollow(f => !f)} aria-pressed={follow}>
            {follow ? 'Camera: follow' : 'Camera: free'}
          </CosmicButton>
          <CosmicButton variant="ghost" size="sm" className="pointer-events-auto" onClick={() => setResetKey(k => k + 1)}>
            Reset view
          </CosmicButton>
        </div>
        <p className="pointer-events-none absolute bottom-3 left-3 font-mono text-[10px] uppercase tracking-widest text-slate-500">
          Drag to orbit · scroll to zoom · click a tile
        </p>
      </div>

      {/* turn controls live under the board so they never hide tiles */}
      <div className="rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-deep/80 backdrop-blur">{children}</div>
    </div>
  )
}
