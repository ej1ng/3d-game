import * as THREE from 'three'
import { reverse } from '../puzzle'
import { shuffle } from '../random'
import { camera, canvas, letterTexture, orbit, plain, rug, viewDistance } from '../stage'
import type { RoundFactory } from './types'

// Rows sit like the sides of a triangle, each facing outward.
const ROW_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]
const ROW_COLOURS = [0xd6564b, 0x4f8a4a, 0x4a78c2]
const GAP = 0.6
const OUT = 1.45
const DEPTH = 0.8
const BASE = -0.24
const MISS = 34
const RANGE = 45

const wrapPi = (angle: number) => {
  const turn = (angle + Math.PI) % (2 * Math.PI)
  return (turn < 0 ? turn + 2 * Math.PI : turn) - Math.PI
}
const w = (word: string) => `<b>${word}</b>`

export const turntable: RoundFactory = (ctx, puzzle) => {
  const spec = puzzle.turntable
  const words = shuffle([spec.word, ...spec.decoys])

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.5, 40), plain(0x7a4f33))
  base.position.y = -0.65
  const spinner = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.45, 0.16, 72), plain(0xc89a6a))
  disc.position.y = -0.32
  spinner.add(disc)
  ctx.root.add(rug(-0.9, 3.8), base, spinner)

  // Each tile stands in a deep cubby, so a row only reads when it faces you nearly head-on.
  // That hides the backs of the far rows, and their reversed words, until you spin one round.
  const side = plain(0xf3e3c8)
  words.forEach((word, k) => {
    const row = new THREE.Group()
    row.rotation.y = ROW_ANGLES[k]
    const wood = plain(ROW_COLOURS[k])
    ;[...word].forEach((letter, i) => {
      const x = (i - (word.length - 1) / 2) * GAP
      const face = plain(0xffffff, { map: letterTexture(letter) })
      // Box faces go +x, -x, +y, -y, +z, -z. The letter is on the outward and the inward face.
      const tile = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.04), [side, side, side, side, face, face])
      tile.position.set(x, BASE + 0.3, OUT)
      const floor = new THREE.Mesh(new THREE.BoxGeometry(GAP, 0.06, DEPTH), wood)
      floor.position.set(x, BASE + 0.03, OUT)
      row.add(tile, floor)
      for (const edge of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, DEPTH), wood)
        wall.position.set(x + edge * (GAP / 2 - 0.025), BASE + 0.45, OUT)
        row.add(wall)
      }
    })
    spinner.add(row)
  })

  orbit.enabled = false
  orbit.target.set(0, 0.5, 0)
  camera.position.set(0, 3.7, 6.6).setLength(viewDistance() * 1.45)

  let phase: 'aiming' | 'spinning' | 'done' = 'aiming'
  let angle = 0
  let omega = 0
  let settled = 0
  let charging = false
  let chargeTime = 0
  let charge = 0

  const launch = (speed: number) => {
    if (phase !== 'aiming') return
    omega = THREE.MathUtils.clamp(speed, -14, 14)
    if (Math.abs(omega) < 0.6) omega = 0.6 * (Math.sign(speed) || 1)
    phase = 'spinning'
  }

  // A swipe does not drag the disc. Its speed when you let go sets the spin.
  let samples: { x: number; t: number }[] | null = null
  const onDown = (e: PointerEvent) => {
    if (phase !== 'aiming') return
    canvas.setPointerCapture(e.pointerId)
    samples = [{ x: e.clientX, t: performance.now() }]
  }
  const onMove = (e: PointerEvent) => {
    if (!samples) return
    samples.push({ x: e.clientX, t: performance.now() })
    if (samples.length > 12) samples.shift()
  }
  const onUp = (e: PointerEvent) => {
    if (!samples) return
    const now = performance.now()
    const first = samples.find((s) => now - s.t < 90) ?? samples[samples.length - 1]
    const widthsPerSecond = (e.clientX - first.x) / canvas.clientWidth / (Math.max(now - first.t, 16) / 1000)
    samples = null
    if (Math.abs(widthsPerSecond) > 0.15) launch(widthsPerSecond * 4.5)
  }
  const onCancel = () => (samples = null)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)
  ctx.onCleanup(() => {
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('pointercancel', onCancel)
  })

  const chips = words
    .map((word, k) => `<span><i style="background:#${ROW_COLOURS[k].toString(16).padStart(6, '0')}"></i>${word}</span>`)
    .join('')

  return {
    prompt: `Spin a row round so that, from behind, it reads <span class="keep">${spec.def}</span><span class="rows">${chips}</span>`,
    hint: 'One spin only. Swipe across the turntable, or hold the button and let go as the meter fills. Space works too.',
    action: 'Hold to push',
    limit: 25,
    warn: 18,
    hold: {
      start() {
        if (phase !== 'aiming') return
        charging = true
        chargeTime = 0
      },
      release() {
        if (!charging) return
        charging = false
        launch(1 + charge * 8)
        charge = 0
      },
      level: () => charge,
    },
    update(playing, dt) {
      if (charging) {
        chargeTime += dt
        const swing = (chargeTime / 1.2) % 2
        charge = swing < 1 ? swing : 2 - swing
      }
      if (phase === 'spinning') {
        const direction = Math.sign(omega)
        omega -= (0.8 * omega + 0.5 * direction) * dt
        if (Math.sign(omega) !== direction || Math.abs(omega) < 0.04) {
          omega = 0
          settled += dt
          if (settled > 0.35 && playing) ctx.finish()
        }
        angle += omega * dt
        spinner.rotation.y = angle
      }
    },
    submit() {
      const spun = phase !== 'aiming'
      phase = 'done'
      charging = false
      charge = 0
      if (!spun) return { accuracy: 0, detail: 'The turntable never got its spin.' }

      const errors = ROW_ANGLES.map((at) => Math.abs(wrapPi(angle + at - Math.PI)))
      const k = errors.indexOf(Math.min(...errors))
      const off = THREE.MathUtils.radToDeg(errors[k])
      if (off > MISS) return { accuracy: 0, detail: 'No row ended up with its back to you.' }
      if (words[k] !== spec.word)
        return {
          accuracy: 0,
          detail: `You showed ${w(words[k])} from behind, which reads ${w(reverse(words[k]))}. That is not it.`,
        }
      const degrees = Math.round(off)
      return {
        accuracy: 1 - off / RANGE,
        detail: `From behind, ${w(spec.word)} reads ${w(reverse(spec.word))}, ${degrees ? `${degrees}° off square` : 'dead square'}.`,
      }
    },
  }
}
