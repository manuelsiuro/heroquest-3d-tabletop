// The dead city's houses and what stood in its streets: gables with nothing between them, roofs half
// fallen in, burnt frames round their chimneys, corner houses, terraces, arcades, a gateway, a dry
// fountain, a toppled king, walled gardens. Built like buildings.ts (one plot, front to +Z); the
// vale's map lines its streets with them (render/vale/things.ts) and the boards set in those streets
// raise them on their rock (scene/deadStreets.ts).

import * as THREE from 'three';
import type { BuildingMat, Mason } from './buildings';
import { lumpy } from './nature';

export const DEAD_KINDS = ['shell', 'gabled', 'halfroof', 'burnt', 'corner', 'terrace', 'stump', 'arcade', 'arch', 'fountain', 'statue', 'garden'] as const;
export type DeadKind = (typeof DEAD_KINDS)[number];

/** Fallen blocks round a spot. */
export function blocks(m: Mason, n: number, w: number, d: number, size = 0.2, z = 0, mat: BuildingMat = 'stone') {
  for (let i = 0; i < n; i++) {
    const s = size * (0.6 + m.r() * 0.9);
    m.box(mat, s * 1.3, s, s, (m.r() - 0.5) * w, s * 0.35, z + (m.r() - 0.5) * d, [m.r() * 0.6, m.r() * 3, m.r() * 0.5]);
  }
}

interface Face {
  w: number;
  /** Its height from one end (0) to the other (1), before it broke. */
  h: (t: number) => number;
  mat?: BuildingMat;
  thick?: number;
  x?: number;
  z?: number;
  turn?: number;
  /** Openings: middle, foot, width, height (0 foot: a doorway), with a round head when `arched`. */
  holes?: Array<[number, number, number, number]>;
  arched?: boolean;
  /** How ragged its top is. */
  ragged?: number;
}

/** A standing wall: a ragged, stepped top, with windows and doors one sees through. */
export function face(m: Mason, { w, h, mat = 'stone', thick = 0.16, x = 0, z = 0, turn = 0, holes = [], arched = false, ragged = 0.16 }: Face) {
  const n = Math.max(3, Math.round(w / 0.2));
  const tops = Array.from({ length: n }, (_, i) => Math.max(0.07, h((i + 0.5) / n) + (m.r() - 0.5) * ragged));
  const top = (px: number) => tops[Math.min(n - 1, Math.max(0, Math.floor((px / w + 0.5) * n)))];
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -0.06);
  s.lineTo(w / 2, -0.06);
  for (let i = n - 1; i >= 0; i--) {
    s.lineTo(-w / 2 + ((i + 1) / n) * w, tops[i]);
    s.lineTo(-w / 2 + (i / n) * w, tops[i]);
  }
  for (const [mid, foot, hw, hh] of holes) {
    const [a, b, y0, y1] = [mid - hw / 2, mid + hw / 2, foot ? foot : -0.04, foot + hh];
    const head = arched ? hw / 2 : 0;
    if (a < -w / 2 + 0.08 || b > w / 2 - 0.08 || Math.min(top(a), top(mid), top(b)) < y1 + head + 0.07) continue;
    const p = new THREE.Path();
    p.moveTo(a, y0);
    p.lineTo(a, y1);
    if (arched) p.absarc(mid, y1, hw / 2, Math.PI, 0, true);
    p.lineTo(b, y1);
    p.lineTo(b, y0);
    p.closePath();
    s.holes.push(p);
  }
  m.add(mat, new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -thick / 2).rotateY(turn).translate(x, 0, z));
}

const pick = <T>(m: Mason, list: readonly T[]) => list[Math.floor(m.r() * list.length)];
/** What a house was built of. */
const skin = (m: Mason): BuildingMat => pick(m, ['stone', 'stone', 'mossy', 'daub', 'brick'] as const);
/** A wall worn down from one end to the other. */
const slope = (a: number, b: number) => (t: number) => a + (b - a) * t;
/** A gable: eaves, and the rise to its ridge. */
const gable = (eave: number, rise: number) => (t: number) => eave + (1 - Math.abs(t * 2 - 1)) * rise;
const windows = (w: number, y: number, n: number): Array<[number, number, number, number]> => Array.from({ length: n }, (_, i) => [((i + 0.5) / n - 0.5) * w * 0.9, y, 0.2, 0.3]);

function chimney(m: Mason, x: number, z: number, h: number, mat: BuildingMat = 'brick') {
  m.box(mat, 0.3, h, 0.26, x, h / 2, z);
  m.box('stone', 0.38, 0.08, 0.34, x, h, z);
}

/** One slope of a slate roof with part of it gone: strips of it along the ridge, some fallen in. */
function halfSlope(m: Mason, len: number, span: number, y: number, rise: number, side: 1 | -1, keep: number) {
  const n = 6;
  const angle = Math.atan2(rise, span / 2);
  const long = Math.hypot(rise, span / 2) + 0.14;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * len;
    m.box('timber', 0.05, 0.05, long * 0.98, x, y + rise / 2 - 0.05, (side * span) / 4, [side * angle, 0, 0]);
    if ((i + 0.5) / n > keep + (m.r() - 0.5) * 0.25) continue;
    const l = long * (0.8 + m.r() * 0.2);
    m.add('slate', new THREE.BoxGeometry(len / n + 0.01, 0.06, l).translate(0, 0, side * (l / 2)).rotateX(side * angle).translate(x, y + rise + 0.04, 0), 0.9);
  }
}

export const DEAD: Record<DeadKind, (m: Mason, w: number, d: number) => void> = {
  shell: (m, w, d) => {
    const [x, z, mat, tall] = [w / 2 - 0.35, d / 2 - 0.4, skin(m), 0.75 + m.r() * 0.6];
    const back = m.r() < 0.5;
    face(m, { w: x * 2, h: slope(tall * (back ? 1.3 : 0.6), tall), mat, z: -z, holes: windows(x * 2, 0.35, 2) });
    face(m, { w: x * 2, h: slope(tall * 0.4, tall * (back ? 0.5 : 1.15)), mat, z, holes: [[-0.1, 0, 0.36, 0.62], ...windows(x * 2, 0.35, 3).slice(2)] });
    face(m, { w: z * 2, h: slope(tall * 0.9, tall * 0.3), mat, x: -x, turn: Math.PI / 2 });
    face(m, { w: z * 2, h: slope(tall * 0.8, tall * 0.55), mat, x, turn: Math.PI / 2, holes: [[0.1, 0.32, 0.2, 0.28]] });
    m.box('earth', x * 2, 0.05, z * 2, 0, 0.02, 0);
    blocks(m, 7, w * 0.7, d * 0.7, 0.18, 0, mat);
  },
  gabled: (m, w, d) => {
    const [x, z, mat] = [w / 2 - 0.35, d / 2 - 0.45, skin(m)];
    const rise = z * 1.25;
    for (const s of [-1, 1]) {
      const bite = m.r() < 0.4 ? 0.4 + m.r() * 0.2 : 2;
      face(m, { w: z * 2, h: (t) => (t > bite ? 0.7 : gable(1, rise)(t)), mat, x: s * x, turn: Math.PI / 2, holes: [[0, 0.95, 0.2, 0.26], [-0.35, 0.3, 0.2, 0.3], [0.35, 0.3, 0.2, 0.3]], ragged: 0.1 });
    }
    face(m, { w: x * 2, h: slope(0.95, 0.5), mat, z: -z, holes: windows(x * 2, 0.32, 3) });
    face(m, { w: x * 2, h: slope(0.35, 0.85), mat, z, holes: [[0, 0, 0.36, 0.6]] });
    chimney(m, x - 0.02, -z * 0.2, 1 + rise + 0.25);
    for (let i = 0; i < 2; i++) m.box('timber', x * 2, 0.07, 0.07, 0, 0.95 + i * 0.1, (i - 0.5) * z, [0, 0, (m.r() - 0.5) * 0.3]);
    m.box('earth', x * 2, 0.05, z * 2, 0, 0.02, 0);
    blocks(m, 5, w * 0.7, d * 0.6, 0.17, 0, mat);
  },
  halfroof: (m, w, d) => {
    const [x, z, mat] = [w / 2 - 0.35, d / 2 - 0.45, skin(m)];
    const [wall, rise] = [0.95, z * 0.95];
    for (const s of [-1, 1]) face(m, { w: z * 2, h: gable(wall, rise * (s > 0 ? 0.45 : 0.98)), mat, x: s * x, turn: Math.PI / 2, holes: [[0, 0.4, 0.22, 0.3]], ragged: s > 0 ? 0.25 : 0.03 });
    face(m, { w: x * 2, h: slope(wall, wall * 0.9), mat, z: -z, ragged: 0.04 });
    face(m, { w: x * 2, h: slope(wall, wall * 0.75), mat, z, holes: [[-0.3, 0, 0.36, 0.62], [0.45, 0.4, 0.24, 0.28]], ragged: 0.06 });
    halfSlope(m, x * 2 + 0.2, z * 2, wall, rise, 1, 0.45 + m.r() * 0.2);
    halfSlope(m, x * 2 + 0.2, z * 2, wall, rise, -1, 0.7);
    chimney(m, -x + 0.1, -z * 0.4, wall + rise + 0.3);
    blocks(m, 5, w * 0.6, 0.5, 0.16, z + 0.3, mat);
  },
  burnt: (m, w, d) => {
    const [x, z] = [w / 2 - 0.4, d / 2 - 0.45];
    m.box('soot', x * 2 + 0.2, 0.06, z * 2 + 0.2, 0, 0.02, 0);
    for (const s of [-1, 1]) face(m, { w: x * 2, h: slope(0.2, 0.42), mat: 'soot', z: s * z, holes: [] });
    for (let i = 0; i < 9; i++) {
      const [px, pz, h] = [(i % 3 - 1) * x, (Math.floor(i / 3) - 1) * z, 0.5 + m.r() * 0.8];
      if (i !== 4) m.box('char', 0.1, h, 0.1, px, h / 2, pz, [(m.r() - 0.5) * 0.25, 0, (m.r() - 0.5) * 0.25]);
    }
    for (let i = 0; i < 4; i++) m.box('char', 0.09, 0.09, 1.1 + m.r() * 0.7, (m.r() - 0.5) * x * 1.4, 0.3 + m.r() * 0.35, (m.r() - 0.5) * z, [0.35 + m.r() * 0.4, m.r() * 3, 0]);
    chimney(m, x * 0.55, -z * 0.5, 1.75, 'soot');
    m.box('soot', 0.6, 0.45, 0.4, x * 0.55, 0.22, -z * 0.5 + 0.1);
    blocks(m, 6, w * 0.7, d * 0.6, 0.13, 0, 'soot');
  },
  corner: (m, w, d) => {
    // two storeys at the corner, worn down to nothing at both ends
    const [x, z, mat, tall] = [w / 2 - 0.3, d / 2 - 0.35, skin(m), 1.75 + m.r() * 0.5];
    const wear = (t: number) => tall * (t < 0.3 ? 1 : 1 - ((t - 0.3) / 0.7) * 0.85);
    face(m, { w: x * 2, h: wear, mat, z, holes: [...windows(x * 2, 1.12, 4), [-x + 0.42, 0, 0.34, 0.68], ...windows(x * 2, 0.4, 4).slice(1)] });
    face(m, { w: z * 2, h: (t) => wear(1 - t), mat, x: -x, turn: Math.PI / 2, holes: [...windows(z * 2, 1.12, 3), ...windows(z * 2, 0.4, 3)] });
    face(m, { w: x * 1.3, h: slope(0.7, 0.2), mat, x: -x * 0.35, z: -z });
    for (let i = 0; i < 4; i++) m.box('timber', 0.07, 0.07, z * (0.7 + m.r()), -x + 0.35 + i * 0.36, 0.98, z * 0.45);
    m.box('earth', x * 2, 0.05, z * 2, 0, 0.02, 0);
    blocks(m, 8, w * 0.6, d * 0.6, 0.18, 0, mat);
  },
  terrace: (m, w, d) => {
    // three narrow houses under one row of gables, seen from the street
    const [x, z, mat] = [w / 2 - 0.2, d / 2 - 0.45, skin(m)];
    const each = (x * 2) / 3;
    for (let i = 0; i < 3; i++) {
      const cx = -x + (i + 0.5) * each;
      const worn = m.r();
      face(m, { w: each - 0.02, h: worn < 0.35 ? slope(0.9, 0.3) : gable(1.15, 0.6), mat: i === 1 && mat !== 'daub' ? 'daub' : mat, x: cx, z, holes: [[-0.1, 0, 0.28, 0.56], [0, 0.92, 0.2, 0.28]], ragged: 0.07 });
      face(m, { w: z * 2, h: slope(0.6 + worn * 0.4, 1.05), mat, x: cx - each / 2, turn: Math.PI / 2 });
    }
    face(m, { w: z * 2, h: slope(1, 0.5), mat, x, turn: Math.PI / 2 });
    face(m, { w: x * 2, h: (t) => 0.75 + Math.sin(t * 9) * 0.3, mat, z: -z });
    chimney(m, -x + each, -z * 0.3, 1.7);
    m.box('earth', x * 2, 0.05, z * 2, 0, 0.02, 0);
    blocks(m, 6, w * 0.8, d * 0.5, 0.16, 0, mat);
  },
  stump: (m) => {
    // what is left of a tower: a broken ring, highest at the back
    m.add('stone', new THREE.CylinderGeometry(0.86, 1, 0.5, 14, 1, true).translate(0, 0.25, 0));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const h = 0.12 + Math.max(0, Math.cos(a - Math.PI + 0.7)) * 1.5 + m.r() * 0.22;
      m.box('stone', 0.42, h, 0.24, Math.sin(a) * 0.78, 0.48 + h / 2, Math.cos(a) * 0.78, [0, a, 0]);
    }
    m.add('earth', new THREE.CylinderGeometry(0.7, 0.7, 0.04, 14).translate(0, 0.42, 0));
    blocks(m, 12, 2.4, 1.4, 0.24, 1);
  },
  arcade: (m, w) => {
    // a covered walk without its cover: a row of arches, one end down
    const n = Math.round(w / 0.8);
    const each = (w - 0.3) / n;
    face(m, { w: w - 0.2, h: (t) => (t < 0.72 ? 1.28 : 1.28 - (t - 0.72) * 3.6), mat: 'stone', thick: 0.22, holes: Array.from({ length: n }, (_, i) => [((i + 0.5) / n - 0.5) * (w - 0.3), 0, each * 0.62, 0.62]), arched: true, ragged: 0.12 });
    for (let i = 0; i <= n; i++) m.box('stone', 0.24, 0.12, 0.32, (i / n - 0.5) * (w - 0.3), 0.05, 0);
    for (let i = 0; i < 2; i++) m.add('stone', new THREE.CylinderGeometry(0.1, 0.12, 0.6, 8).rotateZ(1.4).rotateY(m.r() * 3).translate(w * (0.2 + i * 0.16), 0.1, 0.4 + i * 0.1));
    blocks(m, 6, w * 0.8, 0.8, 0.17, 0.2);
  },
  arch: (m) => {
    // a gateway across the street: open along Z
    face(m, { w: 3.3, h: (t) => (t < 0.8 ? 2.05 + (t > 0.3 && t < 0.62 ? 0.28 : 0) : 1.25), thick: 0.55, holes: [[0, 0, 1.6, 0.85]], arched: true, ragged: 0.14 });
    for (const s of [-1, 1]) m.box('stone', 0.52, 1.2, 0.8, s * 1.26, 0.6, 0);
    blocks(m, 6, 3, 1, 0.2, 0.5);
  },
  fountain: (m) => {
    m.add('stone', new THREE.CylinderGeometry(1.5, 1.6, 0.1, 16).translate(0, 0.05, 0));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      // one block of the rim has gone
      if (i !== 4) m.box('mossy', 0.56, 0.36, 0.16, Math.sin(a) * 1.05, 0.26, Math.cos(a) * 1.05, [0, a, 0]);
    }
    m.add('earth', new THREE.CylinderGeometry(1, 1, 0.05, 16).translate(0, 0.13, 0));
    m.add('stone', new THREE.CylinderGeometry(0.13, 0.24, 0.95, 9).translate(0, 0.55, 0));
    m.add('stone', new THREE.CylinderGeometry(0.52, 0.16, 0.2, 12).translate(0, 1, 0));
    m.add('mossy', new THREE.CylinderGeometry(0.42, 0.42, 0.03, 12).translate(0, 1.1, 0));
    m.add('stone', lumpy(new THREE.SphereGeometry(0.16, 8, 6), 0.2, 3).scale(1, 1.4, 1).translate(0, 1.26, 0));
  },
  statue: (m) => {
    // a king off his plinth: the feet still on it, the rest lying in the street
    m.box('stone', 1.1, 0.16, 1.1, 0, 0.08, 0);
    m.box('stone', 0.8, 0.62, 0.8, 0, 0.46, 0);
    m.box('stone', 0.92, 0.1, 0.92, 0, 0.8, 0);
    for (const s of [-1, 1]) m.add('mossy', new THREE.CylinderGeometry(0.08, 0.1, 0.24 + (s + 1) * 0.12, 7).translate(s * 0.13, 0.95 + (s + 1) * 0.06, 0));
    const lying = (g: THREE.BufferGeometry) => g.rotateZ(1.5).rotateY(-0.5).translate(1.35, 0.2, 0.85);
    m.add('mossy', lying(new THREE.CylinderGeometry(0.25, 0.32, 0.95, 9)));
    m.add('mossy', lying(new THREE.CylinderGeometry(0.31, 0.22, 0.24, 9).translate(0, 0.56, 0)));
    m.add('mossy', new THREE.SphereGeometry(0.19, 9, 7).scale(1, 1.15, 1).translate(2.35, 0.17, 1.25));
    m.add('mossy', new THREE.CylinderGeometry(0.2, 0.18, 0.12, 8, 1, true).rotateZ(0.8).translate(2.5, 0.2, 1.42));
    m.add('mossy', new THREE.CylinderGeometry(0.07, 0.08, 0.7, 7).rotateZ(1.2).translate(1.2, 0.12, 1.5));
    blocks(m, 4, 2, 1.4, 0.14, 0.8);
  },
  garden: (m, w, d) => {
    // a walled yard with its well, gone to grass (what grows there is planted by the map)
    const [x, z] = [w / 2 - 0.2, d / 2 - 0.2];
    for (const s of [-1, 1]) face(m, { w: z * 2, h: slope(0.45, 0.2), mat: 'mossy', x: s * x, turn: Math.PI / 2, thick: 0.13 });
    face(m, { w: x * 2, h: slope(0.3, 0.5), mat: 'mossy', z: -z, thick: 0.13 });
    m.add('stone', new THREE.CylinderGeometry(0.26, 0.28, 0.3, 10, 1, true).translate(x * 0.4, 0.15, -z * 0.3));
    m.add('earth', new THREE.CylinderGeometry(0.25, 0.25, 0.03, 10).translate(x * 0.4, 0.2, -z * 0.3));
    for (const s of [-1, 1]) m.box('timber', 0.05, 0.7, 0.05, x * 0.4 + s * 0.25, 0.35, -z * 0.3);
    m.box('timber', 0.6, 0.05, 0.05, x * 0.4, 0.7, -z * 0.3);
  },
};
