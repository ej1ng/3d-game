import * as THREE from 'three'
import { makeCutter } from '../plane'
import { shapeNamed } from '../shapes'
import { between, camera, clay, pick } from '../stage'
import { inside, symbols } from '../symbols'
import type { RoundFactory } from './types'

const HOSTS = [
  { name: 'apple', flesh: 0xf7e7b4, radius: 0.42 },
  { name: 'pumpkin', flesh: 0xf5b860, radius: 0.4 },
  { name: 'loaf', flesh: 0xf3dcae, radius: 0.33 },
  { name: 'barrel', flesh: 0xd9a066, radius: 0.48 },
  { name: 'honey pot', flesh: 0xf7c95a, radius: 0.42 },
]
const THICKNESS = 0.04
const SLICE = 0.03
const FORWARD = new THREE.Vector3(0, 0, 1)

export const section: RoundFactory = (ctx) => {
  const host = pick(HOSTS)
  const symbol = pick(symbols)
  const cutter = makeCutter(ctx, 0.06)
  const { geometry } = shapeNamed(host.name).make()

  const secret = new THREE.Vector3().randomDirection()
  const centre = secret.clone().multiplyScalar(between(-0.1, 0.1))
  const pose = new THREE.Quaternion().setFromUnitVectors(FORWARD, secret)

  const near = new THREE.Plane()
  const far = new THREE.Plane()
  const outline = new THREE.Shape(symbol.points.map((p) => p.clone().multiplyScalar(host.radius)))
  const slab = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline, { depth: THICKNESS, bevelEnabled: false }).translate(0, 0, -THICKNESS / 2),
    new THREE.MeshBasicMaterial({ color: 0x8a2f3a, side: THREE.DoubleSide, clippingPlanes: [near, far] }),
  )
  slab.position.copy(centre)
  slab.quaternion.copy(pose)

  ctx.root.add(
    new THREE.Mesh(geometry, clay({ clippingPlanes: [cutter.plane] })),
    new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: host.flesh, side: THREE.BackSide, clippingPlanes: [cutter.plane] }),
    ),
    slab,
  )

  const samples: THREE.Vector3[] = []
  for (let x = -1; x <= 1; x += 0.08)
    for (let y = -1; y <= 1; y += 0.08)
      if (inside(symbol.points, x, y))
        samples.push(new THREE.Vector3(x * host.radius, y * host.radius, 0).applyQuaternion(pose).add(centre))

  do cutter.cutter.quaternion.random()
  while (Math.abs(FORWARD.clone().applyQuaternion(cutter.cutter.quaternion).dot(secret)) > 0.6)

  const sync = () => {
    cutter.sync()
    near.copy(cutter.plane)
    near.constant += SLICE
    far.copy(cutter.plane).negate()
    far.constant += SLICE
  }

  return {
    prompt: `Slice the ${host.name} to reveal the whole hidden <span class="keep">${symbol.name}</span>`,
    hint: 'A sliver shows where your cut crosses it. Drag the arrow or rings. Keys: arrows tilt, W and S move.',
    action: 'Slice',
    limit: 30,
    warn: 20,
    tools: cutter.tools,
    key: cutter.key,
    update: sync,
    submit() {
      sync()
      cutter.lock()
      const shown =
        samples.filter((p) => Math.abs(cutter.plane.distanceToPoint(p)) < SLICE + THICKNESS / 2).length / samples.length
      const facing = camera.position.dot(secret) > 0 ? secret.clone().negate() : secret
      cutter.cutter.position.copy(centre)
      cutter.cutter.quaternion.setFromUnitVectors(FORWARD, facing)
      return {
        accuracy: shown,
        detail: `You revealed <b>${Math.round(shown * 100)}%</b> of the ${symbol.name}.`,
      }
    },
  }
}
