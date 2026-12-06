export function scoreRound(accuracy: number, seconds: number, limit: number) {
  const pace = 1 - 0.75 * Math.min(seconds / limit, 1)
  return Math.round(1000 * Math.min(Math.max(accuracy, 0), 1) * pace)
}

export function rating(accuracy: number) {
  if (accuracy >= 0.95) return 'Perfect!'
  if (accuracy >= 0.8) return 'Great!'
  if (accuracy >= 0.55) return 'Good'
  if (accuracy >= 0.25) return 'Close'
  return 'Missed'
}

function erf(x: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x))
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return Math.sign(x) * y
}

// shortcut: assumes round scores fall on a bell curve (mean 520, sd 210), swap in real player data once there is a leaderboard
export function topPercent(score: number) {
  const below = 0.5 * (1 + erf((score - 520) / 210 / Math.SQRT2))
  return Math.min(99, Math.max(1, Math.round(100 * (1 - below))))
}
