import * as THREE from 'three'
import { makeCutter } from '../plane'
import { shapes } from '../shapes'
import { sliceFractions } from '../slice'
import { clay, pick, plain } from '../stage'
import type { RoundFactory } from './types'

const TARGETS = [10, 15, 20, 25, 30, 35, 40, 45, 55, 60, 65, 70, 75, 80, 85, 90]
const TOLERANCE = 25

export const cut: RoundFactory = (ctx) => {
  const shape = pick(shapes)
  const { geometry, triangles } = shape.make()
  const cutter = makeCutter(ctx)
  const rest = new THREE.Plane()
  ctx.root.add(
    new THREE.Mesh(geometry, clay({ clippingPlanes: [cutter.plane] })),
    new THREE.Mesh(geometry, plain(0xf6ecdc, { clippingPlanes: [rest] })),
  )
  cutter.cutter.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0)

  const mode = Math.random() < 0.6 ? 'volume' : 'area'
  const target = pick(TARGETS)

  return {
    prompt: `Cut the ${shape.name} so the <span class="keep">painted</span> piece is ${target}% of its ${
      mode === 'volume' ? 'volume' : 'surface area'
    }`,
    hint: 'Drag the arrow or rings on the plane. Keys: arrows tilt, W and S move, Enter cuts.',
    action: 'Cut',
    limit: 15,
    warn: 10,
    tools: cutter.tools,
    key: cutter.key,
    update() {
      cutter.sync()
      rest.copy(cutter.plane).negate()
    },
    submit() {
      cutter.sync()
      cutter.lock()
      const got =
        sliceFractions(triangles, cutter.normal.toArray() as [number, number, number], cutter.plane.constant)[mode] * 100
      return {
        accuracy: 1 - Math.abs(got - target) / TOLERANCE,
        detail: `You cut <b>${got.toFixed(1)}%</b>, target ${target}%.`,
      }
    },
  }
}
