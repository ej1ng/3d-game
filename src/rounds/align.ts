import * as THREE from 'three'
import { GOOD } from '../score'
import { UP, between, camera, orbit, viewDistance } from '../stage'
import { resample, symbols } from '../symbols'
import type { RoundFactory } from './types'

const LIGHTS = 44
const GRACE = 2
const RANGE = 40

const onSphere = (distance: number) =>
  new THREE.Vector3().setFromSphericalCoords(distance, between(0.75, 1.9), between(0, Math.PI * 2))

export const align: RoundFactory = (ctx, puzzle) => {
  const symbol = symbols.find((s) => s.name === puzzle.align.picture)!
  const distance = viewDistance()
  const secret = onSphere(distance)
  const forward = secret.clone().normalize().negate()
  const right = new THREE.Vector3().crossVectors(forward, UP).normalize()
  const up = new THREE.Vector3().crossVectors(right, forward)

  const bulb = new THREE.SphereGeometry(0.085, 16, 12)
  const glow = new THREE.MeshStandardMaterial({ color: 0xffad3d, emissive: 0xe8731c, emissiveIntensity: 0.5, roughness: 0.6 })
  for (const p of resample(symbol.points, LIGHTS)) {
    const depth = between(0.68, 1.36)
    const flat = right.clone().multiplyScalar(p.x * 1.35).addScaledVector(up, p.y * 1.35)
    const light = new THREE.Mesh(bulb, glow)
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
    limit: 30,
    warn: 20,
    update() {
      if (revealing) camera.position.lerp(secret, 0.1).setLength(distance)
    },
    submit() {
      const off = THREE.MathUtils.radToDeg(camera.position.angleTo(secret))
      const accuracy = 1 - (off - GRACE) / RANGE
      orbit.enabled = false
      // Only a good enough view earns the clean picture; otherwise you keep the muddle you found.
      revealing = accuracy >= GOOD
      return {
        accuracy,
        detail: `You were <b>${Math.round(off)}°</b> from the spot.`,
      }
    },
  }
}
