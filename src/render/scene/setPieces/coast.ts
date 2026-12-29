// The Wrack Coast's set pieces: a ship that stands upright in a whirlpool, the wreckers' false lights, a chapel
// with the sea and the drowned round it, a hulk on her side, a mile of rope, a crab's hole.

import * as THREE from 'three';
import type { Board } from '../../../engine/board';
import type { Mason } from '../../models/buildings';
import { limb, lumpy } from '../../models/nature';
import type { Kit } from '../instances';
import type { SetPiece, Stage } from '../setPieces';

type P = readonly [number, number, number];
const TAU = Math.PI * 2;
const PLANK = ['#8a7a62', '#7c6c55', '#948468'];

// ---- the Patience

/** Half the width of her deck at row `y`, round all her floor with a little to spare; 0 past her ends. */
function shipShape(b: Board): { mid: number; bow: number; stern: number; half(y: number): number } {
  const rows: number[] = [];
  let [bow, stern] = [b.h, 0];
  const mid = b.w / 2;
  for (let y = 0; y < b.h; y++) {
    let most = 0;
    for (let x = 0; x < b.w; x++) if (b.region[y * b.w + x] >= 0) most = Math.max(most, Math.abs(x - mid), Math.abs(x + 1 - mid));
    rows.push(most);
    if (most) [bow, stern] = [Math.min(bow, y), y + 1];
  }
  const at = (y: number) => rows[Math.max(bow, Math.min(stern - 1, Math.floor(y)))];
  return {
    mid,
    bow,
    stern,
    // the widest of what lies within a tile, evened out, so that no corner of the floor pokes through
    half: (y) => {
      let sum = 0;
      for (let k = -4; k <= 4; k++) sum += Math.max(at(y + k * 0.3), at(y + k * 0.3 - 0.8), at(y + k * 0.3 + 0.8));
      return sum / 9 + 0.3;
    },
  };
}

/** Her hull, rails and ragged masts, round a deck that is the board's floor. */
function patience({ b, put }: Stage) {
  const { mid, bow, stern, half } = shipShape(b);
  const step = 1;
  const inside = (x: number, y: number) => b.region[Math.floor(y) * b.w + Math.floor(x)] >= 0;
  for (let y = bow - 1; y < stern + 1; y += step)
    for (const s of [-1, 1]) {
      const [a, z] = [y, y + step];
      const [wa, wz] = [half(a), half(z)];
      const cx = mid + (s * (wa + wz)) / 2;
      put(cx, y + step / 2, (m) => {
        const at = (yy: number, w: number): [number, number] => [mid + s * w - cx, yy - y - step / 2];
        const [xa, za] = at(a, wa);
        const [xz, zz] = at(z, wz);
        // strakes, down into the water, each a little further in
        for (let i = 0; i < 6; i++) {
          const [out, y0] = [-0.1 * i * i * 0.35 * s, 0.02 - i * 0.24];
          m.paint('paint', limb([[xa + out, y0, za], [xz + out, y0, zz]], () => 0.13, 5, 1), i % 2 ? '#4c3c30' : '#584636', '#2c241e');
        }
        // her rail: posts, two bars, a cap
        for (const t of [0.25, 0.75]) m.slab('paint', 0.07, 0.42, 0.07, xa + (xz - xa) * t, 0.21, za + (zz - za) * t, '#5c4a3a');
        m.paint('paint', limb([[xa, 0.24, za], [xz, 0.24, zz]], () => 0.028, 5, 1), '#6b5846');
        m.paint('paint', limb([[xa, 0.44, za], [xz, 0.44, zz]], () => 0.05, 6, 1), '#8a7258', '#5c4a3a');
      });
    }
  // the deck between her floor and her rail
  for (let y = bow - 1; y < stern + 1; y += 0.5)
    for (const s of [-1, 1]) {
      const w = half(y + 0.25);
      let from = 0;
      while (from < w && inside(mid + s * (from + 0.1), Math.min(b.h - 1, Math.max(0, y + 0.25)))) from += 0.5;
      if (w - from > 0.05) put(mid + s * ((from + w) / 2), y + 0.25, (m) => m.slab('paint', w - from, 0.08, 0.485, 0, -0.05, 0, PLANK[Math.floor(m.r() * 3)]));
    }
  for (const [end, dir] of [[bow - 1, -1], [stern + 1, 1]] as const) {
    const w = half(end);
    put(mid, end, (m) => {
      const curve: P[] = [-1, -0.6, 0, 0.6, 1].map((t) => [t * w, 0, dir * (1 - t * t) * (dir < 0 ? 2.4 : 0.8)] as const);
      const raised = (y: number): P[] => curve.map(([x, , z]) => [x, y, z] as const);
      for (let i = 0; i < 6; i++) m.paint('paint', limb(raised(0.02 - i * 0.24).map(([x, y, z]) => [x * (1 - i * 0.02), y, z * (1 - i * 0.05)] as const), () => 0.13, 5, 10), i % 2 ? '#4c3c30' : '#584636', '#2c241e');
      m.paint('paint', limb(raised(0.24), () => 0.028, 5, 10), '#6b5846');
      m.paint('paint', limb(raised(0.44), () => 0.055, 6, 10), '#8a7258', '#5c4a3a');
      const deck = new THREE.Shape([[-w, 0], [-0.6 * w, 0.64], [0, 1], [0.6 * w, 0.64], [w, 0]].map(([x, t]) => new THREE.Vector2(x, dir * t * (dir < 0 ? 2.4 : 0.8))));
      m.paint('paint', new THREE.ShapeGeometry(deck).rotateX(Math.PI / 2).scale(1, 1, 1).translate(0, -0.02, 0).rotateZ(dir < 0 ? 0 : 0), PLANK[0]);
      if (dir < 0) {
        // the bowsprit, and the woman who looks ahead under it
        m.paint('paint', limb([[0, 0.2, -1.6], [0, 0.9, -4.6]], (t) => 0.13 - t * 0.07, 7, 2), '#7a6450', '#4c3c30');
        m.paint('paint', limb([[0, -0.5, -2.4], [0, -0.1, -2.75], [0, 0.25, -2.85]], (t) => 0.2 - t * 0.07, 8, 5), '#b8a684', '#7c6c50');
        m.paint('paint', new THREE.SphereGeometry(0.13, 9, 7).translate(0, 0.42, -2.9), '#c8b694');
        m.paint('paint', lumpy(new THREE.SphereGeometry(0.17, 8, 6), 0.2, 4).scale(1, 1, 0.8).translate(0, 0.45, -2.82), '#6c4a34');
      } else
        for (const x of [-0.7, 0.7]) {
          m.slab('paint', 0.06, 0.9, 0.06, x * w, 0.45, 0.45, '#4c3c30');
          m.box('window', 0.2, 0.26, 0.2, x * w, 1.02, 0.45);
          m.paint('paint', new THREE.ConeGeometry(0.2, 0.18, 4).rotateY(Math.PI / 4).translate(x * w, 1.24, 0.45), '#2c2620');
          m.lights.push({ x: x * w, y: 1, z: 0.2, color: 0xffb060, intensity: 2.6, fire: true });
        }
    });
  }
  // three masts where her props stand, their yards askew and what is left of the sails
  for (const [x, y, h, lean] of [[11.5, 6.5, 6.4, -0.05], [12.5, 13.5, 7.6, 0.03], [11.5, 19.5, 5.6, 0.07]])
    put(
      x,
      y,
      (m) => {
        const up = (t: number): P => [lean * h * t, h * t, lean * h * t * 0.5];
        m.paint('paint', limb([up(0), up(0.5), up(1)], (t) => 0.2 - t * 0.1, 9, 5), '#84705a', '#4c3c30');
        for (const t of [0.1, 0.32]) m.add('iron', new THREE.CylinderGeometry(0.21, 0.21, 0.07, 9).translate(...up(t)));
        for (const [t, w, tilt] of [[0.62, 2.7, 0.08], [0.86, 1.8, -0.12]] as const) {
          const [px, py, pz] = up(t);
          const turned = (g: THREE.BufferGeometry) => g.rotateZ(tilt).rotateY(0.18).translate(px, py, pz);
          m.paint('paint', turned(new THREE.CylinderGeometry(0.05, 0.05, w * 2, 6).rotateZ(Math.PI / 2)), '#6b5846');
          const n = Math.round(w * 5);
          for (let i = 0; i < n; i++) {
            if (m.r() < 0.28) continue;
            const long = 0.35 + m.r() * h * 0.17;
            m.paint('paint', turned(new THREE.PlaneGeometry((w * 1.9) / n, long, 1, 3).rotateX(0.12 + m.r() * 0.2).translate(((i + 0.5) / n - 0.5) * w * 1.9, -long / 2, 0.06)), '#a8a290', '#6c6c64', 0.12);
          }
        }
        // stays, down to her rails
        for (const s of [-1, 1]) for (const dz of [-1.6, 1.6]) m.paint('paint', limb([up(0.8), [s * (half(y) - 0.1) + (mid - x), 0.45, dz]], () => 0.014, 4, 1), '#3c342c');
      },
      { reach: 6 },
    );
}

/** The sea turned round her: low at her sides, higher the further out, with foam drawn out in arms. */
function whirlpool(k: Kit, b: Board) {
  const [rings, spokes] = [44, 96];
  const [hw, hh] = [b.w / 2, b.h / 2];
  const pos: number[] = [];
  const out: number[] = [];
  const index: number[] = [];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let i = 0; i <= rings; i++) {
    const rho = 0.55 + (i / rings) ** 1.7 * 5;
    for (let j = 0; j <= spokes; j++) {
      const a = (j / spokes) * TAU;
      const swell = Math.sin(a * 3 + rho * 5) * 0.09 * Math.min(1, rho - 0.5);
      pos.push(Math.cos(a) * rho * (hw - 1), -1.05 + 2.5 * smooth(Math.min(1, Math.max(0, (rho - 0.95) / 1.5))) + swell, Math.sin(a) * rho * hh);
      out.push(rho);
      if (i < rings && j < spokes) {
        const p = i * (spokes + 1) + j;
        index.push(p, p + 1, p + spokes + 1, p + 1, p + spokes + 2, p + spokes + 1);
      }
    }
  }
  const geo = k.geo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const time = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.1, envMapIntensity: 1.2, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSea = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOut;\nvarying float vOut;\nvarying vec2 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOut = aOut;\nvSea = position.xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOut;\nvarying vec2 vSea;\nuniform float uSea;').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  float turn = atan(vSea.y, vSea.x);
  // the arms wind in, faster the nearer the ship
  float wind = log(vOut) * 7.0;
  float a = sin(turn * 5.0 + wind + uSea * 1.1);
  float b = sin(turn * 13.0 + wind * 2.3 + uSea * 2.0 + sin(vOut * 9.0) * 0.8);
  float c = sin(turn * 31.0 + wind * 4.1 + uSea * 2.9);
  float lace = smoothstep(0.35, 1.0, a * 0.6 + b * 0.35 + c * 0.22);
  // against her side it boils (under her keel nobody sees it but through the holds)
  float near = smoothstep(1.3, 1.0, vOut) * smoothstep(0.8, 0.95, vOut);
  // broken up into bubbles and streaks
  vec2 p = vec2(turn * 26.0, wind * 3.0 + uSea * 2.4);
  float fine = sin(p.x + sin(p.y * 1.3) * 1.7) * sin(p.y + sin(p.x * 0.7 + uSea) * 1.9) + 0.6 * sin(vSea.x * 9.0 + sin(vSea.y * 7.0 + uSea) * 2.0) * sin(vSea.y * 11.0 - uSea);
  float foam = clamp((lace * (0.3 + 0.7 * smoothstep(3.2, 1.0, vOut)) + near * (0.5 + 0.3 * b)) * (0.62 + 0.42 * fine), 0.0, 0.9);
  vec3 sea = mix(vec3(0.03, 0.13, 0.17), vec3(0.09, 0.34, 0.38), smoothstep(-0.8, 0.9, a) * smoothstep(4.0, 1.0, vOut));
  diffuseColor.rgb = mix(sea, vec3(0.78, 0.88, 0.88), foam);
}`,
    );
  };
  m.customProgramCacheKey = () => 'whirlpool';
  const sheet = new THREE.Mesh(geo, k.wear(m));
  sheet.name = 'whirlpool';
  sheet.receiveShadow = true;
  sheet.userData.noAO = true;
  k.group.add(sheet);
  return (t: number) => void (time.value = t);
}

// ---- lesser scenes

/** A wreckers' lamp: a lantern as big as a barrel on a mast of driftwood, its glass one colour. */
const falseLight = (color: string, hex: number) => (m: Mason) => {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    m.paint('paint', limb([[Math.cos(a) * 0.4, -0.05, Math.sin(a) * 0.4], [Math.cos(a) * 0.1, 1.6, Math.sin(a) * 0.1], [Math.cos(a + 2) * 0.12, 2, Math.sin(a + 2) * 0.12]], (t) => 0.055 - t * 0.02, 6, 5), '#8c7c66', '#5a4e40');
  }
  m.paint('paint', new THREE.CylinderGeometry(0.2, 0.24, 0.05, 8).translate(0, 1.72, 0), '#3a322a');
  m.paint('shine', new THREE.CylinderGeometry(0.17, 0.17, 0.42, 10).translate(0, 1.97, 0), color, color, 0.02);
  for (let i = 0; i < 5; i++) m.box('iron', 0.022, 0.44, 0.022, Math.cos((i / 5) * TAU) * 0.18, 1.97, Math.sin((i / 5) * TAU) * 0.18);
  m.add('iron', new THREE.ConeGeometry(0.26, 0.22, 8).translate(0, 2.3, 0));
  m.lights.push({ x: 0, y: 1.9, z: 0.5, color: hex, intensity: 4.5, fire: true });
};

/** A crab's burrow: a rim of thrown-up sand round a black hole, and what it has dragged in. */
function burrow(m: Mason) {
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const s = 0.1 + m.r() * 0.1;
    m.paint('crag', lumpy(new THREE.IcosahedronGeometry(s, 1), 0.3, i + 2).scale(1.3, 0.55, 1).rotateY(-a).translate(Math.cos(a) * (0.44 + m.r() * 0.05), 0.02, Math.sin(a) * (0.44 + m.r() * 0.05)), '#b5a273', '#7c6c48');
  }
  m.paint('paint', new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2).translate(0, 0.012, 0), '#17120c');
  m.paint('paint', new THREE.RingGeometry(0.26, 0.44, 20).rotateX(-Math.PI / 2).translate(0, 0.016, 0), '#4a3c26');
  for (let i = 0; i < 5; i++) {
    const a = 0.6 + i * 1.2;
    m.paint('paint', limb([[Math.cos(a) * 0.5, 0.03, Math.sin(a) * 0.5], [Math.cos(a + 0.35) * 0.62, 0.05, Math.sin(a + 0.35) * 0.62]], () => 0.022, 5, 2), '#e2dac2', '#b8ac8c');
  }
}

/** The sea all round a board that has walls: a sheet from its rim out, dark, with its swell and its white caps. */
function sea(deep: string, crest: string) {
  return (k: Kit, b: Board) => {
    const far = 26;
    const shape = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x * (b.w / 2 + far), y * (b.h / 2 + far))));
    shape.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, y]) => new THREE.Vector2(x * (b.w / 2 - 0.4), y * (b.h / 2 - 0.4)))));
    const time = { value: 0 };
    const m = new THREE.MeshStandardMaterial({ color: deep, roughness: 0.38, metalness: 0.1 });
    const c = new THREE.Color(crest);
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uSea = time;
      shader.uniforms.uRim = { value: new THREE.Vector2(b.w / 2, b.h / 2) };
      shader.uniforms.uCrest = { value: c };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = position.xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;\nuniform float uSea;\nuniform vec2 uRim;\nuniform vec3 uCrest;').replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // three swells crossing, their tops broken up; against the rock it breaks white
  vec2 p = vSea + 0.5 * vec2(sin(vSea.y * 0.9 + uSea * 0.5), sin(vSea.x * 0.7 - uSea * 0.4));
  float s = sin(p.x * 1.1 + p.y * 1.7 + uSea * 0.9) * 0.5 + sin(p.x * 2.3 - p.y * 1.2 - uSea * 0.7) * 0.3 + sin(p.y * 4.1 + p.x * 3.3 + uSea * 1.3) * 0.2;
  vec2 off = max(abs(vSea) - uRim, 0.0);
  float shore = length(off);
  float fine = 0.6 + 0.4 * sin(p.x * 9.0 + sin(p.y * 7.0) * 2.0) * sin(p.y * 11.0 + sin(p.x * 5.0) * 2.0);
  float white = smoothstep(0.62, 0.95, s) * 0.7 + smoothstep(1.1 + 0.4 * s, 0.1, shore) * 0.75;
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + s * 0.45), uCrest, clamp(white * fine, 0.0, 0.9));
}`,
      );
    };
    m.customProgramCacheKey = () => 'sea';
    const sheet = new THREE.Mesh(k.geo(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)), k.wear(m));
    sheet.position.y = 0.06;
    sheet.name = 'sea';
    sheet.receiveShadow = true;
    sheet.userData.noAO = true;
    k.group.add(sheet);
    return (t: number) => void (time.value = t);
  };
}

/** They come up all round the rock, and look at it: heads and shoulders, on time. */
function heads({ b, put, r }: Stage) {
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + r() * 0.1;
    const out = 1.12 + r() * 0.34;
    const [x, y] = [b.w / 2 + Math.cos(a) * (b.w / 2) * out, b.h / 2 + Math.sin(a) * (b.h / 2 + 1.4) * out];
    // (away from the camera, or low before it: none stands between it and the nave)
    if (x > -1 && x < b.w + 1 && y > -1 && y < b.h + 1) continue;
    put(
      x,
      y,
      (m) => {
        const up = m.r() * 0.16;
        m.paint('paint', lumpy(new THREE.SphereGeometry(0.15, 9, 8), 0.05, i).scale(0.9, 1.15, 1).translate(0, 0.24 + up, 0), '#8ca49c', '#4c6460');
        m.paint('paint', lumpy(new THREE.SphereGeometry(0.17, 8, 5, 0, TAU, 0, 1.5), 0.2, i).translate(0, 0.28 + up, -0.02), '#2c3c34', '#1c2a26');
        m.paint('paint', new THREE.CapsuleGeometry(0.12, 0.26, 3, 8).rotateZ(Math.PI / 2).translate(0, 0.03 + up, 0), '#5c746c', '#2c3c3a');
        for (const s of [-1, 1]) m.paint('shine', new THREE.SphereGeometry(0.024, 6, 5).translate(s * 0.055, 0.26 + up, 0.135), '#d8ffe8');
      },
      { turn: Math.atan2(b.w / 2 - x, b.h / 2 - y) },
    );
  }
}

/** What is left of the hulk round her cells: her ribs, high on the side she shows the sky, broken off on the other, her stem and her stump of a mast. */
function hulk({ b, put, isFloor }: Stage) {
  const OAK = ['#6c5540', '#58452f'] as const;
  for (let x = 2; x < b.w - 2; x += 1.5) {
    const c = Math.floor(x);
    const rows = Array.from({ length: b.h }, (_, y) => y).filter((y) => isFloor(c, y));
    if (!rows.length) continue;
    const [top, foot] = [rows[0] - 0.55, rows[rows.length - 1] + 1.55];
    put(x, top, (m) => {
      const h = 2 + m.r() * 0.7;
      m.paint('paint', limb([[0, -0.4, 0.05], [0, 0.5, -0.45], [0, 1.3, -0.5], [0, h, -0.1]], (t) => 0.14 - t * 0.06, 6, 8), ...OAK);
    });
    put(x, foot, (m) => m.paint('paint', limb([[0, -0.4, -0.05], [0, 0.3, 0.3], [0, 0.45 + m.r() * 0.3, 0.42]], (t) => 0.14 - t * 0.05, 6, 5), ...OAK));
  }
  // strakes still nailed along the high side
  for (let x = 6; x < 24; x += 3)
    for (const h of [0.75, 1.15, 1.6])
      put(x + 1.5, 0.05, (m) => m.r() < 0.75 && m.paint('paint', limb([[-1.55, h, -0.08], [1.55, h + (m.r() - 0.5) * 0.1, -0.08]], () => 0.07, 4, 1), ...OAK));
  put(0.9, b.h / 2, (m) => m.paint('paint', limb([[0.6, -0.3, 0], [-0.4, 0.5, 0], [-0.9, 1.8, 0], [-0.8, 2.8, 0]], (t) => 0.26 - t * 0.1, 7, 8), ...OAK));
  put(27.5, -1.4, (m) => {
    m.paint('paint', limb([[-4, 0.35, 0.6], [0, 0.55, 0], [3.4, 0.2, -0.8]], (t) => 0.2 - t * 0.1, 8, 4), '#84705a', '#4c3c30');
    m.paint('paint', limb([[-1.4, 0.3, -1.2], [-1, 0.62, 1.1]], () => 0.07, 6, 2), '#6b5846');
  });
}

/** Four hundred paces of rope still on its trestles, down the whole of the walk. */
function hawsers({ b, put }: Stage) {
  for (let x = 1.5; x < b.w - 4; x += 3) {
    put(x, 9.5, (m) => {
      for (const s of [-1, 1]) m.paint('paint', limb([[0, 0, s * 0.18], [0, 1.25, 0]], () => 0.045, 5, 2), '#5c4632');
      m.slab('paint', 0.09, 0.08, 0.62, 0, 1.24, 0, '#6c543c');
    });
    put(x + 1.5, 9.5, (m) => {
      for (const [z, c] of [[-0.2, '#b89a68'], [0, '#a88a58'], [0.2, '#c4a878']] as const) m.paint('paint', limb([[-1.5, 1.32, z], [0, 1.2 - m.r() * 0.12, z], [1.5, 1.32, z]], () => 0.055, 6, 6), c, '#7c6440');
    });
  }
}

export const COAST_PIECES: Record<string, SetPiece> = {
  // her deck is the board: the sea goes round her, and nothing else is left in the world
  fathom: {
    setting: { floorOf: { corridor: 'planking' }, fogDensity: 0.012, air: 'spray' },
    open: {
      land: { form: 'sunk', skin: 'rock', bank: 4, hill: 0, low: '#0c1c24', high: '#0c1c24', steep: '#0c1c24' },
      dress: undefined,
      trees: {},
      small: [],
      hours: {
        0: { background: 0x8c9aa0, fog: 0x8c9aa0, sky: 0xc8d4dc, key: 0xffdcb4 },
        2: { background: 0x4c5468, fog: 0x4c5468, sky: 0x94a0c8, key: 0xff9a70 },
        3: { background: 0x0f1e30, fog: 0x132436, sky: 0x5c88c4, key: 0xa4c4ff, keyIntensity: 1.6 },
      },
    },
    build: patience,
    live: whirlpool,
  },
  // the shed's roof burned: a grey day comes in, and there is rope to the far end
  ropewalk: { setting: { outside: 'rock', floorOf: { corridor: 'planking', cell: 'planking' }, sky: 0xb4b8c4, hemi: 0.85, keyIntensity: 0.95, fogDensity: 0.012 }, build: hawsers },
  // a rock that is an island twice a day, under the moon, and who stands round it
  saltchapel: {
    setting: { outside: undefined, stone: '#9a9c94', trim: '#74766e', floor: [1.5, 1.55, 1.5], fogDensity: 0.012, sky: 0x8ca4d4, hemi: 0.9, key: 0xc4d6ff, keyIntensity: 1.9, railings: 0 },
    build: heads,
    live: sea('#10262e', '#c4d4d8'),
  },
  brinehall: { setting: { hemi: 0.75, keyIntensity: 0.75, fogDensity: 0.018 } },
  // an old ship on her side on a sandbank: her floors are her planks
  hulk: {
    setting: { wall: 'timber', wallOf: { cell: 'timber', flooded: 'timber', throne: 'panel' }, floorOf: { corridor: 'planking', cell: 'planking', throne: 'planking' }, stone: '#7c6850', trim: '#4c3c2c', floor: [1, 0.98, 0.92], outside: undefined, background: 0x0c1a20, fog: 0x122630, fogDensity: 0.014, sky: 0x8cb0b8, hemi: 0.85, key: 0xc4dce0, keyIntensity: 0.9 },
    build: hulk,
    live: sea('#1c3a3c', '#a8bcb4'),
  },
  // where it goes to ground, and comes up again
  'coast.clawpit': { build: ({ put }) => put(22.5, 11.5, burrow) },
  // a red light, a green and a white, where the altars that feed them stand
  wreckers: {
    build: ({ put }) => {
      put(22.5, 13.4, falseLight('#ff4a30', 0xff5030), { reach: 1 });
      put(3.5, 10.4, falseLight('#4aff7a', 0x4aff80), { reach: 1 });
      put(7.5, 2.4, falseLight('#fff2cc', 0xfff0c8), { reach: 1 });
    },
  },
};
