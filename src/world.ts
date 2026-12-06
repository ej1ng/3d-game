import * as THREE from 'three'
import { SUN, renderer, scene } from './stage'
import { skyTexture } from './textures'

export function buildWorld() {
  scene.background = new THREE.Color().setRGB(0.201, 0.725, 3.5, THREE.LinearSRGBColorSpace)

  const sky = skyTexture(SUN)
  const envScene = new THREE.Scene()
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide })))
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(14, 11, 7.5, THREE.LinearSRGBColorSpace) }))
  sunDisc.position.copy(SUN).multiplyScalar(45)
  envScene.add(sunDisc)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(envScene, 0.02).texture
  scene.environmentIntensity = 0.75
  pmrem.dispose()

  const sun = new THREE.DirectionalLight(0xfff0d4, 2.6)
  sun.position.copy(SUN).multiplyScalar(30)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  const cam = sun.shadow.camera
  cam.left = cam.bottom = -7
  cam.right = cam.top = 7
  cam.near = 5
  cam.far = 60
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.04
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe6ff, 0xb08a52, 0.45))
}
