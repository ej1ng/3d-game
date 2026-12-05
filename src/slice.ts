type Vec = [number, number, number]

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const tetra = (a: Vec, b: Vec, c: Vec) => dot(a, cross(b, c)) / 6
const triArea = (a: Vec, b: Vec, c: Vec) => {
  const n = cross(sub(b, a), sub(c, a))
  return Math.sqrt(dot(n, n)) / 2
}

export function massOf(positions: ArrayLike<number>) {
  let volume = 0
  const centre: Vec = [0, 0, 0]
  for (let i = 0; i < positions.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((k): Vec => [positions[i + k], positions[i + k + 1], positions[i + k + 2]])
    const v = tetra(a, b, c)
    volume += v
    for (let k = 0; k < 3; k++) centre[k] += (v * (a[k] + b[k] + c[k])) / 4
  }
  return { volume, centre: centre.map((c) => c / volume) as Vec }
}

export function sliceFractions(positions: ArrayLike<number>, normal: Vec, constant: number) {
  const origin: Vec = [-normal[0] * constant, -normal[1] * constant, -normal[2] * constant]
  let volume = 0
  let volumeAll = 0
  let area = 0
  let areaAll = 0

  for (let i = 0; i < positions.length; i += 9) {
    const tri: Vec[] = [0, 3, 6].map((k) =>
      sub([positions[i + k], positions[i + k + 1], positions[i + k + 2]], origin),
    )
    const dist = tri.map((p) => dot(normal, p))
    volumeAll += tetra(tri[0], tri[1], tri[2])
    areaAll += triArea(tri[0], tri[1], tri[2])

    const kept: Vec[] = []
    for (let k = 0; k < 3; k++) {
      const a = tri[k]
      const b = tri[(k + 1) % 3]
      const da = dist[k]
      const db = dist[(k + 1) % 3]
      if (da >= 0) kept.push(a)
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db)
        kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
      }
    }
    for (let k = 1; k + 1 < kept.length; k++) {
      volume += tetra(kept[0], kept[k], kept[k + 1])
      area += triArea(kept[0], kept[k], kept[k + 1])
    }
  }

  return { volume: volume / volumeAll, area: area / areaAll }
}
