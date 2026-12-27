// What the rig adds to a figure's own materials: the hit flash, the rim, the stage light, the ring
// round its base and the ash dissolve.

import * as THREE from 'three';

export interface RigUniforms {
  uDissolve: { value: number };
  uFlash: { value: THREE.Color };
  uRim: { value: THREE.Color };
  uGlow: { value: number };
  uOrigin: { value: THREE.Vector3 };
  uHeight: { value: number };
  /** The stage light: fill on the figure's own colours, rim along its upper edges. */
  uFill: { value: number };
  uStage: { value: THREE.Color };
  /** The ring round the base: its colour, radius, and whether it is notched (a foe's). */
  uSide: { value: THREE.Color };
  uSideR: { value: number };
  uNotch: { value: number };
  [k: string]: THREE.IUniform;
}

/** A figure `height` tall on a base of radius `baseR` (both at its own scale), with nothing showing yet. */
export function rigUniforms(height: number, baseR: number): RigUniforms {
  return {
    uDissolve: { value: 0 },
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uRim: { value: new THREE.Color(0, 0, 0) },
    uGlow: { value: 1 },
    uOrigin: { value: new THREE.Vector3() },
    uHeight: { value: height },
    uFill: { value: 0 },
    uStage: { value: new THREE.Color(0, 0, 0) },
    uSide: { value: new THREE.Color(0, 0, 0) },
    uSideR: { value: baseR },
    uNotch: { value: 0 },
  };
}

const FRAG_HEAD = /* glsl */ `
uniform float uDissolve;
uniform vec3 uFlash;
uniform vec3 uRim;
uniform float uGlow;
uniform vec3 uOrigin;
uniform float uHeight;
uniform float uFill;
uniform vec3 uStage;
uniform vec3 uSide;
uniform float uSideR;
uniform float uNotch;
varying vec3 vRigPos;
float rigHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rigNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rigHash(i), rigHash(i + vec3(1,0,0)), f.x), mix(rigHash(i + vec3(0,1,0)), rigHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(rigHash(i + vec3(0,0,1)), rigHash(i + vec3(1,0,1)), f.x), mix(rigHash(i + vec3(0,1,1)), rigHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

// the figure holds its last pose while it burns away, so world space is steady enough for the noise
const FRAG_DISCARD = /* glsl */ `
float rigEdge = 0.0;
float rigChar = 0.0;
if (uDissolve > 0.0) {
  vec3 lp = vRigPos - uOrigin;
  float n = rigNoise(lp * 16.0) * 0.55 + rigNoise(lp * 37.0) * 0.25 + rigNoise(lp * 6.0) * 0.2;
  float h = clamp(lp.y / uHeight, 0.0, 1.0);
  float v = n * 0.62 + (1.0 - h) * 0.38;
  float th = uDissolve * 1.12 - 0.04;
  if (v < th) discard;
  rigEdge = 1.0 - smoothstep(0.0, 0.028, v - th);
  rigChar = 1.0 - smoothstep(0.0, 0.18, v - th);
}
`;

const FRAG_EMIT = /* glsl */ `
totalEmissiveRadiance *= uGlow;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.026, 0.024), rigChar);
{
  float rigFres = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  // the base under the figure does not flash
  float rigAbove = smoothstep(0.055, 0.09, vRigPos.y - uOrigin.y);
  totalEmissiveRadiance += (uRim * rigFres * rigFres * rigFres + uFlash * (0.35 + 0.65 * rigFres)) * rigAbove;
  // the stage light: a fill on its own colours, and a rim along the edges turned up (view space)
  float rigUp = smoothstep(-0.15, 0.85, normal.y);
  totalEmissiveRadiance += ((diffuseColor.rgb + 0.012) * uFill * (0.45 + 0.55 * rigUp) + uStage * rigFres * rigFres * rigUp) * rigAbove * (1.0 - rigChar);
  // the ring round its base, notched on a foe
  vec2 rigP = vRigPos.xz - uOrigin.xz;
  float rigR = length(rigP) / uSideR;
  float rigRing = smoothstep(0.8, 0.85, rigR) * (1.0 - rigAbove);
  rigRing *= mix(1.0, smoothstep(-0.55, -0.35, sin(atan(rigP.y, rigP.x) * 8.0)), uNotch);
  totalEmissiveRadiance += uSide * rigRing * (1.0 - rigChar);
}
totalEmissiveRadiance += vec3(1.0, 0.42, 0.1) * rigEdge * 3.2;
`;

/** Gives a figure's material the rig's effects, driven by the figure's one set of uniforms. */
export function patchRig(m: THREE.MeshStandardMaterial, U: RigUniforms) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader =
      'varying vec3 vRigPos;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vRigPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader =
      FRAG_HEAD +
      sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_DISCARD)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_EMIT);
  };
  m.customProgramCacheKey = () => 'ashen-figure-2';
}
