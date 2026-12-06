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
  {
    // A teardrop whose tip leans to one side.
    name: 'flame',
    points: ring(48, (a) => {
      const y = Math.cos(a)
      return [0.85 * Math.sin(a) * Math.sin(a / 2) ** 2 + 0.3 * ((y + 1) / 2) ** 3 - 0.08, y]
    }),
  },
  {
    // Side view of a cup, handle on the right.
    name: 'cup',
    points: [
      [-0.75, 0.75],
      [0.4, 0.75],
      [0.4, 0.45],
      [0.72, 0.45],
      [0.95, 0.22],
      [0.95, -0.12],
      [0.72, -0.35],
      [0.36, -0.35],
      [0.3, -0.8],
      [-0.65, -0.8],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  },
  {
    // An oval body with a forked tail on the right.
    name: 'fish',
    points: [
      new THREE.Vector2(1, 0.55),
      new THREE.Vector2(0.8, 0),
      new THREE.Vector2(1, -0.55),
      ...Array.from({ length: 30 }, (_, i) => {
        const a = -0.25 - (i / 29) * (Math.PI * 2 - 0.5)
        return new THREE.Vector2(-0.22 + 0.78 * Math.cos(a), 0.5 * Math.sin(a))
      }),
    ],
  },
  {
    name: 'sun',
    points: ring(16, (a, i) => {
      const r = i % 2 ? 0.58 : 1
      return [r * Math.sin(a), r * Math.cos(a)]
    }),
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
