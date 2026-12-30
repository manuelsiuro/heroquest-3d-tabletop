// The shape of the land round an open-air board: how high it stands at any point (hills, dunes, stepped
// red rock, drifts, broken ice, crags, sunken bog), the one carved mesh made of it, and the water that
// lies where it goes under (the sea, a black pool).

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { smooth01, smoothstep, vnoise } from '../../lib/math';
import type { LandForm, LandWater, OpenAir } from '../biomes';

/** How far the land goes on beyond the board, in tiles. */
export const BEYOND = 9;

export type Heights = (px: number, py: number) => number;

/** A point of the land: how far from the flat, two noises (broad and fine), and a tile or so of blocky noise. */
interface Spot {
  d: number;
  n: number;
  fine: number;
  x: number;
  y: number;
  /** 0 at the floor's edge, 1 a short way on. */
  edge(width: number): number;
}
type Shape = (s: Spot, land: OpenAir['land'], seed: number) => number;

const FORMS: Record<LandForm, Shape> = {
  hills: ({ d, n, fine }, { bank, hill }) =>
    // the last tiles before the board ends rise less, so no wall of hills stands before the view
    smooth01(Math.min(1, d / 0.34)) * bank * (0.7 + fine * 0.6) + hill * smooth01(Math.min(1, Math.max(0, d - 0.5) / 4)) * (0.35 + n * 0.9) + fine * 0.05 * Math.min(1, d),
  // long crests that lean with the wind: a slow way up, a steep lee
  dunes: ({ d, n, fine, x, y, edge }, { bank, hill }, seed) => {
    const run = x * 0.24 + y * 0.13 + vnoise(x * 0.16, y * 0.16, seed * 0.1) * 1.7;
    // (not `% 1`: it goes below 0 beyond the board's near corner, and the crests there rose like towers)
    const w = run - Math.floor(run);
    const crest = w < 0.7 ? smooth01(w / 0.7) : 1 - smooth01((w - 0.7) / 0.3);
    return edge(0.7) * bank * (0.7 + fine * 0.3) + hill * smooth01(Math.min(1, Math.max(0, d - 0.2) / 2.6)) * (0.12 + crest * 0.88) * (0.55 + n * 0.7);
  },
  // sheer red walls, then step over step
  mesa: ({ d, n, fine, edge }, { bank, hill }) => {
    const up = (hill * Math.min(1, Math.max(0, d - 0.55) / 3.2) * (0.45 + n)) / 0.5;
    const ledge = Math.floor(up);
    return edge(0.2) * bank * (0.72 + n * 0.5 + fine * 0.12) + 0.5 * (ledge + smoothstep(0.76, 1, up - ledge));
  },
  drifts: ({ d, n, x, y, edge }, { bank, hill }, seed) => edge(0.6) * (bank * 0.6 + bank * 1.1 * vnoise(x * 0.9, y * 0.55, seed * 0.03)) + hill * smooth01(Math.min(1, Math.max(0, d - 0.5) / 3.4)) * (0.25 + n * 0.95),
  // blocks of ice, each a step higher or lower than the next
  ice: ({ d, n, x, y, edge }, { bank, hill }) => {
    const block = vnoise(Math.floor(x * 1.45 + n * 0.8) * 3.7, Math.floor(y * 1.45 + n) * 5.1, 2.3);
    return edge(0.24) * bank * (0.35 + block * 1.25) + hill * Math.min(1, Math.max(0, d - 0.5) / 3) * (0.2 + n * 0.8 + block * 0.4);
  },
  crags: ({ d, n, fine, x, y, edge }, { bank, hill }) => {
    const ridge = 1 - Math.abs(2 * vnoise(x * 0.85, y * 0.85, 4.4) - 1);
    return edge(0.3) * bank * (0.25 + ridge * 0.95 + fine * 0.35) + hill * smooth01(Math.min(1, Math.max(0, d - 0.4) / 3)) * (0.2 + n * ridge * 1.3);
  },
  // it goes under water at once, and stands out of it again in humps
  sunk: ({ d, n, fine, edge }, { bank, hill }) => -edge(0.32) * bank + hill * smoothstep(0.52, 0.78, n) * smooth01(Math.min(1, Math.max(0, d - 0.7) / 1.4)) * (0.8 + fine * 0.4),
};

/** How far a point is out at sea: 0 on the land, 1 a few tiles beyond the board's edge. */
function atSea(b: Board, where: LandWater['where'], px: number, py: number): number {
  if (where === 'under') return 0;
  const out = where === 'around' ? Math.hypot(Math.max(0, -px, px - b.w), Math.max(0, -py, py - b.h)) : Math.max(-px, -py);
  return out <= -0.3 ? 0 : smoothstep(-0.3, 2.1, out + (vnoise(px * 0.4, py * 0.4, 6.1) - 0.5) * 1.5);
}

/** How high the ground stands at a point (board space): flat on the floor and the `plot`s, rising (or sinking) away from them. */
export function landHeights(b: Board, plot: Uint8Array, land: OpenAir['land'], seed: number): Heights {
  const flat = Uint8Array.from(plot, (p, i) => (p || b.region[i] >= 0 ? 1 : 0));
  const shape = FORMS[land.form ?? 'hills'];
  const far = 5;
  /** From a point (board space) to the nearest flat tile, up to `far`. */
  const away = (px: number, py: number) => {
    let best = far;
    const [cx, cy] = [Math.floor(px), Math.floor(py)];
    for (let y = Math.max(0, cy - far); y <= Math.min(b.h - 1, cy + far); y++)
      for (let x = Math.max(0, cx - far); x <= Math.min(b.w - 1, cx + far); x++) {
        if (!flat[y * b.w + x]) continue;
        const dx = Math.max(x - px, 0, px - x - 1);
        const dy = Math.max(y - py, 0, py - y - 1);
        best = Math.min(best, Math.hypot(dx, dy));
      }
    return best;
  };
  return (px, py) => {
    const d = away(px, py);
    if (d <= 0) return 0;
    const n = vnoise(px * 0.45, py * 0.45, seed * 0.01);
    const fine = vnoise(px * 1.7, py * 1.7, 3.1);
    const y = shape({ d, n, fine, x: px, y: py, edge: (width) => smooth01(Math.min(1, d / width)) }, land, seed);
    if (!land.water) return y;
    const sea = atSea(b, land.water.where, px, py);
    return y + (land.water.level - 0.7 - y) * sea;
  };
}

/** The land: a grid over the board and beyond it, left open over the floor. */
export function landGeometry(b: Board, land: OpenAir['land'], res: number, heightAt: Heights): THREE.BufferGeometry {
  const [hw, hh] = [b.w / 2, b.h / 2];
  const [nx, ny] = [(b.w + 2 * BEYOND) * res, (b.h + 2 * BEYOND) * res];
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
  const uv = new Float32Array((nx + 1) * (ny + 1) * 2);
  for (let j = 0, v = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++, v++) {
      const [px, py] = [i / res - BEYOND, j / res - BEYOND];
      const y = heightAt(px, py) - 0.02;
      pos.set([px - hw, y, py - hh], v * 3);
      uv.set([px / 2, (py + y * 1.5) / 2], v * 2);
    }
  const index: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [tx, ty] = [Math.floor(i / res) - BEYOND, Math.floor(j / res) - BEYOND];
      if (tx >= 0 && ty >= 0 && tx < b.w && ty < b.h && b.region[ty * b.w + tx] >= 0) continue;
      const a = j * (nx + 1) + i;
      index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const col = new Float32Array(pos.length);
  const c = new THREE.Color();
  const [low, high, steep, snow] = [land.low, land.high, land.steep, '#e8eef4'].map((x) => new THREE.Color(x));
  const nor = geo.attributes.normal;
  for (let v = 0; v < pos.length / 3; v++) {
    const [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    const n = vnoise(x * 0.8, z * 0.8, 7.7);
    c.lerpColors(low, high, Math.min(1, y / Math.max(0.4, land.hill) + n * 0.5));
    c.lerp(steep, 1 - THREE.MathUtils.smoothstep(nor.getY(v), 0.55, 0.88));
    if (land.snow) c.lerp(snow, land.snow * THREE.MathUtils.smoothstep(nor.getY(v) + n * 0.12, 0.72, 0.92));
    // dark where the water has just been
    if (land.water) c.multiplyScalar(0.55 + 0.45 * smoothstep(land.water.level, land.water.level + 0.16, y));
    c.multiplyScalar(1.25 + n * 0.3).toArray(col, v * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Layers of two tones through the rock, by its height before the view settles it (cutaway.ts `settle` keeps the patch). */
export function layered<M extends THREE.Material>(m: M, [pale, dark]: readonly [string, string]): M {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPale: { value: new THREE.Color(pale) }, uDark: { value: new THREE.Color(dark) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLayer;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLayer;\nuniform vec3 uPale;\nuniform vec3 uDark;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float ly = vLayer.y + sin(vLayer.x * 0.7) * 0.05 + sin(vLayer.z * 0.9 + 1.0) * 0.05;
  float seam = sin(ly * 11.0) * 0.55 + sin(ly * 27.0 + 2.0) * 0.3 + sin(ly * 5.0 + 4.0) * 0.3;
  diffuseColor.rgb *= mix(vec3(1.0), mix(uDark, uPale, smoothstep(-0.5, 0.6, seam)), smoothstep(0.04, 0.3, vLayer.y));
}`,
      );
  };
  m.userData.skin = 'layered';
  return m;
}

/** The sheet of water over what lies lower than it: `aDepth` is how deep it is there. */
export function waterGeometry(b: Board, water: LandWater, res: number, heightAt: Heights): THREE.BufferGeometry | null {
  const [hw, hh] = [b.w / 2, b.h / 2];
  const [nx, ny] = [(b.w + 2 * BEYOND) * res, (b.h + 2 * BEYOND) * res];
  const pos: number[] = [];
  const depth: number[] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const [px, py] = [i / res - BEYOND, j / res - BEYOND];
      pos.push(px - hw, water.level, py - hh);
      depth.push(water.level - heightAt(px, py));
    }
  const index: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const [q, w, e] = [a + nx + 1, a + 1, a + nx + 2];
      if (Math.max(depth[a], depth[q], depth[w], depth[e]) > -0.02) index.push(a, q, w, w, q, e);
    }
  if (!index.length) return null;
  if (water.where !== 'under') {
    // the open sea beyond, as far as the haze lets one look
    const [x0, z0] = [-hw - BEYOND, -hh - BEYOND];
    const [x1, z1] = [hw + BEYOND, hh + BEYOND];
    const FAR = 60;
    for (const [a, b_, c, d] of [[x0 - FAR, z0 - FAR, x1 + FAR, z0], [x0 - FAR, z1, x1 + FAR, z1 + FAR], [x0 - FAR, z0, x0, z1], [x1, z0, x1 + FAR, z1]]) {
      const at = depth.length;
      for (const [x, z] of [[a, b_], [c, b_], [a, d], [c, d]]) {
        pos.push(x, water.level, z);
        depth.push(1);
      }
      index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The sea or a pool: clear at its edge, dark further out, with lines of surf that run in where it has any (`foam`). */
export function openWaterMaterial(water: LandWater, time: { value: number }): THREE.MeshStandardMaterial {
  // still water under trees takes the sky as a dull sheen, not in glints
  const m = new THREE.MeshStandardMaterial({ roughness: water.foam ? 0.3 : 0.42, metalness: 0.1, transparent: true, depthWrite: false, envMapIntensity: 1.2 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSea: time, uShallow: { value: new THREE.Color(water.shallow) }, uDeep: { value: new THREE.Color(water.deep) }, uFoam: { value: water.foam } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDepth;\nvarying float vDepth;\nvarying vec2 vSea;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = aDepth;\nvSea = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDepth;\nvarying vec2 vSea;\nuniform float uSea;\nuniform vec3 uShallow;\nuniform vec3 uDeep;\nuniform float uFoam;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float seaFoam;
{
  vec2 p = vSea;
  float wob = sin(p.x * 1.7 + uSea * 0.4) * 0.5 + sin(p.y * 2.3 - uSea * 0.3) * 0.5 + sin((p.x + p.y) * 4.1 + uSea * 0.5) * 0.25;
  // the waves come in: lines of equal depth that run up the shore and thin out
  float run = fract(vDepth * 2.6 + uSea * 0.16 + wob * 0.12);
  float line = smoothstep(0.72, 0.9, run) * smoothstep(1.0, 0.94, run);
  float lace = 0.55 + 0.45 * sin(p.x * 13.0 + sin(p.y * 9.0 + uSea) * 2.0) * sin(p.y * 15.0 - uSea * 0.7);
  float near = exp(-max(vDepth, 0.0) * 3.4);
  seaFoam = uFoam * clamp(line * near * 1.5 * lace * smoothstep(0.42, 0.2, vDepth) + smoothstep(0.1 + 0.04 * wob, 0.0, vDepth) * 0.85, 0.0, 1.0);
  diffuseColor.rgb = mix(mix(uShallow, uDeep, smoothstep(0.0, 0.6, vDepth)), vec3(0.93, 0.97, 0.98), seaFoam);
  diffuseColor.a = smoothstep(-0.03, 0.05, vDepth) * mix(mix(0.62, 0.95, smoothstep(0.0, 0.5, vDepth)), 1.0, seaFoam);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // bent out of line, or the sun would print a pattern on it
  vec2 p = vSea + vec2(sin(vSea.y * 0.73 + uSea * 0.1) + sin(vSea.y * 2.1 + vSea.x * 0.9), sin(vSea.x * 0.61 - uSea * 0.08) + sin(vSea.x * 1.9 - vSea.y * 0.7)) * 0.42;
  vec2 g = vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 3.1 + uSea * 0.9);
  g += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86)) * 5.3 + uSea * 1.3) * 0.7;
  g += vec2(0.9, -0.4) * cos(dot(p, vec2(0.9, -0.4)) * 11.0 - uSea * 1.7) * 0.45;
  vec3 nW = normalize(vec3(-g.x * 0.06, 1.0, -g.y * 0.06));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`,
      );
  };
  m.customProgramCacheKey = () => 'open-water2';
  return m;
}
