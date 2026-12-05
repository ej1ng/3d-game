import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mirrored, randomChiral, type Cell } from '../polycube'
import { woodBox } from '../shapes'
import { UP, camera, canvas, clay, orbit, viewDistance } from '../stage'
import type { RoundFactory } from './types'

function stack(cells: Cell[]) {
  const mid = [0, 1, 2].map((k) => cells.reduce((sum, c) => sum + c[k], 0) / cells.length)
  const crate = woodBox(0.96, 0.96, 0.96, 0.08)
  return mergeGeometries(cells.map((c) => crate.clone().translate(c[0] - mid[0], c[1] - mid[1], c[2] - mid[2])))!
}

export const mirror: RoundFactory = (ctx) => {
  const cells = randomChiral()
  const odd = Math.floor(Math.random() * 4)
  const wide = camera.aspect > 1.2
  const material = clay()
  const spin = new THREE.Quaternion()
  let turned = 0
  let chosen = -1

  const place = (geometry: THREE.BufferGeometry, scale: number, x: number, y: number) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.scale.setScalar(scale)
    mesh.position.set(x, y, 0)
    mesh.userData.base = new THREE.Quaternion().random()
    ctx.root.add(mesh)
    return mesh
  }

  const reference = place(stack(cells), wide ? 0.32 : 0.34, 0, wide ? 0.6 : 1.9)
  const candidates = [0, 1, 2, 3].map((i) =>
    place(
      stack(i === odd ? mirrored(cells) : cells),
      0.27,
      wide ? (i - 1.5) * 1.5 : (i % 2 ? 1 : -1) * 0.95,
      wide ? -0.9 : i < 2 ? 0.1 : -1.5,
    ),
  )

  orbit.enabled = false
  camera.position.set(0, 0, viewDistance())

  const choose = (index: number) => {
    chosen = index
    ctx.finish()
  }
  const ray = new THREE.Raycaster()
  const onClick = (e: MouseEvent) => {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2),
      camera,
    )
    const hit = ray.intersectObjects(candidates)[0]
    if (hit) choose(candidates.findIndex((mesh) => mesh === hit.object))
  }
  canvas.addEventListener('click', onClick)
  ctx.onCleanup(() => canvas.removeEventListener('click', onClick))

  return {
    prompt: 'Three small crate stacks match the big one. Pick the <span class="keep">mirror image</span>',
    hint: 'Tap a stack, or press 1 to 4. They are numbered left to right, top row first.',
    action: null,
    limit: 20,
    warn: 13,
    pickTools: true,
    tools: [0, 1, 2, 3].map((i) => ({ label: String(i + 1), select: () => choose(i) })),
    key(e) {
      const index = ['1', '2', '3', '4'].indexOf(e.key)
      if (index < 0) return false
      choose(index)
      return true
    },
    update(playing, dt) {
      if (playing) turned += dt * 0.7
      spin.setFromAxisAngle(UP, turned)
      for (const mesh of [reference, ...candidates]) mesh.quaternion.copy(spin).multiply(mesh.userData.base)
    },
    submit() {
      candidates[odd].scale.setScalar(0.36)
      return {
        accuracy: chosen === odd ? 1 : 0,
        detail:
          chosen === odd
            ? 'Yes, that stack was the mirror image.'
            : `Stack ${odd + 1}, the bigger one now, was the mirror image.`,
      }
    },
  }
}
