// Furniture of the Deep Vaults' rooms (generated floors only; no written quest places any):
// a fountain, a broken statue, a standing candelabrum and a stack of crates and barrels. Built
// from the shared kit parts like the rest (furniture.ts lists them in FURNITURE): long side L along
// X, short side S, the back against the wall at -Z, cached per size and variant.

import * as THREE from 'three';
import type { FlameSpec } from './flame';
import { addCandle, chipBlock, cyl, lathe, mtx, rbox, rock, sphere, T, torus, tube, type Kit } from './kit';
import { rng } from '../../lib/math';

// ---------------------------------------------------------------- fountain

/** A round stone basin of dark water, a column with a small bowl spilling into it. */
export function buildFountain(k: Kit, _L: number, S: number, v: number) {
  const r = rng(8100 + v * 7);
  const sc = Math.min(S, 1.6);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const s = k.seg(10, 16, 22);
  // the basin: a low wall, its lip, and the floor inside
  k.add(
    'stonePale',
    lathe(
      [
        [0.42, 0],
        [0.44, 0.03],
        [0.43, 0.2],
        [0.46, 0.22],
        [0.46, 0.27],
        [0.37, 0.27],
        [0.36, 0.25],
        [0.36, 0.07],
        [0, 0.07],
      ],
      s,
    ),
  );
  k.add('water', T(new THREE.CircleGeometry(0.36, s), 0, 0.2, 0, -Math.PI / 2), { uv: 2 });
  // the column and its bowl
  k.add(
    'stone',
    lathe(
      [
        [0.11, 0.07],
        [0.09, 0.13],
        [0.065, 0.2],
        [0.06, 0.52],
        [0.08, 0.56],
        [0.05, 0.6],
      ],
      s,
    ),
  );
  k.add(
    'stonePale',
    lathe(
      [
        [0, 0.58],
        [0.17, 0.6],
        [0.21, 0.66],
        [0.2, 0.68],
        [0.16, 0.65],
        [0, 0.64],
      ],
      s,
    ),
  );
  k.add('water', T(new THREE.CircleGeometry(0.16, s), 0, 0.655, 0, -Math.PI / 2));
  // four thin falls from the bowl's lip to the basin
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    k.add('glass', T(cyl(0.012, 0.02, 0.45, 5, true), Math.cos(a) * 0.215, 0.43, Math.sin(a) * 0.215), { shadow: false });
  }
  if (v === 1) {
    // moss creeping up the basin
    for (let i = 0; i < 5; i++) {
      const a = r() * Math.PI * 2;
      k.add('paint|#3d4a24|0.95|0', T(rock(i + 40, 0.05, 0, 0.4), Math.cos(a) * 0.45, 0.04 + r() * 0.1, Math.sin(a) * 0.45, 0, 0, 0, 1, 0.6, 1));
    }
  } else if (v === 2) {
    // a cracked rim: a broken piece lying beside it
    k.add('stonePale', T(chipBlock(k, 0.16, 0.06, 0.09, 33, 0.02), 0.5, 0.03, 0.18, 0.2, 0.7, 0.1));
    k.add('soot', T(rbox(k, 0.012, 0.18, 0.004, 0.002), 0.3, 0.14, 0.33, 0, -0.85, 0.2));
  }
  k.pop();
}

// ---------------------------------------------------------------- broken statue

/** A robed figure on a plinth, broken off at the chest (or at the knees), its pieces at its feet. */
export function buildBrokenStatue(k: Kit, _L: number, S: number, v: number) {
  const r = rng(8200 + v * 13);
  const sc = Math.min(S, 1.5);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const s = k.seg(8, 12, 16);
  const C = 'sp:carved';
  // plinth
  k.add('stoneWarm', T(chipBlock(k, 0.56, 0.12, 0.56, v + 61, 0.02), 0, 0.06, 0));
  k.add('stonePale', T(chipBlock(k, 0.46, 0.16, 0.46, v + 62, 0.015), 0, 0.2, 0));
  const top = v === 2 ? 0.48 : 0.86;
  // the robe up to the break, the break a jagged lump
  k.add(
    C,
    lathe(
      [
        [0.17, 0.28],
        [0.16, 0.36],
        [0.13, 0.6],
        [0.12, top],
      ],
      s,
    ),
    { uv: 1.8 },
  );
  k.add(C, T(rock(v + 70, 0.13, 1, 0.45), 0, top, 0, 0, 0, 0, 1, 0.35, 1));
  // a cord at the waist, hanging ends over the robe
  k.add(C, T(torus(0.128, 0.012, 4, s), 0, 0.6, 0, Math.PI / 2));
  k.add(C, T(cyl(0.012, 0.01, 0.16, 5), 0.05, 0.52, 0.13, 0.1, 0, 0.1));
  // feet under the hem
  for (const sx of [-1, 1]) k.add(C, T(rbox(k, 0.06, 0.04, 0.09, 0.015), sx * 0.06, 0.3, 0.12));
  if (v !== 2) {
    // an arm folded across the chest, the other gone
    k.add(C, T(cyl(0.035, 0.04, 0.2, 8), -0.02, 0.74, 0.11, 0, 0, Math.PI / 2 - 0.3));
  }
  // what fell: the head (and in variant 2 the torso) on the floor in front
  k.add(C, T(sphere(0.075, s, s - 4), 0.24 + r() * 0.06, 0.07, 0.26, 0.4, r() * 6, 1.2, 1, 1.1, 0.95));
  if (v === 2) k.add(C, T(cyl(0.12, 0.13, 0.34, s), -0.18, 0.12, 0.3, 0, 0.3, Math.PI / 2));
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    k.add('stonePale', T(rock(i + 80 + v, 0.03 + r() * 0.025, 0, 0.35), Math.cos(a) * 0.36, 0.02, Math.sin(a) * 0.36));
  }
  k.pop();
}

// ---------------------------------------------------------------- candelabrum

/** A tall iron candle stand on three feet, its arms holding candles: lit, it gives a warm light. */
export function buildCandelabrum(k: Kit, _L: number, S: number, v: number): { flames: FlameSpec[]; light: THREE.Vector3 } {
  const sc = Math.min(S, 1.4);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const s = k.seg(6, 8, 10);
  const H = 1.05;
  // feet and shaft
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const P = (rr: number, y: number): [number, number, number] => [Math.cos(a) * rr, y, Math.sin(a) * rr];
    k.add('blackiron', tube([P(0.02, 0.16), P(0.12, 0.07), P(0.2, 0.02), P(0.23, 0.03)], 0.012, k.seg(6, 10, 12), 4));
  }
  k.add('blackiron', T(cyl(0.016, 0.022, H - 0.14, s), 0, 0.14 + (H - 0.14) / 2, 0));
  for (const y of [0.18, 0.55, H - 0.02]) k.add('blackiron', T(sphere(0.03, s, 5), 0, y, 0, 0, 0, 0, 1, 0.7, 1));
  // arms: a ring of cups, the middle candle tallest
  const flames: FlameSpec[] = [];
  const arms = v === 0 ? 2 : v === 1 ? 3 : 4;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 0.17;
    const z = Math.sin(a) * 0.17;
    k.add(
      'blackiron',
      tube(
        [
          [0, H - 0.12, 0],
          [x * 0.6, H - 0.12, z * 0.6],
          [x, H - 0.06, z],
        ],
        0.008,
        6,
        4,
      ),
    );
    k.add('blackiron', T(cyl(0.03, 0.018, 0.02, s), x, H - 0.05, z));
    flames.push(addCandle(k, x, H - 0.04, z, 0.08 + (i % 2) * 0.03, 0.014, v === 2 ? 'waxRed' : 'wax'));
  }
  k.add('blackiron', T(cyl(0.035, 0.02, 0.025, s), 0, H, 0));
  flames.push(addCandle(k, 0, H + 0.01, 0, 0.13, 0.016));
  k.add('blackiron', T(torus(0.17, 0.006, 4, k.seg(10, 16, 20)), 0, H - 0.1, 0, Math.PI / 2));
  k.pop();
  return { flames: flames.map((f) => ({ ...f, x: f.x * sc, y: f.y * sc, z: f.z * sc })), light: new THREE.Vector3(0, (H + 0.2) * sc, 0) };
}

// ---------------------------------------------------------------- crate stack

/** Crates and barrels stacked against a wall (one tile, or two along it). */
export function buildCrateStack(k: Kit, L: number, _S: number, v: number) {
  const r = rng(8400 + v * 17 + L * 5);
  const crate = (x: number, y: number, z: number, sz: number, yaw: number) => {
    k.push(mtx(x, y, z, 0, yaw, 0));
    k.add('woodLight', T(rbox(k, sz - 0.02, sz - 0.02, sz - 0.02, 0.008), 0, sz / 2, 0), { uv: 1.6 });
    const b = 0.03;
    // edge slats on the front and the top
    for (const a of [-1, 1]) {
      k.add('wood', T(rbox(k, sz, b, b, 0.004), 0, sz / 2 + (a * (sz - b)) / 2, sz / 2 - b / 2 + 0.004));
      k.add('wood', T(rbox(k, b, sz, b, 0.004), (a * (sz - b)) / 2, sz / 2, sz / 2 - b / 2 + 0.004), { swap: true });
      k.add('wood', T(rbox(k, sz, b, b, 0.004), 0, sz - b / 2 + 0.004, (a * (sz - b)) / 2));
    }
    k.add('wood', T(rbox(k, Math.SQRT2 * (sz - 2 * b), b * 0.8, 0.012, 0.003), 0, sz / 2, sz / 2 + 0.002, 0, 0, Math.PI / 4));
    k.pop();
  };
  const barrel = (x: number, z: number, h = 0.5, rad = 0.16) => {
    const seg = k.seg(8, 12, 16);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 4; i++) pts.push([rad + 0.03 * Math.sin((i / 4) * Math.PI), (i / 4) * h]);
    k.add('woodLight', T(lathe(pts, seg), x, 0, z), { swap: true });
    k.add('wood', T(cyl(rad, rad, 0.015, seg), x, h - 0.008, z));
    for (const t of [0.15, 0.85]) {
      const rr = rad + 0.03 * Math.sin(t * Math.PI) + 0.004;
      k.add('blackiron', T(cyl(rr, rr, 0.022, seg, true), x, t * h, z));
    }
  };
  const W = L * 0.9;
  // a big crate at the back, a smaller one on it, a barrel beside them
  crate(-W / 2 + 0.24, 0, -0.1, 0.44, (r() - 0.5) * 0.2);
  crate(-W / 2 + 0.22, 0.44, -0.12, 0.3, (r() - 0.5) * 0.6);
  barrel(-W / 2 + 0.62 > W / 2 - 0.18 ? W / 2 - 0.18 : -W / 2 + 0.62, 0.12);
  if (L >= 2) {
    crate(0.45, 0, -0.08, 0.4, (r() - 0.5) * 0.3);
    if (v !== 0) barrel(0.62, 0.22, 0.42, 0.13);
    if (v === 2) crate(0.42, 0.4, -0.1, 0.28, 0.4);
  }
  // a sack slumped against the pile
  if (v !== 1) k.add('cloth|#8a7550', T(sphere(0.14, k.seg(6, 9, 12), 6), -W / 2 + 0.2, 0.1, 0.24, 0, r() * 3, 0, 1, 0.75, 0.85));
}
