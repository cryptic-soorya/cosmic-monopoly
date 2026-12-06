// Pure geometry for the 3D board. No React, no three.js — so it's trivially unit-testable.
//
// World axes (looking down from above, camera starts at +z):
//   +x = right, -x = left, +z = toward the viewer (bottom row), -z = away (top row), +y = up.
//
// Same layout as the 2D board (`squareToGrid` in ../theme.ts): GO bottom-right, then clockwise
// bottom row (1–9, moving left) → Jail (10) → left column (11–19, moving up) → Free Parking (20)
// → top row (21–29, moving right) → Go To Jail (30) → right column (31–39, moving down).

export const TILE = 1 // width of a regular square along the edge
export const CORNER = 1.45 // corners are square and bigger (matches the 2D grid's 1.45fr)
export const BOARD = CORNER * 2 + TILE * 9 // 11.9 world units edge to edge
export const HALF = BOARD / 2
export const TILE_HEIGHT = 0.12

export type BoardSide = 0 | 1 | 2 | 3 // bottom, left, top, right

export interface SquarePose {
  x: number
  z: number
  /** size along the board edge */
  width: number
  /** size from the outer edge to the inner edge */
  depth: number
  side: BoardSide
  corner: boolean
  /**
   * Y rotation that turns a tile laid out for the bottom row into this side.
   * After it, the tile's local -z axis always points at the board's center,
   * so "top of the texture" = inner edge, where the color band lives.
   */
  rotationY: number
}

/**
 * Where square `index` (0–39) sits.
 * Trick: compute every square as if it were on the bottom row, then rotate that point
 * 90° per side. A 90° rotation around Y maps (x, z) → (-z, x).
 */
export function squarePose(index: number): SquarePose {
  const i = ((index % 40) + 40) % 40
  const side = Math.floor(i / 10) as BoardSide
  const k = i % 10
  const corner = k === 0

  let x = corner ? HALF - CORNER / 2 : HALF - CORNER - (k - 0.5) * TILE
  let z = HALF - CORNER / 2
  for (let s = 0; s < side; s++) [x, z] = [-z, x]

  return {
    x,
    z,
    width: corner ? CORNER : TILE,
    depth: CORNER,
    side,
    corner,
    rotationY: -side * (Math.PI / 2),
  }
}

/** Squares a token walks through to get from `from` to `to`, moving forward (clockwise). */
export function forwardPath(from: number, to: number): number[] {
  const steps = (((to - from) % 40) + 40) % 40
  return Array.from({ length: steps }, (_, n) => (from + n + 1) % 40)
}

/**
 * A normal roll moves 2–12 squares forward. Anything else (Go To Jail, "move back 3",
 * "advance to GO" from far away) is a teleport-style jump rather than a walk —
 * walking 30 squares would take ~10 seconds and nobody wants to watch that.
 */
export const MAX_WALK = 12

export function shouldWalk(from: number, to: number): boolean {
  const steps = forwardPath(from, to).length
  return steps > 0 && steps <= MAX_WALK
}

/**
 * Small offsets so several tokens on one square don't overlap: a 3×2 grid in the
 * tile's own frame, then rotated to the tile's side so it stays inside the tile.
 */
export function tokenSlot(slot: number, pose: SquarePose): [number, number] {
  const col = (slot % 3) - 1 // -1, 0, 1
  const row = Math.floor(slot / 3) % 2 // 0, 1
  const spread = pose.corner ? 0.34 : 0.24
  // local frame: u along the edge, v toward the outer edge (away from the color band)
  const u = col * spread
  const v = 0.12 + row * spread
  const c = Math.cos(pose.rotationY)
  const s = Math.sin(pose.rotationY)
  // rotate (u, v) by rotationY around Y: x' = u·cos + v·sin, z' = -u·sin + v·cos
  return [pose.x + u * c + v * s, pose.z - u * s + v * c]
}

/**
 * Euler rotation (order 'YXZ') that puts face `value` on top of a die built with
 * +Y=1, -Y=6, +Z=2, -Z=5, +X=3, -X=4 (opposite faces add up to 7, like a real die).
 * Order 'YXZ' means: tilt first (X or Z), then spin around world-up Y — so we can add
 * any random Y spin without changing which face is on top.
 */
export function dieRotationFor(value: number): [number, number, number] {
  switch (value) {
    case 1: return [0, 0, 0]
    case 6: return [Math.PI, 0, 0]
    case 2: return [-Math.PI / 2, 0, 0]
    case 5: return [Math.PI / 2, 0, 0]
    case 3: return [0, 0, Math.PI / 2]
    case 4: return [0, 0, -Math.PI / 2]
    default: return [0, 0, 0]
  }
}

/**
 * Camera azimuth (radians around Y, 0 = camera on +z looking at the board) that faces
 * the side a square is on. Used to orbit toward the active player.
 */
export function azimuthForSquare(index: number): number {
  const side = squarePose(index).side
  // bottom → camera at +z (0); left → camera at -x; top → -z; right → +x
  return [0, -Math.PI / 2, Math.PI, Math.PI / 2][side]
}

/** Shortest signed angle from `from` to `to`, so camera orbits never spin the long way round. */
export function shortestAngle(from: number, to: number): number {
  const d = ((to - from + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
  return from + d
}

/** How long the dice tumble before they settle. Tokens wait this long before they start walking. */
export const DICE_SETTLE = 1.5

/**
 * Camera azimuth that looks at a world point from outside the ring (0 = camera on +z).
 * Unlike azimuthForSquare it varies continuously, so following a walking token turns the camera
 * smoothly round corners instead of snapping between the four sides.
 */
export function azimuthForPoint(x: number, z: number): number {
  return Math.atan2(x, z)
}
