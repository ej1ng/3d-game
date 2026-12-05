import * as THREE from 'three'
import type { Ctx, Tool } from './rounds/types'
import { gizmoFor, lockGizmo } from './stage'

export function makeCutter(ctx: Ctx, opacity = 0.14) {
  const cutter = new THREE.Group()
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 3.6),
    new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }),
  )
  const rim = new THREE.LineSegments(
    new THREE.EdgesGeometry(sheet.geometry),
    new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7 }),
  )
  cutter.add(sheet, rim)
  ctx.root.add(cutter)

  const gizmo = gizmoFor(cutter, ctx)
  gizmo.setSpace('local')
  const setTool = (tool: 'translate' | 'rotate') => {
    gizmo.setMode(tool)
    gizmo.showX = gizmo.showY = tool === 'rotate'
    gizmo.showZ = tool === 'translate'
  }
  setTool('translate')

  const plane = new THREE.Plane()
  const normal = new THREE.Vector3()
  const tools: Tool[] = [
    { label: 'Move', select: () => setTool('translate') },
    { label: 'Tilt', select: () => setTool('rotate') },
  ]

  return {
    cutter,
    plane,
    normal,
    tools,
    lock: () => lockGizmo(gizmo),
    sync() {
      normal.set(0, 0, 1).applyQuaternion(cutter.quaternion)
      plane.setFromNormalAndCoplanarPoint(normal, cutter.position)
    },
    key(e: KeyboardEvent) {
      const step = e.shiftKey ? 0.01 : 0.05
      if (e.key === 'ArrowLeft') cutter.rotateY(-step)
      else if (e.key === 'ArrowRight') cutter.rotateY(step)
      else if (e.key === 'ArrowUp') cutter.rotateX(-step)
      else if (e.key === 'ArrowDown') cutter.rotateX(step)
      else if (e.key === 'w') cutter.translateZ(step)
      else if (e.key === 's') cutter.translateZ(-step)
      else return false
      return true
    },
  }
}
