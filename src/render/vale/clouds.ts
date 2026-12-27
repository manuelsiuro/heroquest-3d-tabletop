// Cotton wool over what the company has not seen, thinning out towards what it knows; mist in the
// hollows on the days that bring it; smoke over chimneys and fires.

import * as THREE from 'three';
import { PLACES, TRACKS, type PlaceId } from '../../content/world/places';
import { rng, smoothstep, vnoise } from '../../lib/math';
import type { Skylight } from './hours';
import { LAKE, roadLine, SHEET, SQUARES, toWorld, type Land, type Pt } from './land';
import { tufts } from './puffs';
import type { Own } from './stage';

/** Tiles the company sees round the places and roads it knows, and over how many the cloud thickens. */
const SIGHT = 7.2;
const THICKENS = 4;
/** The veil: how thick the cloud lies, one point to two tiles. */
const [VW, VH] = [SHEET.w / 2, SHEET.h / 2];

/** Points all over the vale, west of the dead city. */
const VALE_WIDE: Pt[] = Array.from({ length: 12 * 9 }, (_, i): Pt => [3 + (i % 12) * 7.6, 3 + Math.floor(i / 12) * 8.2]);

export interface Clouds {
  /** Tells what the company knows; the cloud lifts off it (`bare`: off all of the land). */
  uncover(seen: readonly PlaceId[], fromCrown: boolean, bare: boolean): void;
  /** Moves the cloud that is lifting; true while it does. */
  update(dt: number, atOnce: boolean): boolean;
  /** Whether it is lifting. */
  lifting(): boolean;
  /** 0..1: how thick the cloud will lie over a spot. */
  over(x: number, y: number): number;
  /** The same as a texture over the sheet, in its red (as it is now), and how high the mountains stand in its green. */
  veil: THREE.DataTexture;
}

/** Mist: wide, thin tufts lying over water, woods and the dead city. */
function layMist(scene: THREE.Scene, land: Land, wool: THREE.Texture, u: Skylight, own: Own) {
  const low: number[] = [];
  const m = rng(88);
  for (let tries = 0; tries < 900 && low.length < 110 * 4; tries++) {
    const [x, y] = [m() * SHEET.w, m() * SHEET.h];
    const damp = smoothstep(7, 2, land.river(x, y)) * 0.8 + vnoise(x * 0.09, y * 0.09, 14) * 0.5;
    if (m() > damp * (1 - land.mountain(x, y))) continue;
    const [wx, wz] = toWorld(x, y);
    low.push(wx, land.height(x, y) + 0.12 + m() * 0.1, wz, 1 + m() * 0.8);
  }
  const mist = tufts(
    wool,
    u,
    low.length / 4,
    /* glsl */ `
attribute vec4 spot;
uniform float uMist;
void main() {
  float t = uTime * 0.05 + look.w * 40.0;
  vThin = 0.16;
  vClear = uMist * (0.30 + 0.14 * sin(t * 1.7)) ;
  stand(spot.xyz + vec3(sin(t) * 0.6, 0.0, cos(t * 0.7) * 0.2), uMist < 0.02 ? vec2(0.0) : vec2(spot.w * 1.25, spot.w * 0.5));
}`,
    { spot: new THREE.InstancedBufferAttribute(new Float32Array(low), 4) },
    '#e9ecee',
    6,
    { uMist: u.uMist },
  );
  mist.renderOrder = 4;
  own(mist.geometry);
  own(mist.material);
  scene.add(mist);
}

export function createClouds(scene: THREE.Scene, land: Land, wool: THREE.Texture, u: Skylight, own: Own): Clouds {
  // ---- the bank: far tufts first, so that each nearer one lies over them
  const r = rng(515);
  const spots: Array<{ x: number; y: number; at: THREE.Vector3; size: number }> = [];
  for (let y = 0; y < SHEET.h + 1; y += 2.7)
    for (let x = (Math.round(y / 2.7) % 2) * 1.6; x < SHEET.w + 1; x += 3.1) {
      const [px, py] = [x + (r() - 0.5) * 1.5, y + (r() - 0.5) * 1.1];
      // over the highest ground near it, so that no peak shows through
      const top = Math.max(...[-2, 0, 2].flatMap((dx) => [-2, 0, 2].map((dy) => land.height(px + dx, py + dy))));
      const [wx, wz] = toWorld(px, py);
      spots.push({ x: px, y: py, at: new THREE.Vector3(wx, top + 0.16 + vnoise(px * 0.16, py * 0.16, 6) * 0.35 + r() * 0.1, wz), size: 0.6 + vnoise(px * 0.16, py * 0.16, 6) ** 2 * 0.6 + r() * 0.12 + land.mountain(px, py) * 0.25 });
    }
  spots.sort((a, b) => a.at.z - b.at.z);
  const n = spots.length;
  const spot = new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((p) => [...p.at.toArray(), p.size])), 4);
  const thick = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  thick.setUsage(THREE.DynamicDrawUsage);
  const bank = tufts(
    wool,
    u,
    n,
    /* glsl */ `
attribute vec4 spot; // where it hangs, and its size
attribute float thick;
void main() {
  // each breathes and drifts a little on its spot
  float t = uTime * 0.16 + look.w * 40.0;
  vec3 at = spot.xyz + vec3(sin(t) * 0.09, sin(t * 0.7) * 0.02, cos(t * 0.8) * 0.05);
  at.y += (1.0 - thick) * 0.12;
  vThin = mix(0.72, 0.04, smoothstep(0.1, 0.8, thick));
  vClear = smoothstep(0.0, 0.35, thick);
  float size = thick < 0.02 ? 0.0 : spot.w * (0.72 + 0.28 * thick) * (1.0 + 0.03 * sin(t * 1.3));
  stand(at, vec2(size * 1.12, size * 0.92));
  // far from its edge the bank lies calm, in long swells of light and shade
  vCalm = 0.3 * smoothstep(0.7, 1.0, thick);
  vTone *= 0.93 + 0.09 * sin(spot.x * 1.1 + sin(spot.z * 0.9) * 1.6) * sin(spot.z * 1.5 + spot.x * 0.4);
}`,
    { spot, thick },
    '#f1f0ee',
    5,
  );
  bank.renderOrder = 6;
  own(bank.geometry);
  own(bank.material);
  scene.add(bank);

  const veilData = new Uint8Array(VW * VH * 2);
  const veil = own(new THREE.DataTexture(veilData, VW, VH, THREE.RGFormat));
  veil.magFilter = veil.minFilter = THREE.LinearFilter;
  veil.unpackAlignment = 1;
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) veilData[(j * VW + i) * 2 + 1] = land.mountain(i * 2 + 1, j * 2 + 1) * 255;

  let known: Pt[] = [];
  const over = (x: number, y: number) => {
    let d = Infinity;
    for (const [kx, ky] of known) d = Math.min(d, Math.hypot(kx - x, ky - y));
    const t = smoothstep(SIGHT, SIGHT + THICKENS, d + (vnoise(x * 0.24, y * 0.24, 2) - 0.5) * 4);
    // (no lone wisps)
    return t < 0.22 ? 0 : t;
  };
  /** The veil and the tufts, as they are and as they will be. */
  const now = [new Float32Array(VW * VH).fill(-1), new Float32Array(n).fill(-1)];
  const want = now.map((f) => f.slice());
  let lifting = true;

  layMist(scene, land, wool, u, own);

  return {
    veil,
    over,
    lifting: () => lifting,
    uncover(seen, fromCrown, bare) {
      known = seen.map((p) => [PLACES[p].x, PLACES[p].y]);
      // from the quay the company sees across the flood
      if (seen.includes('sunken')) known.push([LAKE.x, LAKE.y]);
      // and from the forge, all the squares between
      if (seen.includes('cinders')) known.push(...SQUARES.map(({ x, y }): Pt => [x, y]), [117.6, 36.4]);
      // and from the burning beacon all of the vale, up to its hills
      if (fromCrown) known.push(...VALE_WIDE);
      for (const t of TRACKS) if (seen.includes(t.a) && seen.includes(t.b)) known.push(...roadLine(t.a, t.b).filter((_, i) => i % 6 === 0));
      for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) want[0][j * VW + i] = bare ? 0 : over(i * 2 + 1, j * 2 + 1);
      spots.forEach((p, i) => (want[1][i] = bare ? 0 : over(p.x, p.y)));
      lifting = true;
    },
    update(dt, atOnce) {
      if (!lifting) return false;
      lifting = false;
      now.forEach((f, k) => {
        for (let i = 0; i < f.length; i++) {
          const d = want[k][i] - f[i];
          f[i] = f[i] < 0 || atOnce || Math.abs(d) < 0.01 ? want[k][i] : f[i] + d * Math.min(1, dt * 1.5);
          if (f[i] !== want[k][i]) lifting = true;
        }
      });
      for (let i = 0; i < now[0].length; i++) veilData[i * 2] = now[0][i] * 255;
      veil.needsUpdate = true;
      (thick.array as Float32Array).set(now[1]);
      thick.needsUpdate = true;
      bank.visible = now[1].some((v) => v > 0.02);
      return true;
    },
  };
}

/** Where smoke rises: from a chimney, a kiln, a fire (`size` 1 is a chimney's). */
export interface Plume {
  p: THREE.Vector3;
  size: number;
}
const PUFFS = 7;

/** Smoke over every plume; `burns` tells which of them do. */
export function createSmoke(scene: THREE.Scene, plumes: readonly Plume[], wool: THREE.Texture, u: Skylight, own: Own): (burns: (i: number) => boolean) => void {
  const from = new Float32Array(plumes.length * PUFFS * 4);
  const nth = new Float32Array(plumes.length * PUFFS * 2);
  plumes.forEach(({ p, size }, i) => {
    for (let k = 0; k < PUFFS; k++) {
      from.set([p.x, p.y, p.z, size], (i * PUFFS + k) * 4);
      nth.set([k / PUFFS + i * 0.37, 1], (i * PUFFS + k) * 2);
    }
  });
  const stage = new THREE.InstancedBufferAttribute(nth, 2);
  const smoke = tufts(
    wool,
    u,
    plumes.length * PUFFS,
    /* glsl */ `
attribute vec4 from; // where it rises, and its size
attribute vec2 stage; // how far on it started, and whether it burns
void main() {
  float t = fract(uTime * 0.085 + stage.x);
  float s = from.w;
  vec3 at = from.xyz + vec3(t * t * 0.34 + sin(t * 6.0 + look.w * 9.0) * 0.025, t * 0.62, -t * 0.06) * s;
  vThin = 0.1 + t * 0.4;
  vClear = 0.62 * stage.y * smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.35, t);
  stand(at, vec2(0.035 + t * 0.17) * s * stage.y);
}`,
    { from: new THREE.InstancedBufferAttribute(from, 4), stage },
    '#b9b2a8',
    8,
  );
  smoke.renderOrder = 5;
  own(smoke.geometry);
  own(smoke.material);
  scene.add(smoke);
  return (burns) => {
    for (let i = 0; i < plumes.length * PUFFS; i++) nth[i * 2 + 1] = burns(Math.floor(i / PUFFS)) ? 1 : 0;
    stage.needsUpdate = true;
  };
}
