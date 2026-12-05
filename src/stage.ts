import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import type { Ctx } from './rounds/types'

export const canvas = document.getElementById('scene') as HTMLCanvasElement
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
renderer.localClippingEnabled = true
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))

export const scene = new THREE.Scene()
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8a5a48, 1.6))
const sun = new THREE.DirectionalLight(0xfff0dc, 1.7)
sun.position.set(3, 5, 2)
scene.add(sun)

export const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60)
export const orbit = new OrbitControls(camera, canvas)
orbit.enablePan = false
orbit.enableDamping = true
orbit.minDistance = 3
orbit.maxDistance = 16

export const UP = new THREE.Vector3(0, 1, 0)
export { between, pick } from './random'
export const viewDistance = () => 5.6 / Math.min(camera.aspect, 1)

export const clay = (options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...options })

export const plain = (color: number, options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options })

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
  gizmo.setColors(0x111111, 0x111111, 0x111111, 0x9b4de0)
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

function paint(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height
  draw(sheet.getContext('2d')!)
  const texture = new THREE.CanvasTexture(sheet)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

const LETTER_FONT = 'bold 170px Georgia, "Times New Roman", serif'

/** A cream tile face with one letter on it. */
export function letterTexture(letter: string) {
  return paint(256, 256, (g) => {
    g.fillStyle = '#f6e7cf'
    g.fillRect(0, 0, 256, 256)
    g.strokeStyle = 'rgba(120, 80, 40, 0.35)'
    g.lineWidth = 10
    g.strokeRect(5, 5, 246, 246)
    g.fillStyle = '#111'
    g.font = LETTER_FONT
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(letter, 128, 138)
  })
}

/** A name tag that always faces the camera and shows through whatever is in front of it. */
export function label(text: string, height = 0.42) {
  const width = 150 * text.length + 110
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: paint(width, 256, (g) => {
        g.fillStyle = '#fff'
        g.strokeStyle = '#111'
        g.lineWidth = 12
        g.beginPath()
        g.roundRect(8, 8, width - 16, 240, 70)
        g.fill()
        g.stroke()
        g.fillStyle = '#111'
        g.font = LETTER_FONT
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        ;[...text].forEach((letter, i) => g.fillText(letter, 130 + i * 150, 138))
      }),
      depthTest: false,
      transparent: true,
    }),
  )
  sprite.scale.set((height * width) / 256, height, 1)
  sprite.renderOrder = 10
  return sprite
}

export function rug(y: number, radius = 3.4) {
  return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.1, 64).translate(0, y - 0.05, 0), plain(0x8fb0a8))
}

export function rod(radius: number, color: number) {
  return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 10), new THREE.MeshBasicMaterial({ color }))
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
  camera.aspect = innerWidth / innerHeight
  camera.position.setLength(viewDistance())
  camera.updateProjectionMatrix()
}

addEventListener('resize', resize)
camera.position.set(3, 2.2, 4)
resize()
