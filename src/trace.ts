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

const SPACING = 1.25
const CLEARANCE = 0.7

export function makeLevel(rand = Math.random, count = 6 + Math.floor(rand() * 12)) {
  const radius = 2.75 * Math.sqrt((count + 2) / 8)
  const spot = (): Vec2 => {
    const a = rand() * Math.PI * 2
    const r = radius * Math.sqrt(rand())
    return [Math.cos(a) * r, Math.sin(a) * r]
  }
  const fits = (points: Vec2[], p: Vec2) => {
    const prev = points[points.length - 1]
    if (points.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < SPACING)) return false
    if (points.some((q, i) => i < points.length - 1 && segmentDistance(prev, p, q) < CLEARANCE)) return false
    if (points.some((q, i) => i > 0 && segmentDistance(points[i - 1], q, p) < CLEARANCE)) return false
    if (points.length < 2) return true
    const dir = mirrorDir(points[points.length - 2], prev, p)
    return Math.abs(cross(unit(sub(prev, points[points.length - 2])), dir)) >= 0.35
  }
  for (;;) {
    const points: Vec2[] = [spot()]
    while (points.length < count + 2) {
      let next: Vec2 | undefined
      for (let tries = 0; tries < 300 && !next; tries++) {
        const p = spot()
        if (fits(points, p)) next = p
      }
      if (!next) break
      points.push(next)
    }
    if (points.length < count + 2) continue
    const emitter = points[0]
    const target = points[count + 1]
    const mirrors: Mirror[] = points
      .slice(1, -1)
      .map((at, i) => ({ at, dir: mirrorDir(points[i], at, points[i + 2]), half: 0.55 }))
    const angle = Math.atan2(points[1][1] - emitter[1], points[1][0] - emitter[0])
    const path = trace(emitter, angle, mirrors, 12, count)
    if (
      path.length === count + 2 &&
      mirrors.every((m, i) => Math.hypot(path[i + 1][0] - m.at[0], path[i + 1][1] - m.at[1]) < 1e-6) &&
      segmentDistance(path[count], path[count + 1], target) < 1e-6
    )
      return { emitter, mirrors, target, angle, radius }
  }
}
