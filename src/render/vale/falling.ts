// What falls over the vale's map: leaves in the woods, snow on the heights (thicker on a snowy day),
// and rain round the middle of the view. All moved by their shaders alone.

import * as THREE from 'three';
import { rng, smoothstep } from '../../lib/math';
import { OUTPUT_GLSL } from '../glsl';
import type { Quality } from '../types';
import { ON_SHEET } from './ground';
import type { Skylight } from './hours';
import { SHEET, toWorld, woodAt, type Land } from './land';
import type { Own } from './stage';

const MANY: Record<Quality, { leaves: number; flakes: number; drops: number }> = {
  high: { leaves: 420, flakes: 1500, drops: 1100 },
  medium: { leaves: 220, flakes: 800, drops: 600 },
  low: { leaves: 0, flakes: 300, drops: 260 },
};
/** How far rain reaches round the middle of the view, by the camera's distance, and from how high it falls. */
const BOX = 1.5;

/** Leaves over the woods and snow over the heights. */
function createDrift(scene: THREE.Scene, land: Land, { leaves, flakes }: { leaves: number; flakes: number }, u: Skylight, veil: THREE.Texture, r: () => number, own: Own): THREE.Object3D {
  const p: number[] = [];
  const ways: number[] = [];
  const add = (n: number, share: (x: number, y: number) => number, kind: number) => {
    for (let tries = 0; n > 0 && tries < 60000; tries++) {
      const [x, y] = [r() * SHEET.w, r() * SHEET.h];
      if (r() > share(x, y)) continue;
      const [wx, wz] = toWorld(x, y);
      p.push(wx, land.height(x, y), wz);
      ways.push(kind, r(), r());
      n--;
    }
  };
  add(leaves, (x, y) => woodAt(land, x, y) * (1 - smoothstep(0.1, 0.4, land.mountain(x, y))), 0);
  add(flakes, (x, y) => smoothstep(0.22, 0.6, land.mountain(x, y)), 1);
  const g = own(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('ways', new THREE.Float32BufferAttribute(ways, 3));
  const drift = new THREE.Points(
    g,
    own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: u.uTime, uSnow: u.uSnow, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol, uVeil: { value: veil }, uPx: { value: 1 } },
        vertexShader: /* glsl */ `
uniform float uTime, uSnow, uPx;
uniform sampler2D uVeil;
attribute vec3 ways; // leaf 0 or flake 1, two numbers of its own
varying vec3 vTint;
varying float vClear;
${ON_SHEET}
void main() {
  bool snow = ways.x > 0.5;
  float t = fract(uTime * (snow ? 0.11 : 0.07) * (0.7 + ways.z * 0.6) + ways.y);
  vec3 at = position;
  float sway = uTime * (snow ? 0.8 : 1.6) + ways.y * 40.0;
  at.y += (1.0 - t) * (snow ? 1.1 : 0.5);
  at.x += (snow ? 0.5 : 0.35) * t + sin(sway) * (snow ? 0.05 : 0.07);
  at.z += cos(sway * 0.8) * 0.05;
  float there = snow ? step(ways.z, uSnow) : step(ways.z, 0.75);
  vClear = there * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.85, t) * (1.0 - smoothstep(0.1, 0.4, texture2D(uVeil, onSheet(position.xz)).r));
  // a leaf turns over as it falls
  vTint = snow ? vec3(0.95, 0.97, 1.0) : mix(vec3(0.75, 0.42, 0.08), vec3(0.80, 0.62, 0.16), ways.y) * (0.7 + 0.5 * abs(sin(sway * 2.0)));
  vec4 mv = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vClear < 0.02 ? 0.0 : uPx * (snow ? 0.026 + 0.018 * ways.z : 0.03) / -mv.z;
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uSunCol, uSkyCol;
varying vec3 vTint;
varying float vClear;
void main() {
  float a = smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5)) * vClear;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vTint * (uSunCol * 0.6 + uSkyCol), a * 0.9);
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
function createRain(scene: THREE.Scene, drops: number, u: Skylight, veil: THREE.Texture, r: () => number, own: Own): THREE.Object3D {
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
${ON_SHEET}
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
  const many = MANY[quality];
  const drift = createDrift(scene, land, many, u, veil, r, own);
  const streaks = createRain(scene, many.drops, u, veil, r, own);
  return {
    update(moving) {
      drift.visible = moving;
      streaks.visible = moving && u.uRain.value > 0.02;
    },
  };
}
