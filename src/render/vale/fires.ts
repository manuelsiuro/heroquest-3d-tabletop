// Fires on the vale's map, and the warm light round them and round every lamp and lit window: a halo
// each, laid over the picture, brighter as the day goes. All flames are one draw, all halos another.

import * as THREE from 'three';
import { OUTPUT_GLSL } from '../glsl';
import type { Skylight } from './hours';
import type { Own } from './stage';

export interface Fire {
  at: THREE.Vector3;
  size: number;
}
/** A halo: `day` is how much of it shows in full daylight, `flicker` 0 for a window. */
export interface Halo {
  at: THREE.Vector3;
  size: number;
  color: string;
  day: number;
  flicker: number;
}
const TONGUES = 6;

/** Flames: tongues round each fire's middle, licking up and down. Tells them which fires burn. */
function createFlames(scene: THREE.Scene, fires: readonly Fire[], u: Skylight, own: Own): (burns: (i: number) => boolean) => void {
  const cone = new THREE.ConeGeometry(0.06, 0.36, 7, 3, true).translate(0, 0.15, 0);
  const flames = own(new THREE.InstancedBufferGeometry());
  flames.index = cone.index;
  flames.setAttribute('position', cone.attributes.position);
  const count = fires.length * TONGUES;
  flames.instanceCount = count;
  const spot = new Float32Array(count * 4);
  fires.forEach(({ at, size }, i) => {
    for (let k = 0; k < TONGUES; k++) {
      const out = k ? 0.06 * size : 0;
      spot.set([at.x + Math.cos(k * 1.257) * out, at.y, at.z + Math.sin(k * 1.257) * out, size * (k ? 0.62 + (k % 3) * 0.12 : 1.05)], (i * TONGUES + k) * 4);
    }
  });
  const lit = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1);
  flames.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 4));
  flames.setAttribute('lit', lit);
  const fire = new THREE.Mesh(
    flames,
    own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: u.uTime },
        vertexShader: /* glsl */ `
uniform float uTime;
attribute vec4 spot;
attribute float lit;
varying float vUp;
void main() {
  float own = spot.x * 31.0 + spot.z * 17.0;
  vUp = clamp((position.y + 0.03) / 0.36, 0.0, 1.0);
  vec3 p = position;
  p.y *= 0.85 + 0.25 * sin(uTime * 11.0 + own) + 0.12 * sin(uTime * 23.0 + own * 2.0);
  p.xz += vec2(sin(uTime * 7.0 + own + vUp * 3.0), cos(uTime * 6.0 + own * 1.7 + vUp * 3.0)) * 0.022 * vUp;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(spot.xyz + p * spot.w * lit, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying float vUp;
void main() {
  vec3 c = mix(vec3(4.2, 2.5, 0.8), vec3(2.6, 0.55, 0.08), smoothstep(0.05, 0.8, vUp));
  gl_FragColor = vec4(c, 1.0);
${OUTPUT_GLSL}
}`,
        side: THREE.DoubleSide,
      }),
    ),
  );
  fire.frustumCulled = false;
  scene.add(fire);
  return (burns) => {
    for (let i = 0; i < count; i++) lit.array[i] = burns(Math.floor(i / TONGUES)) ? 1 : 0;
    lit.needsUpdate = true;
  };
}

/** The glow round fires, lamps and windows. Tells them which shine. */
function createHalos(scene: THREE.Scene, halos: readonly Halo[], u: Skylight, own: Own): (shines: (i: number) => boolean) => void {
  const card = own(new THREE.InstancedBufferGeometry());
  card.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  card.setIndex([0, 1, 2, 0, 2, 3]);
  card.instanceCount = halos.length;
  const place = new Float32Array(halos.length * 4);
  const tint = new Float32Array(halos.length * 3);
  const way = new Float32Array(halos.length * 3);
  const c = new THREE.Color();
  halos.forEach((h, i) => {
    place.set([h.at.x, h.at.y, h.at.z, h.size], i * 4);
    c.set(h.color).toArray(tint, i * 3);
    way.set([1, h.day, h.flicker], i * 3);
  });
  const ways = new THREE.InstancedBufferAttribute(way, 3);
  card.setAttribute('spot', new THREE.InstancedBufferAttribute(place, 4));
  card.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  card.setAttribute('ways', ways);
  const glow = new THREE.Mesh(
    card,
    own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: u.uTime, uGlow: u.uGlow },
        vertexShader: /* glsl */ `
uniform float uTime, uGlow;
attribute vec4 spot;
attribute vec3 tint, ways; // ways: shining or not, its share by day, its flicker
varying vec2 vP;
varying vec3 vTint;
void main() {
  float own = spot.x * 13.0 + spot.z * 29.0;
  float k = ways.x * mix(ways.y, 1.0, uGlow) * (1.0 - ways.z * (0.12 + 0.1 * sin(uTime * 8.0 + own) + 0.06 * sin(uTime * 19.0 + own)));
  vP = position.xy;
  vTint = tint * k;
  vec4 at = viewMatrix * vec4(spot.xyz, 1.0);
  // wider than high: most of it lies on the ground
  at.xy += position.xy * spot.w * vec2(1.0, 0.8) * (k < 0.01 ? 0.0 : 1.0);
  gl_Position = projectionMatrix * at;
}`,
        fragmentShader: /* glsl */ `
varying vec2 vP;
varying vec3 vTint;
void main() {
  float d = 1.0 - min(1.0, length(vP));
  gl_FragColor = vec4(vTint * (d * d * d * 0.5 + pow(d, 7.0) * 0.4), 1.0);
  #include <colorspace_fragment>
}`,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
    ),
  );
  glow.frustumCulled = false;
  // under the clouds: what they cover does not shine through
  glow.renderOrder = 3;
  scene.add(glow);
  return (shines) => {
    for (let i = 0; i < halos.length; i++) way[i * 3] = shines(i) ? 1 : 0;
    ways.needsUpdate = true;
  };
}

export function createFires(scene: THREE.Scene, fires: readonly Fire[], halos: readonly Halo[], u: Skylight, own: Own): (burns: (i: number) => boolean, shines: (i: number) => boolean) => void {
  const flames = createFlames(scene, fires, u, own);
  const glow = createHalos(scene, halos, u, own);
  return (burns, shines) => {
    flames(burns);
    glow(shines);
  };
}
