export type Vec2 = [number, number]
export type Mirror = { at: Vec2; dir: Vec2; half: number }

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]]
const cross = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0]
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1]
const unit = (a: Vec2): Vec2 => {
  const length = Math.hypot(a[0], a[1])
  return [a[0] / length, a[1] / length]
}

export function trace(origin: Vec2, angle: number, mirrors: Mirror[], reach = 12, maxBounces = 6) {
  const points: Vec2[] = [origin]
  let p = origin
  let d: Vec2 = [Math.cos(angle), Math.sin(angle)]
  for (let bounce = 0; ; bounce++) {
    let nearest = Infinity
    let hit: Mirror | undefined
    for (const mirror of mirrors) {
      const denom = cross(d, mirror.dir)
      if (Math.abs(denom) < 1e-9) continue
      const offset = sub(mirror.at, p)
      const t = cross(offset, mirror.dir) / denom
      const u = cross(offset, d) / denom
      if (t > 1e-6 && t < nearest && Math.abs(u) <= mirror.half) {
        nearest = t
        hit = mirror
      }
    }
    if (!hit) {
      points.push([p[0] + d[0] * reach, p[1] + d[1] * reach])
      return points
    }
    p = [p[0] + d[0] * nearest, p[1] + d[1] * nearest]
    points.push(p)
    if (bounce === maxBounces) return points
    const n: Vec2 = [-hit.dir[1], hit.dir[0]]
    const along = 2 * dot(d, n)
    d = [d[0] - along * n[0], d[1] - along * n[1]]
  }
}

export function segmentDistance(a: Vec2, b: Vec2, p: Vec2) {
  const ab = sub(b, a)
  const t = Math.min(Math.max(dot(sub(p, a), ab) / dot(ab, ab), 0), 1)
  return Math.hypot(a[0] + ab[0] * t - p[0], a[1] + ab[1] * t - p[1])
}

function mirrorDir(from: Vec2, at: Vec2, to: Vec2): Vec2 {
  const n = unit(sub(unit(sub(at, from)), unit(sub(to, at))))
  return [-n[1], n[0]]
}

export function makeLevel(rand = Math.random) {
  const between = (a: number, b: number) => a + (b - a) * rand()
  for (;;) {
    const flip = rand() < 0.5 ? -1 : 1
    const [emitter, m1, m2, target] = (
      [
        [-2.3, between(0.2, 1.4)],
        [between(1.2, 2.2), between(-0.2, 1.5)],
        [between(-0.6, 0.9), between(-2.3, -1.5)],
        [between(-2.4, -1.5), between(-1.3, -0.5)],
      ] as Vec2[]
    ).map(([x, y]): Vec2 => [x, y * flip])
    const mirrors: Mirror[] = [
      { at: m1, dir: mirrorDir(emitter, m1, m2), half: 0.55 },
      { at: m2, dir: mirrorDir(m1, m2, target), half: 0.55 },
    ]
    const angle = Math.atan2(m1[1] - emitter[1], m1[0] - emitter[0])
    const path = trace(emitter, angle, mirrors)
    const grazing = [
      cross(unit(sub(m1, emitter)), mirrors[0].dir),
      cross(unit(sub(m2, m1)), mirrors[1].dir),
    ].some((s) => Math.abs(s) < 0.35)
    if (
      path.length === 4 &&
      !grazing &&
      segmentDistance(path[2], path[3], target) < 1e-6 &&
      segmentDistance(emitter, m1, target) > 0.9 &&
      segmentDistance(m1, m2, target) > 0.9
    )
      return { emitter, mirrors, target, angle }
  }
}
