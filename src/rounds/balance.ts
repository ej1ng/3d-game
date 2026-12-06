import * as THREE from 'three'
import { part } from '../shapes'
import { between, clay, gizmoFor, letterTexture, lockGizmo, plain } from '../stage'
import type { RoundFactory } from './types'

const TRAY = 1.7
const THICK = 0.12
const REACH = 1.55
const RANGE = 0.9

export const balance: RoundFactory = (ctx, puzzle) => {
  const pivot = new THREE.Group()
  const board = new THREE.Group()
  pivot.add(board)
  ctx.root.add(pivot)

  board.add(
    new THREE.Mesh(
      part(new THREE.CylinderGeometry(TRAY, TRAY, THICK, 48), (_x, y) => (y > 0.05 ? 0xd9a066 : 0xb0733f)).translate(
        0,
        -THICK / 2,
        0,
      ),
      clay(),
    ),
  )

  // The word stands on the tray as letter blocks, in reading order. Bigger blocks weigh more,
  // and the tray itself weighs a quarter of what they do together.
  const word = [...puzzle.balance.word]
  const gap = Math.min(0.62, 2.7 / word.length)
  const com = new THREE.Vector3()
  let mass = 0
  word.forEach((letter, i) => {
    const size = between(0.55, 1) * (gap - 0.03)
    const x = (i - (word.length - 1) / 2) * gap
    const reach = Math.sqrt(Math.max((TRAY - 0.15 - size * 0.71) ** 2 - x * x, 0))
    const z = between(-1, 1) * Math.min(reach, 0.95)
    const block = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), plain(0xffffff, { map: letterTexture(letter) }))
    block.position.set(x, size / 2, z)
    board.add(block)
    com.addScaledVector(block.position, size ** 3)
    mass += size ** 3
  })
  mass *= 1.25
  com.divideScalar(mass).setY(0)

  const marker = new THREE.Group()
  const peg = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 24), plain(0xd9534a))
  peg.position.y = -THICK - 0.3
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.1, 0.17, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }),
  )
  ring.renderOrder = 5
  ring.position.y = 0.01
  marker.add(peg, ring)
  ctx.root.add(marker)
  do marker.position.set(between(-1.1, 1.1), 0, between(-1.1, 1.1))
  while (marker.position.distanceTo(com) < 0.5)

  const gizmo = gizmoFor(marker, ctx)
  gizmo.showY = false

  const answer = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }),
  )
  answer.renderOrder = 6
  answer.position.copy(com)
  answer.visible = false
  board.add(answer)

  const axis = new THREE.Vector3()
  let tilt = 0
  let lean = 0

  return {
    prompt: `Balance <b>${puzzle.balance.word}</b>: slide the peg under the tray's <span class="keep">centre of mass</span>`,
    hint: 'Drag the arrows to move the peg. Bigger blocks weigh more. Keys: arrows move.',
    action: 'Balance',
    limit: 20,
    warn: 14,
    key(e) {
      const step = e.shiftKey ? 0.01 : 0.05
      if (e.key === 'ArrowLeft') marker.position.x -= step
      else if (e.key === 'ArrowRight') marker.position.x += step
      else if (e.key === 'ArrowUp') marker.position.z -= step
      else if (e.key === 'ArrowDown') marker.position.z += step
      else return false
      return true
    },
    update(playing) {
      if (playing) {
        marker.position.y = 0
        if (marker.position.length() > REACH) marker.position.setLength(REACH)
      } else {
        lean += (tilt - lean) * 0.08
        pivot.quaternion.setFromAxisAngle(axis, lean)
      }
    },
    submit() {
      lockGizmo(gizmo)
      const off = com.clone().sub(marker.position)
      const distance = off.length()
      axis.set(off.z, 0, -off.x).normalize()
      tilt = distance < 0.06 ? 0 : Math.min(0.42, distance * 0.45)
      pivot.position.copy(marker.position)
      board.position.copy(marker.position).negate()
      answer.visible = true
      return {
        accuracy: 1 - distance / RANGE,
        detail: `Your peg was <b>${Math.round((distance / (2 * TRAY)) * 100)}%</b> of the tray's width off. The white dot is the centre.`,
      }
    },
  }
}
