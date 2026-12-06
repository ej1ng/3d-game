import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { pathLength, sideLength, unfoldedPath } from './geodesic'
import { isChiral, mirrored, randomChiral } from './polycube'
import { scoreRound, topPercent } from './score'
import { shapes } from './shapes'
import { massOf, sliceFractions } from './slice'
import { makeLevel, segmentDistance, trace } from './trace'

const tris = (geometry: THREE.BufferGeometry) =>
  (geometry.index ? geometry.toNonIndexed() : geometry).getAttribute('position').array

function netNormalAndVolume(t: ArrayLike<number>) {
  const net = new THREE.Vector3()
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  let volume = 0
  let area = 0
  for (let i = 0; i < t.length; i += 9) {
    a.fromArray(t, i)
    b.fromArray(t, i + 3)
    c.fromArray(t, i + 6)
    volume += a.dot(b.clone().cross(c)) / 6
    const n = b.sub(a).cross(c.sub(a))
    area += n.length() / 2
    net.add(n)
  }
  return { leak: net.length() / area, volume }
}

describe('sliceFractions', () => {
  const box = tris(new THREE.BoxGeometry(1.9, 1.3, 1.1))

  it('halves a box through its centre at any tilt', () => {
    const { volume, area } = sliceFractions(box, [0.48, 0.6, 0.64], 0)
    expect(volume).toBeCloseTo(0.5, 6)
    expect(area).toBeCloseTo(0.5, 6)
  })

  it('cuts a box at a quarter of its width', () => {
    expect(sliceFractions(box, [1, 0, 0], -0.475).volume).toBeCloseTo(0.25, 6)
  })

  it('matches the spherical cap formula', () => {
    const { volume, area } = sliceFractions(tris(new THREE.SphereGeometry(1, 48, 24)), [0, 1, 0], -0.5)
    expect(volume).toBeCloseTo(0.15625, 2)
    expect(area).toBeCloseTo(0.25, 2)
  })
})

describe('shapes', () => {
  it('are closed, outward-facing solids', () => {
    for (const shape of shapes) {
      const { triangles } = shape.make()
      const { leak, volume } = netNormalAndVolume(triangles)
      expect(leak, shape.name).toBeLessThan(1e-4)
      expect(volume, shape.name).toBeGreaterThan(0.3)
      const a = sliceFractions(triangles, [0.6, 0.64, 0.48], 0.1)
      const b = sliceFractions(triangles, [-0.6, -0.64, -0.48], -0.1)
      expect(a.volume + b.volume, shape.name).toBeCloseTo(1, 6)
      expect(a.volume, shape.name).toBeGreaterThan(0.05)
      expect(a.volume, shape.name).toBeLessThan(0.95)
    }
  })
})

describe('scoreRound', () => {
  it('rewards accuracy and caps the time penalty at three quarters', () => {
    expect(scoreRound(1, 0, 15)).toBe(1000)
    expect(scoreRound(1, 999, 15)).toBe(250)
    expect(scoreRound(0, 0, 15)).toBe(0)
  })
})

describe('topPercent', () => {
  it('ranks better scores higher and stays between 1 and 99', () => {
    expect(topPercent(1000)).toBe(1)
    expect(topPercent(0)).toBe(99)
    expect(topPercent(520)).toBe(50)
    expect(topPercent(789)).toBe(10)
    expect(topPercent(800)).toBeLessThan(topPercent(600))
  })
})

describe('massOf', () => {
  it('finds the volume and centre of a shifted box', () => {
    const { volume, centre } = massOf(tris(new THREE.BoxGeometry(2, 1, 3).translate(1, 2, 3)))
    expect(volume).toBeCloseTo(6, 6)
    centre.forEach((c, i) => expect(c).toBeCloseTo(i + 1, 6))
  })
})

describe('polycube', () => {
  it('tells chiral stacks from symmetric ones', () => {
    expect(isChiral([[0, 0, 0], [1, 0, 0], [2, 0, 0]])).toBe(false)
    for (let i = 0; i < 20; i++) {
      const cells = randomChiral()
      expect(new Set(cells.map(String)).size).toBe(7)
      expect(isChiral(cells)).toBe(true)
      expect(isChiral(mirrored(cells))).toBe(true)
    }
  })
})

describe('trace', () => {
  it('turns a beam a quarter turn off a 45 degree mirror', () => {
    const [, hit, end] = trace([0, 0], 0, [{ at: [2, 0], dir: [Math.SQRT1_2, Math.SQRT1_2], half: 1 }])
    expect(hit).toEqual([2, 0])
    expect(end[0]).toBeCloseTo(2, 6)
    expect(end[1]).toBeCloseTo(12, 6)
  })

  it('builds levels whose ideal shot bounces off every mirror onto the target', () => {
    for (let count = 6; count <= 17; count++)
      for (let i = 0; i < 10; i++) {
        const level = makeLevel(Math.random, count)
        const shot = trace(level.emitter, level.angle, level.mirrors, 12, count)
        expect(level.mirrors.length).toBe(count)
        expect(shot.length).toBe(count + 2)
        expect(segmentDistance(shot[count], shot[count + 1], level.target)).toBeLessThan(1e-6)
      }
  })
})

describe('geodesic', () => {
  const box = { w: 3, h: 1.1, d: 1.5 }
  const start = { x: -0.8, y: 0.6 }
  const end = { x: 0.9, y: 0.8 }

  it('finds the trail no other pair of edge points beats', () => {
    const best = unfoldedPath(box, start, end)
    expect(pathLength(box, start, end, best.front, best.back)).toBeCloseTo(best.length, 9)
    for (let front = -1.4; front <= 1.4; front += 0.2)
      for (let back = -1.4; back <= 1.4; back += 0.2)
        expect(pathLength(box, start, end, front, back)).toBeGreaterThanOrEqual(best.length - 1e-9)
    expect(sideLength(box, start, end)).toBeGreaterThan(best.length)
  })
})
