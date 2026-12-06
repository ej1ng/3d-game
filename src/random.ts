let rng: () => number = Math.random

export function reseed(seed: number) {
  let a = seed >>> 0
  rng = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const rand = () => rng()
export const between = (a: number, b: number) => a + (b - a) * rng()
export const pick = <T>(items: T[]) => items[Math.floor(rng() * items.length)]

export function shuffle<T>(items: T[]) {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
