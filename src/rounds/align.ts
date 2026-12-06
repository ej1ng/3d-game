import * as THREE from 'three'
import { UP, between, camera, orbit, pick, viewDistance } from '../stage'
import { resample, symbols } from '../symbols'
import type { RoundFactory } from './types'

const LIGHTS = 44
const GRACE = 2
const RANGE = 40

const COLORS = [0xffad3d, 0xff5a7a, 0x4fc3ff, 0x7be36a, 0xc77dff, 0xffe14d]

const onSphere = (distance: number) =>
  new THREE.Vector3().setFromSphericalCoords(distance, between(0.75, 1.9), between(0, Math.PI * 2))

export const align: RoundFactory = (ctx) => {
  const symbol = pick(symbols)
  const distance = viewDistance()
  const secret = onSphere(distance)
  const forward = secret.clone().normalize().negate()
  const right = new THREE.Vector3().crossVectors(forward, UP).normalize()
  const up = new THREE.Vector3().crossVectors(right, forward)

  const bulb = new THREE.SphereGeometry(0.085, 16, 12)
  const glows = COLORS.map(
    (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5, roughness: 0.6 }),
  )
  for (const p of resample(symbol.points, LIGHTS)) {
    const depth = between(0.68, 1.36)
    const flat = right.clone().multiplyScalar(p.x * 1.35).addScaledVector(up, p.y * 1.35)
    const light = new THREE.Mesh(bulb, pick(glows))
    light.position.copy(secret).addScaledVector(flat.sub(secret), depth)
    light.scale.setScalar(depth)
    ctx.root.add(light)
  }

  orbit.enableZoom = false
  do camera.position.copy(onSphere(distance))
  while (camera.position.angleTo(secret) < 1)

  let revealing = false

  return {
    prompt: 'Orbit until the fairy lights line up into a <span class="keep">picture</span>',
    hint: 'Drag to look around. The lights only make sense from one spot.',
    action: 'Lock in',
    limit: 20,
    warn: 13,
    update() {
      if (revealing) camera.position.lerp(secret, 0.1).setLength(distance)
    },
    submit() {
      const off = THREE.MathUtils.radToDeg(camera.position.angleTo(secret))
      orbit.enabled = false
      revealing = true
      return {
        accuracy: 1 - (off - GRACE) / RANGE,
        detail: `You were <b>${Math.round(off)}°</b> from the spot. It was a${/^[aeiou]/.test(symbol.name) ? 'n' : ''} ${symbol.name}.`,
      }
    },
  }
}
