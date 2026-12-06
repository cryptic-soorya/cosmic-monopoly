import * as THREE from 'three'
import { squareToGrid } from '../theme'
import {
  BOARD, CORNER, DICE_SETTLE, HALF, TILE, azimuthForPoint, azimuthForSquare, dieRotationFor, forwardPath, shortestAngle,
  shouldWalk, squarePose, tokenSlot,
} from './layout'

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6)

describe('squarePose', () => {
  it('places the four corners at the board corners', () => {
    const c = HALF - CORNER / 2
    const go = squarePose(0), jail = squarePose(10), parking = squarePose(20), toJail = squarePose(30)
    close(go.x, c); close(go.z, c) // bottom-right
    close(jail.x, -c); close(jail.z, c) // bottom-left
    close(parking.x, -c); close(parking.z, -c) // top-left
    close(toJail.x, c); close(toJail.z, -c) // top-right
    for (const p of [go, jail, parking, toJail]) expect(p.corner).toBe(true)
  })

  it('agrees with the 2D board grid for every square', () => {
    // 2D grid: 11×11, col 1 = left, row 1 = top. Map grid cell centres to world space and compare.
    const cellCenter = (n: number) => {
      // n = 1..11 → world coordinate of that column/row centre
      if (n === 1) return -HALF + CORNER / 2
      if (n === 11) return HALF - CORNER / 2
      return -HALF + CORNER + (n - 1.5) * TILE
    }
    for (let i = 0; i < 40; i++) {
      const { row, col } = squareToGrid(i)
      const p = squarePose(i)
      close(p.x, cellCenter(col))
      close(p.z, cellCenter(row))
    }
  })

  it('keeps every tile inside the board and no two tiles overlap', () => {
    const boxes = Array.from({ length: 40 }, (_, i) => {
      const p = squarePose(i)
      const sideways = p.side % 2 === 1 // left/right columns are rotated 90°
      const w = sideways ? p.depth : p.width
      const d = sideways ? p.width : p.depth
      return { minX: p.x - w / 2, maxX: p.x + w / 2, minZ: p.z - d / 2, maxZ: p.z + d / 2 }
    })
    const eps = 1e-6
    for (const b of boxes) {
      expect(b.minX).toBeGreaterThanOrEqual(-HALF - eps)
      expect(b.maxX).toBeLessThanOrEqual(HALF + eps)
      expect(b.minZ).toBeGreaterThanOrEqual(-HALF - eps)
      expect(b.maxZ).toBeLessThanOrEqual(HALF + eps)
    }
    for (let a = 0; a < 40; a++) for (let b = a + 1; b < 40; b++) {
      const A = boxes[a], B = boxes[b]
      const overlap = A.minX < B.maxX - eps && B.minX < A.maxX - eps && A.minZ < B.maxZ - eps && B.minZ < A.maxZ - eps
      expect(overlap).toBe(false)
    }
    // and together they exactly cover the outer ring
    const area = boxes.reduce((s, b) => s + (b.maxX - b.minX) * (b.maxZ - b.minZ), 0)
    close(area, BOARD * BOARD - (BOARD - 2 * CORNER) ** 2)
  })

  it("rotates each tile so its local -z axis points at the board's centre", () => {
    for (let i = 0; i < 40; i++) {
      if (i % 10 === 0) continue // corners: no inner edge to point at
      const p = squarePose(i)
      const inward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rotationY)
      const toCenter = new THREE.Vector3(-p.x, 0, -p.z).normalize()
      // the inward axis must be perpendicular to the edge and point toward the middle
      expect(inward.dot(toCenter)).toBeGreaterThan(0.5)
    }
  })
})

describe('movement helpers', () => {
  it('walks forward, wrapping past GO', () => {
    expect(forwardPath(37, 3)).toEqual([38, 39, 0, 1, 2, 3])
    expect(forwardPath(5, 5)).toEqual([])
  })
  it('walks for normal rolls but jumps for jail / long card moves / moving back', () => {
    expect(shouldWalk(0, 7)).toBe(true)
    expect(shouldWalk(30, 10)).toBe(false) // Go To Jail
    expect(shouldWalk(7, 4)).toBe(false) // "move back 3" = 37 forward
    expect(shouldWalk(2, 2)).toBe(false) // didn't move
  })
})

describe('tokenSlot', () => {
  it('keeps all 6 slots inside their tile on every side', () => {
    for (const i of [0, 3, 10, 14, 20, 25, 30, 37]) {
      const p = squarePose(i)
      for (let s = 0; s < 6; s++) {
        const [x, z] = tokenSlot(s, p)
        const sideways = p.side % 2 === 1
        const w = sideways ? p.depth : p.width
        const d = sideways ? p.width : p.depth
        expect(Math.abs(x - p.x)).toBeLessThan(w / 2)
        expect(Math.abs(z - p.z)).toBeLessThan(d / 2)
      }
    }
  })
})

describe('dieRotationFor', () => {
  // Face normals as built by Dice3D
  const FACES: Record<number, THREE.Vector3> = {
    1: new THREE.Vector3(0, 1, 0), 6: new THREE.Vector3(0, -1, 0),
    2: new THREE.Vector3(0, 0, 1), 5: new THREE.Vector3(0, 0, -1),
    3: new THREE.Vector3(1, 0, 0), 4: new THREE.Vector3(-1, 0, 0),
  }
  it.each([1, 2, 3, 4, 5, 6])('puts face %i on top, whatever the extra Y spin', value => {
    const [rx, , rz] = dieRotationFor(value)
    for (const spin of [0, 1.3, Math.PI, 5.1]) {
      const e = new THREE.Euler(rx, spin, rz, 'YXZ')
      const up = FACES[value].clone().applyEuler(e)
      expect(up.y).toBeCloseTo(1, 6)
    }
  })
})

describe('camera helpers', () => {
  it('faces the side the square is on', () => {
    expect(azimuthForSquare(5)).toBe(0)
    expect(azimuthForSquare(15)).toBeCloseTo(-Math.PI / 2)
    expect(azimuthForSquare(25)).toBeCloseTo(Math.PI)
    expect(azimuthForSquare(35)).toBeCloseTo(Math.PI / 2)
  })
  it('takes the short way round', () => {
    close(shortestAngle(3, -3) - 3, 2 * Math.PI - 6)
    close(shortestAngle(0, Math.PI / 2), Math.PI / 2)
  })
})

describe('azimuthForPoint', () => {
  it('looks from outside the ring toward each side, matching the per-side azimuths', () => {
    close(azimuthForPoint(0, 5), 0) // bottom row → camera on +z
    close(azimuthForPoint(-5, 0), -Math.PI / 2) // left
    close(Math.abs(azimuthForPoint(0, -5)), Math.PI) // top
    close(azimuthForPoint(5, 0), Math.PI / 2) // right
  })

  it('varies continuously around a corner instead of snapping', () => {
    const a = squarePose(9), b = squarePose(10), c = squarePose(11) // either side of the Jail corner
    const steps = [azimuthForPoint(a.x, a.z), azimuthForPoint(b.x, b.z), azimuthForPoint(c.x, c.z)]
    expect(Math.abs(steps[1] - steps[0])).toBeLessThan(0.5)
    expect(Math.abs(steps[2] - steps[1])).toBeLessThan(0.5)
  })
})

describe('DICE_SETTLE', () => {
  it('is long enough for the dice throw but short enough not to stall play', () => {
    expect(DICE_SETTLE).toBeGreaterThan(1)
    expect(DICE_SETTLE).toBeLessThan(2.5)
  })
})
