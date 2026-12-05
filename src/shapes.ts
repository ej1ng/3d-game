import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Paint = number | ((x: number, y: number, z: number) => number)

const color = new THREE.Color()

export function part(source: THREE.BufferGeometry, paint: Paint, facet = 6) {
  const geometry = source.index ? source.toNonIndexed() : source
  const pos = geometry.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += facet) {
    const size = Math.min(facet, pos.count - i)
    const mid = [0, 0, 0]
    for (let k = 0; k < size; k++) for (let axis = 0; axis < 3; axis++) mid[axis] += pos.getComponent(i + k, axis) / size
    color.set(typeof paint === 'number' ? paint : paint(mid[0], mid[1], mid[2]))
    for (let k = 0; k < size; k++) color.toArray(colors, (i + k) * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

export function lathe(points: [number, number][]) {
  const outline = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(points.length * 8)
  for (const p of outline) p.x = Math.max(p.x, 0)
  outline[0].x = outline[outline.length - 1].x = 0
  return new THREE.LatheGeometry(outline, 48)
}

export const blob = (radius: number) => new THREE.SphereGeometry(radius, 20, 14)

export function woodBox(w: number, h: number, d: number, radius: number, plank = 0xc98d52, frame = 0x8a5631) {
  const half = [w / 2, h / 2, d / 2]
  return part(new RoundedBoxGeometry(w, h, d, 3, radius), (x, y, z) =>
    [x, y, z].filter((c, i) => Math.abs(c) > half[i] - radius * 1.2).length >= 2 ? frame : plank,
  )
}

function model(solid: THREE.BufferGeometry[], decor: THREE.BufferGeometry[] = []) {
  const geometry = mergeGeometries([...solid, ...decor])!
  const measured = mergeGeometries(solid)!
  geometry.computeBoundingBox()
  const shift = geometry.boundingBox!.getCenter(new THREE.Vector3()).negate()
  geometry.translate(shift.x, shift.y, shift.z)
  measured.translate(shift.x, shift.y, shift.z)
  return { geometry, triangles: measured.getAttribute('position').array as ArrayLike<number> }
}

function plant() {
  const pot = part(
    lathe([
      [0, -0.9],
      [0.5, -0.9],
      [0.58, -0.5],
      [0.68, -0.06],
      [0.76, 0],
      [0.76, 0.14],
      [0.66, 0.16],
      [0, 0.16],
    ]),
    (x, y, z) => (y > 0.15 && Math.hypot(x, z) < 0.66 ? 0x5f3b28 : y > -0.04 ? 0xb85f33 : 0xcf7645),
  )
  const leaf = (turn: number, tilt: number, size: number, green: number) =>
    part(blob(0.2), green)
      .scale(0.8 * size, 2.6 * size, 0.4 * size)
      .translate(0, 0.5 * size, 0)
      .rotateZ(tilt)
      .rotateY(turn)
      .translate(0, 0.16, 0)
  return model([
    pot,
    leaf(0, 0.05, 1.25, 0x86ad55),
    ...[0, 1, 2, 3, 4].map((i) => leaf(i * 1.257 + 0.3, 0.6, 1, i % 2 ? 0x86ad55 : 0x6f9a46)),
  ])
}

function candle() {
  const jar = part(
    lathe([
      [0, -0.6],
      [0.7, -0.6],
      [0.76, -0.5],
      [0.76, 0.34],
      [0.7, 0.42],
      [0, 0.42],
    ]),
    (x, y, z) =>
      y > 0.4 && Math.hypot(x, z) < 0.7 ? 0xf7e3bd : y > -0.32 && y < 0.14 ? 0xe9b949 : 0x6fb7ad,
  )
  const flame = (x: number) => [
    part(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), 0x5f3b28).translate(x, 0.47, 0),
    part(blob(0.08), 0xf59a2e).scale(1, 1.7, 1).translate(x, 0.65, 0),
  ]
  return model([jar, ...flame(-0.25), ...flame(0.25)])
}

function books() {
  const book = (w: number, h: number, d: number, cover: number, y: number, turn: number) =>
    part(new RoundedBoxGeometry(w, h, d, 3, 0.03), (x, _y, z) =>
      Math.abs(x) > w / 2 - 0.01 || z < 0.01 - d / 2 ? 0xf2d9a2 : cover,
    )
      .rotateY(turn)
      .translate(0, y, 0)
  return model([
    book(1.7, 0.3, 1.2, 0x4f8f8a, 0.15, 0.1),
    book(1.5, 0.26, 1.1, 0xd9a441, 0.43, -0.25),
    book(1.6, 0.22, 1.15, 0xb5523f, 0.67, 0.2),
    book(1.2, 0.28, 0.9, 0x7f8a3c, 0.92, -0.1),
  ])
}

function cushions() {
  const cushion = () =>
    part(
      lathe([
        [0, -0.25],
        [0.6, -0.25],
        [0.94, -0.15],
        [1, 0],
        [0.94, 0.15],
        [0.6, 0.25],
        [0, 0.25],
      ]),
      (x, y, z) => (y > 0.2 && Math.hypot(x, z) < 0.72 ? 0xd6862b : 0xedb84a),
    )
  return model([cushion(), cushion().translate(0.06, 0.5, 0.03)])
}

function boba() {
  const cup = part(
    lathe([
      [0, -0.8],
      [0.42, -0.8],
      [0.48, -0.7],
      [0.58, 0.38],
      [0.64, 0.44],
      [0.64, 0.52],
      [0.34, 0.64],
      [0, 0.66],
    ]),
    (_x, y) => (y > 0.4 ? 0x6fb7ad : y < -0.45 ? 0x7a4b2e : 0xe8a9a0),
  )
  const straw = part(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 10), 0xd9534a).translate(0, 0.99, 0).rotateZ(-0.1)
  const sticker = part(blob(0.17), 0xfff3e0).scale(1, 1, 0.2).translate(0, -0.05, 0.54)
  return model([cup, straw], [sticker])
}

function bouquet() {
  const wrap = part(
    lathe([
      [0, -1],
      [0.12, -0.96],
      [0.3, -0.3],
      [0.62, 0.34],
      [0.64, 0.4],
      [0, 0.4],
    ]),
    (_x, y) => (y > 0.39 ? 0x5f8a3e : 0xe9b949),
  )
  const rose = (x: number, y: number, z: number) => part(blob(0.17), 0xc8413a).translate(x, y, z)
  const ring = [0, 1, 2, 3, 4, 5].map((i) => rose(0.36 * Math.cos(i * 1.0472), 0.55, 0.36 * Math.sin(i * 1.0472)))
  const ribbon = part(new THREE.TorusGeometry(0.25, 0.05, 10, 24), 0x8a5631).rotateX(Math.PI / 2).translate(0, -0.5, 0)
  return model([wrap, rose(0, 0.64, 0), ...ring], [ribbon])
}

function camera() {
  const body = part(new RoundedBoxGeometry(1.4, 0.9, 0.6, 3, 0.1), (_x, y) => (y > 0.2 ? 0x8a5631 : 0xe2b25a))
  const lens = part(new THREE.CylinderGeometry(0.3, 0.33, 0.3, 24), (_x, y) => (y > 0.14 ? 0x7fd0c8 : 0x5f3b28))
    .rotateX(Math.PI / 2)
    .translate(0, -0.05, 0.45)
  const finder = part(new RoundedBoxGeometry(0.4, 0.16, 0.36, 2, 0.04), 0x5f3b28).translate(-0.3, 0.53, 0)
  const button = part(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12), 0xd9534a).translate(0.42, 0.49, 0)
  return model([body, lens, finder, button])
}

function mushroom() {
  const body = part(
    lathe([
      [0, -1],
      [0.42, -0.95],
      [0.4, -0.6],
      [0.3, -0.1],
      [0.6, -0.02],
      [1.05, 0.05],
      [1, 0.3],
      [0.72, 0.65],
      [0.36, 0.88],
      [0, 0.95],
    ]),
    (x, y, z) => (y > 0.06 ? 0xcc4b3c : y > -0.15 && Math.hypot(x, z) > 0.34 ? 0xe9c7a0 : 0xd8b384),
  )
  const spots = [
    [0.69, 0.63, 0.3],
    [0.69, 0.63, 2.4],
    [0.69, 0.63, 4.4],
    [0.34, 0.85, 1.3],
    [0.34, 0.85, 3.6],
    [0.34, 0.85, 5.5],
  ].map(([r, y, a]) => part(blob(0.11), 0xfff3e0).translate(r * Math.cos(a), y, r * Math.sin(a)))
  return model([body], spots)
}

function carrot() {
  const root = part(
    lathe([
      [0, -1.15],
      [0.1, -1],
      [0.26, -0.4],
      [0.4, 0.2],
      [0.42, 0.5],
      [0.3, 0.66],
      [0, 0.7],
    ]),
    0xef8b2c,
  )
  const leaf = (tilt: number) =>
    part(blob(0.14), 0x6faa48).scale(1, 2.6, 1).translate(0, 0.42, 0).rotateZ(tilt).translate(0, 0.66, 0)
  return model([root, leaf(0), leaf(0.75), leaf(-0.75)])
}

function apple() {
  const fruit = part(
    lathe([
      [0, -0.78],
      [0.35, -0.88],
      [0.8, -0.55],
      [0.98, 0.05],
      [0.8, 0.62],
      [0.4, 0.82],
      [0.12, 0.7],
      [0, 0.66],
    ]),
    0xd2473b,
  )
  const stem = part(new THREE.CylinderGeometry(0.045, 0.06, 0.4, 10), 0x7a4b2e).translate(0, 0.84, 0)
  const leaf = part(blob(0.2), 0x6faa48).scale(1.5, 0.3, 0.8).rotateZ(0.5).translate(0.3, 0.98, 0)
  return model([fruit, stem, leaf])
}

function pumpkin() {
  const rib = (x: number, z: number) => Math.cos(8 * Math.atan2(z, x) + Math.PI)
  const body = new THREE.SphereGeometry(1, 96, 32)
  const pos = body.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const bulge = 1 + 0.06 * rib(pos.getX(i), pos.getZ(i))
    pos.setXYZ(i, pos.getX(i) * bulge, pos.getY(i) * 0.74, pos.getZ(i) * bulge)
  }
  body.computeVertexNormals()
  const stem = part(new THREE.CylinderGeometry(0.08, 0.13, 0.32, 10), 0x6b7f3a).translate(0, 0.86, 0)
  return model([part(body, (x, _y, z) => (rib(x, z) < -0.85 ? 0xd9772a : 0xee8f2f)), stem])
}

function honeyPot() {
  const pot = part(
    lathe([
      [0, -0.85],
      [0.6, -0.85],
      [0.86, -0.45],
      [0.9, 0],
      [0.78, 0.42],
      [0.56, 0.6],
      [0.64, 0.7],
      [0.6, 0.8],
      [0, 0.82],
    ]),
    (_x, y) => (y > 0.58 ? 0x8a5631 : 0xf2b743),
  )
  return model([pot, part(blob(0.15), 0x8a5631).translate(0, 0.93, 0)])
}

function barrel() {
  return model([
    part(
      lathe([
        [0, -0.95],
        [0.62, -0.95],
        [0.72, -0.86],
        [0.86, -0.3],
        [0.86, 0.3],
        [0.72, 0.86],
        [0.62, 0.95],
        [0, 0.95],
      ]),
      (_x, y) => {
        const h = Math.abs(y)
        return h > 0.9 ? 0xc48a52 : h > 0.5 && h < 0.64 ? 0x5f3b28 : 0xb0733f
      },
    ),
  ])
}

function loaf() {
  return model([
    part(
      lathe([
        [0, -1.1],
        [0.35, -1.02],
        [0.55, -0.7],
        [0.6, 0],
        [0.55, 0.7],
        [0.35, 1.02],
        [0, 1.1],
      ]),
      (x, y) => (x > 0.3 && [-0.5, 0, 0.5].some((k) => Math.abs(y - k) < 0.07) ? 0xf3d7a4 : 0xc98545),
    )
      .rotateZ(Math.PI / 2)
      .scale(1, 0.85, 1),
  ])
}

export const shapes = [
  { name: 'plant', make: plant },
  { name: 'candle', make: candle },
  { name: 'book stack', make: books },
  { name: 'cushions', make: cushions },
  { name: 'boba tea', make: boba },
  { name: 'bouquet', make: bouquet },
  { name: 'camera', make: camera },
  { name: 'mushroom', make: mushroom },
  { name: 'carrot', make: carrot },
  { name: 'apple', make: apple },
  { name: 'pumpkin', make: pumpkin },
  { name: 'honey pot', make: honeyPot },
  { name: 'barrel', make: barrel },
  { name: 'loaf', make: loaf },
]

export const shapeNamed = (name: string) => shapes.find((shape) => shape.name === name)!
