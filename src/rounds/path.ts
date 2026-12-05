import * as THREE from 'three'
import { pathLength, unfoldedPath } from '../geodesic'
import { blob, woodBox } from '../shapes'
import { between, camera, clay, gizmoFor, lockGizmo, plain, rod, rug, stretch, viewDistance } from '../stage'
import type { RoundFactory } from './types'

const BOX = { w: 3, h: 1.1, d: 1.5 }
const EDGE = 1.4
const RANGE = 0.12
const LIFT = 0.03

export const path: RoundFactory = (ctx) => {
  const flip = Math.random() < 0.5 ? -1 : 1
  const start = { x: between(-1.1, -0.2) * flip, y: between(0.45, 0.85) * BOX.h }
  const end = { x: between(0.2, 1.1) * flip, y: between(0.45, 0.85) * BOX.h }
  const best = unfoldedPath(BOX, start, end)
  const from = new THREE.Vector3(start.x, start.y, BOX.d / 2)
  const to = new THREE.Vector3(end.x, end.y, -BOX.d / 2)

  const bug = new THREE.Group()
  const shell = new THREE.Mesh(blob(0.14), plain(0xd9534a))
  shell.scale.z = 0.6
  const head = new THREE.Mesh(blob(0.075), plain(0x4a2a22))
  head.position.set(0, 0.14, 0.02)
  bug.add(shell, head)
  bug.position.copy(from)

  const leaf = new THREE.Mesh(blob(0.17), plain(0x7fb069))
  leaf.scale.set(0.75, 1.15, 0.3)
  leaf.position.copy(to)

  ctx.root.add(rug(0), new THREE.Mesh(woodBox(BOX.w, BOX.h, BOX.d, 0.05).translate(0, BOX.h / 2, 0), clay()), bug, leaf)

  const peg = (z: number, ideal: number) => {
    const mesh = new THREE.Mesh(blob(0.09), plain(0xfff3c4))
    do mesh.position.set(between(-1.2, 1.2), BOX.h, z)
    while (Math.abs(mesh.position.x - ideal) < 0.5)
    ctx.root.add(mesh)
    const gizmo = gizmoFor(mesh, ctx)
    gizmo.showY = gizmo.showZ = false
    gizmo.setSize(1.1)
    return { mesh, gizmo, z }
  }
  const front = peg(BOX.d / 2, best.front)
  const back = peg(-BOX.d / 2, best.back)

  camera.position.setLength(viewDistance() * 1.3)

  const trail = [0, 1, 2].map(() => rod(0.03, 0xffb347))
  ctx.root.add(...trail)
  const lay = (pieces: THREE.Mesh[], points: THREE.Vector3[]) =>
    pieces.forEach((piece, i) => stretch(piece, points[i], points[i + 1]))

  return {
    prompt: 'Lead the ladybug to the leaf by the <span class="keep">shortest trail</span> over the crate',
    hint: 'The leaf is on the far side. Drag each dot along its edge. Keys: arrows move the near dot, A and D the far one.',
    action: 'Walk it',
    limit: 25,
    warn: 17,
    key(e) {
      const step = e.shiftKey ? 0.01 : 0.05
      if (e.key === 'ArrowLeft') front.mesh.position.x -= step
      else if (e.key === 'ArrowRight') front.mesh.position.x += step
      else if (e.key === 'a') back.mesh.position.x -= step
      else if (e.key === 'd') back.mesh.position.x += step
      else return false
      return true
    },
    update() {
      for (const { mesh, z } of [front, back])
        mesh.position.set(THREE.MathUtils.clamp(mesh.position.x, -EDGE, EDGE), BOX.h, z)
      lay(trail, [from, front.mesh.position, back.mesh.position, to])
    },
    submit() {
      lockGizmo(front.gizmo)
      lockGizmo(back.gizmo)
      const extra = pathLength(BOX, start, end, front.mesh.position.x, back.mesh.position.x) / best.length - 1
      const shortest = [0, 1, 2].map(() => rod(0.02, 0x111111))
      ctx.root.add(...shortest)
      lay(shortest, [
        new THREE.Vector3(start.x, start.y, BOX.d / 2 + LIFT),
        new THREE.Vector3(best.front, BOX.h + LIFT, BOX.d / 2 + LIFT),
        new THREE.Vector3(best.back, BOX.h + LIFT, -BOX.d / 2 - LIFT),
        new THREE.Vector3(end.x, end.y, -BOX.d / 2 - LIFT),
      ])
      return {
        accuracy: 1 - extra / RANGE,
        detail: `Your trail was <b>${(extra * 100).toFixed(1)}%</b> longer than the shortest one, shown in black.`,
      }
    },
  }
}
