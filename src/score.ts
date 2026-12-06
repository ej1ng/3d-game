export const GOOD = 0.55
export const CLOSE = 0.25
export const SOLVE_LIMIT = 70

export function scoreRound(accuracy: number, seconds: number, limit: number) {
  const pace = 1 - 0.5 * Math.min(seconds / limit, 1)
  return Math.round(1000 * Math.min(Math.max(accuracy, 0), 1) * pace)
}

/** Solving the word is worth two rounds, on the same pace curve. */
export const solveBonus = (seconds: number) => 2 * scoreRound(1, seconds, SOLVE_LIMIT)

export function rating(accuracy: number) {
  if (accuracy >= 0.95) return 'Perfect!'
  if (accuracy >= 0.8) return 'Great!'
  if (accuracy >= GOOD) return 'Good'
  if (accuracy >= CLOSE) return 'Close'
  return 'Missed'
}
