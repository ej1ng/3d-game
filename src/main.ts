import * as THREE from 'three'
import '@fontsource-variable/outfit'
import './style.css'
import { align } from './rounds/align'
import { balance } from './rounds/balance'
import { cut } from './rounds/cut'
import { laser } from './rounds/laser'
import type { Round, RoundFactory } from './rounds/types'
import { rating, scoreRound } from './score'
import { shapes } from './shapes'
import { orbit, render, renderer, resetView, scene } from './stage'
import { buildWorld } from './world'

buildWorld()
const ROUNDS: RoundFactory[] = [align, cut, balance, laser]

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const roundEl = el('round')
const scoreEl = el('score')
const timerEl = el('timer')
const roundFill = el('round-fill')
const timeFill = el('time-fill')
const promptEl = el('prompt')
const hintEl = el('hint')
const verdictEl = el('verdict')
const popEl = el('pop')
const popTitleEl = el('pop-title')
const popSubEl = el('pop-sub')
const playEl = el('play')
const toolsEl = el('tools')
const actionBtn = el<HTMLButtonElement>('cut')
const nextBtn = el<HTMLButtonElement>('next')
const number = new Intl.NumberFormat()

const asked = Number(new URLSearchParams(location.search).get('round'))
let index = asked >= 1 && asked <= ROUNDS.length ? Math.floor(asked) - 1 : 0
let total = 0
let startedAt = 0
let playing = false
let root = new THREE.Group()
let round: Round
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

function clear() {
  for (const fn of cleanups.splice(0)) fn()
  scene.remove(root)
  root.traverse((object) => {
    const { geometry, material } = object as THREE.Mesh
    geometry?.dispose()
    for (const m of [material].flat()) m?.dispose()
  })
}

function start() {
  clear()
  root = new THREE.Group()
  scene.add(root)
  resetView()
  round = ROUNDS[index]({ root, onCleanup: (fn) => cleanups.push(fn), finish: () => submit() })
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && !(mesh.material instanceof THREE.MeshBasicMaterial)) mesh.castShadow = mesh.receiveShadow = true
  })

  roundEl.textContent = `${index + 1} / ${ROUNDS.length}`
  roundFill.style.width = `${((index + 1) / ROUNDS.length) * 100}%`
  timeFill.style.width = '0%'
  promptEl.innerHTML = round.prompt
  hintEl.textContent = round.hint
  verdictEl.textContent = ''
  toolsEl.setAttribute('aria-label', round.pickTools ? 'Pick an answer' : 'Tools')
  toolsEl.replaceChildren(
    ...(round.tools ?? []).map((tool, i) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = tool.label
      if (!round.pickTools) button.setAttribute('aria-pressed', String(i === 0))
      button.addEventListener('click', () => {
        tool.select()
        if (!round.pickTools)
          for (const other of toolsEl.children) other.setAttribute('aria-pressed', String(other === button))
      })
      return button
    }),
  )
  actionBtn.hidden = !round.action
  actionBtn.textContent = round.action ?? ''
  playEl.hidden = false
  nextBtn.hidden = true
  startedAt = performance.now()
  playing = true
}

function submit(timedOut = false) {
  if (!playing) return
  playing = false
  document.body.classList.remove('urgent')
  const seconds = Math.min((performance.now() - startedAt) / 1000, round.limit)
  const result = round.submit()
  const accuracy = Math.min(Math.max(result.accuracy, 0), 1)
  const points = scoreRound(accuracy, seconds, round.limit)
  rollScore(total, total + points)
  total += points

  const last = index === ROUNDS.length - 1
  popTitleEl.textContent = timedOut ? 'Time’s up' : rating(accuracy)
  popSubEl.textContent = `+${number.format(points)} ${points === 1 ? 'point' : 'points'}`
  popEl.classList.remove('show')
  void popEl.offsetWidth
  popEl.classList.add('show')
  verdictEl.innerHTML =
    `${timedOut ? 'Time is up. ' : ''}${result.detail} <b class="points">+${number.format(points)}</b>` +
    (last ? `<br>Final score <b>${number.format(total)}</b> of ${number.format(ROUNDS.length * 1000)}` : '')
  nextBtn.textContent = last ? 'Play again' : 'Next round'
  playEl.hidden = true
  nextBtn.hidden = false
  nextBtn.focus()
}

actionBtn.addEventListener('click', () => submit())
nextBtn.addEventListener('click', () => {
  index++
  if (index === ROUNDS.length) {
    index = 0
    total = 0
    scoreEl.textContent = '0'
  }
  start()
})
addEventListener('keydown', (e) => {
  if (!playing) return
  if (round.key?.(e)) e.preventDefault()
  else if (e.key === 'Enter' && round.action && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    submit()
  }
})

start()

const unbuilt = [...shapes]
const later = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 200))
const buildNext = () => {
  unbuilt.pop()?.make()
  if (unbuilt.length) later(buildNext)
}
later(buildNext)

let before = performance.now()
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - before) / 1000, 0.1)
  before = now
  orbit.update()
  round.update?.(playing, dt)
  if (playing) {
    const seconds = (now - startedAt) / 1000
    timerEl.textContent = `${Math.min(Math.max(seconds, 0), round.limit).toFixed(1)}s`
    timeFill.style.width = `${Math.min(Math.max(seconds / round.limit, 0), 1) * 100}%`
    document.body.classList.toggle('urgent', seconds >= round.warn)
    if (seconds >= round.limit) submit(true)
  }
  render()
})
