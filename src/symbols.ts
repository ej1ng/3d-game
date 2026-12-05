import * as THREE from 'three'

const ring = (count: number, at: (angle: number, index: number) => [number, number]) =>
  Array.from({ length: count }, (_, i) => new THREE.Vector2(...at((i / count) * Math.PI * 2, i)))

const poly = (points: [number, number][]) => points.map(([x, y]) => new THREE.Vector2(x, y))

const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps
    return new THREE.Vector2(cx + rx * Math.cos(a), cy + ry * Math.sin(a))
  })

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
    name: 'moon',
    points: [...arc(-0.2, 0, 0.95, 0.95, 0.88, Math.PI * 2 - 0.88, 24), ...arc(0.25, 0, 0.75, 0.75, -1.366, 1.366 - Math.PI * 2, 18)],
  },
  {
    name: 'lightning bolt',
    points: poly([
      [0.15, 1],
      [-0.55, -0.05],
      [-0.05, -0.05],
      [-0.35, -1],
      [0.6, 0.2],
      [0.1, 0.2],
      [0.5, 1],
    ]),
  },
  {
    name: 'arrow',
    points: poly([
      [-0.9, -0.25],
      [0.2, -0.25],
      [0.2, -0.6],
      [0.95, 0],
      [0.2, 0.6],
      [0.2, 0.25],
      [-0.9, 0.25],
    ]),
  },
  {
    name: 'tree',
    points: poly([
      [-0.15, -1],
      [0.15, -1],
      [0.15, -0.65],
      [0.8, -0.65],
      [0.35, -0.1],
      [0.6, -0.1],
      [0.2, 0.4],
      [0.4, 0.4],
      [0, 1],
      [-0.4, 0.4],
      [-0.2, 0.4],
      [-0.6, -0.1],
      [-0.35, -0.1],
      [-0.8, -0.65],
      [-0.15, -0.65],
    ]),
  },
  {
    name: 'fish',
    points: [
      ...arc(0.2, 0, 0.75, 0.45, 0.5 - Math.PI, Math.PI - 0.5, 30),
      ...poly([
        [-0.95, 0.5],
        [-0.95, -0.5],
      ]),
    ],
  },
  {
    name: 'cat',
    points: [
      ...arc(0, -0.15, 0.75, 0.75, 2.6, Math.PI * 2 + 0.54, 30),
      ...poly([
        [0.7, 0.95],
        [0.25, 0.55],
        [-0.25, 0.55],
        [-0.7, 0.95],
      ]),
    ],
  },
  {
    name: 'cloud',
    points: [
      ...arc(0.55, -0.1, 0.38, 0.38, -1.2, 1.6, 12),
      ...arc(0.05, 0.15, 0.5, 0.5, 0.5, 2.7, 14),
      ...arc(-0.55, -0.1, 0.38, 0.38, 1.5, 4.3, 12),
    ],
  },
  {
    name: 'gem',
    points: poly([
      [-0.9, 0.35],
      [-0.5, 0.8],
      [0.5, 0.8],
      [0.9, 0.35],
      [0, -0.95],
    ]),
  },
  {
    name: 'crown',
    points: poly([
      [-0.9, -0.7],
      [0.9, -0.7],
      [0.9, 0.6],
      [0.45, 0.05],
      [0, 0.75],
      [-0.45, 0.05],
      [-0.9, 0.6],
    ]),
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
