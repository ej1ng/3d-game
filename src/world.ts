import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { seeded } from './noise'
import { dirOf, lathe, mixc, orient, part } from './shapes'
import { FLOOR, SUN, clay, renderer, scene } from './stage'
import { leafTexture, rugTexture, skyTexture, weaveTexture, woodTexture, type LeafKind } from './textures'

type G = THREE.BufferGeometry
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2

/** The floor is a disc that fades into haze, so no walls are needed. */
const FLOOR_RADIUS = 70

const POT_COLORS = [0xc8683b, 0xe6b98a, 0x3f8f86, 0xe3a93b, 0x4a5860, 0xf0a090, 0x8fb08a, 0xf6ead0]
const TINTS = [0xffffff, 0xe6ffc4, 0xc4ecd0, 0xffe0b0, 0xd4f5a0]

// ---------- Foliage: one instanced mesh per leaf shape ----------

const LEAF_SHAPE: Record<LeafKind, { cols: number; rows: number; curl: number; fold: number }> = {
  ficus: { cols: 4, rows: 6, curl: 0.25, fold: 0.1 },
  monstera: { cols: 5, rows: 6, curl: 0.3, fold: 0.12 },
  palm: { cols: 4, rows: 12, curl: 0.55, fold: 0.15 },
  fern: { cols: 4, rows: 10, curl: 0.5, fold: 0.1 },
  heart: { cols: 4, rows: 5, curl: 0.35, fold: 0.1 },
  banana: { cols: 4, rows: 10, curl: 0.4, fold: 0.2 },
  calathea: { cols: 4, rows: 6, curl: 0.2, fold: 0.1 },
}

const sway = { value: 0 }

class Foliage {
  private items = new Map<LeafKind, { matrices: THREE.Matrix4[]; colors: THREE.Color[] }>()

  add(kind: LeafKind, base: THREE.Vector3, dir: THREE.Vector3, length: number, width: number, roll: number, tint: THREE.ColorRepresentation) {
    const y = dir.clone().normalize()
    const x = new THREE.Vector3(-y.z, 0, y.x)
    if (x.lengthSq() < 1e-8) x.set(1, 0, 0)
    x.normalize()
    const z = new THREE.Vector3().crossVectors(x, y)
    const c = Math.cos(roll)
    const s = Math.sin(roll)
    const x2 = x.clone().multiplyScalar(c).addScaledVector(z, s)
    z.multiplyScalar(c).addScaledVector(x, -s)
    const matrix = new THREE.Matrix4().makeBasis(x2.multiplyScalar(width), y.multiplyScalar(length), z.multiplyScalar(length)).setPosition(base)
    const entry = this.items.get(kind) ?? { matrices: [], colors: [] }
    entry.matrices.push(matrix)
    entry.colors.push(new THREE.Color(tint))
    this.items.set(kind, entry)
  }

  build(parent: THREE.Group) {
    for (const [kind, { matrices, colors }] of this.items) {
      const shape = LEAF_SHAPE[kind]
      const geometry = new THREE.PlaneGeometry(1, 1, shape.cols, shape.rows).translate(0, 0.5, 0)
      const pos = geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const t = pos.getY(i)
        pos.setZ(i, -shape.curl * t * t + shape.fold * Math.abs(pos.getX(i)) * (1 - t * 0.5))
      }
      geometry.computeVertexNormals()
      const map = leafTexture(kind)
      const material = new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.48,
        envMapIntensity: 0.9,
        emissive: 0x335514,
        emissiveMap: map,
        emissiveIntensity: 0.35,
      })
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = sway
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
#ifdef USE_INSTANCING
vec3 ip = vec3(instanceMatrix[3]);
float wave = sin(uTime * 0.9 + ip.x * 0.7 + ip.z * 0.55 + ip.y * 0.3) * 0.07 * position.y * position.y;
transformed.x += wave;
transformed.z += wave * 0.6;
#endif`,
          )
      }
      material.customProgramCacheKey = () => 'leaf-sway-v1'
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, colors[i])
      })
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      parent.add(mesh)
    }
  }
}

function pot(radius: number, height: number, color: number, y = FLOOR) {
  return part(
    lathe(
      [
        [0, 0],
        [radius * 0.62, 0],
        [radius * 0.7, height * 0.05],
        [radius * 0.92, height * 0.82],
        [radius * 1.0, height * 0.94],
        [radius * 1.02, height],
        [radius * 0.9, height],
        [radius * 0.86, height * 0.93],
        [0, height * 0.93],
      ],
      40,
    ).translate(0, y, 0),
    (_x, py) => mixc(mixc(color, 0x000000, 0.18), color, (py - y) / height),
    { rough: 0.38, coat: 0.7, grain: 0.35 },
  )
}

function soil(radius: number, y: number) {
  return part(new THREE.CylinderGeometry(radius, radius, 0.06, 24).translate(0, y, 0), 0x3a2619, { rough: 0.95, coat: 0, grain: 1 })
}

function stem(from: THREE.Vector3, to: THREE.Vector3, radius: number, color: number) {
  const length = from.distanceTo(to)
  return orient(
    part(new THREE.CylinderGeometry(radius * 0.65, radius, length, 5, 1, true).translate(0, length / 2, 0), color, { rough: 0.55, grain: -0.3 }),
    from,
    to.clone().sub(from),
  )
}


// ---------- The world ----------

/** A light backdrop: sky, hazy floor, rug and a ring of plants. Cheap enough to keep the play area smooth. */
export function buildWorld() {
  const rand = seeded(101)
  const between = (a: number, b: number) => a + (b - a) * rand()
  const choose = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]
  const world = new THREE.Group()
  scene.add(world)

  // Sky, fog and image based light
  const sky = skyTexture(SUN)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(100, 48, 24),
    new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false }),
  )
  dome.renderOrder = -10
  world.add(dome)
  scene.fog = new THREE.FogExp2(0xe7efcb, 0.028)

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
  world.add(sun, sun.target)
  world.add(new THREE.HemisphereLight(0xcfe6ff, 0xb08a52, 0.45))

  // Floor and rug
  const planks = woodTexture(['#c9945a', '#b98348', '#d0a06a', '#a9743f', '#c28850'], 8, 3)
  planks.map.repeat.set((FLOOR_RADIUS * 2) / 5, (FLOOR_RADIUS * 2) / 5)
  planks.bump.repeat.copy(planks.map.repeat)
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(FLOOR_RADIUS, 48).rotateX(-Math.PI / 2).translate(0, FLOOR, 0),
    new THREE.MeshStandardMaterial({ map: planks.map, bumpMap: planks.bump, bumpScale: 2.5, roughness: 0.5, envMapIntensity: 0.7 }),
  )
  floor.receiveShadow = true
  world.add(floor)
  const weave = weaveTexture()
  weave.repeat.set(70, 70)
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 64).rotateX(-Math.PI / 2).translate(0, FLOOR + 0.014, 0),
    new THREE.MeshStandardMaterial({ map: rugTexture(), bumpMap: weave, bumpScale: 2.2, roughness: 0.97, envMapIntensity: 0.4 }),
  )
  rug.receiveShadow = true
  world.add(rug)

  // A ring of plants
  const foliage = new Foliage()
  const structure: G[] = []
  const tint = () => new THREE.Color(choose(TINTS)).multiplyScalar(between(0.85, 1.12))

  const palm = (x: number, z: number, height: number) => {
    const lean = v3(between(-0.8, 0.8), 0, between(-0.8, 0.8))
    let prev = v3(x, FLOOR, z)
    for (let i = 1; i <= 6; i++) {
      const t = i / 6
      const p = v3(x + lean.x * t * t, FLOOR + height * t, z + lean.z * t * t)
      const r = 0.34 * (1 - t * 0.35)
      const length = prev.distanceTo(p)
      structure.push(
        orient(part(new THREE.CylinderGeometry(r * 0.92, r, length, 8, 1).translate(0, length / 2, 0), mixc(0x7a5636, 0xa07a52, t), { rough: 0.85, coat: 0.05, grain: -0.9 }), prev, p.clone().sub(prev)),
      )
      prev = p
    }
    for (let i = 0; i < 9; i++) {
      const len = between(3.6, 5.2)
      foliage.add('palm', prev, dirOf((i / 9) * TAU + rand() * 0.3, i % 3 === 0 ? between(0.9, 1.2) : between(0.15, 0.7)), len, len * 0.55, between(-0.2, 0.2), tint())
    }
  }

  const banana = (x: number, z: number) => {
    const base = v3(x, FLOOR, z)
    const top = v3(x, FLOOR + between(2.6, 3.4), z)
    structure.push(stem(base, top, 0.36, 0x7bb04a))
    for (let i = 0; i < 7; i++) {
      const len = between(3.4, 4.8)
      foliage.add('banana', top, dirOf(i * 2.399, between(0.5, 1.2)), len, len * 0.42, between(-0.2, 0.2), tint())
    }
  }

  const potted = (x: number, z: number, kind: LeafKind, size: number, color: number, count: number) => {
    structure.push(pot(0.55 * size, 0.85 * size, color).translate(x, 0, z), soil(0.5 * size, FLOOR + 0.8 * size).translate(x, 0, z))
    const base = v3(x, FLOOR + 0.85 * size, z)
    for (let i = 0; i < count; i++) {
      const phi = i * 2.399 + rand() * 0.4
      if (kind === 'fern') {
        const len = between(1.0, 1.9) * size
        foliage.add(kind, base, dirOf(phi, between(0.7, 1.25)), len, len * 0.55, between(-0.3, 0.3), tint())
        continue
      }
      const dir = dirOf(phi, between(0.9, 1.4))
      const tip = base.clone().addScaledVector(dir, between(0.7, 1.5) * size)
      structure.push(stem(base, tip, 0.03 * size + 0.01, 0x6f9a46))
      const len = between(0.9, 1.5) * size
      foliage.add(kind, tip, dirOf(phi, between(0.3, 0.8)), len, len * (kind === 'ficus' ? 0.6 : 0.95), between(-0.3, 0.3), tint())
    }
  }

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + between(-0.15, 0.15)
    const r = between(13, 16)
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const roll = i % 4
    if (roll === 0) palm(x, z, between(5.5, 8.5))
    else if (roll === 1) banana(x, z)
    else if (roll === 2) potted(x, z, 'monstera', between(2.2, 3), choose(POT_COLORS), 8)
    else potted(x, z, 'fern', between(2.2, 3), choose(POT_COLORS), 11)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.3
    const r = between(9, 10.5)
    potted(Math.cos(a) * r, Math.sin(a) * r, choose<LeafKind>(['monstera', 'ficus', 'calathea', 'fern']), between(1.0, 1.6), choose(POT_COLORS), 6)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.9
    const r = between(7, 7.6)
    potted(Math.cos(a) * r, Math.sin(a) * r, choose<LeafKind>(['calathea', 'ficus']), between(0.6, 0.85), choose(POT_COLORS), 5)
  }

  const merged = new THREE.Mesh(mergeGeometries(structure)!, clay())
  merged.castShadow = true
  merged.receiveShadow = true
  world.add(merged)
  foliage.build(world)

  return {
    update(time: number) {
      sway.value = time
    },
  }
}
