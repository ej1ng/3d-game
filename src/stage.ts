import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { Ctx } from './rounds/types'
import { lathe, part } from './shapes'
import { surface } from './surface'
import { woodTexture } from './textures'

export const canvas = document.getElementById('scene') as HTMLCanvasElement
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.localClippingEnabled = true
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.85
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

export const scene = new THREE.Scene()

/** Direction towards the sun, shared by the sky painting and the shadow-casting light. */
export const SUN = new THREE.Vector3(5, 7.2, 3.2).normalize()
/** Height of the greenhouse floor. Play objects hover around the origin, the laser table reaches down to it. */
export const FLOOR = -2.6

export const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 140)
export const orbit = new OrbitControls(camera, canvas)
orbit.enablePan = false
orbit.enableDamping = true
orbit.minDistance = 3
orbit.maxDistance = 11

const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
const composer = new EffectComposer(renderer, target)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.6, 1.1)
composer.addPass(bloom)
composer.addPass(new OutputPass())

export function render() {
  camera.position.y = Math.max(camera.position.y, FLOOR + 0.5)
  composer.render()
}

export const UP = new THREE.Vector3(0, 1, 0)
export const between = (a: number, b: number) => a + (b - a) * Math.random()
export const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]
export const viewDistance = () => 5.6 / Math.min(camera.aspect, 1)

export const clay = (options: THREE.MeshPhysicalMaterialParameters = {}) => surface({ clipShadows: true, ...options })
export const plain = (color: number, options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, clipShadows: true, ...options })

export function resetView() {
  orbit.enabled = true
  orbit.enableZoom = true
  orbit.target.set(0, 0, 0)
  camera.position.set(3, 2.2, 4).setLength(viewDistance())
}

export function gizmoFor(object: THREE.Object3D, ctx: Ctx) {
  const gizmo = new TransformControls(camera, canvas)
  gizmo.attach(object)
  gizmo.setSize(1.7)
  gizmo.setColors(0x111111, 0x111111, 0x111111, 0xff7a59)
  gizmo.addEventListener('dragging-changed', (e) => {
    orbit.enabled = !e.value
  })
  ctx.root.add(gizmo.getHelper())
  ctx.onCleanup(() => gizmo.dispose())
  return gizmo
}

export function lockGizmo(gizmo: TransformControls) {
  gizmo.enabled = false
  gizmo.getHelper().visible = false
}

/** A round wooden pedestal table whose top sits at height y. */
export function rug(y: number, radius = 3.4) {
  const table = new THREE.Group()
  const wood = woodTexture(['#c99560', '#d4a46f', '#bd8752', '#c69156'], 6, 9)
  wood.map.repeat.set(radius / 3, radius / 3)
  wood.bump.repeat.copy(wood.map.repeat)
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.16, 128), [
    plain(0x8a5a33, { roughness: 0.5 }),
    plain(0xffffff, { map: wood.map, bumpMap: wood.bump, bumpScale: 3, roughness: 0.42 }),
    plain(0x6f4727),
  ])
  top.position.y = y - 0.08
  const lip = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.08, 16, 128).rotateX(Math.PI / 2), plain(0x8a5a33, { roughness: 0.45 }))
  lip.position.y = y - 0.08
  const base = y - 0.16
  const height = base - FLOOR
  const column = new THREE.Mesh(
    part(
      lathe([
        [0, -height],
        [1.9, -height],
        [1.95, -height + 0.1],
        [1.5, -height + 0.28],
        [0.7, -height + 0.6],
        [0.46, -height + 1.0],
        [0.4, -height * 0.5],
        [0.5, -0.8],
        [1.0, -0.22],
        [1.4, -0.04],
        [1.4, 0],
        [0, 0],
      ]),
      (_x, py) => (py < -height + 0.3 ? 0x6f4727 : 0xa8764a),
      { rough: 0.5, grain: -0.35, coat: 0.5 },
    ),
    clay(),
  )
  column.position.y = base
  table.add(top, lip, column)
  return table
}

export function rod(radius: number, color: number, glow = 1) {
  return new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 1, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(glow) }),
  )
}

export function stretch(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a)
  const length = Math.max(d.length(), 1e-4)
  mesh.position.copy(a).addScaledVector(d, 0.5)
  mesh.scale.set(1, length, 1)
  mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(length))
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  composer.setPixelRatio(renderer.getPixelRatio())
  composer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.position.setLength(viewDistance())
  camera.updateProjectionMatrix()
}

addEventListener('resize', resize)
camera.position.set(3, 2.2, 4)
resize()
