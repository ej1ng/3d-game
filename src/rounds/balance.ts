import * as THREE from 'three'
import { part, shapes } from '../shapes'
import { massOf } from '../slice'
import { UP, between, clay, gizmoFor, lockGizmo, pick, plain } from '../stage'
import type { RoundFactory } from './types'

const TRAY = 1.7
const THICK = 0.12
const REACH = 1.55
const RANGE = 0.9
const FLAT = new Set(['book stack', 'cushions', 'barrel', 'camera', 'honey pot', 'loaf', 'pumpkin'])

export const balance: RoundFactory = (ctx) => {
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

  let mass = Math.PI * TRAY * TRAY * THICK
  const com = new THREE.Vector3()
  const placed: { x: number; z: number; r: number; top: number; flat: boolean }[] = []
  const count = 8 + Math.floor(Math.random() * 9)
  for (let i = 0; i < count; i++) {
    const shape = pick(shapes)
    const { geometry, triangles } = shape.make()
    const box = geometry.boundingBox!
    const reachOf = Math.hypot(box.max.x, box.max.z) * 0.8
    const base = i >= 5 && Math.random() < 0.45 ? pick(placed.filter((p) => p.flat && p.top < 1.2)) : undefined
    let scale: number
    let x: number
    let z: number
    let y = 0
    if (base) {
      scale = Math.min(between(0.2, 0.32), (base.r * 0.9) / reachOf)
      const angle = between(0, Math.PI * 2)
      const shift = between(0, base.r * 0.35)
      x = base.x + Math.cos(angle) * shift
      z = base.z + Math.sin(angle) * shift
      y = base.top
      base.flat = false
    } else {
      scale = between(0.24, 0.42)
      x = 0
      z = 0
      const r = reachOf * scale
      for (let tries = 0; tries < 200; tries++) {
        const angle = between(0, Math.PI * 2)
        const reach = between(0.15, TRAY - 0.1 - r)
        x = Math.cos(angle) * reach
        z = Math.sin(angle) * reach
        if (placed.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r)) break
      }
    }
    placed.push({ x, z, r: reachOf * scale, top: y + (box.max.y - box.min.y) * scale, flat: FLAT.has(shape.name) })

    const mesh = new THREE.Mesh(geometry, clay())
    mesh.scale.setScalar(scale)
    mesh.position.set(x, y - box.min.y * scale, z)
    mesh.rotation.y = between(0, Math.PI * 2)
    board.add(mesh)

    const { volume, centre } = massOf(triangles)
    const weight = volume * scale ** 3
    com.addScaledVector(
      new THREE.Vector3(...centre).multiplyScalar(scale).applyAxisAngle(UP, mesh.rotation.y).add(mesh.position),
      weight,
    )
    mass += weight
  }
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
    prompt: 'Balance the tray: slide the peg under its <span class="keep">centre of mass</span>',
    hint: 'Drag the arrows to move the peg. Bigger things weigh more. Keys: arrows move.',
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
