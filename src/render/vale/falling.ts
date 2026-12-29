// What falls, drifts or rises over a land's map: leaves in the woods, snow on the heights, sand, spores
// (a recipe's `falling`), and rain round the middle of the view. All moved by their shaders alone.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import { OUTPUT_GLSL } from '../glsl';
import type { Quality } from '../types';
import { onSheet } from './ground';
import type { Skylight } from './hours';
import type { Land } from './land';
import type { Own } from './stage';

/** When a kind is in the air: always, or as much as the weather snows, brings mist or blows, or as lamps are lit. */
const WHEN = ['always', 'snow', 'mist', 'glow'] as const;
export interface FallingKind {
  /** How many on high; medium has about half. */
  many: number;
  /** How many on low, if any. */
  few?: number;
  /** How likely it is found over a point. */
  share(land: Land, x: number, y: number): number;
  /** Between two colours. */
  colors: [string, string];
  /** In world units: how large, and how much more some are. */
  size: [number, number];
  /** Falls a second; from how high (below 0: it rises that high); how far it is carried east; how far and how fast it sways. */
  rate: number;
  high: number;
  side: number;
  sway: [number, number];
  when: (typeof WHEN)[number];
  /** It turns over as it falls. */
  flips?: true;
  /** It shines of itself. */
  shines?: true;
}

const DROPS: Record<Quality, number> = { high: 1100, medium: 600, low: 260 };
/** How far rain reaches round the middle of the view, by the camera's distance, and from how high it falls. */
const BOX = 1.5;

function createDrift(scene: THREE.Scene, land: Land, quality: Quality, u: Skylight, veil: THREE.Texture, r: () => number, own: Own): THREE.Object3D {
  const { w, h } = land.sheet;
  const lists: Record<'position' | 'ways' | 'fall' | 'look' | 'tint', number[]> = { position: [], ways: [], fall: [], look: [], tint: [] };
  const [a, b, c] = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  for (const k of land.recipe.falling) {
    a.set(k.colors[0]);
    b.set(k.colors[1]);
    let n = quality === 'high' ? k.many : quality === 'medium' ? Math.round(k.many * 0.53) : (k.few ?? 0);
    for (let tries = 0; n > 0 && tries < 60000; tries++) {
      const [x, y] = [r() * w, r() * h];
      if (r() > k.share(land, x, y)) continue;
      const [wx, wz] = land.toWorld(x, y);
      const [one, two] = [r(), r()];
      lists.position.push(wx, land.surface(x, y), wz);
      lists.ways.push(one, two);
      lists.fall.push(k.rate, k.high, k.side, k.sway[1]);
      lists.look.push(k.size[0] + k.size[1] * two, k.sway[0], WHEN.indexOf(k.when) + (k.flips ? 0.5 : 0), k.shines ? 1 : 0);
      lists.tint.push(...c.lerpColors(a, b, one).toArray());
      n--;
    }
  }
  const g = own(new THREE.BufferGeometry());
  for (const [name, size] of [['position', 3], ['ways', 2], ['fall', 4], ['look', 4], ['tint', 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(lists[name], size));
  const drift = new THREE.Points(
    g,
    own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: u.uTime, uSnow: u.uSnow, uMist: u.uMist, uGlow: u.uGlow, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol, uVeil: { value: veil }, uPx: { value: 1 } },
        vertexShader: /* glsl */ `
uniform float uTime, uSnow, uMist, uGlow, uPx;
uniform vec3 uSunCol, uSkyCol;
uniform sampler2D uVeil;
attribute vec2 ways; // two numbers of its own
attribute vec4 fall; // how fast, from how high, how far aside, how fast it sways
attribute vec4 look; // how large, how far it sways, when it is there (and .5: it flips), whether it shines
attribute vec3 tint;
varying vec3 vLit;
varying float vClear;
${onSheet(land)}
void main() {
  float t = fract(uTime * fall.x * (0.7 + ways.y * 0.6) + ways.x);
  vec3 at = position;
  float sway = uTime * fall.w + ways.x * 40.0;
  at.y += fall.y > 0.0 ? (1.0 - t) * fall.y : t * -fall.y;
  at.x += fall.z * t + sin(sway) * look.y;
  at.z += cos(sway * 0.8) * 0.05;
  float when = floor(look.z);
  float there = step(ways.y, when < 0.5 ? 0.75 : when < 1.5 ? uSnow : when < 2.5 ? uMist : uGlow);
  vClear = there * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.85, t) * (1.0 - smoothstep(0.1, 0.4, texture2D(uVeil, onSheet(position.xz)).r));
  // a leaf turns over as it falls
  vLit = tint * (fract(look.z) > 0.25 ? 0.7 + 0.5 * abs(sin(sway * 2.0)) : 1.0) * (look.w > 0.5 ? vec3(0.9 + 0.7 * sin(sway * 1.7)) : uSunCol * 0.6 + uSkyCol);
  vec4 mv = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vClear < 0.02 ? 0.0 : uPx * look.x / -mv.z;
}`,
        fragmentShader: /* glsl */ `
varying vec3 vLit;
varying float vClear;
void main() {
  float a = smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5)) * vClear;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vLit, a * 0.9);
${OUTPUT_GLSL}
}`,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  drift.frustumCulled = false;
  drift.renderOrder = 7;
  scene.add(drift);
  const size = new THREE.Vector2();
  drift.onBeforeRender = (renderer, _s, cam) => {
    renderer.getDrawingBufferSize(size);
    drift.material.uniforms.uPx.value = size.y * cam.projectionMatrix.elements[5] * 0.5;
  };
  return drift;
}

/** Rain: short streaks in a box that goes with the view. */
function createRain(scene: THREE.Scene, land: Land, drops: number, u: Skylight, veil: THREE.Texture, r: () => number, own: Own): THREE.Object3D {
  const ends: number[] = [];
  for (let i = 0; i < drops; i++) {
    const at = [r(), r(), r(), r()];
    ends.push(...at, 0, ...at, 1);
  }
  const rain = own(new THREE.BufferGeometry());
  const data = new THREE.InterleavedBuffer(new Float32Array(ends), 5);
  rain.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 0));
  rain.setAttribute('own', new THREE.InterleavedBufferAttribute(data, 2, 3));
  const streaks = new THREE.LineSegments(
    rain,
    own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: u.uTime, uRain: u.uRain, uEye: u.uEye, uVeil: { value: veil }, uSkyCol: u.uSkyCol },
        vertexShader: /* glsl */ `
uniform float uTime, uRain;
uniform vec3 uEye; // the middle of the view, and its distance
uniform sampler2D uVeil;
attribute vec2 own; // its own number, and which end this is
varying float vClear;
${onSheet(land)}
void main() {
  float wide = uEye.z * ${BOX.toFixed(1)};
  float high = 0.45 * uEye.z;
  // it stays where it is over the land as the view moves
  vec2 at = (fract(position.xz - uEye.xy / wide) - 0.5) * wide + uEye.xy;
  float t = fract(position.y + uTime * (1.5 + own.x * 0.5));
  vec3 p = vec3(at.x, (1.0 - t) * high - 0.1, at.y);
  p += vec3(0.05, -0.30, 0.01) * own.y * (uEye.z / 9.5);
  p.x += t * 0.12 * high;
  // rain is snow among the peaks
  float peak = texture2D(uVeil, onSheet(at)).g;
  vClear = uRain * (0.3 + own.x * 0.2) * (own.y > 0.5 ? 1.0 : 0.25) * (1.0 - smoothstep(0.2, 0.45, peak));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uSkyCol;
varying float vClear;
void main() {
  gl_FragColor = vec4(uSkyCol * 2.4, vClear);
${OUTPUT_GLSL}
}`,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  streaks.frustumCulled = false;
  streaks.renderOrder = 8;
  scene.add(streaks);
  return streaks;
}

export function createFalling(scene: THREE.Scene, land: Land, quality: Quality, u: Skylight, veil: THREE.Texture, own: Own): { update(moving: boolean): void } {
  const r = rng(1812);

  const drift = createDrift(scene, land, quality, u, veil, r, own);
  const streaks = createRain(scene, land, DROPS[quality], u, veil, r, own);
  return {
    update(moving) {
      drift.visible = moving;
      streaks.visible = moving && u.uRain.value > 0.02;
    },
  };
}
