// What people and time have set up in the four other lands (docs/worlds.md), built as the vale's own in
// buildings.ts: on a w × d plot centred at the origin, front to +Z. Most pieces are painted (Mason.paint),
// so a whole village is a few meshes.

import * as THREE from 'three';
import type { SceneryKind } from '../../engine/types';
import type { BuildingMat, Mason } from './buildings';
import { limb, lumpy } from './nature';

type Geo = THREE.BufferGeometry;
type Build = (m: Mason, w: number, d: number) => void;
type P = readonly [number, number, number];

const TAU = Math.PI * 2;
const cyl = (top: number, foot: number, h: number, sides: number, x = 0, y = h / 2, z = 0) => new THREE.CylinderGeometry(top, foot, h, sides).translate(x, y, z);
/** Sets a piece made facing +Z at (x, y, z), turned by `ry`. */
const face = (g: Geo, x: number, y: number, z: number, ry: number) => g.rotateY(ry).translate(x, y, z);

/** A plank door with its frame, its sill at `y`. */
function door(m: Mason, x: number, y: number, z: number, ry = 0, h = 0.74, wood = '#6a4a30', frame = '#3c2c20') {
  m.paint('paint', face(new THREE.BoxGeometry(0.4, h, 0.05).translate(0, h / 2, 0), x, y, z, ry), wood);
  for (const s of [-0.1, 0.1]) m.paint('paint', face(new THREE.BoxGeometry(0.015, h, 0.06).translate(s, h / 2, 0), x, y, z, ry), frame);
  for (const s of [-1, 1]) m.paint('paint', face(new THREE.BoxGeometry(0.07, h + 0.06, 0.1).translate(s * 0.23, h / 2, 0), x, y, z, ry), frame);
  m.paint('paint', face(new THREE.BoxGeometry(0.56, 0.08, 0.11).translate(0, h + 0.03, 0), x, y, z, ry), frame);
  m.add('iron', face(new THREE.BoxGeometry(0.05, 0.05, 0.03).translate(0.12, h * 0.5, 0.04), x, y, z, ry));
}

/** A lit window in a frame, round or square. */
function pane(m: Mason, x: number, y: number, z: number, ry = 0, s = 0.24, frame = '#3c2c20', round = false) {
  m.add('window', face(round ? new THREE.CylinderGeometry(s / 2, s / 2, 0.04, 12).rotateX(Math.PI / 2) : new THREE.BoxGeometry(s, s * 1.1, 0.04), x, y, z, ry));
  if (round) m.paint('paint', face(new THREE.TorusGeometry(s / 2, 0.028, 5, 14).translate(0, 0, 0.01), x, y, z, ry), frame);
  else for (const [w, h, dx, dy] of [[s + 0.08, 0.04, 0, s * 0.56], [s + 0.12, 0.05, 0, -s * 0.58], [0.04, s * 1.1, -s / 2, 0], [0.04, s * 1.1, s / 2, 0]]) m.paint('paint', face(new THREE.BoxGeometry(w, h, 0.09).translate(dx, dy, 0), x, y, z, ry), frame);
  m.paint('paint', face(new THREE.BoxGeometry(0.022, s, 0.055), x, y, z, ry), frame);
}

/** A small hanging lantern and its light. */
function lantern(m: Mason, x: number, y: number, z: number, color = 0xffb060, intensity = 1.6) {
  m.box('window', 0.08, 0.1, 0.08, x, y, z);
  m.paint('paint', new THREE.ConeGeometry(0.085, 0.07, 4).rotateY(Math.PI / 4).translate(x, y + 0.085, z), '#2c2620');
  m.slab('paint', 0.1, 0.02, 0.1, x, y - 0.06, z, '#2c2620');
  m.lights.push({ x, y, z: z + 0.12, color, intensity, fire: false });
}

/** Two slopes along X with closed gables, on walls whose tops are at `y`. `cover`: the colours down the slope. */
function gable(m: Mason, o: { w: number; d: number; y: number; rise: number; eave: number; cover: string; under: string; end: string; mat?: BuildingMat; thick?: number; courses?: number }) {
  const { w, d, y, rise, eave, cover, under, end, thick = 0.07, courses = 4 } = o;
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  m.paint('paint', new THREE.ExtrudeGeometry(tri, { depth: w - 0.03, bevelEnabled: false }).translate(0, y, -(w - 0.03) / 2).rotateY(Math.PI / 2), end);
  const slope = Math.atan2(rise, d / 2);
  const len = (d / 2 + eave) / Math.cos(slope);
  for (const s of [-1, 1]) {
    // laid in courses, each lying over the next one down
    for (let i = 0; i < courses; i++) {
      const [from, step] = [(i / courses) * len, len / courses];
      const g = lumpy(new THREE.BoxGeometry(w + 0.2 + (i % 2) * 0.03, thick, step + 0.05, 7, 1, 1), 0.05, i * 7 + s + 3);
      g.translate(0, thick * 0.3 * (i % 2), from + step / 2).rotateX(slope).translate(0, y + rise + 0.03, 0);
      if (s < 0) g.rotateY(Math.PI);
      if (o.mat) m.add(o.mat, g, 0.9);
      else m.paint('paint', g, i % 2 ? cover : under, i % 2 ? cover : under, 0.16);
    }
  }
  m.paint('paint', new THREE.BoxGeometry(w + 0.26, 0.07, 0.12).translate(0, y + rise + 0.07, 0), under);
}

/** Walls of boards, one over another, with corner posts. */
function boards(m: Mason, w: number, h: number, d: number, y: number, color: string, post: string, each = 0.13) {
  const n = Math.max(2, Math.round(h / each));
  for (let i = 0; i < n; i++) {
    const k = i % 2 ? 0.02 : 0;
    m.paint('paint', new THREE.BoxGeometry(w + k, h / n - 0.008, d + k).translate(0, y + ((i + 0.5) * h) / n, 0), color, color, 0.14);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.slab('paint', 0.09, h + 0.03, 0.09, sx * (w / 2), y + h / 2, sz * (d / 2), post);
}

/** A few of something at the foot of a wall. */
const jars = (m: Mason, at: ReadonlyArray<P>, color: string) => {
  for (const [x, z, s] of at) m.paint('paint', new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.12, 0.1], [0.11, 0.19], [0.05, 0.25], [0.065, 0.29]].map(([r, y]) => new THREE.Vector2(r * s, y * s)), 9).translate(x, 0, z), color, '#6a3c26');
};
const barrel = (m: Mason, x: number, z: number, s = 1, color = '#7a5c3c') => {
  m.paint('paint', new THREE.CylinderGeometry(0.1 * s, 0.1 * s, 0.3 * s, 9).translate(x, 0.15 * s, z), color, '#4a3624');
  for (const y of [0.07, 0.23]) m.paint('paint', new THREE.CylinderGeometry(0.108 * s, 0.108 * s, 0.02, 9, 1, true).translate(x, y * s, z), '#2e2a28');
};

/** A net of cords between two edges, sagging: `top` and `low` are its corners. */
function net(m: Mason, [x0, y0, z0]: P, [x1, y1, z1]: P, sag: number, color = '#b8a274') {
  const [cols, rows] = [9, 6];
  const at = (u: number, v: number): P => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v - Math.sin(u * Math.PI) * sag * (1 - v * 0.5), z0 + (z1 - z0) * v + Math.sin(u * 7 + v * 5) * 0.015];
  const cord = (a: P, b: P) => {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.CylinderGeometry(0.0055, 0.0055, p.distanceTo(q), 3, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    m.paint('paint', g, color);
  };
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const [u, v, du, dv] = [i / cols, j / rows, 1 / cols, 1 / rows];
      cord(at(u, v), at(u + du, v + dv));
      cord(at(u + du, v), at(u, v + dv));
    }
}

const FISH = ['#8c9ca4', '#a4aeb0', '#7c8a90'];
const fish = (m: Mason, x: number, y: number, z: number, s = 1) => m.paint('paint', new THREE.ConeGeometry(0.035 * s, 0.2 * s, 5).scale(1, 1, 0.45).rotateX(Math.PI).translate(x, y - 0.1 * s, z), FISH[Math.floor(m.r() * 3)], '#d0d2cc');

/**
 * A ship's hull along X, its keel at y = 0: ribs, and planks where they have held (`whole`: the share left).
 * Pieces come out through `put`, so that the whole of it may lie on its side.
 */
function shipHull(m: Mason, o: { len: number; beam: number; tall: number; whole: number; deck: boolean; planks: string; ribs: string; put(g: Geo): Geo }) {
  const { len, beam, tall, whole, put } = o;
  /** Half the width at a share of the length and height; the sides flare and both ends close in. */
  const half = (u: number, v: number) => (beam / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1.04), 2.6)), 0.6) * (0.25 + 0.75 * Math.pow(v, 0.5));
  const sheer = (u: number) => tall * (1 + 0.34 * Math.pow(Math.abs(u * 2 - 1), 2.2));
  const at = (u: number, v: number, s: number): THREE.Vector3 => new THREE.Vector3((u - 0.5) * len, v * sheer(u), s * half(u, v));
  const ribs = Math.round(len * 3.2);
  for (let i = 1; i < ribs; i++) {
    const u = i / ribs;
    for (const s of [-1, 1]) {
      const top = whole > 0.95 ? 1 : 0.55 + m.r() * 0.6;
      m.paint('paint', put(limb([0, 0.25, 0.55, 1].map((v) => at(u, v * top, s * 0.96).toArray() as unknown as P), () => 0.032, 4, 5)), o.ribs, '#33291f');
    }
  }
  const rows = 6;
  const cols = Math.round(len * 2.4);
  for (const s of [-1, 1])
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        // what the sea has taken goes from the top, in runs
        if (m.r() > whole + (1 - j / rows) * (1 - whole) * 0.55) continue;
        const [u0, u1, v0, v1] = [i / cols, (i + 1) / cols, j / rows, (j + 0.93) / rows];
        const [a, b, c, e] = [at(u0, v0, s), at(u1, v0, s), at(u1, v1, s), at(u0, v1, s)];
        const g = new THREE.BufferGeometry();
        const pts = [a, b, c, a, c, e].flatMap((p) => p.toArray());
        g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        g.computeVertexNormals();
        m.paint('paint', put(g), o.planks, o.planks, 0.22);
      }
  m.paint('paint', put(limb([0, 0.03, 0.12, 0.5, 0.9, 0.97, 1].map((u) => at(u, u < 0.05 || u > 0.95 ? 1.12 - Math.min(u, 1 - u) * 18 : 0, 0).toArray() as unknown as P), () => 0.05, 5, 18)), o.ribs, '#33291f');
  if (o.deck) for (let i = 1; i < cols; i++) m.paint('paint', put(new THREE.BoxGeometry(len / cols - 0.012, 0.03, half((i + 0.5) / cols, 0.78) * 1.9).translate(((i + 0.5) / cols - 0.5) * len, tall * 0.8, 0)), '#8a7a62', '#6e6048', 0.2);
}

/** An old striped or plain cloth between four corners, hanging in the middle. */
function cloth(m: Mason, w: number, d: number, y: number, slope: number, colors: readonly string[], sag = 0.12) {
  const n = 10;
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(w / n, d, 1, 6).rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const [x, z] = [pos.getX(k) + ((i + 0.5) / n - 0.5) * w, pos.getZ(k)];
      const [u, v] = [x / w + 0.5, z / d + 0.5];
      pos.setXYZ(k, x, y - v * slope - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * sag, z);
    }
    g.computeVertexNormals();
    m.paint('paint', g, colors[i % colors.length], colors[i % colors.length], 0.05);
  }
}

/** Roots that run out from a trunk of radius `r`, over the ground. */
export function roots(m: Mason, n: number, r: number, reach: number, color: string, foot: string, up = 0.7) {
  for (let i = 0; i < n; i++) {
    const a = ((i + m.r() * 0.5) / n) * TAU;
    const out = reach * (0.7 + m.r() * 0.45);
    const bend = (m.r() - 0.5) * 0.7;
    const p = (dist: number, y: number, turn: number): P => [Math.cos(a + turn) * dist, y, Math.sin(a + turn) * dist];
    m.paint('bark', limb([p(r * 0.72, up, 0), p(r * 1.05, up * 0.5, 0), p(r + out * 0.4, 0.13, bend * 0.4), p(r + out * 0.75, 0.05, bend * 0.8), p(r + out, -0.06, bend)], (t) => (r * 0.34 + 0.03) * (1 - t) ** 1.2 + 0.025, 5, 7), color, foot, 0.12, 0.8);
  }
}

/** A great trunk: furrowed, wide at its foot, its top broken. */
export function trunk(m: Mason, r: number, h: number, color: string, foot: string) {
  const g = new THREE.CylinderGeometry(r * 0.78, r * 1.12, h, 14, 6);
  const pos = g.attributes.position;
  const turn = m.r() * 9;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i) + h / 2, pos.getZ(i)];
    const a = Math.atan2(z, x);
    const flute = 1 + Math.sin(a * 5 + turn) * 0.07 + Math.sin(a * 9 + turn * 2 + y) * 0.04;
    const ragged = y > h - 0.01 && Math.hypot(x, z) > 0.01 ? (Math.sin(a * 4 + turn) + Math.sin(a * 7) * 0.5) * r * 0.35 : 0;
    // (the cap lies lower than its rim: hollow)
    const sunk = y > h - 0.01 && Math.hypot(x, z) < 0.01 ? -0.3 : 0;
    pos.setXYZ(i, x * flute, y + ragged + sunk, z * flute);
  }
  g.computeVertexNormals();
  m.paint('bark', g, color, foot, 0.08, 0.8);
}

/** A mushroom: a stem, a cap, and gills that glow under it. */
export function mushroom(m: Mason, x: number, z: number, h: number, r: number, cap: string, rim: string, gills: BuildingMat = 'gleam', lean = 0) {
  const top: P = [x + lean, h, z + lean * 0.5];
  m.paint('paint', limb([[x, -0.05, z], [x + lean * 0.2, h * 0.5, z], top], (t) => r * (0.24 - t * 0.09), 8, 6), '#d8ccb0', '#8a7c62', 0.06);
  const dome = lumpy(new THREE.SphereGeometry(r, 14, 6, 0, TAU, 0, Math.PI * 0.5), 0.06, 1 + Math.floor(m.r() * 99)).scale(1, 0.62, 1).translate(top[0], h - 0.03, top[2]);
  m.paint('shine', dome, cap, rim, 0.09);
  m.add(gills, new THREE.CylinderGeometry(r * 0.93, r * 0.4, r * 0.16, 14, 1, true).translate(top[0], h - 0.03 - r * 0.07, top[2]));
  m.paint('paint', new THREE.CircleGeometry(r * 0.5, 12).rotateX(Math.PI / 2).translate(top[0], h - r * 0.14, top[2]), '#5a6a64');
  // warts, pale on the dome
  for (let i = 0; i < Math.round(r * 14); i++) {
    const [a, t] = [m.r() * TAU, m.r() * 0.9];
    m.paint('paint', new THREE.SphereGeometry(r * 0.08, 5, 3).scale(1, 0.5, 1).translate(top[0] + Math.cos(a) * r * t, h - 0.02 + r * 0.61 * Math.sqrt(1 - t * t), top[2] + Math.sin(a) * r * t), '#e6dcc0');
  }
}

/** Snow lying on a flat or bent top. */
const snowOn = (m: Mason, g: Geo) => m.paint('paint', g, '#f0f5f9', '#c4d4e2', 0.04);
const mossOn = (m: Mason, g: Geo) => m.paint('paint', g, '#5c7436', '#38502a', 0.16);

/** Icicles along X at height `y`. */
function icicles(m: Mason, w: number, y: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    const h = 0.08 + m.r() * 0.16;
    m.paint('ice', new THREE.ConeGeometry(0.018, h, 4).rotateX(Math.PI).translate(((i + 0.5) / n - 0.5) * w, y - h / 2, z), '#cfeaf6', '#9ccbe0');
  }
}

export const LAND_BUILD = {
  // ---- the coast
  stilthouse: (m, w, d) => {
    const [bw, bd, lift] = [w - 0.7, d - 1.15, 0.42];
    const z = -0.22;
    const grey = '#8d8577';
    for (const x of [-1, 0, 1]) for (const k of [-1, 1]) m.paint('paint', cyl(0.055, 0.07, lift + 0.14, 6, (x * (w - 0.4)) / 2, lift / 2, k * (d / 2 - 0.22)), '#5f5648', '#39443a');
    for (let i = 0; i < Math.round(w * 4); i++) m.slab('paint', 0.235, 0.05, d - 0.3, ((i + 0.5) / Math.round(w * 4) - 0.5) * (w - 0.2), lift, 0, i % 3 ? grey : '#7a7264');
    m.paint('paint', new THREE.BoxGeometry(bw, 0.84, bd).translate(0, lift + 0.44, z), '#46606a');
    boards(m, bw + 0.02, 0.84, bd + 0.02, lift + 0.02, '#5d7c86', '#d9d2c0');
    gable(m, { w: bw, d: bd, y: lift + 0.86, rise: bd * 0.52, eave: 0.18, cover: '#6f6a5e', under: '#5c584e', end: '#6a8790', courses: 5 });
    const front = z + bd / 2;
    door(m, 0.02, lift + 0.03, front + 0.02, 0, 0.7, '#b0553a', '#d9d2c0');
    for (const s of [-1, 1]) pane(m, s * bw * 0.34, lift + 0.5, front + 0.02, 0, 0.22, '#d9d2c0');
    for (const s of [-1, 1]) pane(m, s * (bw / 2 + 0.02), lift + 0.5, z, (s * Math.PI) / 2, 0.22, '#d9d2c0', true);
    // steps up from the sand, a rail, a stove pipe
    for (let i = 0; i < 3; i++) m.slab('paint', 0.5, 0.04, 0.13, 0.02, 0.1 + i * 0.12, d / 2 + 0.12 - i * 0.09, grey);
    for (const s of [-1, 1]) {
      for (const x of [0.36, w / 2 - 0.14]) m.slab('paint', 0.045, 0.34, 0.045, s * x, lift + 0.18, d / 2 - 0.2, '#6b6252');
      m.slab('paint', w / 2 - 0.46, 0.035, 0.05, s * (w / 4 + 0.11), lift + 0.35, d / 2 - 0.2, grey);
    }
    m.add('iron', cyl(0.05, 0.05, 0.7, 7, bw * 0.3, lift + 1.5, z - 0.1));
    m.smoke.push([bw * 0.3, lift + 1.92, z - 0.1]);
    net(m, [-bw / 2 + 0.05, lift + 0.8, front + 0.06], [-0.32, lift + 0.18, front + 0.14], 0.1);
    for (const [x, y, c] of [[-0.42, 0.72, '#c8553a'], [-0.62, 0.64, '#e0d8c0'], [-0.82, 0.68, '#c8553a']] as const) m.paint('paint', new THREE.SphereGeometry(0.055, 7, 5).translate(x * (bw / 2.1), lift + y, front + 0.1), c);
    barrel(m, w / 2 - 0.3, d / 2 + 0.05, 0.9);
    lantern(m, 0.36, lift + 0.76, front + 0.16, 0xffb060, 2.2);
  },
  lighthouse: (m, w) => {
    const r = Math.min(w, 3) * 0.3;
    const h = 2.9;
    m.paint('crag', lumpy(new THREE.CylinderGeometry(r * 1.45, r * 1.75, 0.3, 14), 0.08, 3).translate(0, 0.12, 0), '#8b8a82', '#4c514c');
    const bands = 5;
    for (let i = 0; i < bands; i++) {
      const [a, b] = [1.12 - (i / bands) * 0.42, 1.12 - ((i + 1) / bands) * 0.42];
      m.paint('crag', new THREE.CylinderGeometry(r * b, r * a, h / bands, 16).translate(0, 0.26 + ((i + 0.5) * h) / bands, 0), i % 2 ? '#a4483a' : '#e6e0d2', i % 2 ? '#8c3c32' : '#cfc7b6', 0.05);
    }
    const y = 0.26 + h;
    m.paint('crag', cyl(r * 1.05, r * 0.72, 0.16, 16, 0, y + 0.04), '#d6cfc0');
    for (let i = 0; i < 12; i++) m.box('iron', 0.02, 0.2, 0.02, Math.cos((i / 12) * TAU) * r, y + 0.2, Math.sin((i / 12) * TAU) * r);
    m.add('iron', new THREE.TorusGeometry(r, 0.014, 5, 20).rotateX(Math.PI / 2).translate(0, y + 0.3, 0));
    m.add('window', cyl(r * 0.52, r * 0.52, 0.42, 10, 0, y + 0.33));
    for (let i = 0; i < 6; i++) m.box('iron', 0.028, 0.44, 0.028, Math.cos((i / 6) * TAU) * r * 0.54, y + 0.33, Math.sin((i / 6) * TAU) * r * 0.54);
    m.paint('paint', new THREE.SphereGeometry(r * 0.68, 12, 6, 0, TAU, 0, Math.PI / 2).translate(0, y + 0.53, 0), '#5d8478', '#3c5a54');
    m.add('iron', cyl(0.012, 0.02, 0.3, 5, 0, y + 0.53 + r * 0.8));
    door(m, 0, 0.26, r * 1.1, 0, 0.66, '#3f6470', '#d6cfc0');
    pane(m, 0, 1.6, r * 0.97, 0, 0.18, '#d6cfc0');
    pane(m, 0, 2.35, r * 0.85, 0, 0.16, '#d6cfc0');
    m.box('stone', 0.6, 0.12, 0.26, 0, 0.06, r * 1.45);
    m.lights.push({ x: 0, y: y + 0.3, z: r + 0.3, color: 0xffd890, intensity: 5, fire: false }, { x: 0.3, y: 0.8, z: r + 0.6, color: 0xffb060, intensity: 1.6, fire: false });
  },
  hull: (m, w, d) => {
    const [len, beam] = [w - 0.2, Math.min(d, w * 0.5) * 0.8 + 0.2];
    const tall = beam * 0.72;
    // it lies over on one side, its bow higher than its stern
    const put = (g: Geo) => g.rotateX(0.36).rotateZ(0.07).translate(0, -0.02, 0.05);
    shipHull(m, { len, beam, tall, whole: 0.62, deck: false, planks: '#7b6a54', ribs: '#5c4d3c', put });
    for (let i = 1; i < 5; i++) m.paint('paint', put(new THREE.BoxGeometry(0.07, 0.05, beam * 0.8).translate((i / 5 - 0.5) * len * 0.85, tall * 0.72, 0)), '#6a5a46');
    m.paint('paint', put(limb([[len * 0.06, 0.05, 0], [len * 0.08, tall * 1.3, 0.02], [len * 0.1, tall * 2.1, 0.05]], (t) => 0.07 - t * 0.02, 7, 5)), '#7a6a52', '#4e4234');
    m.paint('paint', put(new THREE.BoxGeometry(0.05, 0.05, beam * 1.1).rotateX(0.25).translate(len * 0.09, tall * 1.65, 0)), '#6a5a46');
    // what is left of the sail, and sand and weed drifted against her
    for (let i = 0; i < 4; i++) m.paint('paint', put(new THREE.PlaneGeometry(0.17, 0.3 + m.r() * 0.35, 1, 3).rotateY(Math.PI / 2).translate(len * 0.09 + 0.03, tall * 1.42, (i / 3 - 0.5) * beam * 0.8)), '#b8ad94', '#8e846e');
    m.paint('crag', lumpy(new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2), 0.12, 5).scale(len * 0.44, 0.24, beam * 0.6).translate(-len * 0.06, -0.04, beam * 0.16), '#cdbd92', '#b3a378');
    for (let i = 0; i < 7; i++) m.paint('paint', new THREE.ConeGeometry(0.05, 0.16 + m.r() * 0.14, 4).rotateZ((m.r() - 0.5) * 1.2).translate((m.r() - 0.5) * len * 0.8, 0.1, beam * 0.5 + m.r() * 0.12), '#5f6e36', '#3a4a2a');
  },
  netrack: (m, w) => {
    for (const s of [-1, 1]) {
      m.paint('paint', limb([[s * (w / 2 - 0.2), -0.05, 0.16], [s * (w / 2 - 0.21), 1.05, -0.02]], () => 0.035, 6, 2), '#8a7c66', '#4e4638');
      m.paint('paint', limb([[s * (w / 2 - 0.2), -0.05, -0.22], [s * (w / 2 - 0.21), 1.08, 0.02]], () => 0.03, 6, 2), '#7e705a', '#4e4638');
    }
    m.paint('paint', new THREE.CylinderGeometry(0.028, 0.028, w - 0.15, 6).rotateZ(Math.PI / 2).translate(0, 1.02, 0), '#8a7c66');
    net(m, [-w / 2 + 0.24, 1.0, 0.02], [w / 2 - 0.5, 0.12, 0.2], 0.12);
    for (let i = 0; i < 4; i++) m.paint('paint', new THREE.SphereGeometry(0.05, 7, 5).translate((i / 3 - 0.5) * (w - 0.8), 0.14 + (i % 2) * 0.05, 0.22), i % 2 ? '#e0d8c0' : '#c8553a');
    for (let i = 0; i < 3; i++) fish(m, w / 2 - 0.42 + i * 0.09, 1.0, 0.03);
    m.paint('paint', new THREE.CylinderGeometry(0.17, 0.13, 0.18, 9, 1).translate(-w * 0.24, 0.09, 0.34), '#a08a5c', '#6e5c3a');
    for (let i = 0; i < 4; i++) m.paint('paint', new THREE.ConeGeometry(0.03, 0.16, 5).rotateZ(1.2).rotateY(i * 1.7).translate(-w * 0.24, 0.2, 0.34), FISH[i % 3], '#d0d2cc');
  },
  // ---- the waste
  claybrick: (m, w, d) => {
    const [bw, bd, h] = [w - 0.55, d - 0.75, 1.04];
    const [wall, low] = ['#d9a066', '#b87a48'];
    // walls that lean in a little, rounded at the corners
    const block = (x: number, y: number, z: number, ww: number, hh: number, dd: number) => {
      const g = lumpy(new THREE.BoxGeometry(ww, hh, dd, 4, 3, 4), 0.035, 1 + Math.floor(m.r() * 99));
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const k = 1 - ((pos.getY(i) / hh + 0.5) * 0.07);
        pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
      }
      g.computeVertexNormals();
      m.paint('crag', g.translate(x, y + hh / 2, z), wall, low, 0.05);
    };
    const z = -0.14;
    block(0, 0, z, bw, h, bd);
    // the parapet, the beams that carry the roof, and a smaller room or a dome on it
    for (const s of [-1, 1]) {
      m.slab('crag', bw * 0.95, 0.13, 0.09, 0, h + 0.05, z + s * (bd * 0.465 - 0.04), wall);
      m.slab('crag', 0.09, 0.13, bd * 0.93, s * (bw * 0.465 - 0.04), h + 0.05, z, wall);
    }
    for (let i = 0; i < Math.round(bw * 2.4); i++) m.paint('paint', new THREE.CylinderGeometry(0.03, 0.03, bd * 0.93 + 0.24, 6).rotateX(Math.PI / 2).translate(((i + 0.5) / Math.round(bw * 2.4) - 0.5) * bw * 0.86, h - 0.1, z), '#6e4a2c');
    if (w > 3) m.paint('crag', new THREE.SphereGeometry(bd * 0.33, 16, 8, 0, TAU, 0, Math.PI / 2).scale(1, 1.05, 1).translate(-bw * 0.2, h, z), '#e8d6b0', '#d2b484', 0.04);
    else block(-bw * 0.18, h, z - bd * 0.1, bw * 0.5, 0.56, bd * 0.6);
    const front = z + bd / 2;
    // a pointed door with a blue surround, a rug over it by way of a door
    const arch = new THREE.Shape();
    arch.moveTo(-0.21, 0);
    arch.lineTo(-0.21, 0.46);
    arch.quadraticCurveTo(-0.2, 0.66, 0, 0.78);
    arch.quadraticCurveTo(0.2, 0.66, 0.21, 0.46);
    arch.lineTo(0.21, 0);
    const [dx, fz] = [bw * 0.2, front - 0.01];
    m.paint('paint', new THREE.ExtrudeGeometry(arch, { depth: 0.05, bevelEnabled: false }).scale(1.25, 1.12, 1).translate(dx, 0, fz), '#3f8c94', '#357680', 0.05);
    m.paint('paint', new THREE.ExtrudeGeometry(arch, { depth: 0.03, bevelEnabled: false }).translate(dx, 0, fz + 0.04), '#5a3524', '#7c4a30', 0.05);
    for (const [x, y] of [[-0.3, 0.6], [-0.05, 0.6]]) pane(m, bw * x, y, front + 0.005, 0, 0.17, '#3f8c94');
    for (const s of [-1, 1]) pane(m, s * (bw / 2 - 0.01), 0.62, z, (s * Math.PI) / 2, 0.18, '#3f8c94');
    // shade over the door, jars, a rug on the parapet
    const shade = new THREE.PlaneGeometry(0.86, 0.56, 4, 3).rotateX(-Math.PI / 2 + 0.34).translate(dx, 0.97, front + 0.26);
    m.paint('paint', shade, '#c8553a', '#a8432e', 0.1);
    for (const s of [-1, 1]) m.paint('paint', cyl(0.018, 0.022, 0.88, 5, dx + s * 0.4, 0.44, front + 0.5), '#6e4a2c');
    m.slab('paint', 0.44, 0.38, 0.03, -bw * 0.26, h - 0.05, front - 0.01, '#8c3b52');
    m.slab('paint', 0.44, 0.06, 0.036, -bw * 0.26, h - 0.02, front - 0.008, '#e2b45a');
    jars(m, [[-bw * 0.36, front + 0.2, 1.15], [-bw * 0.24, front + 0.27, 0.85], [bw * 0.46, front + 0.16, 1]], '#c47a4c');
    lantern(m, dx - 0.36, 0.72, front + 0.12, 0xffa850, 2.2);
  },
  awning: (m, w, d) => {
    const [sw, sd] = [w - 0.3, d - 0.3];
    for (const sx of [-1, 1]) for (const [sz, h] of [[-1, 1.24], [1, 0.98]]) m.paint('paint', cyl(0.024, 0.032, h, 6, (sx * sw) / 2, h / 2, (sz * sd) / 2), '#7a5230', '#54381f');
    const stripes = [['#c8553a', '#ecdcb4'], ['#3f7f8a', '#ecdcb4'], ['#d8982e', '#8c3b52']][Math.floor(m.r() * 3)];
    cloth(m, sw + 0.16, sd + 0.16, 1.24, 0.26, stripes);
    for (let i = 0; i < 10; i++) m.paint('paint', new THREE.ConeGeometry((sw / 10) * 0.62, 0.12, 3).rotateX(Math.PI).translate(((i + 0.5) / 10 - 0.5) * (sw + 0.1), 0.93, sd / 2 + 0.08), stripes[i % 2]);
    // under it a rug, cushions, and what is for sale
    m.slab('paint', sw * 0.9, 0.02, sd * 0.8, 0, 0.012, 0.05, '#8c3b52');
    m.slab('paint', sw * 0.78, 0.024, sd * 0.62, 0, 0.012, 0.05, '#d8a24a');
    m.slab('paint', sw * 0.66, 0.028, sd * 0.48, 0, 0.012, 0.05, '#7a3048');
    m.slab('paint', sw * 0.8, 0.05, 0.36, 0, 0.36, -sd * 0.26, '#8a6238');
    for (const s of [-1, 1]) m.slab('paint', 0.05, 0.36, 0.3, s * sw * 0.34, 0.18, -sd * 0.26, '#6e4a2c');
    const fruit = ['#d8762c', '#b8402e', '#d8b23c', '#7c8c3c'];
    for (let i = 0; i < 3; i++) {
      const x = (i / 2 - 0.5) * sw * 0.55;
      m.paint('paint', new THREE.CylinderGeometry(0.12, 0.085, 0.08, 9).translate(x, 0.42, -sd * 0.26), '#b08c54', '#8a6838');
      for (let k = 0; k < 7; k++) m.paint('paint', new THREE.IcosahedronGeometry(0.038, 0).translate(x + (m.r() - 0.5) * 0.14, 0.475 + (k > 4 ? 0.04 : 0), -sd * 0.26 + (m.r() - 0.5) * 0.14), fruit[(i + Math.floor(m.r() * 2)) % 4]);
    }
    jars(m, [[sw * 0.36, sd * 0.2, 1.1], [sw * 0.26, sd * 0.32, 0.8]], '#c47a4c');
    for (const [x, z, c] of [[-0.28, 0.24, '#3f7f8a'], [-0.06, 0.3, '#d8982e']] as const) m.paint('paint', new THREE.SphereGeometry(0.13, 8, 5).scale(1, 0.45, 1).translate(x * sw, 0.07, z * sd), c);
    lantern(m, -sw / 2 + 0.06, 0.8, sd / 2 + 0.02, 0xffa850, 1.8);
  },
  obelisk: (m) => {
    const [stone, dark] = ['#d6b27c', '#9c7448'];
    m.paint('crag', lumpy(new THREE.BoxGeometry(0.86, 0.16, 0.86, 2, 1, 2), 0.05, 4).translate(0, 0.07, 0), stone, dark);
    m.slab('crag', 0.66, 0.16, 0.66, 0, 0.22, 0, stone, [0, 0, 0], dark);
    // (a square needle: a four-sided cylinder)
    m.paint('crag', new THREE.CylinderGeometry(0.2, 0.36, 2.1, 4, 6).rotateY(Math.PI / 4).translate(0, 1.34, 0), stone, '#b88c58', 0.07);
    m.add('bronze', new THREE.ConeGeometry(0.2, 0.32, 4).rotateY(Math.PI / 4).translate(0, 2.55, 0));
    // signs cut down each side
    for (let s = 0; s < 4; s++)
      for (let i = 0; i < 7; i++) {
        const y = 0.52 + i * 0.25;
        const out = 0.255 - ((y - 0.3) / 2.1) * 0.113 + 0.002;
        const g = [new THREE.BoxGeometry(0.13, 0.03, 0.012), new THREE.TorusGeometry(0.045, 0.012, 4, 9), new THREE.BoxGeometry(0.03, 0.13, 0.012), new THREE.ConeGeometry(0.05, 0.09, 3)][Math.floor(m.r() * 4)];
        m.paint('paint', face(g.translate((m.r() - 0.5) * 0.06, y, out), 0, 0, 0, (s * Math.PI) / 2), '#6c4c30');
      }
    m.paint('crag', lumpy(new THREE.SphereGeometry(0.62, 10, 5, 0, TAU, 0, Math.PI / 2), 0.2, 8).scale(1, 0.2, 0.8).translate(-0.2, -0.02, 0.2), '#dfb673', '#c99c58');
  },
  mirror: (m, w) => {
    const r = Math.min(0.62, w * 0.42);
    m.paint('crag', lumpy(new THREE.CylinderGeometry(r * 0.75, r * 0.95, 0.18, 12), 0.06, 2).translate(0, 0.08, 0), '#c99c64', '#94693e');
    for (const s of [-1, 1]) m.paint('paint', limb([[s * r * 0.5, 0.14, 0], [s * r * 1.12, 0.5, 0], [s * r * 1.12, 0.86, 0]], (t) => 0.05 - t * 0.012, 6, 6), '#8a5a34', '#5c3a20');
    // the disc leans back, to throw the sun on its neighbour
    const lean = (g: Geo) => g.rotateX(-0.42).translate(0, 0.92, 0);
    m.add('glass', lean(new THREE.SphereGeometry(r * 2.6, 26, 5, 0, TAU, 0, 0.385).rotateX(Math.PI / 2).scale(1, 1, 0.35).translate(0, 0, -r * 0.86)));
    m.add('bronze', lean(new THREE.TorusGeometry(r, 0.055, 7, 28)));
    m.add('bronze', lean(new THREE.CylinderGeometry(r * 0.99, r * 0.8, 0.06, 24).rotateX(Math.PI / 2).translate(0, 0, -0.05)));
    for (let i = 0; i < 12; i++) m.add('bronze', lean(new THREE.ConeGeometry(0.045, 0.16, 4).translate(0, r + 0.1, 0).rotateZ((i / 12) * TAU)));
    m.add('bronze', new THREE.CylinderGeometry(0.05, 0.05, r * 2.36, 8).rotateZ(Math.PI / 2).translate(0, 0.9, -0.08));
  },
  // ---- the marches
  longhouse: (m, w, d) => {
    const [bw, bd] = [w - 0.5, d - 0.7];
    const [wall, log, dark] = [0.62, '#6e4c32', '#3e2c1e'];
    m.slab('crag', bw + 0.1, 0.16, bd + 0.1, 0, 0.08, 0, '#787c80', [0, 0, 0], '#50555a');
    // walls of logs
    for (let i = 0; i < 4; i++) {
      const y = 0.22 + i * (wall / 4);
      for (const s of [-1, 1]) {
        m.paint('paint', new THREE.CylinderGeometry(0.085, 0.085, bw + 0.24, 7).rotateZ(Math.PI / 2).translate(0, y, s * (bd / 2)), log, dark, 0.14);
        m.paint('paint', new THREE.CylinderGeometry(0.085, 0.085, bd + 0.2, 7).rotateX(Math.PI / 2).translate(s * (bw / 2), y + 0.05, 0), log, dark, 0.14);
      }
    }
    m.slab('paint', bw - 0.05, wall, bd - 0.05, 0, 0.16 + wall / 2, 0, dark);
    const y = 0.16 + wall;
    const rise = bd * 0.62;
    gable(m, { w: bw, d: bd, y, rise, eave: 0.3, cover: '#565f3c', under: '#465032', end: '#5e4230', thick: 0.13, courses: 5 });
    // snow lies along the ridge and has slid down in places
    const slope = Math.atan2(rise, bd / 2);
    for (const s of [-1, 1])
      for (let i = 0; i < Math.round(bw * 5); i++) {
        const len = (bd / 2) * (0.62 + 0.3 * Math.sin(i * 0.9 + s) + m.r() * 0.2);
        const g = lumpy(new THREE.BoxGeometry(0.25, 0.09, len, 1, 1, 3), 0.05, i + 5).translate(((i + 0.5) / Math.round(bw * 5) - 0.5) * (bw + 0.1), 0.12, len / 2).rotateX(slope).translate(0, y + rise + 0.02, 0);
        snowOn(m, s < 0 ? g.rotateY(Math.PI) : g);
      }
    snowOn(m, new THREE.CylinderGeometry(0.1, 0.13, bw + 0.3, 7).rotateZ(Math.PI / 2).translate(0, y + rise + 0.1, 0));
    // crossed beams at each end, carved into beasts' heads
    for (const sx of [-1, 1])
      for (const s of [-1, 1]) {
        const x = sx * (bw / 2 + 0.1);
        const tip = 0.36;
        m.paint('paint', limb([[x, y - 0.12, (s * (bd / 2 + 0.24))], [x, y + rise * 0.55, s * bd * 0.23], [x, y + rise + tip * 0.6, -s * 0.16], [x, y + rise + tip, -s * 0.34], [x, y + rise + tip * 0.84, -s * 0.46]], (t) => 0.055 - t * 0.022, 6, 10), '#8a5a36', dark);
      }
    // the door in the long side, under a small porch; shields on the wall; firewood
    const front = bd / 2;
    door(m, 0, 0.12, front + 0.11, 0, 0.6, '#7c4a2c', '#4a3222');
    for (const s of [-1, 1]) m.paint('paint', cyl(0.04, 0.05, 0.92, 6, s * 0.4, 0.46, front + 0.36), '#6e4c32', dark);
    const porch = new THREE.BoxGeometry(1.06, 0.07, 0.62).rotateX(0.3).translate(0, 0.98, front + 0.24);
    m.paint('paint', porch, '#5e4230');
    snowOn(m, lumpy(new THREE.BoxGeometry(1.02, 0.09, 0.58, 4, 1, 2), 0.1, 4).rotateX(0.3).translate(0, 1.05, front + 0.23));
    icicles(m, 0.94, 0.88, front + 0.52, 7);
    for (const [k, c, e] of [[-0.36, '#8c3230', '#e0d4b0'], [-0.25, '#2f5a72', '#d8b04a'], [0.25, '#d8b04a', '#8c3230'], [0.36, '#e0d4b0', '#2f5a72']] as const) {
      m.paint('paint', new THREE.CylinderGeometry(0.15, 0.15, 0.03, 14).rotateX(Math.PI / 2).translate(k * bw, 0.5, front + 0.1), c);
      m.paint('paint', new THREE.CylinderGeometry(0.09, 0.09, 0.034, 12).rotateX(Math.PI / 2).translate(k * bw, 0.5, front + 0.103), e);
      m.add('iron', new THREE.SphereGeometry(0.04, 7, 4).translate(k * bw, 0.5, front + 0.12));
    }
    pane(m, bw * 0.45, 0.52, front + 0.09, 0, 0.16, dark);
    pane(m, -bw * 0.45, 0.52, front + 0.09, 0, 0.16, dark);
    for (const s of [-1, 1]) pane(m, s * (bw / 2 + 0.1), y + rise * 0.28, 0, (s * Math.PI) / 2, 0.2, dark, true);
    for (let i = 0; i < 9; i++) m.paint('paint', new THREE.CylinderGeometry(0.05, 0.05, 0.34, 6).rotateX(Math.PI / 2).translate(-bw / 2 + 0.24 + (i % 4) * 0.1 + (i > 3 ? 0.05 : 0), 0.05 + Math.floor(i / 4) * 0.09, front + 0.3), '#a07c54', '#6e4c32');
    m.smoke.push([bw * 0.12, y + rise + 0.25, 0]);
    m.slab('crag', 0.34, 0.24, 0.3, bw * 0.12, y + rise + 0.1, 0, '#6c7074');
    lantern(m, 0.32, 0.72, front + 0.4, 0xffa850, 2.6);
  },
  icehut: (m, w) => {
    const r = w * 0.38;
    // rings of cut snow, each block a little apart from the next
    const rings = 6;
    for (let j = 0; j < rings; j++) {
      const [t0, t1] = [(j / rings) * 1.42, ((j + 1) / rings) * 1.42];
      const n = Math.max(5, Math.round(13 * Math.cos(t0)));
      for (let i = 0; i < n; i++) {
        const g = new THREE.SphereGeometry(r, 3, 1, ((i + (j % 2) * 0.5) / n) * TAU + 0.03, TAU / n - 0.05, Math.PI / 2 - t1 + 0.02, t1 - t0 - 0.03);
        m.paint('ice', g, m.r() < 0.4 ? '#dfeaf4' : '#eef5fa', '#c6dbea', 0.05);
      }
    }
    m.paint('paint', new THREE.SphereGeometry(r * 0.97, 14, 7, 0, TAU, 0, Math.PI / 2), '#9fbfd6', '#7fa6c4');
    // the way in: a low vault, a hide for a door, light behind it
    const z = r * 0.86;
    m.paint('ice', new THREE.CylinderGeometry(0.32, 0.34, 0.56, 12, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0, z + 0.2), '#eef5fa', '#c6dbea');
    m.add('window', new THREE.CircleGeometry(0.29, 12, 0, Math.PI).translate(0, 0, z + 0.34));
    m.paint('paint', new THREE.PlaneGeometry(0.34, 0.3, 2, 3).translate(-0.1, 0.12, z + 0.37), '#7a5638', '#523824');
    m.paint('ice', new THREE.TorusGeometry(0.33, 0.045, 5, 12, Math.PI).translate(0, 0, z + 0.47), '#f4f9fc', '#c6dbea');
    snowOn(m, lumpy(new THREE.CylinderGeometry(r * 1.12, r * 1.3, 0.12, 16), 0.1, 6).translate(0, 0.02, 0));
    // skins drying, a sledge
    for (const s of [-0.62, -0.2]) m.paint('paint', cyl(0.022, 0.03, 0.72, 5, w * 0.36 + s * 0.02, 0.36, z + s * 0.9 + 0.5), '#6e4c32');
    m.slab('paint', 0.03, 0.4, 0.3, w * 0.36, 0.44, z + 0.13, '#8a6444');
    for (const s of [-1, 1]) m.paint('paint', limb([[-w * 0.36 + s * 0.1, 0.03, z + 0.42], [-w * 0.36 + s * 0.1, 0.03, z - 0.05], [-w * 0.36 + s * 0.1, 0.16, z - 0.2]], () => 0.016, 5, 6), '#8a6444');
    for (let i = 0; i < 4; i++) m.slab('paint', 0.26, 0.02, 0.07, -w * 0.36, 0.09, z + 0.36 - i * 0.12, '#a07c54');
    m.smoke.push([0, r + 0.05, 0]);
    m.lights.push({ x: 0, y: 0.35, z: z + 0.7, color: 0xffa850, intensity: 2.4, fire: false });
  },
  bonegate: (m, w) => {
    const half = w / 2 - 0.28;
    const [bone, old] = ['#e2dac2', '#a09478'];
    for (const s of [-1, 1]) {
      m.paint('crag', lumpy(new THREE.IcosahedronGeometry(0.32, 1), 0.3, 3 + s).scale(1, 0.7, 1).translate(s * half, 0.1, 0), '#7c848c', '#565e66');
      snowOn(m, lumpy(new THREE.SphereGeometry(0.28, 8, 4, 0, TAU, 0, 1.2), 0.1, 6 + s).scale(1, 0.4, 1).translate(s * half, 0.24, -0.02));
      // a great tusk, bent in over the way
      m.paint('paint', limb([[s * half, 0.1, 0], [s * (half + 0.16), 0.9, 0.02], [s * half * 0.86, 1.65, 0.02], [s * half * 0.3, 2.12, 0]], (t) => 0.13 * (1 - t) + 0.028, 8, 12), bone, old, 0.05);
      for (const t of [0.45, 0.85]) m.paint('paint', new THREE.CylinderGeometry(0.15, 0.155, 0.11, 9).translate(s * (half + 0.1 * t), t * 0.95 + 0.08, 0.015), '#7a4a34');
      lantern(m, s * half * 0.66, 1.28, 0.06, 0xffa850, 1.6);
      m.paint('paint', limb([[s * half * 0.66, 1.4, 0.06], [s * half * 0.68, 1.76, 0.03]], () => 0.008, 3, 2), '#3c2c20');
    }
    // a skull where they meet, horned, and charms that hang from it
    m.paint('paint', lumpy(new THREE.SphereGeometry(0.22, 9, 7), 0.08, 3).scale(0.85, 0.9, 1.1).translate(0, 2.12, 0.06), bone, old, 0.05);
    m.paint('paint', new THREE.ConeGeometry(0.13, 0.36, 6).rotateX(Math.PI * 0.8).translate(0, 1.96, 0.22), bone, old);
    for (const s of [-1, 1]) {
      m.paint('paint', new THREE.SphereGeometry(0.05, 6, 5).translate(s * 0.09, 2.13, 0.25), '#241c18');
      m.paint('paint', limb([[s * 0.15, 2.2, 0.02], [s * 0.42, 2.3, 0], [s * 0.56, 2.56, 0.04]], (t) => 0.05 * (1 - t) + 0.01, 6, 6), bone, old);
      for (let i = 0; i < 3; i++) {
        const x = s * (0.16 + i * 0.14);
        const len = 0.24 + m.r() * 0.25;
        m.paint('paint', limb([[x, 1.98, 0.04], [x, 1.98 - len, 0.05]], () => 0.006, 3, 1), '#4a3626');
        m.paint('paint', new THREE.ConeGeometry(0.03, 0.12, 4).rotateX(Math.PI).translate(x, 1.93 - len, 0.05), i % 2 ? '#8c3230' : bone);
      }
    }
  },
  frozenship: (m, w, d) => {
    const [len, beam] = [w - 0.4, Math.min(d, w * 0.45) * 0.72 + 0.1];
    const tall = beam * 0.7;
    // she was lifted as the water froze, and leans
    const put = (g: Geo) => g.rotateX(-0.16).rotateZ(-0.09).translate(0, 0.16, 0);
    shipHull(m, { len, beam, tall, whole: 1, deck: true, planks: '#6a5442', ribs: '#4c3a2c', put });
    m.paint('paint', put(limb([[0, 0.2, 0], [0.01, tall + 1, 0], [0.02, tall + 1.9, 0]], (t) => 0.075 - t * 0.03, 7, 4)), '#7a6048', '#4c3a2c');
    m.paint('paint', put(new THREE.CylinderGeometry(0.03, 0.03, beam * 1.7, 6).rotateX(Math.PI / 2).translate(0.02, tall + 1.5, 0)), '#7a6048');
    // a furled sail stiff with ice
    m.paint('paint', put(lumpy(new THREE.CylinderGeometry(0.085, 0.085, beam * 1.5, 8, 5).rotateX(Math.PI / 2), 0.25, 3).translate(0.08, tall + 1.46, 0)), '#c8ccc8', '#94a0a4');
    for (let i = 0; i < 12; i++) {
      const h = 0.1 + m.r() * 0.2;
      m.paint('ice', put(new THREE.ConeGeometry(0.02, h, 4).rotateX(Math.PI).translate(0.05, tall + 1.4 - h / 2, (i / 11 - 0.5) * beam * 1.6)), '#cfeaf6', '#9ccbe0');
    }
    // the bow post: a beast's head
    m.paint('paint', put(limb([[len * 0.47, tall, 0], [len * 0.54, tall + 0.5, 0], [len * 0.53, tall + 0.82, 0], [len * 0.6, tall + 0.92, 0]], (t) => 0.07 - t * 0.03, 6, 9)), '#7a6048', '#4c3a2c');
    snowOn(m, put(lumpy(new THREE.BoxGeometry(len * 0.62, 0.08, beam * 0.66, 6, 1, 4), 0.1, 9).translate(-0.05, tall * 0.88, 0)));
    // the ice that holds her, broken up in slabs
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const s = 0.26 + m.r() * 0.3;
      m.paint('ice', new THREE.BoxGeometry(s * 1.5, s, 0.16 + m.r() * 0.12).rotateX((m.r() - 0.5) * 0.8 - 0.5).rotateY(-a + Math.PI / 2 + (m.r() - 0.5)).translate(Math.cos(a) * len * 0.47, s * 0.22, Math.sin(a) * (beam * 0.58 + 0.12)), '#d4edf8', '#4a93b8', 0.12);
    }
    snowOn(m, lumpy(new THREE.CylinderGeometry(1, 1.08, 0.2, 18), 0.08, 5).scale(len * 0.52, 1, beam * 0.72).translate(0, 0, 0));
  },
  // ---- the great wood
  roothouse: (m, w, d) => {
    const r = Math.min(w, d) * 0.34;
    const [bark, low] = ['#8a6c4c', '#46382a'];
    trunk(m, r, 1.55, bark, low);
    roots(m, 9, r, Math.min(w, d) * 0.17, bark, low, 0.62);
    // a cap of moss for a roof, with a small garden of its own
    mossOn(m, lumpy(new THREE.SphereGeometry(r * 1.02, 14, 6, 0, TAU, 0, Math.PI / 2), 0.14, 7).scale(1, 0.78, 1).translate(0, 1.36, 0));
    for (let i = 0; i < 8; i++) {
      const a = m.r() * TAU;
      mossOn(m, lumpy(new THREE.IcosahedronGeometry(0.16, 0), 0.3, i + 2).scale(1, 0.6, 1).translate(Math.cos(a) * r * 0.9, 1.4 + m.r() * 0.12, Math.sin(a) * r * 0.9));
    }
    mushroom(m, r * 0.45, -r * 0.2, 2.16, 0.19, '#b8573a', '#8c3b2a', 'gleam', 0.05);
    mushroom(m, r * 0.7, r * 0.1, 1.98, 0.12, '#c8703e', '#8c3b2a');
    const front = r * 0.98;
    // a round door, round windows
    m.paint('paint', new THREE.CylinderGeometry(0.31, 0.31, 0.12, 18).rotateX(Math.PI / 2).translate(0, 0.37, front), '#5c4630');
    m.paint('paint', new THREE.CylinderGeometry(0.255, 0.255, 0.15, 18).rotateX(Math.PI / 2).translate(0, 0.37, front), '#4d7a4a');
    for (const s of [-0.1, 0.02, 0.13]) m.slab('paint', 0.014, 0.44, 0.02, s, 0.37, front + 0.075, '#36583a');
    m.add('bronze', new THREE.SphereGeometry(0.026, 6, 5).translate(0.15, 0.37, front + 0.09));
    m.paint('crag', lumpy(new THREE.CylinderGeometry(0.3, 0.32, 0.07, 9), 0.1, 2).translate(0, 0.03, front + 0.3), '#8c9080', '#5c6454');
    for (const [a, y, s] of [[0.75, 0.86, 0.22], [-0.75, 0.9, 0.22], [1.75, 0.8, 0.2], [-1.8, 0.8, 0.2], [0.2, 1.2, 0.17]]) pane(m, Math.sin(a) * r * 1.0, y, Math.cos(a) * r * 1.0, a, s, '#5c4630', true);
    m.paint('paint', limb([[-r * 0.4, 1.8, -r * 0.2], [-r * 0.42, 2.12, -r * 0.2], [-r * 0.3, 2.3, -r * 0.2]], () => 0.06, 7, 6), '#5a5650', '#3e3c38');
    m.smoke.push([-r * 0.28, 2.4, -r * 0.2]);
    // washing on a line, a bench
    m.slab('paint', 0.5, 0.04, 0.16, r * 0.95, 0.24, front + 0.02, '#8a6c4c', [0, 0.5, 0]);
    lantern(m, -0.42, 0.78, front + 0.06, 0xffb860, 2.3);
  },
  treehouse: (m, w, d) => {
    const r = Math.min(w, d) * 0.17;
    const [bark, low] = ['#80664a', '#443829'];
    const lift = 1.35;
    trunk(m, r, 3.3, bark, low);
    roots(m, 7, r, Math.min(w, d) * 0.26, bark, low, 0.7);
    // a round floor on struts, a hut of woven walls, a roof of leaves
    const R = Math.min(w, d) * 0.4;
    m.paint('paint', new THREE.CylinderGeometry(R, R * 0.97, 0.07, 18).translate(0, lift, 0), '#a48a62', '#6c5638', 0.16);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      m.paint('paint', limb([[Math.cos(a) * r * 0.95, lift - 0.6, Math.sin(a) * r * 0.95], [Math.cos(a) * R * 0.88, lift - 0.02, Math.sin(a) * R * 0.88]], () => 0.035, 5, 2), '#6c5638');
    }
    const h = 0.72;
    m.paint('paint', new THREE.CylinderGeometry(R * 0.7, R * 0.72, h, 16, 5).translate(0, lift + h / 2, 0), '#b89c6c', '#94784c', 0.2);
    for (let i = 0; i < 8; i++) m.paint('paint', cyl(0.028, 0.028, h, 5, Math.cos((i / 8) * TAU + 0.39) * R * 0.72, lift + h / 2, Math.sin((i / 8) * TAU + 0.39) * R * 0.72), '#5c4630');
    for (let j = 0; j < 4; j++) {
      const [a, b] = [R * (0.98 - j * 0.23), R * (0.7 - j * 0.2)];
      m.paint('paint', lumpy(new THREE.CylinderGeometry(Math.max(0.06, b), a, 0.3, 15, 1, true), 0.09, j + 2).translate(0, lift + h + 0.1 + j * 0.22, 0), j % 2 ? '#7c8c42' : '#66783a', '#465a2c', 0.18);
    }
    door(m, 0, lift + 0.04, R * 0.72, 0, 0.58, '#7c5a38', '#4a3826');
    for (const a of [0.95, -0.95, 2.2, -2.2]) pane(m, Math.sin(a) * R * 0.71, lift + 0.42, Math.cos(a) * R * 0.71, a, 0.19, '#4a3826', true);
    // steps wind up round the trunk to it, and a rail runs round
    for (let i = 0; i < 11; i++) {
      const a = 0.3 + i * 0.42;
      m.paint('paint', face(new THREE.BoxGeometry(0.17, 0.035, 0.42).translate(0, 0, r + 0.2), 0, 0.1 + i * 0.12, 0, a), '#a48a62', '#7c6444');
    }
    for (let i = 0; i < 16; i++) if (i % 16 > 1) m.paint('paint', cyl(0.016, 0.018, 0.26, 4, Math.sin((i / 16) * TAU) * R * 0.96, lift + 0.16, Math.cos((i / 16) * TAU) * R * 0.96), '#7c6444');
    m.paint('paint', new THREE.TorusGeometry(R * 0.96, 0.014, 4, 22).rotateX(Math.PI / 2).translate(0, lift + 0.29, 0), '#a48a62');
    lantern(m, 0.34, lift + 0.6, R * 0.86, 0xffb860, 2);
    lantern(m, -R * 0.7, lift - 0.22, R * 0.5, 0xffb860, 1.6);
    mossOn(m, lumpy(new THREE.CylinderGeometry(r * 1.0, r * 0.95, 0.18, 9), 0.2, 4).translate(0, 3.2, 0));
  },
  giantcap: (m, w, d) => {
    const s = Math.min(w, d);
    const [cap, rim] = [['#3f7f96', '#27566c'], ['#b8573a', '#7c3428'], ['#8a5c9c', '#5a3a70']][Math.floor(m.r() * 3)];
    mushroom(m, 0.02, -0.04 * s, 0.75 + s * 0.52, s * 0.42, cap, rim, 'gleam', 0.07 * s);
    mushroom(m, 0.3 * s, 0.22 * s, 0.34 + s * 0.14, s * 0.17, cap, rim, 'gleam', -0.02);
    mushroom(m, -0.28 * s, 0.26 * s, 0.24 + s * 0.08, s * 0.12, cap, rim);
    mossOn(m, lumpy(new THREE.SphereGeometry(0.3 * s, 9, 4, 0, TAU, 0, Math.PI / 2), 0.2, 3).scale(1.2, 0.26, 1.1));
    m.lights.push({ x: 0, y: 0.7, z: 0.4 * s, color: 0x4ad0dc, intensity: 1.8, fire: false });
  },
  idol: (m, w, d) => {
    const s = Math.min(w, d);
    const [stone, low] = ['#8c9282', '#4e5a48'];
    m.paint('crag', lumpy(new THREE.BoxGeometry(0.86 * s, 0.2, 0.8 * s, 3, 1, 3), 0.06, 4).translate(0, 0.08, 0), stone, low);
    // a broad face: brow, nose, lips, long ears, its headdress broken on one side
    const h = 1.05 * s ** 0.6;
    m.paint('crag', lumpy(new THREE.BoxGeometry(0.6 * s, h, 0.52 * s, 3, 4, 3), 0.07, 8).translate(0, 0.18 + h / 2, -0.03 * s), stone, low, 0.08);
    const f = 0.24 * s;
    const y = (k: number) => 0.18 + h * k;
    m.slab('crag', 0.56 * s, 0.1 * h, 0.1 * s, 0, y(0.76), f, stone);
    m.paint('crag', new THREE.ConeGeometry(0.09 * s, 0.34 * h, 4).rotateY(Math.PI / 4).translate(0, y(0.58), f + 0.02), stone);
    for (const k of [0.27, 0.35]) m.slab('crag', 0.26 * s, 0.055 * h, 0.09 * s, 0, y(k), f, '#7c8272');
    for (const e of [-1, 1]) {
      m.add('gleam', new THREE.SphereGeometry(0.045 * s, 7, 5).scale(1.3, 0.7, 0.6).translate(e * 0.15 * s, y(0.65), f + 0.015));
      m.slab('crag', 0.09 * s, 0.42 * h, 0.16 * s, e * 0.33 * s, y(0.5), 0, stone, [0, 0, 0], low);
      m.add('bronze', new THREE.TorusGeometry(0.05 * s, 0.013, 5, 12).translate(e * 0.34 * s, y(0.25), 0.05));
    }
    for (let i = 0; i < 5; i++) if (i !== 3) m.slab('crag', 0.1 * s, (0.2 + (i % 2) * 0.1) * h, 0.2 * s, (i / 4 - 0.5) * 0.52 * s, y(1.08), -0.03 * s, stone, [0, 0, (i - 2) * -0.1], low);
    mossOn(m, lumpy(new THREE.SphereGeometry(0.3 * s, 9, 4, 0, TAU, 0, Math.PI / 2), 0.25, 5).scale(1, 0.4, 0.8).translate(0.05 * s, y(0.98), -0.06 * s));
    mossOn(m, lumpy(new THREE.IcosahedronGeometry(0.14 * s, 1), 0.3, 6).scale(1.4, 0.5, 1).translate(-0.24 * s, 0.2, 0.26 * s));
    // what is still brought to it: candles, a bowl
    for (const [x, t] of [[-0.24, 0.12], [-0.15, 0.08], [0.25, 0.1]]) {
      m.paint('paint', cyl(0.022, 0.026, t, 6, x * s, 0.18 + t / 2, 0.36 * s), '#e2d8b8');
      m.box('window', 0.022, 0.045, 0.022, x * s, 0.2 + t, 0.36 * s);
    }
    m.paint('paint', new THREE.CylinderGeometry(0.09, 0.05, 0.05, 9).translate(0.06 * s, 0.21, 0.36 * s), '#a4683c');
    m.lights.push({ x: 0, y: 0.5, z: 0.6 * s, color: 0xffb860, intensity: 1.3, fire: false });
  },
} satisfies Partial<Record<SceneryKind, Build>>;
