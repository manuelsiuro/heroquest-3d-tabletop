// The sea of a land's map, or any water that lies over all of it at one height: clear over the sands and
// dark over the deep, with surf that runs in where there is any, weed where it stands still, and a cut
// face at the sheet's edge as if the land were cast in glass. It rises and falls with the watch (`uSea`).

import * as THREE from 'three';
import { smoothstep } from '../../lib/math';
import { mergePlain } from '../geometry';
import { extend } from './ground';
import type { Skylight } from './hours';
import { mix, rimOf, UNIT, type Land } from './land';
import type { Wonder } from './recipe';
import type { AddMesh, Own } from './stage';

export interface SeaLook {
  deep: string;
  shallow: string;
  /** How far down one sees the ground through it, in world units. */
  clear: number;
  /** 0..1: how much surf runs in along its shores. */
  surf: number;
  /** 0..1: how much of it green weed covers. */
  weed: number;
  /** Where it turns round and round, how wide (tiles), and the fact that stills it. */
  whirl?: { x: number; y: number; r: number; until: string };
}

/** The ground's height over the sheet, as a texture; softer the deeper it lies, or the brink of a shelf would show the grid's steps through the water. */
function beds(land: Land): THREE.DataTexture {
  const [w, h] = land.grid;
  const low = Math.min(...land.recipe.sea!.levels);
  let bed = Float32Array.from({ length: w * h }, (_, k) => Math.max(low - 0.5, land.height(((k % w) / (w - 1)) * land.sheet.w, (Math.floor(k / w) / (h - 1)) * land.sheet.h)));
  for (let pass = 0; pass < 3; pass++)
    bed = bed.map((at, k) => {
      const [i, j] = [k % w, Math.floor(k / w)];
      const soft = smoothstep(0.02, 0.1, low - at);
      if (!soft || !i || !j || i === w - 1 || j === h - 1) return at;
      let sum = 0;
      for (let dj = -w; dj <= w; dj += w) for (let di = -1; di <= 1; di++) sum += bed[k + dj + di];
      return mix(at, sum / 9, soft);
    });
  const data = Uint16Array.from(bed, THREE.DataUtils.toHalfFloat);
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 2;
  t.needsUpdate = true;
  return t;
}

/** Its surface, and its cut face down to the ground along the sheet's edge. `lip`: 1 at the surface, 0 at the ground; `bed`: the ground there. */
function seaMesh(land: Land, whirls: boolean): THREE.BufferGeometry {
  const [W, H] = land.size;
  const flat = new THREE.PlaneGeometry(W, H, whirls ? 150 : 1, whirls ? 84 : 1).rotateX(-Math.PI / 2).toNonIndexed();
  const n = flat.attributes.position.count;
  flat.setAttribute('lip', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? -9 : 1)), 2));
  const p: number[] = [];
  const nor: number[] = [];
  const lip: number[] = [];
  const rim = rimOf(land);
  for (let i = 1; i < rim.length; i++) {
    const [a, b] = [rim[i - 1], rim[i]];
    const [ha, hb] = [land.height(...a), land.height(...b)];
    if (land.wet(...a) < 0 && land.wet(...b) < 0) continue;
    const [pa, pb] = [land.toWorld(...a), land.toWorld(...b)];
    const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1;
    for (const [q, h, up] of [[pa, ha, 1], [pa, ha, 0], [pb, hb, 0], [pa, ha, 1], [pb, hb, 0], [pb, hb, 1]] as const) {
      p.push(q[0], 0, q[1]);
      nor.push((pa[1] - pb[1]) / -len, 0, (pb[0] - pa[0]) / len);
      lip.push(up, h);
    }
  }
  const face = new THREE.BufferGeometry();
  face.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  face.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  face.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  face.setAttribute('lip', new THREE.Float32BufferAttribute(lip, 2));
  return mergePlain([flat, face]);
}

function seaMaterial(land: Land, look: SeaLook, u: Skylight, bed: THREE.Texture, spin: THREE.IUniform): THREE.MeshStandardMaterial {
  const whirl = new THREE.Vector4(0, 0, 1, 0);
  if (look.whirl) whirl.set(...land.toWorld(look.whirl.x, look.whirl.y), look.whirl.r * UNIT, 0);
  return extend(
    new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0, transparent: true, side: THREE.DoubleSide }),
    land,
    {
      uBed: { value: bed }, uTime: u.uTime, uRain: u.uRain, uSea: u.uSea, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol, uNight: u.uNight,
      uDeep: { value: new THREE.Color(look.deep) }, uShallow: { value: new THREE.Color(look.shallow) },
      uLook: { value: new THREE.Vector3(look.clear, look.surf, look.weed) }, uWhirl: { value: whirl }, uSpin: spin,
    },
    'attribute vec2 lip;\nvarying float vSide;\nuniform sampler2D uBed;\nuniform float uTime, uRain, uSea, uSpin, uNight;\nuniform vec3 uDeep, uShallow, uSunCol, uSkyCol, uLook;\nuniform vec4 uWhirl;\nfloat gFoam, gCrest, gWeed;',
    /* glsl */ `
      vSide = lip.y > -5.0 ? 1.0 : 0.0;
      transformed.y = lip.x > 0.5 ? max(uSea, lip.y) : lip.y;
      if (vSide < 0.5) {
        float away = length(position.xz - uWhirl.xy) / uWhirl.z;
        transformed.y -= uSpin * 0.42 * exp(-away * away * 5.0);
      }
      vAt = transformed;`,
    [
      ['color_fragment', /* glsl */ `
      vec2 at = vAt.xz * 5.0;
      float under = uSea - texture2D(uBed, onSheet(vAt.xz)).r;
      float w1 = vnoise(at * 0.9 + uTime * vec2(0.12, 0.2));
      // (the finer wave lies aslant, or the noise's squares show; from far off, where it is finer than the pixels, it is still)
      float near_ = smoothstep(0.55, 0.15, length(fwidth(at)) * 4.0);
      float w3 = mix(0.5, vnoise(mat2(5.6, -4.2, 3.4, 6.6) * at + uTime * vec2(-0.5, 0.35)), near_);
      float long_ = vnoise(at * vec2(0.16, 0.3) + uTime * 0.05);
      // the light lies on it in long soft ripples across the wind (round noise would lie in clots)
      vec2 wind_ = mat2(0.88, -0.47, 0.47, 0.88) * at;
      float bend = vnoise(wind_ * 0.7) * 1.8;
      float ripple = vnoise(wind_ * vec2(0.8, 3.1) + vec2(uTime * 0.1, bend + uTime * 0.3));
      gCrest = smoothstep(0.42, 1.0, ripple * 0.6 + w1 * 0.25 + w3 * 0.15);
      // sand and weed show through where it is shallow; far out it is darker and lighter in wide bands
      float deepness = smoothstep(0.0, uLook.x * 2.4, under + (w1 - 0.5) * 0.05);
      diffuseColor.rgb = mix(uShallow, uDeep, deepness) * (0.88 + 0.26 * long_);
      // (a hand's depth hides half the sand: a way under water looks it)
      diffuseColor.a = mix(0.16, 0.97, smoothstep(-0.004, uLook.x * 0.62, under));
      // the surf: lines of foam that run in and break
      float broken = smoothstep(0.3, 0.62, vnoise(at * 1.3 + 3.0) * 0.6 + vnoise(at * mat2(3.2, 2.1, -2.1, 3.2) + uTime * 0.1) * 0.4);
      float run = under * 16.0 + uTime * 0.32 + (vnoise(at * 0.35) - 0.5) * 1.6;
      float line = smoothstep(0.72, 0.97, fract(run)) * smoothstep(1.0, 0.97, fract(run));
      gFoam = uLook.y * line * broken * smoothstep(0.26, 0.03, under) * smoothstep(0.0, 0.012, under);
      // the last of it along the water's edge, as wide on a flat as on a steep shore
      vec2 off = vec2(0.09, 0.0);
      float fall = length(vec2(texture2D(uBed, onSheet(vAt.xz + off)).r - texture2D(uBed, onSheet(vAt.xz - off)).r, texture2D(uBed, onSheet(vAt.xz + off.yx)).r - texture2D(uBed, onSheet(vAt.xz - off.yx)).r)) / 0.18;
      float ashore = under / max(fall, 0.16);
      float lap = 0.075 + 0.035 * sin(uTime * 0.8 + vnoise(at * 0.4) * 9.0);
      float torn = vnoise(at * mat2(2.6, 1.5, -1.5, 2.6)) * 0.6 + vnoise(at * mat2(5.0, -3.3, 3.3, 5.0) + uTime * 0.15) * 0.4;
      gFoam = max(gFoam, (0.35 + 0.65 * uLook.y) * smoothstep(lap + 0.06, lap - 0.03, ashore) * smoothstep(0.32, 0.55, torn));
      // over a flat the swell runs on as rollers, one after the other
      vec2 roll = vec2(dot(at, vec2(0.34, 0.94)), dot(at, vec2(0.94, -0.34)));
      float crest_ = fract(roll.x * 0.42 + vnoise(roll * vec2(0.3, 0.5)) * 1.7 - uTime * 0.11);
      gFoam = max(gFoam, uLook.y * 0.85 * smoothstep(0.80, 0.93, crest_) * smoothstep(1.0, 0.95, crest_) * smoothstep(0.38, 0.62, vnoise(roll * vec2(0.9, 0.7) + 5.0)) * smoothstep(0.12, 0.05, fall) * smoothstep(0.012, 0.028, under) * smoothstep(0.11, 0.07, under));
      // white horses far out: short curved streaks across the wind
      float horse = vnoise(wind_ * vec2(0.9, 3.6) + vec2(uTime * 0.05, bend + uTime * 0.5)) * 0.85 + vnoise(wind_ * vec2(2.2, 7.0) + 4.0) * 0.15;
      gFoam = max(gFoam, uLook.y * 0.36 * smoothstep(0.7, 0.9, horse) * smoothstep(0.48, 0.72, long_) * smoothstep(0.12, 0.3, under) * mix(0.35, 1.0, near_));
      // weed on water that stands
      float mat_ = vnoise(at * 0.42 + 11.0) * 0.6 + vnoise(at * 1.7) * 0.3 + vnoise(at * 6.0) * 0.1;
      gWeed = uLook.z * smoothstep(0.56, 0.62, mat_ + 0.1 * smoothstep(0.2, 0.0, under)) * (1.0 - vSide);
      float fleck = vnoise(at * 14.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05, 0.11, 0.02), vec3(0.16, 0.24, 0.05), fleck), gWeed * 0.92);
      diffuseColor.a = max(diffuseColor.a, gWeed * 0.95);
      gCrest *= 1.0 - gWeed;
      // the whirlpool: arms of foam wound into the dark
      vec2 to = vAt.xz - uWhirl.xy;
      float away = length(to) / uWhirl.z;
      if (away < 1.6 && uSpin > 0.01) {
        float wind = atan(to.y, to.x) * 3.0 + 7.0 * log(away + 0.06) + uTime * 1.7;
        float arm = smoothstep(0.1, 0.95, sin(wind + vnoise(at * 1.2) * 1.6)) * smoothstep(1.6, 0.6, away) * smoothstep(0.08, 0.3, away);
        gFoam = max(gFoam, uSpin * arm * (0.45 + 0.55 * w3));
        diffuseColor.rgb *= 1.0 - uSpin * 0.75 * smoothstep(1.1, 0.1, away);
        diffuseColor.a = mix(diffuseColor.a, 1.0, uSpin);
      }
      if (vSide > 0.5) {
        // the cut face: light at the top, dark at the foot, the surface a bright line on it
        float down = uSea - vAt.y;
        diffuseColor.rgb = mix(uShallow, uDeep, smoothstep(0.0, 0.3, down)) * 0.9;
        diffuseColor.a = 0.9;
        gFoam = 0.7 * smoothstep(0.014, 0.004, down);
        gCrest = 0.0;
      }
      diffuseColor.a = max(diffuseColor.a, gFoam);`],
      ['emissivemap_fragment', /* glsl */ `
      totalEmissiveRadiance += uSkyCol * (0.05 + 0.08 * w1 + 0.10 * gCrest) * (1.0 - gWeed) + uSunCol * gCrest * gCrest * 0.14 * (1.0 - uRain);
      totalEmissiveRadiance += (uSkyCol + uSunCol) * gFoam * 0.36;
      if (uRain > 0.01 && vSide < 0.5) {
        vec2 cell = floor(at * 2.2);
        float beat = fract(uTime * 1.3 + hash(cell) * 7.0);
        float ring = abs(length(fract(at * 2.2) - 0.5) - beat * 0.45);
        totalEmissiveRadiance += uSkyCol * uRain * 0.4 * smoothstep(0.07, 0.0, ring) * (1.0 - beat);
      }`],
    ],
  );
}

export function laySea(land: Land, u: Skylight, mesh: AddMesh, own: Own): Wonder {
  const { sea } = land.recipe;
  if (!sea) return {};
  const spin = { value: sea.whirl ? 1 : 0 };
  const it = mesh(seaMesh(land, Boolean(sea.whirl)), own(seaMaterial(land, sea, u, own(beds(land)), spin)));
  // (its heights are the shader's)
  it.frustumCulled = false;
  it.renderOrder = 1;
  return {
    stage(facts) {
      spin.value = sea.whirl && !facts.includes(sea.whirl.until) ? 1 : 0;
    },
  };
}
