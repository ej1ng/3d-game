import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm3, seeded } from './noise'

type G = THREE.BufferGeometry
type V3 = THREE.Vector3

/**
 * Surface finish of one part: roughness, metalness, clearcoat and grain (noise strength).
 * Negative grain stretches the noise along Y, which reads as wood or fibre. `glow` lights the part from within.
 * `smooth` paints per vertex (soft gradients) instead of per triangle (crisp colour borders).
 */
export type Finish = { rough?: number; metal?: number; coat?: number; grain?: number; glow?: number; smooth?: boolean }
type Paint = THREE.ColorRepresentation | ((x: number, y: number, z: number) => THREE.ColorRepresentation)

const TAU = Math.PI * 2
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const _a = new THREE.Color()
const _b = new THREE.Color()
const _out = new THREE.Color()
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1)
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Blend two colours. The result is a shared scratch colour, so use it straight away. */
export function mixc(a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number) {
  _a.set(a)
  _b.set(b)
  return _out.copy(_a).lerp(_b, clamp01(t))
}

const DEFAULT_FINISH = { rough: 0.55, metal: 0, coat: 0.2, grain: 0.25, glow: 0, smooth: false }
const color = new THREE.Color()

export function part(source: G, paint: Paint, finish: Finish = {}) {
  const f = { ...DEFAULT_FINISH, ...finish }
  const geometry = source.index ? source.toNonIndexed() : source
  geometry.deleteAttribute('uv')
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const pos = geometry.getAttribute('position')
  const n = pos.count
  const colors = new Float32Array(n * 3)
  const step = f.smooth ? 1 : 3
  for (let i = 0; i < n; i += step) {
    const size = Math.min(step, n - i)
    let mx = 0
    let my = 0
    let mz = 0
    for (let k = 0; k < size; k++) {
      mx += pos.getX(i + k) / size
      my += pos.getY(i + k) / size
      mz += pos.getZ(i + k) / size
    }
    color.set(typeof paint === 'function' ? paint(mx, my, mz) : paint)
    for (let k = 0; k < size; k++) color.toArray(colors, (i + k) * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const finishData = new Float32Array(n * 4)
  const glowData = new Float32Array(n).fill(f.glow)
  for (let i = 0; i < n * 4; i += 4) {
    finishData[i] = f.rough
    finishData[i + 1] = f.metal
    finishData[i + 2] = f.coat
    finishData[i + 3] = f.grain
  }
  geometry.setAttribute('finish', new THREE.BufferAttribute(finishData, 4))
  geometry.setAttribute('glow', new THREE.BufferAttribute(glowData, 1))
  return geometry
}

/** Weld a geometry, bend every vertex with `fn`, and rebuild smooth normals. Keeps solids closed. */
function shaped(source: G, fn: (p: V3) => void) {
  source.deleteAttribute('uv')
  source.deleteAttribute('normal')
  const geometry = mergeVertices(source)
  const pos = geometry.getAttribute('position')
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    fn(p)
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

export function lathe(points: [number, number][], segments = 72, sharp = false) {
  const pts = points.map(([x, y]) => new THREE.Vector2(x, y))
  const outline = sharp ? pts : new THREE.SplineCurve(pts).getPoints(points.length * 8)
  for (const p of outline) p.x = Math.max(p.x, 0)
  outline[0].x = outline[outline.length - 1].x = 0
  return new THREE.LatheGeometry(outline, segments)
}

export const blob = (radius: number) => new THREE.SphereGeometry(radius, 32, 20)

/** Closed leaf or petal: base at the origin, tip along +Y, face towards +Z. Bends away from +Z by `bend`. */
export function blade(len: number, width: number, thick = 0.04, bend = 0.3, fold = 0.15, ripple = 0.02, res = 1) {
  const sphere = new THREE.SphereGeometry(1, Math.max(8, Math.round(32 * res)), Math.max(8, Math.round(24 * res)))
  return shaped(sphere, (p) => {
    const t = (p.y + 1) / 2
    const r = Math.max(Math.sqrt(Math.max(1 - p.y * p.y, 0)), 1e-4)
    const profile = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85)
    const half = (width / 2) * profile
    const x = (p.x / r) * half
    const z = (p.z / r) * thick * (0.3 + 0.7 * profile)
    const edge = Math.abs(x) / Math.max(width / 2, 1e-4)
    p.set(x, t * len, z + fold * Math.abs(x) - bend * len * t * t + ripple * Math.sin(t * len * 16) * edge)
  })
}

/** Turn a geometry built along +Y so its axis points along `dir` and it sits at `base`. */
export function orient(geometry: G, base: V3, dir: V3, roll = 0) {
  const y = dir.clone().normalize()
  const x = new THREE.Vector3(-y.z, 0, y.x)
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0)
  x.normalize()
  const z = new THREE.Vector3().crossVectors(x, y)
  if (roll) {
    const c = Math.cos(roll)
    const s = Math.sin(roll)
    const x2 = x.clone().multiplyScalar(c).addScaledVector(z, s)
    z.multiplyScalar(c).addScaledVector(x, -s)
    x.copy(x2)
  }
  return geometry.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(base))
}

export const dirOf = (phi: number, elevation: number) =>
  v3(Math.cos(elevation) * Math.cos(phi), Math.sin(elevation), Math.cos(elevation) * Math.sin(phi))

/** Random vertices of a mesh (position and normal) that pass `accept`, for scattering small details. */
function surfacePoints(source: G, count: number, rnd: () => number, accept: (p: V3, n: V3) => boolean) {
  const pos = source.getAttribute('position')
  const nor = source.getAttribute('normal')
  const out: { p: V3; n: V3 }[] = []
  for (let tries = 0; tries < count * 80 && out.length < count; tries++) {
    const i = Math.floor(rnd() * pos.count)
    const p = new THREE.Vector3().fromBufferAttribute(pos, i)
    const n = new THREE.Vector3().fromBufferAttribute(nor, i).normalize()
    if (accept(p, n) && out.every((o) => o.p.distanceToSquared(p) > 0.004)) out.push({ p, n })
  }
  return out
}

function tube(points: V3[], radius: number, paint: Paint, finish: Finish = {}, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points)
  return { geometry: part(new THREE.TubeGeometry(curve, Math.max(points.length * 4, 8), radius, radial, false), paint, finish), curve }
}

export function woodBox(w: number, h: number, d: number, radius: number, plank = 0xc98d52, frame = 0x8a5631) {
  const half = [w / 2, h / 2, d / 2]
  return part(
    new RoundedBoxGeometry(w, h, d, 4, radius),
    (x, y, z) => ([x, y, z].filter((c, i) => Math.abs(c) > half[i] - radius * 1.2).length >= 2 ? frame : plank),
    { rough: 0.5, coat: 0.35, grain: -0.55 },
  )
}

function model(solid: G[], decor: G[] = []) {
  const geometry = mergeGeometries([...solid, ...decor])!
  const measured = mergeGeometries(solid)!
  geometry.computeBoundingBox()
  const shift = geometry.boundingBox!.getCenter(new THREE.Vector3()).negate()
  geometry.translate(shift.x, shift.y, shift.z)
  measured.translate(shift.x, shift.y, shift.z)
  return { geometry, triangles: measured.getAttribute('position').array as ArrayLike<number> }
}

const CREAM = 0xf6ead0
const LEAF_PAIRS: [number, number][] = [
  [0x1f5d34, 0x7bbf4a],
  [0x2a6b3a, 0x9acd55],
  [0x2f7a45, 0xb4dd6b],
]
const LEAF: Finish = { rough: 0.42, coat: 0.55, grain: 0.2, smooth: true }

function leafPaint(len: number, width: number, dark: number, light: number, rib = 0xe3f3b5) {
  return (x: number, y: number) => {
    const t = y / len
    const base = mixc(dark, light, 0.12 + t * 0.75)
    return mixc(base, rib, Math.max(0, 1 - Math.abs(x) / (width * 0.045)) * 0.6)
  }
}

// ---------- Shapes ----------

function plant() {
  const rnd = seeded(21)
  const pot = part(
    lathe([
      [0, -0.9],
      [0.4, -0.9],
      [0.5, -0.86],
      [0.58, -0.55],
      [0.7, -0.12],
      [0.78, 0.02],
      [0.8, 0.12],
      [0.74, 0.17],
      [0.66, 0.1],
      [0, 0.1],
    ]),
    (_x, y) => (y < -0.14 && y > -0.3 ? CREAM : mixc(0x2b6f69, 0x4cab97, (y + 0.9) / 1.0)),
    { rough: 0.2, coat: 1, grain: 0.18 },
  )
  const solids: G[] = [pot]
  const decor: G[] = [
    part(new THREE.TorusGeometry(0.77, 0.032, 12, 72).rotateX(Math.PI / 2).translate(0, 0.15, 0), 0xd9a63a, {
      metal: 1,
      rough: 0.28,
      coat: 0.3,
      grain: 0.1,
    }),
    part(blob(1).scale(0.67, 0.07, 0.67).translate(0, 0.12, 0), 0x3a261b, { rough: 0.95, coat: 0, grain: 1 }),
  ]
  for (let i = 0; i < 8; i++) {
    const a = rnd() * TAU
    const r = 0.2 + rnd() * 0.4
    decor.push(
      part(blob(0.05 + rnd() * 0.04).scale(1, 0.6, 1).translate(Math.cos(a) * r, 0.17, Math.sin(a) * r), mixc(0xe8e4da, 0xb9b3a6, rnd()), {
        rough: 0.7,
        coat: 0,
        grain: 0.6,
      }),
    )
  }
  for (let i = 0; i < 13; i++) {
    const inner = i < 5
    const phi = i * 2.399 + rnd() * 0.3
    const elev = inner ? 1.25 + rnd() * 0.2 : 0.55 + rnd() * 0.35
    const len = inner ? 1.15 + rnd() * 0.3 : 0.95 + rnd() * 0.35
    const stemLen = inner ? 0.8 + rnd() * 0.3 : 0.45 + rnd() * 0.25
    const dir = dirOf(phi, elev)
    const base = v3(Math.cos(phi) * 0.06, 0.12, Math.sin(phi) * 0.06)
    const [dark, light] = LEAF_PAIRS[i % 3]
    decor.push(
      orient(
        part(new THREE.CylinderGeometry(0.022, 0.034, stemLen, 7).translate(0, stemLen / 2, 0), mixc(0x4f7f33, 0x8cb04e, rnd()), {
          rough: 0.5,
          grain: -0.3,
        }),
        base,
        dir,
      ),
    )
    const tip = base.clone().addScaledVector(dir, stemLen)
    const width = len * 0.62
    solids.push(
      orient(
        part(blade(len, width, 0.045, 0.3, 0.22, 0.02), leafPaint(len, width, dark, light), LEAF),
        tip,
        dirOf(phi, elev * 0.45),
        (rnd() - 0.5) * 0.4,
      ),
    )
  }
  return model(solids, decor)
}

function candle() {
  const rnd = seeded(8)
  const jar = part(
    lathe([
      [0, -0.6],
      [0.6, -0.6],
      [0.7, -0.54],
      [0.74, -0.4],
      [0.74, 0.3],
      [0.7, 0.36],
      [0.66, 0.4],
      [0, 0.4],
    ]),
    (_x, y) => mixc(0xb8571b, 0xf0a63c, (y + 0.6) / 1.0),
    { rough: 0.06, coat: 1, grain: 0.1 },
  )
  const label = part(
    new THREE.CylinderGeometry(0.752, 0.752, 0.5, 48, 1, true, -1.15, 2.3).translate(0, -0.1, 0),
    (_x, y) => (Math.abs(y + 0.1) > 0.19 ? 0x2f6b52 : 0xf6ead0),
    { rough: 0.8, coat: 0, grain: 0.5 },
  )
  const sprig = [-0.7, -0.35, 0, 0.35, 0.7].map((a) =>
    orient(
      part(blade(0.22, 0.09, 0.012, 0.1, 0.05, 0, 0.5), mixc(0x3f8a3f, 0x7bbf4a, Math.abs(a)), { ...LEAF, grain: 0.1 }),
      v3(0, -0.26, 0.76),
      v3(Math.sin(a), Math.cos(a) * 0.7 + 0.35, 0.05),
      Math.PI,
    ),
  )
  const wax = part(new THREE.CylinderGeometry(0.64, 0.66, 0.06, 64).translate(0, 0.4, 0), 0xfbf0d6, {
    rough: 0.45,
    coat: 0.35,
    grain: 0.35,
  })
  const band = part(new THREE.TorusGeometry(0.735, 0.026, 10, 72).rotateX(Math.PI / 2).translate(0, 0.37, 0), 0xe0b24a, {
    metal: 1,
    rough: 0.25,
    coat: 0.4,
    grain: 0.1,
  })
  const decor: G[] = [label, wax, band, ...sprig]
  const flame = (x: number, z: number, s: number) => {
    decor.push(
      part(new THREE.CylinderGeometry(0.014, 0.018, 0.16, 8).translate(x, 0.5, z), 0x1d1512, { rough: 0.9, coat: 0, grain: 0.5 }),
      part(
        lathe(
          [
            [0, -0.08],
            [0.05, -0.05],
            [0.08, 0.02],
            [0.06, 0.12],
            [0.03, 0.22],
            [0, 0.3],
          ],
          24,
        ).scale(s, s * 1.1, s).translate(x, 0.72, z),
        (_x, y) => (y < -0.02 * s ? 0x7aa7ff : mixc(0xfff2b0, 0xff8a1f, (y / s + 0.02) / 0.3)),
        { rough: 0.5, coat: 0, grain: 0, glow: 3, smooth: true },
      ),
    )
  }
  flame(-0.26, 0.04, 1)
  flame(0.28, -0.08, 0.88)
  for (let i = 0; i < 5; i++) {
    const a = 0.2 + i * 0.55 + rnd() * 0.2
    const base = v3(Math.cos(a) * 0.95, -0.57, Math.sin(a) * 0.95 + 0.1)
    const dir = v3(Math.cos(a) * 0.6, 0.35, Math.sin(a) * 0.6)
    const { geometry, curve } = tube([base, base.clone().addScaledVector(dir, 0.2), base.clone().addScaledVector(dir, 0.42)], 0.012, 0x7d8a52, {
      rough: 0.7,
      grain: -0.2,
    })
    decor.push(geometry)
    for (let k = 0; k < 7; k++) {
      const p = curve.getPoint(0.4 + k * 0.09)
      decor.push(part(blob(0.028).scale(1, 1.8, 1).translate(p.x, p.y, p.z), mixc(0x8e6bd1, 0xc4a8f0, rnd()), { rough: 0.6, coat: 0.1 }))
    }
  }
  return model([jar], decor)
}

function books() {
  const cover = (w: number, h: number, d: number, cloth: number, gold: number, y: number, turn: number) => {
    const c = 0.04
    const spine = 0.06
    const solids: G[] = [
      part(new RoundedBoxGeometry(w, c, d, 3, 0.012).translate(0, h / 2 - c / 2, 0), cloth, { rough: 0.85, coat: 0, grain: 0.8 }),
      part(new RoundedBoxGeometry(w, c, d, 3, 0.012).translate(0, -h / 2 + c / 2, 0), cloth, { rough: 0.85, coat: 0, grain: 0.8 }),
      part(new RoundedBoxGeometry(w, h, spine, 3, 0.02).translate(0, 0, d / 2 - spine / 2), cloth, { rough: 0.85, coat: 0, grain: 0.8 }),
      part(new THREE.BoxGeometry(w - 0.05, h - 2 * c, d - spine - 0.04, 1, Math.max(4, Math.round(h / 0.018)), 1).translate(0, 0, -(spine + 0.04) / 2 + 0.0), (_x, py) =>
        Math.floor(py / 0.018) % 2 ? 0xf3e6c4 : 0xe6d3a4, { rough: 0.9, coat: 0, grain: 0.4 }),
    ]
    const goldFinish: Finish = { metal: 1, rough: 0.3, coat: 0.3, grain: 0.1 }
    const decor: G[] = [
      part(new THREE.BoxGeometry(w * 0.72, 0.006, 0.02).translate(0, h / 2 + 0.002, -d * 0.18), gold, goldFinish),
      part(new THREE.BoxGeometry(w * 0.5, 0.006, 0.02).translate(0, h / 2 + 0.002, -d * 0.1), gold, goldFinish),
      part(new THREE.BoxGeometry(w * 0.9, h * 0.14, 0.012).translate(0, h * 0.2, d / 2 + 0.004), gold, goldFinish),
      part(new THREE.BoxGeometry(w * 0.9, h * 0.14, 0.012).translate(0, -h * 0.2, d / 2 + 0.004), gold, goldFinish),
    ]
    for (const g of [...solids, ...decor]) g.rotateY(turn).translate(0, y, 0)
    return { solids, decor }
  }
  const stack = [
    cover(1.7, 0.3, 1.2, 0x2f6b52, 0xe0b24a, 0.15, 0.1),
    cover(1.5, 0.26, 1.1, 0x3a8f9e, 0xf6ead0, 0.43, -0.25),
    cover(1.6, 0.22, 1.15, 0xcf5f45, 0xe0b24a, 0.67, 0.2),
    cover(1.2, 0.28, 0.9, 0xe0a53a, 0x6f3b2a, 0.92, -0.1),
  ]
  const solids = stack.flatMap((s) => s.solids)
  const decor = stack.flatMap((s) => s.decor)
  decor.push(
    part(new THREE.BoxGeometry(0.07, 0.008, 0.5).translate(0.2, 0.72, 0.62).rotateY(0.2), 0xff7a59, { rough: 0.35, coat: 0.5, grain: 0.1 }),
  )
  const topY = 1.06
  const potty = part(
    lathe([
      [0, 0],
      [0.14, 0],
      [0.2, 0.05],
      [0.22, 0.2],
      [0.19, 0.2],
      [0, 0.18],
    ], 36),
    0xf0b8a0,
    { rough: 0.3, coat: 0.9, grain: 0.15 },
  ).translate(0.1, topY, -0.05)
  decor.push(potty)
  for (let ring = 0; ring < 3; ring++) {
    const n = 5 + ring * 2
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.4
      decor.push(
        orient(
          part(blade(0.2 - ring * 0.02, 0.09, 0.03, 0.35 - ring * 0.1, 0.1, 0, 0.5), mixc(0x8fc9a0, 0xcfe9b0, ring / 3), { ...LEAF, rough: 0.5 }),
          v3(0.1, topY + 0.2, -0.05),
          dirOf(a, 1.2 - ring * 0.4),
        ),
      )
    }
  }
  return model(solids, decor)
}

function cushions() {
  const cushion = (top: number, bottom: number, edge: number, rim: number) => {
    const body = shaped(
      lathe(
        [
          [0, -0.22],
          [0.55, -0.25],
          [0.9, -0.19],
          [1, 0],
          [0.9, 0.19],
          [0.55, 0.25],
          [0, 0.22],
        ],
        96,
      ),
      (p) => {
        const r = Math.hypot(p.x, p.z)
        const a = Math.atan2(p.z, p.x)
        const pleat = 1 + 0.012 * Math.sin(a * 28) * smoothstep(0.5, 0.95, r)
        p.x *= pleat
        p.z *= pleat
        const dimple = 0.11 * Math.exp(-((r / 0.2) ** 2))
        p.y += p.y > 0 ? -dimple : dimple
      },
    )
    const solid = part(
      body,
      (x, y, z) => {
        const stripe = Math.floor((Math.atan2(z, x) / TAU + 1) * 48) % 2
        const base = y > 0 ? mixc(top, edge, smoothstep(0.4, 1, Math.hypot(x, z))) : bottom
        return mixc(base, 0x000000, stripe * 0.05)
      },
      { rough: 0.95, coat: 0, grain: 0.9 },
    )
    const piping = part(new THREE.TorusGeometry(0.99, 0.045, 14, 120).rotateX(Math.PI / 2), rim, { rough: 0.9, coat: 0, grain: 0.9 })
    const button = part(blob(0.07).scale(1, 0.6, 1).translate(0, 0.14, 0), rim, { rough: 0.5, coat: 0.3, grain: 0.3 })
    const tufts = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * TAU
      return part(new THREE.ConeGeometry(0.03, 0.12, 6).translate(0, 0.06, 0).rotateZ(0).rotateY(a).translate(Math.cos(a) * 0.02, 0.14, Math.sin(a) * 0.02), rim, { rough: 0.9, coat: 0 })
    })
    return { solid, decor: [piping, button, ...tufts] }
  }
  const low = cushion(0x9bbf8f, 0x7aa174, 0x86ad7e, 0xf6ead0)
  const high = cushion(0xf0b23a, 0xd6902a, 0xe39a2e, 0xff7a59)
  const upper = (g: G) => g.rotateY(0.7).rotateZ(0.04).translate(0.06, 0.52, 0.03)
  return model([low.solid, upper(high.solid)], [...low.decor, ...high.decor.map(upper)])
}

function boba() {
  const rnd = seeded(14)
  const cupR = (y: number) => 0.4 + ((y + 0.76) / 1.06) * 0.18
  const cup = part(
    lathe(
      [
        [0, -0.8],
        [0.34, -0.8],
        [0.4, -0.76],
        [0.58, 0.3],
        [0.62, 0.4],
        [0.62, 0.48],
        [0, 0.48],
      ],
      96,
      true,
    ),
    (_x, y) => mixc(0xf4b183, 0xc7b0f0, (y + 0.8) / 1.1),
    { rough: 0.1, coat: 1, grain: 0.08, smooth: true },
  )
  const lid = part(
    lathe([
      [0, 0.46],
      [0.64, 0.46],
      [0.67, 0.5],
      [0.66, 0.56],
      [0.58, 0.63],
      [0.4, 0.71],
      [0.2, 0.75],
      [0, 0.76],
    ]),
    0xf2ebff,
    { rough: 0.08, coat: 1, grain: 0.05 },
  )
  const straw = part(
    new THREE.CylinderGeometry(0.058, 0.058, 1.5, 14, 44).translate(0, 0.72, 0).rotateZ(-0.16).translate(0.1, 0, 0.05),
    (_x, y) => (Math.floor((y + 1) / 0.12) % 2 ? 0xffffff : 0xff5d8f),
    { rough: 0.25, coat: 0.8, grain: 0.05 },
  )
  const decor: G[] = []
  const stickerY = -0.1
  decor.push(
    part(
      new THREE.CylinderGeometry(cupR(stickerY + 0.26) + 0.005, cupR(stickerY - 0.26) + 0.005, 0.52, 48, 1, true, -0.8, 1.6).translate(0, stickerY, 0),
      0xfff4e6,
      { rough: 0.5, coat: 0.5, grain: 0.1 },
    ),
  )
  const heart = new THREE.Shape()
  heart.moveTo(0, -0.12)
  heart.bezierCurveTo(-0.2, 0.02, -0.12, 0.17, 0, 0.07)
  heart.bezierCurveTo(0.12, 0.17, 0.2, 0.02, 0, -0.12)
  decor.push(
    part(new THREE.ExtrudeGeometry(heart, { depth: 0.02, bevelEnabled: false }).scale(1.1, 1.1, 1).translate(0, stickerY, cupR(stickerY) + 0.005), 0xff5d8f, {
      rough: 0.3,
      coat: 0.7,
      grain: 0.05,
    }),
  )
  for (let i = 0; i < 26; i++) {
    const y = -0.65 + rnd() * 1.0
    const a = -2.4 + rnd() * 4.8 + Math.PI / 2
    const r = cupR(y)
    decor.push(
      part(blob(0.014 + rnd() * 0.02).scale(1, 1.3, 0.6).translate(Math.cos(a) * r * 0.99, y, Math.sin(a) * r * 0.99).rotateY(0), 0xeaf6ff, {
        rough: 0.02,
        coat: 1,
        grain: 0,
      }),
    )
  }
  for (let i = 0; i < 18; i++) {
    const a = rnd() * TAU
    const r = 0.62 + rnd() * 0.7
    decor.push(
      part(blob(0.075).translate(Math.cos(a) * r, -0.8 + 0.075, Math.sin(a) * r), 0x1b0f0c, { rough: 0.06, coat: 1, grain: 0.08 }),
    )
  }
  return model([cup, lid, straw], decor)
}

function rose(at: V3, radius: number, petal: number, deep: number, tilt: number) {
  const out: G[] = []
  out.push(part(blob(radius * 0.55).scale(1, 0.9, 1).translate(0, radius * 0.4, 0), deep, { rough: 0.45, coat: 0.2, grain: 0.3 }))
  const rings = [
    { n: 4, r: 0.18, elev: 1.35, len: 0.85, w: 0.7 },
    { n: 5, r: 0.3, elev: 1.05, len: 1.0, w: 0.9 },
    { n: 6, r: 0.42, elev: 0.7, len: 1.1, w: 1.05 },
    { n: 7, r: 0.5, elev: 0.35, len: 1.1, w: 1.15 },
  ]
  rings.forEach((ring, k) => {
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * TAU + k * 0.8
      const len = radius * ring.len
      const w = radius * ring.w
      out.push(
        orient(
          part(blade(len, w, radius * 0.07, -0.5, 0, 0, 0.55), (_x, y) => mixc(deep, petal, 0.3 + (y / len) * 0.9), { rough: 0.38, coat: 0.5, grain: 0.15, smooth: true }),
          v3(Math.cos(a) * radius * ring.r, radius * 0.12, Math.sin(a) * radius * ring.r),
          dirOf(a, ring.elev),
          0,
        ),
      )
    }
  })
  for (const g of out) {
    g.rotateZ(tilt).rotateY(tilt * 3).translate(at.x, at.y, at.z)
  }
  return out
}

function bouquet() {
  const rnd = seeded(33)
  const wrapRadius = (y: number) => 0.06 + ((y + 1.05) / 1.67) * 0.66
  const wrap = part(
    shaped(
      lathe(
        [
          [0, -1.05],
          [0.06, -1.0],
          [0.3, -0.25],
          [0.6, 0.4],
          [0.72, 0.62],
          [0, 0.62],
        ],
        96,
      ),
      (p) => {
        const a = Math.atan2(p.z, p.x)
        const f = 1 + 0.05 * Math.sin(a * 5 + p.y * 2.5) * smoothstep(-0.8, 0.5, p.y) + 0.03 * Math.sin(a * 11)
        p.x *= f
        p.z *= f
      },
    ),
    (x, y, z) => (y > 0.5 && Math.hypot(x, z) > 0.6 ? 0xf7c7d4 : mixc(0xd8b283, 0xe9cfa4, (Math.sin(Math.atan2(z, x) * 5) + 1) / 2)),
    { rough: 0.85, coat: 0, grain: 0.7 },
  )
  const mass = part(blob(0.74).scale(1, 0.55, 1).translate(0, 0.72, 0), 0x2f6b3a, { rough: 0.7, coat: 0, grain: 0.5 })
  const decor: G[] = []
  const spots: [number, number, number][] = [
    [0, 0.95, 0],
    [0.42, 0.82, 0.1],
    [-0.38, 0.83, 0.2],
    [0.12, 0.8, -0.44],
    [-0.12, 0.78, 0.46],
    [0.5, 0.74, -0.32],
    [-0.5, 0.72, -0.26],
  ]
  const roses: [number, number][] = [
    [0xff6b5b, 0xb02a3a],
    [0xf8a6b5, 0xd9586f],
    [0xfbe1b8, 0xe8a76a],
    [0xd94a8a, 0x8a1f55],
    [0xffb27a, 0xe0663a],
    [0xf8a6b5, 0xd9586f],
    [0xff6b5b, 0xb02a3a],
  ]
  spots.forEach(([x, y, z], i) => {
    const s = 0.17 + (i === 0 ? 0.03 : 0)
    decor.push(...rose(v3(x, y, z), s * 1.35, roses[i][0], roses[i][1], (rnd() - 0.5) * 0.4))
  })
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + rnd() * 0.3
    const out = dirOf(a, 0.75 + rnd() * 0.5).multiplyScalar(1.05 + rnd() * 0.25)
    const start = v3(Math.cos(a) * 0.25, 0.55, Math.sin(a) * 0.25)
    const { geometry, curve } = tube([start, start.clone().lerp(out.clone().add(v3(0, 0.55, 0)), 0.5), out.clone().add(v3(0, 0.55, 0))], 0.014, 0x6f8f62, { rough: 0.6, grain: -0.2 })
    decor.push(geometry)
    for (let k = 0; k < 7; k++) {
      const p = curve.getPoint(0.3 + k * 0.1)
      const t = curve.getTangent(0.3 + k * 0.1)
      const side = new THREE.Vector3().crossVectors(t, UPV).normalize().multiplyScalar(k % 2 ? 1 : -1)
      decor.push(
        orient(
          part(blob(0.1).scale(1, 1, 0.14).translate(0, 0.1, 0), mixc(0x9cb8a3, 0xc9dccb, rnd()), { rough: 0.45, coat: 0.5, grain: 0.3 }),
          p,
          t.clone().multiplyScalar(0.5).add(side.multiplyScalar(0.9)),
          rnd(),
        ),
      )
    }
  }
  for (let i = 0; i < 46; i++) {
    const a = rnd() * TAU
    const e = 0.2 + rnd() * 1.2
    const p = dirOf(a, e).multiplyScalar(0.95 + rnd() * 0.25).add(v3(0, 0.7, 0))
    decor.push(part(blob(0.026 + rnd() * 0.012).translate(p.x, p.y, p.z), 0xfffaf0, { rough: 0.5, coat: 0, grain: 0.2 }))
  }
  const ribbonY = -0.2
  const ribbonR = wrapRadius(ribbonY) + 0.03
  const silk: Finish = { rough: 0.28, coat: 0.7, grain: 0.1 }
  decor.push(part(new THREE.TorusGeometry(ribbonR, 0.04, 12, 64).rotateX(Math.PI / 2).translate(0, ribbonY, 0), 0x1f7a7a, silk))
  const bow = v3(0, ribbonY, ribbonR + 0.02)
  for (const side of [-1, 1]) {
    decor.push(
      orient(part(blade(0.34, 0.2, 0.025, -0.5, 0.05, 0, 0.6), 0x2a9a94, { ...silk, smooth: true }), bow, v3(side * 0.9, 0.35, 0.3), 0),
      orient(part(blade(0.42, 0.1, 0.02, 0.2, 0, 0, 0.6), 0x1f7a7a, { ...silk, smooth: true }), bow, v3(side * 0.28, -1, 0.2), 0.2),
    )
  }
  decor.push(part(blob(0.06).translate(bow.x, bow.y, bow.z + 0.02), 0x1f7a7a, silk))
  return model([wrap, mass], decor)
}

const UPV = new THREE.Vector3(0, 1, 0)

function camera() {
  const leather: Finish = { rough: 0.78, coat: 0.1, grain: 0.9 }
  const chrome: Finish = { metal: 1, rough: 0.16, coat: 0.5, grain: 0.06 }
  const brass: Finish = { metal: 1, rough: 0.28, coat: 0.4, grain: 0.08 }
  const body = part(new RoundedBoxGeometry(1.5, 0.52, 0.62, 5, 0.08), (x, y) => mixc(0x66c2aa, 0x8ad8c0, y + 0.4 + x * 0.05), leather)
  const plate = part(new RoundedBoxGeometry(1.52, 0.24, 0.64, 5, 0.07).translate(0, 0.38, 0), 0xdfe4e6, chrome)
  const mount = part(new THREE.CylinderGeometry(0.4, 0.42, 0.1, 64).rotateX(Math.PI / 2).translate(0, 0.0, 0.35), 0xc9ced1, chrome)
  const barrel = part(
    lathe(
      [
        [0, 0],
        [0.37, 0],
        [0.37, 0.05],
        [0.34, 0.08],
        [0.34, 0.12],
        [0.37, 0.14],
        [0.37, 0.18],
        [0.34, 0.2],
        [0.34, 0.24],
        [0.37, 0.26],
        [0.37, 0.3],
        [0.32, 0.34],
        [0.3, 0.36],
        [0, 0.36],
      ],
      72,
      true,
    )
      .rotateX(Math.PI / 2)
      .translate(0, 0, 0.4),
    (_x, _y, z) => (z > 0.72 ? 0xd5dadc : 0x20262a),
    { metal: 0.9, rough: 0.35, coat: 0.2, grain: 0.15 },
  )
  const glass = part(
    lathe([
      [0, 0.0],
      [0.22, 0.0],
      [0.27, 0.02],
      [0.22, 0.06],
      [0.12, 0.09],
      [0, 0.1],
    ], 56).rotateX(Math.PI / 2).translate(0, 0, 0.77),
    (x, y) => mixc(0x1b2a6b, 0x6a2a9a, Math.hypot(x, y) / 0.27),
    { rough: 0.02, coat: 1, grain: 0, metal: 0.2 },
  )
  const decor: G[] = [
    glass,
    part(new THREE.TorusGeometry(0.27, 0.014, 10, 48).translate(0, 0, 0.77), 0xe0b24a, brass),
    part(new RoundedBoxGeometry(0.34, 0.15, 0.04, 2, 0.015).translate(-0.4, 0.4, 0.33), 0x1a2a3a, { rough: 0.04, coat: 1, grain: 0 }),
    part(new RoundedBoxGeometry(0.2, 0.12, 0.04, 2, 0.015).translate(-0.1, 0.4, 0.33), 0x3a5a7a, { rough: 0.04, coat: 1, grain: 0 }),
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 24).translate(0.52, 0.53, 0), 0xe0b24a, brass),
    part(new THREE.CylinderGeometry(0.04, 0.05, 0.06, 20).translate(0.52, 0.59, 0), 0xff5d4a, { rough: 0.3, coat: 0.7, grain: 0.05 }),
    part(new THREE.BoxGeometry(0.22, 0.04, 0.12).translate(-0.1, 0.52, -0.08), 0x2a2a2a, chrome),
    part(new THREE.BoxGeometry(0.34, 0.03, 0.05).translate(0.25, 0.51, -0.18).rotateY(-0.2), 0xe0b24a, brass),
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 16).translate(0.32, 0.12, 0.318).rotateX(Math.PI / 2), 0xff5d4a, { rough: 0.3, coat: 0.7 }),
  ]
  for (const side of [-1, 1]) {
    decor.push(part(new THREE.TorusGeometry(0.05, 0.016, 8, 24).rotateY(Math.PI / 2).translate(side * 0.78, 0.18, -0.05), 0xdfe4e6, chrome))
  }
  const knob = (x: number, r: number, h: number) =>
    part(
      new THREE.CylinderGeometry(r, r, h, 40, 1).translate(x, 0.5 + h / 2, 0),
      (px, _y, pz) => (Math.floor(Math.atan2(pz, px - x) * 7) % 2 ? 0xe9eef0 : 0xaeb6ba),
      chrome,
    )
  return model([body, plate, mount, barrel, knob(-0.58, 0.1, 0.1), knob(-0.34, 0.07, 0.15)], decor)
}

function mushroomCluster() {
  const rnd = seeded(5)
  const solids: G[] = []
  const decor: G[] = []
  const build = (s: number, tilt: number, az: number, x: number, z: number, withGrass: boolean) => {
    const place = (g: G) => g.translate(0, 0.9, 0).scale(s, s, s).rotateZ(tilt).rotateY(az).translate(x, -0.9, z)
    const stem = part(
      shaped(
        lathe([
          [0, -0.9],
          [0.3, -0.9],
          [0.38, -0.78],
          [0.3, -0.4],
          [0.24, 0.0],
          [0.22, 0.2],
          [0, 0.22],
        ]),
        (p) => {
          const k = 1 + 0.035 * Math.sin(Math.atan2(p.z, p.x) * 9 + p.y * 4) + 0.05 * (fbm3(p.x * 3, p.y * 3, p.z * 3) - 0.5)
          p.x *= k
          p.z *= k
        },
      ),
      (_x, y) => mixc(0xd9bf96, 0xf8f0dc, (y + 0.9) / 1.1),
      { rough: 0.75, coat: 0.05, grain: -0.7 },
    )
    const capGeometry = shaped(
      lathe([
        [0, 0.05],
        [0.35, 0.03],
        [0.8, 0.05],
        [1.05, 0.12],
        [1.12, 0.2],
        [1.0, 0.45],
        [0.7, 0.72],
        [0.35, 0.92],
        [0, 0.98],
      ], 96),
      (p) => {
        const k = 1 + 0.045 * (fbm3(p.x * 1.6 + 3, p.y * 1.6, p.z * 1.6) - 0.5) * 2
        p.x *= k
        p.z *= k
        p.y += 0.05 * (fbm3(p.x + 9, p.y, p.z) - 0.5)
      },
    )
    const cap = part(
      capGeometry,
      (px, py, pz) => mixc(mixc(0xa8231f, 0xe0402f, smoothstep(0.1, 0.6, py)), 0xf2704a, smoothstep(0.7, 1, py) * (0.6 + 0.4 * fbm3(px * 4, 0, pz * 4))),
      { rough: 0.28, coat: 1, grain: 0.3, smooth: true },
    )
    solids.push(place(stem), place(cap))
    const gills = part(
      shaped(new THREE.RingGeometry(0.26, 1.08, 120, 6).rotateX(Math.PI / 2), (p) => {
        p.y = 0.05 - 0.035 * Math.abs(Math.sin(Math.atan2(p.z, p.x) * 44)) * smoothstep(0.26, 0.5, Math.hypot(p.x, p.z))
      }),
      (px, _y, pz) => mixc(0xf2d8c4, 0x9a6a50, smoothstep(0.3, 1.05, Math.hypot(px, pz))),
      { rough: 0.8, coat: 0, grain: 0.4, smooth: true },
    )
    decor.push(place(gills))
    decor.push(place(part(new THREE.TorusGeometry(0.27, 0.035, 10, 48).rotateX(Math.PI / 2).translate(0, 0.0, 0), 0xf6ead0, { rough: 0.6, grain: 0.3 })))
    for (const { p, n } of surfacePoints(capGeometry, 16, rnd, (p, n) => p.y > 0.25 && n.y > 0.15)) {
      const size = 0.06 + rnd() * 0.1
      decor.push(
        place(orient(part(new THREE.SphereGeometry(1, 16, 10).scale(size, size * 0.38, size), 0xfff6e6, { rough: 0.45, coat: 0.3, grain: 0.25, smooth: true }), p.clone().addScaledVector(n, -0.01), n, rnd() * 3)),
      )
    }
    if (withGrass) {
      for (let i = 0; i < 18; i++) {
        const a = rnd() * TAU
        const r = 0.45 + rnd() * 0.35
        const len = 0.25 + rnd() * 0.35
        decor.push(
          place(
            orient(
              part(blade(len, 0.05, 0.012, 0.35, 0.05, 0, 0.45), mixc(0x3f8a3f, 0xa8d65f, rnd()), { ...LEAF, rough: 0.5 }),
              v3(Math.cos(a) * r, -0.88, Math.sin(a) * r),
              dirOf(a, 1.25 + rnd() * 0.2),
              rnd() * 3,
            ),
          ),
        )
      }
    }
  }
  build(1, 0, 0, 0, 0, true)
  build(0.55, 0.28, 2.2, 1.25, 0.35, false)
  build(0.38, -0.3, 4.1, -0.95, 0.7, false)
  return model(solids, decor)
}

function carrot() {
  const rnd = seeded(12)
  const bend = (y: number) => 0.2 * clamp01((y + 1.2) / 2.1) ** 2
  const rootGeometry = shaped(
    lathe([
      [0, -1.2],
      [0.03, -1.15],
      [0.1, -0.9],
      [0.22, -0.4],
      [0.32, 0.1],
      [0.4, 0.5],
      [0.42, 0.7],
      [0.3, 0.84],
      [0, 0.88],
    ], 72),
    (p) => {
      const k = 1 + 0.035 * Math.sin(p.y * 30 + 4 * fbm3(p.x * 2, p.y * 2, p.z * 2)) + 0.05 * (fbm3(p.x * 3, p.y * 1.2, p.z * 3) - 0.5)
      p.x = p.x * k + bend(p.y)
      p.z *= k
    },
  )
  const root = part(
    rootGeometry,
    (_x, y, z) => mixc(mixc(0xe8601a, 0xf6942e, (y + 1.2) / 1.6), 0x8a8a3a, smoothstep(0.6, 0.88, y) * (0.6 + 0.3 * Math.sign(z))),
    { rough: 0.55, coat: 0.3, grain: 0.7, smooth: true },
  )
  const decor: G[] = []
  for (let i = 0; i < 16; i++) {
    const y = -1.1 + rnd() * 1.4
    const a = rnd() * TAU
    const r = 0.14 + (y + 1.2) * 0.12
    const p = v3(Math.cos(a) * r + bend(y), y, Math.sin(a) * r)
    decor.push(orient(part(new THREE.CylinderGeometry(0.004, 0.012, 0.16, 5).translate(0, 0.08, 0), 0xf3d9a8, { rough: 0.8, coat: 0 }), p, v3(Math.cos(a), -0.2, Math.sin(a)), 0))
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + rnd() * 0.3
    const start = v3(bend(0.85) + Math.cos(a) * 0.08, 0.8, Math.sin(a) * 0.08)
    const reach = 0.75 + rnd() * 0.45
    const out = v3(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45)
    const mid = start.clone().add(out.clone().multiplyScalar(0.4)).add(v3(0, reach * 0.55, 0))
    const end = start.clone().add(out).add(v3(0, reach, 0))
    const { geometry, curve } = tube([start, mid, end], 0.026, mixc(0x3f8a3f, 0x6faa48, rnd()), { rough: 0.5, grain: -0.2 })
    decor.push(geometry)
    for (let k = 0; k < 9; k++) {
      const t = 0.3 + k * 0.08
      const p = curve.getPoint(t)
      const tan = curve.getTangent(t)
      const side = new THREE.Vector3().crossVectors(tan, UPV).normalize()
      for (const s of [-1, 1]) {
        decor.push(
          orient(
            part(blade(0.3 * (1.1 - t * 0.5), 0.12, 0.012, 0.2, 0.05, 0, 0.45), mixc(0x3f8a3f, 0x9ccf55, t), { ...LEAF, rough: 0.5 }),
            p,
            tan.clone().multiplyScalar(0.8).addScaledVector(side, 0.8 * s),
            rnd() * 2,
          ),
        )
      }
    }
  }
  return model([root], decor)
}

function apple() {
  const rnd = seeded(2)
  const fruit = shaped(
    lathe([
      [0, -0.78],
      [0.35, -0.88],
      [0.8, -0.55],
      [0.98, 0.05],
      [0.8, 0.62],
      [0.4, 0.82],
      [0.12, 0.7],
      [0, 0.66],
    ], 96),
    (p) => {
      const k = 1 + 0.06 * (fbm3(p.x * 1.4 + 2, p.y * 1.4, p.z * 1.4) - 0.5)
      p.x *= k
      p.z *= k
      p.y += 0.04 * (fbm3(p.x * 2, p.y * 2 + 5, p.z * 2) - 0.5)
    },
  )
  const body = part(
    fruit,
    (x, y, z) => {
      const streak = fbm3(Math.atan2(z, x) * 3, y * 1.2, 0) * 0.5 + fbm3(Math.atan2(z, x) * 11, y * 5, 3) * 0.5
      const blush = mixc(0xb81f26, 0xe0432f, streak)
      return mixc(blush, 0xe6c34a, smoothstep(0.35, 0.75, -x * 0.6 + (streak - 0.5) * 0.9 + 0.1 * (y < -0.5 ? 1 : 0) + 0.3 * Math.max(0, z * 0.2)) * 0.7)
    },
    { rough: 0.25, coat: 1, grain: 0.25, smooth: true },
  )
  const decor: G[] = []
  for (const { p, n } of surfacePoints(fruit, 40, rnd, (_p, n) => Math.abs(n.y) < 0.85)) {
    decor.push(orient(part(new THREE.SphereGeometry(1, 8, 6).scale(0.014, 0.004, 0.014), 0xf3e6a8, { rough: 0.5, coat: 0.2, grain: 0 }), p.clone().addScaledVector(n, 0.002), n, 0))
  }
  for (const { p, n } of surfacePoints(fruit, 9, rnd, (_p, n) => n.y > -0.2 && n.y < 0.8)) {
    const r = 0.022 + rnd() * 0.03
    decor.push(orient(part(new THREE.SphereGeometry(1, 12, 8).scale(r, r * 0.55, r * 1.2), 0xeaf6ff, { rough: 0.02, coat: 1, grain: 0 }), p.clone().addScaledVector(n, 0.004), n, rnd() * 3))
  }
  const stem = part(
    shaped(new THREE.CylinderGeometry(0.04, 0.062, 0.46, 12, 8).translate(0, 0.23, 0), (p) => {
      p.x += 0.12 * (p.y / 0.46) ** 2
    }),
    (_x, y) => mixc(0x6b4a2a, 0x3f2a18, y / 0.46),
    { rough: 0.7, coat: 0.1, grain: -0.6 },
  ).translate(0, 0.64, 0)
  const leaf = orient(
    part(blade(0.78, 0.42, 0.03, 0.35, 0.2, 0.02, 0.8), leafPaint(0.78, 0.42, 0x2a6b2f, 0x8cc84b), LEAF),
    v3(0.18, 1.04, 0),
    dirOf(0.1, 0.25),
    0.2,
  )
  decor.push(
    stem,
    leaf,
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6).translate(0.1, 1.06, 0).rotateZ(-1.2), 0x4f7f33, { rough: 0.6, grain: -0.2 }),
  )
  return model([body], decor)
}

function pumpkin() {
  const lobes = 9
  const rib = (x: number, z: number) => Math.cos(lobes * Math.atan2(z, x))
  const body = shaped(new THREE.SphereGeometry(1, 128, 72), (p) => {
    const r = Math.hypot(p.x, p.z)
    const bulge = 1 + 0.085 * rib(p.x, p.z) * Math.sqrt(Math.max(r, 0)) + 0.02 * (fbm3(p.x * 2, p.y * 2, p.z * 2) - 0.5)
    const pole = 1 - 0.28 * Math.exp(-((r / 0.2) ** 2))
    p.set(p.x * bulge, p.y * 0.74 * pole, p.z * bulge)
  })
  const skin = part(
    body,
    (x, y, z) => {
      const groove = smoothstep(0.1, -0.9, rib(x, z))
      const base = mixc(0xf58a24, 0xff9d3a, (y + 0.7) / 1.4)
      return mixc(mixc(base, 0xc4550f, groove * 0.75), 0x7a8a35, smoothstep(0.55, 0.8, y) * 0.35)
    },
    { rough: 0.42, coat: 0.55, grain: 0.35, smooth: true },
  )
  const decor: G[] = []
  const stem = part(
    shaped(new THREE.CylinderGeometry(0.1, 0.19, 0.5, 10, 12).translate(0, 0.25, 0), (p) => {
      const t = p.y / 0.5
      const a = Math.atan2(p.z, p.x) + t * 0.9
      const r = Math.hypot(p.x, p.z) * (1 + 0.16 * Math.cos(5 * Math.atan2(p.z, p.x)))
      p.set(Math.cos(a) * r + 0.12 * t * t, p.y, Math.sin(a) * r)
    }),
    (_x, y) => mixc(0x7b8f3a, 0x6b4a2a, y / 0.5),
    { rough: 0.7, coat: 0.1, grain: -0.9, smooth: true },
  ).translate(0, 0.62, 0)
  decor.push(stem)
  const pts: V3[] = []
  for (let i = 0; i < 18; i++) {
    const t = i / 17
    const a = t * 3 * Math.PI
    pts.push(v3(0.12 + Math.cos(a) * 0.16 * (1 - t * 0.5), 1.0 + t * 0.12 - Math.sin(a) * 0.02, 0.2 + t * 0.45 + Math.sin(a) * 0.16 * (1 - t * 0.5)))
  }
  decor.push(tube(pts, 0.014, 0x6faa48, { rough: 0.5, grain: -0.3 }).geometry)
  decor.push(
    orient(part(blade(0.8, 0.8, 0.03, 0.4, 0.25, 0.03, 0.8), leafPaint(0.8, 0.8, 0x2f6b2f, 0x7bbf4a), LEAF), v3(-0.1, 0.96, 0.1), dirOf(3.6, 0.45), 0.3),
  )
  return model([skin], decor)
}

function honeyPot() {
  const rnd = seeded(31)
  const radiusAt = (y: number) => 0.55 + 0.35 * Math.sin(clamp01((y + 0.85) / 1.3) * Math.PI)
  const jar = part(
    lathe([
      [0, -0.85],
      [0.55, -0.85],
      [0.8, -0.5],
      [0.9, 0],
      [0.8, 0.45],
      [0.55, 0.62],
      [0.5, 0.75],
      [0.5, 0.85],
      [0, 0.85],
    ], 96),
    (_x, y) => (y > -0.12 && y < 0.14 ? 0x9a5a2b : mixc(0xfbe3a0, 0xf6c96a, (y + 0.85) / 1.7)),
    { rough: 0.15, coat: 1, grain: 0.12 },
  )
  const honey: Finish = { rough: 0.02, coat: 1, grain: 0.02, smooth: true }
  const decor: G[] = [
    part(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 64).translate(0, 0.86, 0), mixc(0xf0a020, 0xc9650e, 0), honey),
    part(new THREE.TorusGeometry(0.5, 0.03, 10, 64).rotateX(Math.PI / 2).translate(0, 0.87, 0), 0xf6b52a, honey),
  ]
  for (const y of [0.7, 0.76, 0.82]) {
    decor.push(part(new THREE.TorusGeometry(0.52, 0.018, 8, 64).rotateX(Math.PI / 2).translate(0, y, 0), 0xc9a66b, { rough: 0.9, coat: 0, grain: 0.9 }))
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + rnd() * 0.4
    const len = 0.3 + rnd() * 0.45
    const y = 0.62
    const r = radiusAt(y) + 0.02
    decor.push(
      part(
        lathe([
          [0, -len],
          [0.03, -len + 0.04],
          [0.045, -len * 0.4],
          [0.06, 0.0],
          [0.12, 0.08],
          [0, 0.14],
        ], 24).rotateY(a).translate(Math.cos(a) * r, y - 0.05, Math.sin(a) * r),
        mixc(0xf0a020, 0xd9790e, rnd()),
        honey,
      ),
    )
  }
  const handleStart = v3(0.1, 0.9, 0.0)
  const handleDir = v3(0.55, 1, 0.25)
  decor.push(
    orient(
      part(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 14, 14).translate(0, 0.55, 0), (_x, y) => mixc(0xc98d52, 0xa8693a, y), { rough: 0.5, coat: 0.3, grain: -0.6 }),
      v3(-0.1, 0.5, -0.15),
      handleDir,
    ),
    orient(
      part(
        lathe([
          [0, -0.18],
          [0.1, -0.16],
          [0.13, -0.1],
          [0.13, -0.06],
          [0.1, -0.03],
          [0.13, 0.0],
          [0.13, 0.03],
          [0.1, 0.06],
          [0.13, 0.09],
          [0.13, 0.12],
          [0.1, 0.15],
          [0.04, 0.18],
          [0, 0.2],
        ], 28),
        (_x, y) => (y < 0.03 ? mixc(0xf0a020, 0xc9a06a, 0.1) : 0xc98d52),
        { rough: 0.4, coat: 0.7, grain: -0.2 },
      ),
      v3(-0.1, 0.5, -0.15).addScaledVector(handleDir.clone().normalize(), -0.02),
      handleDir,
    ),
  )
  const bee = (x: number, y: number, z: number) => {
    const body = part(new THREE.SphereGeometry(1, 20, 14).scale(0.075, 0.07, 0.115), (_x, _y, pz) => (Math.floor((pz + 0.2) / 0.045) % 2 ? 0x1b1410 : 0xffc531), {
      rough: 0.5,
      coat: 0.5,
      grain: 0.4,
    })
    const out: G[] = [body, part(blob(0.045).translate(0, 0.01, 0.12), 0x1b1410, { rough: 0.5, coat: 0.5 })]
    for (const s of [-1, 1]) {
      out.push(orient(part(blade(0.15, 0.08, 0.004, 0.1, 0, 0, 0.5), 0xe6f4ff, { rough: 0.1, coat: 1, grain: 0 }), v3(s * 0.03, 0.06, 0.0), v3(s * 0.8, 0.5, -0.4), 0))
    }
    for (const g of out) g.rotateY(0.6).translate(x, y, z)
    return out
  }
  decor.push(...bee(0.62, 0.99, 0.5))
  return model([jar], decor)
}

function barrel() {
  const profile: [number, number][] = [
    [0, -0.95],
    [0.66, -0.95],
    [0.7, -0.9],
    [0.84, -0.5],
    [0.9, 0],
    [0.84, 0.5],
    [0.7, 0.9],
    [0.66, 0.95],
    [0, 0.95],
  ]
  const radiusAt = (y: number) => {
    for (let i = 1; i < profile.length; i++) {
      const [x0, y0] = profile[i - 1]
      const [x1, y1] = profile[i]
      if (y >= y0 && y <= y1 && y1 > y0) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)
    }
    return 0.7
  }
  const staves = 20
  const body = part(
    shaped(lathe(profile, 160), (p) => {
      const a = Math.atan2(p.z, p.x)
      const groove = 1 - 0.012 * Math.pow(Math.abs(Math.sin((a * staves) / 2)), 8)
      const bow = 1 + 0.01 * (fbm3(p.x * 4, p.y * 1.2, p.z * 4) - 0.5)
      if (Math.abs(p.y) < 0.945) {
        p.x *= groove * bow
        p.z *= groove * bow
      }
    }),
    (x, y, z) => {
      if (Math.abs(y) > 0.94) return mixc(0xd9a870, 0xb47e48, fbm3(x * 6, 0, z * 6))
      const stave = Math.floor(((Math.atan2(z, x) / TAU + 1) % 1) * staves)
      const shade = fbm3(stave * 7.1, 3, 1)
      return mixc(mixc(0xb87a3f, 0xd49a5c, shade), 0x7a4a24, smoothstep(0.55, 0.95, Math.abs(y)) * 0.25)
    },
    { rough: 0.6, coat: 0.2, grain: -0.7 },
  )
  const steel: Finish = { metal: 1, rough: 0.34, coat: 0.2, grain: 0.35 }
  const decor: G[] = []
  for (const y of [-0.74, -0.3, 0.3, 0.74]) {
    const r = radiusAt(Math.abs(y)) * (y < 0 ? 1 : 1)
    decor.push(
      part(
        lathe(
          [
            [0, -0.065],
            [r + 0.045, -0.065],
            [r + 0.045, 0.065],
            [0, 0.065],
          ],
          120,
          true,
        ).translate(0, y, 0),
        0x4a5860,
        steel,
      ),
    )
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      decor.push(part(blob(0.02).scale(1, 1, 0.6).translate(Math.cos(a) * (r + 0.048), y, Math.sin(a) * (r + 0.048)), 0x2f3a40, steel))
    }
  }
  const tapY = -0.38
  const tapR = radiusAt(Math.abs(tapY)) + 0.02
  const copper: Finish = { metal: 1, rough: 0.24, coat: 0.5, grain: 0.15 }
  decor.push(
    part(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 20).rotateX(Math.PI / 2).translate(0, tapY, tapR + 0.04), 0xc77a42, copper),
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 16).translate(0, tapY - 0.1, tapR + 0.2), 0xd98a4e, copper),
    part(new THREE.CylinderGeometry(0.04, 0.045, 0.18, 16).rotateZ(Math.PI / 2).translate(0.09, tapY + 0.02, tapR + 0.16), 0xd98a4e, copper),
    part(blob(0.045).translate(0.2, tapY + 0.02, tapR + 0.16), 0xd98a4e, copper),
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 24).rotateX(Math.PI / 2).translate(-0.4, 0.05, radiusAt(0.05) + 0.01), mixc(0xcaa070, 0x8a5a30, 0.3), { rough: 0.8, coat: 0, grain: -0.5 }),
    part(new THREE.TorusGeometry(0.1, 0.012, 8, 28).translate(-0.4, 0.05, radiusAt(0.05) + 0.03), 0x4a5860, steel),
  )
  return model([body], decor)
}

function loaf() {
  const rnd = seeded(17)
  const slashes = [-0.62, 0, 0.62]
  const groove = (x: number, z: number) => {
    let best = 0
    for (const x0 of slashes) {
      const dx = x - x0 - z * 0.55
      const along = smoothstep(0.8, 0.45, Math.abs(z))
      best = Math.max(best, Math.exp(-((dx / 0.075) ** 2)) * along)
    }
    return best
  }
  const dough = shaped(new THREE.SphereGeometry(1, 144, 80), (p) => {
    const top = p.y > 0 ? 1 : 0.75
    const h = Math.pow(Math.max(0, 1 - (p.x * 0.8) ** 2 - p.z * p.z * 0.5), 0.1)
    p.set(p.x * 1.3, p.y * 0.56 * top * h, p.z * 0.74)
    p.x += 0.06 * (fbm3(p.x * 2, p.y * 2, p.z * 2) - 0.5)
    if (p.y > 0) {
      p.y -= 0.1 * groove(p.x, p.z)
      for (const x0 of slashes) {
        const d = p.x - x0 - p.z * 0.55
        p.y += 0.05 * Math.exp(-(((d - 0.17) / 0.07) ** 2)) * smoothstep(0.8, 0.45, Math.abs(p.z))
      }
    }
    p.y += 0.02 * (fbm3(p.x * 6, p.y * 6, p.z * 6) - 0.5)
  })
  const body = part(
    dough,
    (x, y, z) => {
      const crust = mixc(mixc(0x8e4f20, 0xd9993f, smoothstep(-0.2, 0.45, y)), 0xf0c26e, smoothstep(0.25, 0.5, y) * fbm3(x * 3, 0, z * 3))
      const cut = mixc(crust, 0xf4dcae, groove(x, z) * 0.9)
      const flour = smoothstep(0.58, 0.72, fbm3(x * 5 + 1, y * 5, z * 5)) * smoothstep(0.1, 0.4, y)
      return mixc(cut, 0xfff6e2, flour * 0.7)
    },
    { rough: 0.82, coat: 0.05, grain: 0.7, smooth: true },
  )
  const decor: G[] = []
  const stalkBase = v3(-0.6, -0.34, 0.95)
  const stalkDir = v3(1, 0.04, -0.18)
  decor.push(
    orient(part(new THREE.CylinderGeometry(0.012, 0.016, 1.3, 6).translate(0, 0.65, 0), 0xcfae5a, { rough: 0.6, grain: -0.5 }), stalkBase, stalkDir),
  )
  for (let i = 0; i < 12; i++) {
    for (const s of [-1, 1]) {
      const along = 1.3 - i * 0.045 - 0.1
      const p = stalkBase.clone().addScaledVector(stalkDir.clone().normalize(), along)
      decor.push(
        orient(
          part(new THREE.SphereGeometry(1, 10, 8).scale(0.018, 0.06, 0.018).translate(0, 0.06, 0), mixc(0xe0b84a, 0xcf9a35, rnd()), { rough: 0.5, coat: 0.2 }),
          p.add(v3(0, 0.0, s * 0.012)),
          stalkDir.clone().add(v3(0, 0.1, s * 0.4)),
        ),
      )
    }
  }
  const butter = part(new RoundedBoxGeometry(0.42, 0.2, 0.3, 4, 0.04).translate(1.15, -0.2, 0.55).rotateY(0.3), 0xf8dc6a, {
    rough: 0.3,
    coat: 0.6,
    grain: 0.15,
  })
  decor.push(butter)
  decor.push(
    part(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 10).rotateZ(Math.PI / 2).translate(0.95, 0.0, 0.46).rotateY(0.3), 0xdfe4e6, { metal: 1, rough: 0.2, coat: 0.4, grain: 0.05 }),
  )
  return model([body], decor)
}

function once<T>(make: () => T) {
  let made: T | undefined
  return () => (made ??= make())
}

export const shapes = [
  { name: 'plant', make: plant },
  { name: 'candle', make: candle },
  { name: 'book stack', make: books },
  { name: 'cushions', make: cushions },
  { name: 'boba tea', make: boba },
  { name: 'bouquet', make: bouquet },
  { name: 'camera', make: camera },
  { name: 'mushroom', make: mushroomCluster },
  { name: 'carrot', make: carrot },
  { name: 'apple', make: apple },
  { name: 'pumpkin', make: pumpkin },
  { name: 'honey pot', make: honeyPot },
  { name: 'barrel', make: barrel },
  { name: 'loaf', make: loaf },
].map(({ name, make }) => ({ name, make: once(make) }))

export const shapeNamed = (name: string) => shapes.find((shape) => shape.name === name)!
