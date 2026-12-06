import * as THREE from 'three'
import '@fontsource-variable/outfit'
import './style.css'
import { ORDER, PUZZLES, maskDefinition, parse, reveals, type Puzzle, type RoundName } from './puzzle'
import { rand, reseed } from './random'
import { align } from './rounds/align'
import { balance } from './rounds/balance'
import { cut } from './rounds/cut'
import { laser } from './rounds/laser'
import { turntable } from './rounds/turntable'
import type { Round, RoundFactory } from './rounds/types'
import { CLOSE, GOOD, SOLVE_LIMIT, rating, scoreRound, solveBonus } from './score'
import { camera, orbit, renderer, resetView, scene } from './stage'
import { symbols } from './symbols'
import { initHelp } from './help'
import { applyReveal, emptyTray, fill, openSlots, type Slot } from './tray'

const ROUNDS: Record<RoundName, RoundFactory> = { align, turntable, cut, balance, laser }
const SOLVE_WARN = 55
const MAX_SCORE = ORDER.length * 1000 + solveBonus(0)

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const roundEl = el('round')
const scoreEl = el('score')
const timerEl = el('timer')
const roundFill = el('round-fill')
const timeFill = el('time-fill')
const promptEl = el('prompt')
const trayEl = el('tray')
const defnEl = el('defn')
const hintEl = el('hint')
const verdictEl = el('verdict')
const popEl = el('pop')
const popTitleEl = el('pop-title')
const popSubEl = el('pop-sub')
const playEl = el('play')
const toolsEl = el('tools')
const guessEl = el<HTMLInputElement>('guess')
const actionBtn = el<HTMLButtonElement>('cut')
const nextBtn = el<HTMLButtonElement>('next')
const shareBtn = el<HTMLButtonElement>('share')
const startScreen = el('start')
const resultsScreen = el('results')
const shareScreen = el('share-screen')
const number = new Intl.NumberFormat()
const ROUND_NAMES: Record<RoundName, string> = { align: 'Align', turntable: 'Turntable', cut: 'Cut', balance: 'Balance', laser: 'Laser' }

// One puzzle a day, the same for everyone. ?puzzle=2 picks one, ?round=3 jumps in, ?round=6 is the final word.
const query = new URLSearchParams(location.search)
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000)
const askedPuzzle = Number(query.get('puzzle'))
const askedRound = Number(query.get('round'))
let puzzleIndex = askedPuzzle >= 1 && askedPuzzle <= PUZZLES.length ? Math.floor(askedPuzzle) - 1 : today % PUZZLES.length
let index = askedRound >= 1 && askedRound <= ORDER.length + 1 ? Math.floor(askedRound) - 1 : 0

let puzzle: Puzzle = PUZZLES[puzzleIndex]
let tray: Slot[] = emptyTray(puzzle.answer.length)
let definition: 'unplayed' | 'none' | 'half' | 'full' = 'unplayed'
let accuracies: number[] = []
let roundPoints: number[] = []
let solvePoints = 0
let total = 0
let startedAt = 0
let playing = false
let stage: 'round' | 'solve' | 'over' = 'round'
let solvedIn: number | null = null
let root = new THREE.Group()
let round: Round | null = null
const cleanups: (() => void)[] = []

function rollScore(from: number, to: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    scoreEl.textContent = number.format(to)
    return
  }
  const began = performance.now()
  const tick = (now: number) => {
    const k = Math.min((now - began) / 500, 1)
    scoreEl.textContent = number.format(Math.round(from + (to - from) * k))
    if (k < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

function pop(title: string, points: number) {
  popTitleEl.textContent = title
  popSubEl.textContent = `+${number.format(points)} ${points === 1 ? 'point' : 'points'}`
  popEl.classList.remove('show')
  void popEl.offsetWidth
  popEl.classList.add('show')
}

function clear() {
  for (const fn of cleanups.splice(0)) fn()
  scene.remove(root)
  root.traverse((object) => {
    const { geometry, material } = object as THREE.Mesh
    geometry?.dispose()
    for (const m of [material].flat()) {
      ;(m as THREE.MeshStandardMaterial | undefined)?.map?.dispose()
      m?.dispose()
    }
  })
  root = new THREE.Group()
  scene.add(root)
  resetView()
}

function pictureIcon(name: string) {
  const points = symbols.find((symbol) => symbol.name === name)!.points
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '-1.2 -1.2 2.4 2.4')
  svg.setAttribute('aria-hidden', 'true')
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
  outline.setAttribute('points', points.map((p) => `${p.x.toFixed(3)},${(-p.y).toFixed(3)}`).join(' '))
  svg.append(outline)
  return svg
}

function renderTray(typed = '') {
  let open = 0
  const spoken: string[] = []
  trayEl.replaceChildren(
    ...tray.map((slot) => {
      const tile = document.createElement('span')
      tile.className = 'slot'
      const letter = slot.letter ?? (stage === 'round' ? undefined : typed[open++])
      if (letter) {
        tile.textContent = letter
        tile.classList.add(slot.letter ? 'on' : 'typed')
        spoken.push(letter)
      } else if (slot.options) {
        tile.textContent = slot.options.join(' ')
        tile.classList.add('options')
        spoken.push(`one of ${slot.options.join(', ')}`)
      } else if (slot.picture) {
        tile.append(pictureIcon(slot.picture))
        tile.classList.add('pic')
        spoken.push('picture')
      } else {
        if (slot.touched) tile.classList.add('touched')
        spoken.push('blank')
      }
      return tile
    }),
  )
  trayEl.setAttribute('aria-label', `Answer, ${tray.length} letters: ${spoken.join(', ')}`)
}

function renderDefinition() {
  const text = { unplayed: '', none: 'No definition earned', half: maskDefinition(puzzle.definition), full: puzzle.definition }[
    definition
  ]
  defnEl.textContent = text && `${text} (${puzzle.answer.length})`
  defnEl.classList.toggle('none', definition === 'none')
}

function start() {
  clear()
  reseed((puzzleIndex + 1) * 100 + index)
  stage = 'round'
  round = ROUNDS[ORDER[index]]({ root, onCleanup: (fn) => cleanups.push(fn), finish: () => submit() }, puzzle)

  roundEl.textContent = `${index + 1} / ${ORDER.length}`
  roundFill.style.width = `${((index + 1) / (ORDER.length + 1)) * 100}%`
  timeFill.style.width = '0%'
  timerEl.textContent = '0.0s'
  promptEl.innerHTML = round.prompt
  hintEl.textContent = round.hint
  verdictEl.textContent = ''
  const { tools = [], pickTools } = round
  toolsEl.setAttribute('aria-label', pickTools ? 'Pick an answer' : 'Tools')
  toolsEl.replaceChildren(
    ...tools.map((tool, i) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = tool.label
      if (!pickTools) button.setAttribute('aria-pressed', String(i === 0))
      button.addEventListener('click', () => {
        tool.select()
        if (!pickTools) for (const other of toolsEl.children) other.setAttribute('aria-pressed', String(other === button))
      })
      return button
    }),
  )
  actionBtn.hidden = !round.action
  actionBtn.textContent = round.action ?? ''
  guessEl.hidden = true
  shareBtn.hidden = true
  playEl.hidden = false
  nextBtn.hidden = true
  renderTray()
  renderDefinition()
  startedAt = performance.now()
  playing = true
}

/** What the round just played put in the tray, in words. */
function earn(name: RoundName, accuracy: number) {
  if (name === 'laser') {
    definition = accuracy >= GOOD ? 'full' : accuracy >= CLOSE ? 'half' : 'none'
    return {
      full: 'The beam lights up the definition.',
      half: 'The beam lights up half the definition.',
      none: 'The beam missed, so no definition.',
    }[definition]
  }
  const reveal = reveals(puzzle)[name]
  applyReveal(tray, reveal, accuracy, rand)
  if (accuracy < CLOSE) return 'Nothing for the tray, only where the letters go.'
  if (reveal.picture)
    return accuracy >= GOOD ? 'The picture goes in the tray. Name it.' : 'Too far off for the picture to go in the tray.'
  if (accuracy < GOOD)
    return reveal.letters.length === 1 ? 'The tray gets three letters to choose from.' : 'Most of the fragment goes in the tray.'
  return `<b>${reveal.letters}</b> goes in the tray${accuracy >= 0.8 ? `: ${reveal.trick}` : ''}.`
}

function submit(timedOut = false) {
  if (!playing || !round) return
  playing = false
  document.body.classList.remove('urgent')
  const seconds = Math.min((performance.now() - startedAt) / 1000, round.limit)
  const result = round.submit()
  const accuracy = Math.min(Math.max(result.accuracy, 0), 1)
  const points = scoreRound(accuracy, seconds, round.limit)
  rollScore(total, total + points)
  total += points
  accuracies[index] = accuracy
  roundPoints[index] = points
  const earned = earn(ORDER[index], accuracy)
  renderTray()
  renderDefinition()

  pop(timedOut ? 'Time’s up' : rating(accuracy), points)
  verdictEl.innerHTML = `${timedOut ? 'Time is up. ' : ''}${result.detail} <b class="points">+${number.format(points)}</b><br>${earned}`
  nextBtn.textContent = index === ORDER.length - 1 ? 'Solve the word' : 'Next round'
  playEl.hidden = true
  nextBtn.hidden = false
  nextBtn.focus()
}

function startSolve() {
  clear()
  round = null
  stage = 'solve'
  const open = openSlots(tray)
  roundEl.textContent = 'Word'
  roundFill.style.width = '100%'
  timeFill.style.width = '0%'
  timerEl.textContent = '0.0s'
  promptEl.innerHTML =
    definition === 'full' || definition === 'half'
      ? `Name it: <span class="keep">${definition === 'full' ? puzzle.definition : maskDefinition(puzzle.definition)}</span>`
      : 'Name the word in the tray'
  defnEl.textContent = ''
  hintEl.textContent = `Type the ${open} missing ${open === 1 ? 'letter' : 'letters'}. They fill the open slots from left to right. A wrong guess only costs time.`
  verdictEl.textContent = ''
  toolsEl.replaceChildren()
  guessEl.hidden = false
  guessEl.value = ''
  guessEl.maxLength = open
  actionBtn.hidden = false
  actionBtn.textContent = 'Guess'
  playEl.hidden = false
  nextBtn.hidden = true
  renderTray()
  guessEl.focus()
  startedAt = performance.now()
  playing = true
}

function guess() {
  if (!playing || stage !== 'solve') return
  if (fill(tray, guessEl.value) === puzzle.answer) return endSolve(true)
  verdictEl.textContent = 'Not that. The clock is still running.'
  trayEl.classList.remove('shake')
  void trayEl.offsetWidth
  trayEl.classList.add('shake')
  guessEl.select()
}

function endSolve(solved: boolean) {
  playing = false
  stage = 'over'
  document.body.classList.remove('urgent')
  const seconds = Math.min((performance.now() - startedAt) / 1000, SOLVE_LIMIT)
  const points = solved ? solveBonus(seconds) : 0
  solvedIn = solved ? seconds : null
  solvePoints = points
  rollScore(total, total + points)
  total += points
  tray = [...puzzle.answer].map((letter) => ({ letter, options: null, picture: null, touched: true }))
  renderTray()

  pop(solved ? 'Solved!' : 'Time’s up', points)
  promptEl.innerHTML = `<span class="keep">${puzzle.definition}</span>`
  verdictEl.innerHTML =
    `${solved ? 'Yes' : 'Time is up. It was'}, <b>${puzzle.answer}</b>. ${parse(puzzle)}.` +
    `<br>Final score <b>${number.format(total)}</b> of ${number.format(MAX_SCORE)}`
  nextBtn.textContent = 'Next puzzle'
  shareBtn.textContent = 'Copy result'
  playEl.hidden = true
  nextBtn.hidden = false
  shareBtn.hidden = false
  nextBtn.focus()
  // Let the Solved / Time's up pop play, then show the results screen.
  setTimeout(() => {
    if (stage === 'over') showScreen(resultsScreen)
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 1500)
}

function resultText() {
  const marks = ORDER.map((_, i) => ((accuracies[i] ?? 0) >= GOOD ? '🟩' : (accuracies[i] ?? 0) >= CLOSE ? '🟨' : '⬜')).join('')
  const ending = solvedIn === null ? 'not solved' : `solved in ${Math.round(solvedIn)}s`
  return `EyeCaptured cryptic #${puzzleIndex + 1}\n${marks} ${ending}\n${number.format(total)} of ${number.format(MAX_SCORE)}`
}

actionBtn.addEventListener('click', () => {
  if (stage === 'solve') guess()
  else if (!round?.hold) submit()
})
actionBtn.addEventListener('pointerdown', (e) => {
  if (!playing || !round?.hold) return
  e.preventDefault()
  actionBtn.setPointerCapture(e.pointerId)
  round.hold.start()
})
actionBtn.addEventListener('pointerup', () => round?.hold?.release())
actionBtn.addEventListener('pointercancel', () => round?.hold?.release())
actionBtn.addEventListener('keydown', (e) => {
  if (!playing || !round?.hold || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return
  e.preventDefault()
  round.hold.start()
})
actionBtn.addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'Enter') round?.hold?.release()
})

guessEl.addEventListener('input', () => {
  guessEl.value = guessEl.value.toUpperCase().replace(/[^A-Z]/g, '')
  renderTray(guessEl.value)
})
guessEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') guess()
})

function nextPuzzle() {
  puzzleIndex = (puzzleIndex + 1) % PUZZLES.length
  puzzle = PUZZLES[puzzleIndex]
  tray = emptyTray(puzzle.answer.length)
  definition = 'unplayed'
  accuracies = []
  roundPoints = []
  solvePoints = 0
  solvedIn = null
  total = 0
  index = 0
  scoreEl.textContent = '0'
  stage = 'round'
  clear()
  showScreen(startScreen)
}

nextBtn.addEventListener('click', () => {
  if (stage === 'over') nextPuzzle()
  else if (++index === ORDER.length) startSolve()
  else start()
})

shareBtn.addEventListener('click', () => showScreen(shareScreen))

/* ---------- Start, results and share screens ---------- */

function slotTiles(letters: (string | null)[]) {
  return letters.map((letter) => {
    const tile = document.createElement('span')
    tile.className = letter ? 'slot on' : 'slot'
    tile.textContent = letter ?? ''
    return tile
  })
}

function fillStart() {
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  el('start-kicker').textContent = `Puzzle #${puzzleIndex + 1} · ${date}`
  el('start-tray').replaceChildren(...slotTiles(Array(puzzle.answer.length).fill(null)))
  el('start-len').textContent = `Today's word has ${puzzle.answer.length} letters.`
}

function fillResults() {
  const solved = solvedIn !== null
  el('results-kicker').textContent = `Puzzle #${puzzleIndex + 1}`
  el('results-title').textContent = solved ? `Solved in ${Math.round(solvedIn!)}s` : 'Not this time'
  const trayTiles = el('results-tray')
  trayTiles.replaceChildren(...slotTiles([...puzzle.answer]))
  trayTiles.setAttribute('aria-label', `The answer was ${puzzle.answer}`)
  el('results-defn').textContent = `${puzzle.definition} (${puzzle.answer.length})`
  el('results-parse').innerHTML = `${parse(puzzle)}.`
  const row = (name: string, note: string, points: number) => {
    const tr = document.createElement('tr')
    tr.innerHTML = `<th scope="row">${name}</th><td>${note}</td><td>${number.format(points)}</td>`
    return tr
  }
  el('results-rows').replaceChildren(
    ...ORDER.map((name, i) => row(ROUND_NAMES[name], rating(accuracies[i] ?? 0).replace('!', ''), roundPoints[i] ?? 0)),
    row('The word', solved ? `${Math.round(solvedIn!)}s` : 'Not solved', solvePoints),
  )
  el('results-total').innerHTML = `<b>${number.format(total)}</b> of ${number.format(MAX_SCORE)}`
}

function fillShare() {
  el('share-kicker').textContent = `Puzzle #${puzzleIndex + 1}`
  el('share-text').textContent = resultText()
  el('share-status').textContent = 'It hides the answer, so you can post it without spoiling the puzzle.'
  el('share-copy').textContent = 'Copy result'
  el('share-native').hidden = typeof navigator.share !== 'function'
}

const SCREENS = [startScreen, resultsScreen, shareScreen]

/** Show one screen over the game, or none. */
function showScreen(screen: HTMLElement | null) {
  if (screen === startScreen) fillStart()
  if (screen === resultsScreen) fillResults()
  if (screen === shareScreen) fillShare()
  for (const s of SCREENS) s.hidden = s !== screen
  document.body.classList.toggle('on-screen', screen !== null)
  screen?.querySelector<HTMLButtonElement>('.primary')?.focus()
}

el('start-play').addEventListener('click', () => {
  showScreen(null)
  if (index === ORDER.length) startSolve()
  else start()
})
el('results-share').addEventListener('click', () => showScreen(shareScreen))
el('results-next').addEventListener('click', nextPuzzle)
el('results-close').addEventListener('click', () => showScreen(null))
el('share-back').addEventListener('click', () => showScreen(resultsScreen))
el('share-copy').addEventListener('click', async () => {
  const button = el<HTMLButtonElement>('share-copy')
  try {
    await navigator.clipboard.writeText(resultText())
    button.textContent = 'Copied'
    el('share-status').textContent = 'Copied. Paste it anywhere.'
  } catch {
    el('share-status').textContent = 'Your browser blocked copying. Select the card above and copy it by hand.'
  }
})
el('share-native').addEventListener('click', async () => {
  try {
    await navigator.share({ text: resultText() })
  } catch {
    // Closing the share sheet is not an error worth showing.
  }
})

addEventListener('keydown', (e) => {
  if (!playing || !round) return
  if (round.key?.(e)) e.preventDefault()
  else if (e.key === ' ' && round.hold && !e.repeat && e.target !== actionBtn) {
    e.preventDefault()
    round.hold.start()
  } else if (e.key === 'Enter' && round.action && !round.hold && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    submit()
  }
})
addEventListener('keyup', (e) => {
  if (e.key === ' ' && e.target !== actionBtn) round?.hold?.release()
})

// The How to play panel pauses the round clock while it is open.
let pausedAt: number | null = null
const help = initHelp({
  pause() {
    if (!playing) return
    pausedAt = performance.now()
    playing = false
  },
  resume() {
    if (pausedAt === null) return
    startedAt += performance.now() - pausedAt
    pausedAt = null
    playing = true
  },
})
el('start-help').addEventListener('click', help.open)

// Open on the start screen, unless a ?round= link asked to jump straight in.
if (askedRound) {
  showScreen(null)
  if (index === ORDER.length) startSolve()
  else start()
} else showScreen(startScreen)
let before = performance.now()
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - before) / 1000, 0.1)
  before = now
  orbit.update()
  round?.update?.(playing, dt)
  actionBtn.style.setProperty('--charge', `${(round?.hold?.level() ?? 0) * 100}%`)
  if (playing) {
    const limit = round ? round.limit : SOLVE_LIMIT
    const seconds = (now - startedAt) / 1000
    timerEl.textContent = `${Math.min(Math.max(seconds, 0), limit).toFixed(1)}s`
    timeFill.style.width = `${Math.min(Math.max(seconds / limit, 0), 1) * 100}%`
    document.body.classList.toggle('urgent', seconds >= (round ? round.warn : SOLVE_WARN))
    if (seconds >= limit) {
      if (round) submit(true)
      else endSolve(false)
    }
  }
  renderer.render(scene, camera)
})
