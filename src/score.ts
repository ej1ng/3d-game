export function scoreRound(accuracy: number, seconds: number, limit: number) {
  const pace = 1 - 0.5 * Math.min(seconds / limit, 1)
  return Math.round(1000 * Math.min(Math.max(accuracy, 0), 1) * pace)
}

export function rating(accuracy: number) {
  if (accuracy >= 0.95) return 'Perfect!'
  if (accuracy >= 0.8) return 'Great!'
  if (accuracy >= 0.55) return 'Good'
  if (accuracy >= 0.25) return 'Close'
  return 'Missed'
}
