import * as THREE from 'three'

/**
 * Physically based material whose look is driven by two per-vertex attributes:
 *   finish = (roughness, metalness, clearcoat, grain)   grain < 0 stretches the noise along Y (wood, stems)
 *   glow   = emissive strength as a multiple of the vertex colour
 * Object-space noise adds mottling, micro roughness and a fine bump, so parts need no UVs.
 */
const NOISE = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(7.1, 3.7, 5.3);
    a *= 0.5;
  }
  return s;
}
float fbm2(vec3 p) {
  return 0.66 * vnoise(p) + 0.34 * vnoise(p * 2.03 + vec3(7.1, 3.7, 5.3));
}
`

export function surface(parameters: THREE.MeshPhysicalMaterialParameters = {}) {
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    ...parameters,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 finish;
attribute float glow;
varying vec4 vFinish;
varying float vGlow;
varying vec3 vObj;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vFinish = finish;
vGlow = glow;
vObj = position;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vFinish;
varying float vGlow;
varying vec3 vObj;
uniform mat3 normalMatrix;
${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float grainAmount = abs(vFinish.w);
vec3 grainScale = vFinish.w < 0.0 ? vec3(9.0, 1.3, 9.0) : vec3(6.0);
vec3 grainPoint = vObj * grainScale;
diffuseColor.rgb *= 1.0 + (fbm(grainPoint) - 0.5) * 0.9 * grainAmount;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(vFinish.x + (fbm2(grainPoint * 1.7) - 0.5) * 0.35 * grainAmount, 0.04, 1.0);',
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 bp = grainPoint * 2.2;
  float h0 = fbm2(bp);
  vec3 g = vec3(fbm2(bp + vec3(0.03, 0.0, 0.0)) - h0, fbm2(bp + vec3(0.0, 0.03, 0.0)) - h0, fbm2(bp + vec3(0.0, 0.0, 0.03)) - h0) / 0.03;
  vec3 gv = normalMatrix * g;
  normal = normalize(normal - 0.035 * grainAmount * (gv - dot(gv, normal) * normal));
}`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat *= vFinish.z;
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vGlow;`,
      )
  }
  material.customProgramCacheKey = () => 'surface-v3'
  return material
}
