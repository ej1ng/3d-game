export type Cell = [number, number, number]

const PERMS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
]
const PARITY = [1, -1, -1, 1, 1, -1]

export const ROTATIONS: ((c: Cell) => Cell)[] = []
PERMS.forEach((p, i) => {
  for (const sx of [1, -1])
    for (const sy of [1, -1])
      for (const sz of [1, -1])
        if (PARITY[i] * sx * sy * sz === 1) ROTATIONS.push((c) => [sx * c[p[0]], sy * c[p[1]], sz * c[p[2]]])
})

export const mirrored = (cells: Cell[]) => cells.map(([x, y, z]): Cell => [-x, y, z])

function key(cells: Cell[]) {
  const min = [0, 1, 2].map((k) => Math.min(...cells.map((c) => c[k])))
  return cells
    .map((c) => c.map((v, k) => v - min[k]).join(','))
    .sort()
    .join('|')
}

export function isChiral(cells: Cell[]) {
  const mirror = key(mirrored(cells))
  return !ROTATIONS.some((turn) => key(cells.map(turn)) === mirror)
}

export function randomChiral(count = 7, rand = Math.random): Cell[] {
  const steps: Cell[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ]
  for (;;) {
    const cells: Cell[] = [[0, 0, 0]]
    while (cells.length < count) {
      const from = cells[Math.floor(rand() * cells.length)]
      const step = steps[Math.floor(rand() * steps.length)]
      const next: Cell = [from[0] + step[0], from[1] + step[1], from[2] + step[2]]
      if (!cells.some((c) => c.join() === next.join())) cells.push(next)
    }
    const span = [0, 1, 2].map((k) => Math.max(...cells.map((c) => c[k])) - Math.min(...cells.map((c) => c[k])))
    if (Math.max(...span) <= 3 && isChiral(cells)) return cells
  }
}
