import * as THREE from 'three'

const ring = (count: number, at: (angle: number, index: number) => [number, number]) =>
  Array.from({ length: count }, (_, i) => new THREE.Vector2(...at((i / count) * Math.PI * 2, i)))

export const symbols = [
  {
    name: 'star',
    points: ring(10, (a, i) => {
      const r = i % 2 ? 0.45 : 1
      return [r * Math.sin(a), r * Math.cos(a)]
    }),
  },
  {
    name: 'heart',
    points: ring(48, (a) => [
      (16 * Math.sin(a) ** 3) / 17,
      (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 + 0.12,
    ]),
  },
  {
    name: 'flower',
    points: ring(60, (a) => {
      const r = 0.62 + 0.38 * Math.cos(5 * a)
      return [r * Math.sin(a), r * Math.cos(a)]
    }),
  },
  {
    name: 'house',
    points: [
      [-0.8, -0.85],
      [0.8, -0.85],
      [0.8, 0.15],
      [0, 0.95],
      [-0.8, 0.15],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  },
]

export function resample(points: THREE.Vector2[], count: number) {
  const closed = [...points, points[0]]
  const lengths = points.map((p, i) => p.distanceTo(closed[i + 1]))
  const total = lengths.reduce((a, b) => a + b, 0)
  const out: THREE.Vector2[] = []
  let segment = 0
  let walked = 0
  for (let k = 0; k < count; k++) {
    const at = (k / count) * total
    while (walked + lengths[segment] < at) walked += lengths[segment++]
    out.push(closed[segment].clone().lerp(closed[segment + 1], (at - walked) / lengths[segment]))
  }
  return out
}

export function inside(points: THREE.Vector2[], x: number, y: number) {
  let hit = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]
    const b = points[j]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}
