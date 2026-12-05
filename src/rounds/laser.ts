import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lathe, part, shapeNamed, woodBox } from '../shapes'
import { between, camera, clay, gizmoFor, lockGizmo, rod, rug, stretch, viewDistance } from '../stage'
import { rand } from '../random'
import { makeLevel, trace, type Vec2 } from '../trace'
import type { RoundFactory } from './types'

const H = 0.45
const RANGE = 8
const to3 = ([x, y]: Vec2) => new THREE.Vector3(x, H, y)

export const laser: RoundFactory = (ctx) => {
  const level = makeLevel(rand)
  ctx.root.add(rug(0))
  const board = new THREE.Group()
  board.scale.setScalar(2.75 / level.radius)
  ctx.root.add(board)
  const limit = 15 + level.mirrors.length * 2

  const framed = mergeGeometries([
    woodBox(1.1, 0.9, 0.08, 0.03, 0x8a5631, 0x6b4034),
    part(new RoundedBoxGeometry(0.96, 0.76, 0.1, 2, 0.02), 0xc9ece6),
  ])!
  for (const mirror of level.mirrors) {
    const mesh = new THREE.Mesh(framed, clay({ roughness: 0.4 }))
    mesh.position.copy(to3(mirror.at))
    mesh.rotation.y = -Math.atan2(mirror.dir[1], mirror.dir[0])
    board.add(mesh)
  }

  const plant = shapeNamed('plant').make().geometry
  const pot = new THREE.Mesh(plant, clay())
  pot.scale.setScalar(0.45)
  pot.position.set(level.target[0], -plant.boundingBox!.min.y * 0.45, level.target[1])
  board.add(pot)

  const torch = new THREE.Mesh(
    mergeGeometries([
      part(
        lathe([
          [0, -0.45],
          [0.16, -0.45],
          [0.16, 0.15],
          [0.28, 0.32],
          [0.28, 0.42],
          [0, 0.42],
        ]),
        (_x, y) => (y > 0.4 ? 0xfff3c4 : y > 0.15 ? 0xe2b25a : 0x4f9c94),
      ).rotateZ(-Math.PI / 2),
      part(new THREE.CylinderGeometry(0.1, 0.14, H - 0.14, 16), 0x8a5631).translate(0, -(H + 0.14) / 2, 0),
    ])!,
    clay(),
  )
  torch.position.copy(to3(level.emitter))
  torch.rotation.y = -(level.angle + between(0.45, 0.95) * (rand() < 0.5 ? -1 : 1))
  board.add(torch)

  const gizmo = gizmoFor(torch, ctx)
  gizmo.setMode('rotate')
  gizmo.showX = gizmo.showZ = false

  camera.position.set(0, 5, 3.4).setLength(viewDistance() * 1.6)

  const heading = new THREE.Vector3()
  const aim = () => {
    heading.set(1, 0, 0).applyQuaternion(torch.quaternion)
    return Math.atan2(heading.z, heading.x)
  }
  const beam = rod(0.03, 0xffe08a)
  board.add(beam)
  const draw = (points: Vec2[], radius: number, color: number) => {
    for (let i = 1; i < points.length; i++) {
      const piece = rod(radius, color)
      stretch(piece, to3(points[i - 1]), to3(points[i]))
      board.add(piece)
    }
  }

  return {
    prompt: `Bounce the torch beam off <span class="keep">all ${level.mirrors.length} mirrors</span> onto the plant`,
    hint: 'Drag the ring to turn the torch. Keys: left and right arrows turn it.',
    action: 'Shine',
    limit,
    warn: limit - 6,
    key(e) {
      const step = e.shiftKey ? 0.005 : 0.03
      if (e.key === 'ArrowLeft') torch.rotation.y += step
      else if (e.key === 'ArrowRight') torch.rotation.y -= step
      else return false
      return true
    },
    update(playing) {
      if (!playing) return
      const [a, b] = trace(level.emitter, aim(), level.mirrors, 3.5, 0)
      stretch(beam, to3(a), to3(b))
    },
    submit() {
      lockGizmo(gizmo)
      beam.visible = false
      const angle = aim()
      const shot = trace(level.emitter, angle, level.mirrors, 8, level.mirrors.length)
      draw(shot, 0.035, 0xffe08a)
      draw([level.emitter, ...level.mirrors.map((m) => m.at), level.target], 0.015, 0x111111)
      const off = Math.abs(
        THREE.MathUtils.radToDeg(Math.atan2(Math.sin(angle - level.angle), Math.cos(angle - level.angle))),
      )
      return {
        accuracy: 1 - off / RANGE,
        detail: `Your aim was <b>${off.toFixed(1)}°</b> off${shot.length < level.mirrors.length + 2 ? ' and the beam missed a mirror' : ''}. The black line is the perfect shot.`,
      }
    },
  }
}
