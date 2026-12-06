import * as THREE from 'three'
import { makeCutter } from '../plane'
import { shapeNamed } from '../shapes'
import { sliceFractions } from '../slice'
import { cutTarget } from '../puzzle'
import { rand } from '../random'
import { clay, label, plain } from '../stage'
import type { RoundFactory } from './types'

const TOLERANCE = 25

export const cut: RoundFactory = (ctx, puzzle) => {
  const spec = puzzle.cut
  const shape = shapeNamed(spec.shape)
  const { geometry, triangles } = shape.make()
  const cutter = makeCutter(ctx)
  const rest = new THREE.Plane()
  const tag = label(spec.label)
  tag.position.y = geometry.boundingBox!.min.y - 0.4
  ctx.root.add(
    new THREE.Mesh(geometry, clay({ clippingPlanes: [cutter.plane] })),
    new THREE.Mesh(geometry, plain(0xf6ecdc, { clippingPlanes: [rest] })),
    tag,
  )
  cutter.cutter.rotation.set(rand() * Math.PI, rand() * Math.PI, 0)

  const mode = rand() < 0.6 ? 'volume' : 'area'
  const target = cutTarget(spec)

  return {
    prompt: `Cut the ${spec.label} so the <span class="keep">painted</span> piece is ${target}% of its ${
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
