// The Wrack Coast's own models (../scenery.ts): lights, drowned roofs, hulls and what the sea gives back.
// Some three units to a house; front to +Z.

import * as THREE from 'three';
import { lumpy } from '../../models/nature';
import { arc, type Carver, type Model } from '../scenery';

const TAU = Math.PI * 2;
const [ROCK, WEED] = ['#4e5453', '#2b332c'];
const WALLS = ['#d9d3c2', '#8fa3a6', '#b9c0b4', '#c9a46a', '#a8574a', '#7f93a0'];
const ROOFS = ['#566069', '#49535e', '#6b5a50'];

/** A tall narrow house of the harbour, boarded and painted; `seed` tells its colours. */
export const harbourHouse: Model = (m) => {
  const wall = WALLS[m.seed % WALLS.length];
  const [w, d, h] = [1.9 + (m.seed % 3) * 0.3, 1.8, 1.5 + (m.seed % 2) * 0.4];
  m.block('#6d6c66', w + 0.12, 0.5, d + 0.12, 0, 0, 0, undefined, '#4a4d49');
  m.block(wall, w, h, d, 0, 0.2 + h / 2, 0);
  for (const s of [-1, 1]) m.block('#ece7da', 0.09, h, 0.05, s * (w / 2 - 0.05), 0.2 + h / 2, d / 2 + 0.01);
  m.roof(ROOFS[m.seed % 3], d, w, 0.2 + h, 1.15, 0, 0, wall, Math.PI / 2);
  m.block('#7b6e62', 0.28, 1, 0.28, w * 0.24, h + 1, -0.35);
  m.block(m.seed % 2 ? '#3f6470' : '#7a3b32', 0.42, 0.78, 0.05, -w * 0.2, 0.6, d / 2 + 0.03);
  m.pane(w * 0.24, 0.95, d / 2 + 0.03, 0.26);
  m.pane(0, h + 0.55, d / 2 + 0.03, 0.22);
  if (m.seed % 3 === 0) m.smoke.push([w * 0.24, h + 1.65, -0.35]);
};
/** The same, given up: no light, no smoke, weed to the sills. */
export const drownedHouse: Model = (m) => {
  const wall = ['#8d958f', '#9b9684', '#7d8885'][m.seed % 3];
  m.block(wall, 2.1, 2, 1.8, 0, 0.7, 0, undefined, '#3e4a3c');
  m.roof('#4a5156', 1.8, 2.1, 1.7, 1.1, 0, 0, wall, Math.PI / 2);
  m.block('#2b2f30', 0.4, 0.5, 0.05, 0.4, 1.15, 0.92);
  m.block('#2b2f30', 0.3, 0.36, 0.05, -0.4, 1.95, 0.92);
};
/** The inn on the quay; a floor higher once the company paid for it. */
const inn = (floors: number): Model => (m) => {
  const h = 1.25 * floors;
  m.block('#6d6c66', 4.3, 0.5, 2.5, 0, 0, 0);
  for (let i = 0; i < floors; i++) {
    m.block(i % 2 ? '#e4dcc6' : '#93a9a6', 4.1 + i * 0.16, 1.25, 2.3 + i * 0.16, 0, 0.2 + 1.25 * (i + 0.5), 0);
    for (const x of [-1.45, -0.5, 0.5, 1.45]) if (i || x !== -0.5) m.pane(x, 0.85 + 1.25 * i, 1.18 + i * 0.08, 0.26);
  }
  m.roof('#4c5862', 4.2, 2.5, 0.2 + h, 1.2, 0, 0, '#d6cdb6');
  for (const x of [-1.4, 1.3]) m.block('#7b6e62', 0.36, 0.95, 0.36, x, h + 1.15, -0.3);
  m.block('#7a3b32', 0.5, 0.9, 0.06, -0.5, 0.6, 1.2);
  m.stick('#4a3b2c', [[-1.9, 1.5, 1.2], [-1.9, 1.5, 1.8]], 0.04, 0.04);
  m.block('#c9a24a', 0.06, 0.44, 0.5, -1.9, 1.2, 1.6);
  m.smoke.push([-1.4, h + 1.8, -0.3]);
};
export const lowInn = inn(2);
export const highInn = inn(3);

/** A lighthouse: a white tower, its gallery and lamp room (a light over it is a `Beam`). `stout`: the cape's, squat, with its horn. */
const tower = (stout: boolean): Model => (m) => {
  const [h, r] = stout ? [3.2, 1.05] : [5.4, 0.82];
  m.lump(ROCK, r * 2.1, 0.55, r * 1.9, 0, 0, 0, WEED, 0.5);
  const bands = stout ? 3 : 5;
  for (let i = 0; i < bands; i++) {
    const [a, b] = [i, i + 1].map((k) => r * (1.12 - (k / bands) * 0.42));
    m.tint(new THREE.CylinderGeometry(b, a, h / bands, 14).translate(0, 0.2 + ((i + 0.5) * h) / bands, 0), i % 2 ? (stout ? '#3d5663' : '#b04a3a') : '#efeadd', i % 2 ? (stout ? '#34495a' : '#8f3b30') : '#d5cebd');
  }
  const y = h + 0.2;
  m.post('#d8d2c2', r * 0.78, r * 1.08, 0.16, 0, y, 0, 14);
  for (let i = 0; i < 8; i++) m.block('#2c3136', 0.04, 0.3, 0.04, Math.cos((i / 8) * TAU) * r, y + 0.3, Math.sin((i / 8) * TAU) * r);
  m.tint(new THREE.TorusGeometry(r, 0.025, 4, 14).rotateX(Math.PI / 2).translate(0, y + 0.45, 0), '#2c3136');
  m.post('#33424a', r * 0.56, r * 0.56, 0.72, 0, y + 0.14, 0, 8);
  m.tint(new THREE.ConeGeometry(r * 0.78, 0.55, 8).translate(0, y + 1.12, 0), '#41685f', '#2c4a45');
  m.block('#3d342c', 0.5, 0.95, 0.08, 0.1, 0.75, r * 1.07);
  for (const k of [0.45, 0.7]) m.block('#2f3a40', 0.18, 0.34, 0.06, 0.05, h * k + 0.4, r * (1.09 - k * 0.42));
  if (stout) {
    // the great horn, looking out to sea
    m.tint(new THREE.CylinderGeometry(0.62, 0.12, 1.9, 10, 1, true).rotateZ(-1.25).rotateY(-0.5).translate(1.35, 1.7, 0.75), '#b98d42', '#6f5226');
    m.stick('#4a4138', [[1.1, 0.2, 0.7], [1.2, 1.4, 0.7]], 0.09, 0.07);
    m.block('#cfc9ba', 1.9, 1.1, 1.5, -1.5, 0.6, 0.3);
    m.roof('#566069', 1.9, 1.5, 1.1, 0.7, -1.5, 0.3, '#cfc9ba');
  }
};
export const lighthouse = tower(false);
export const fogTower = tower(true);
/** What shines in it: only its panes. */
export const lampRoom = (stout: boolean): Model => (m) => m.post(stout ? '#eaf4ff' : '#ffdf9a', stout ? 0.62 : 0.49, stout ? 0.62 : 0.49, 0.6, 0, stout ? 3.6 : 5.8, 0, 8, undefined, 3);
/** An iron frame with a lamp basket: a light where nobody builds in stone. */
export const lightFrame: Model = (m) => {
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.stick('#4a3f3a', [[x * 0.6, 0, z * 0.6], [x * 0.18, 3.2, z * 0.18]], 0.06, 0.045, 4);
  for (const y of [1, 2.1]) m.tint(new THREE.TorusGeometry(0.62 - y * 0.12, 0.035, 4, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).translate(0, y, 0), '#5c4a40');
  m.post('#33302e', 0.2, 0.34, 0.4, 0, 3.15, 0, 7);
};

export const boathouse: Model = (m) => {
  m.block('#7a3f36', 2.2, 1.3, 2.6, 0, 0.65, -0.6);
  m.roof('#4c5862', 2.6, 2.2, 1.3, 0.9, 0, -0.6, '#7a3f36', Math.PI / 2);
  m.block('#2a2421', 1.5, 1, 0.08, 0, 0.5, 0.71);
  // the slip, and the red boat on it
  m.block('#8f8674', 1.4, 0.1, 3.2, 0, 0.05, 2.1, [0.12, 0, 0]);
  rowboat(m, 0, 0.42, 2.2, Math.PI / 2, '#d0402c', '#f0ece0');
};

/** A small open boat, its keel along X (or turned), into another model. */
function rowboat(m: Carver, x: number, y: number, z: number, turn: number, paint: string, rim = '#cdbd98', size = 1) {
  const hull = new THREE.CylinderGeometry(0.42, 0.26, 0.42, 8, 1, false).scale(2.4, 1, 1);
  const pos = hull.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setY(i, 0.21 + (Math.abs(pos.getX(i)) / 1) ** 2 * 0.2);
  const place = (g: THREE.BufferGeometry) => g.scale(size, size, size).rotateY(turn).translate(x, y, z);
  m.tint(place(hull), paint, paint);
  m.tint(place(new THREE.CircleGeometry(0.36, 8).rotateX(-Math.PI / 2).scale(2.3, 1, 0.9).translate(0, 0.255, 0)), '#4d4034');
  for (const s of [-0.35, 0.3]) m.tint(place(new THREE.BoxGeometry(0.14, 0.04, 0.78).translate(s, 0.29, 0)), rim);
}
export const boat: Model = (m) => rowboat(m, 0, 0.12, 0, 0, ['#3f6470', '#a8574a', '#6e7f4a', '#c9a46a'][m.seed % 4]);

/** A two-masted ship at her moorings, sails furled. */
export const moored: Model = (m) => {
  shell(m, 4.4, 1.3, 1, '#5a4634', '#2f2720');
  for (const [x, h] of [[-0.9, 3.4], [0.9, 4]]) {
    m.stick('#8a7250', [[x, 0.6, 0], [x, h, 0]], 0.07, 0.04, 5);
    for (const y of [h * 0.55, h * 0.8]) {
      m.block('#8a7250', 0.06, 0.06, 1.7, x, y, 0);
      m.block('#e2d8c0', 0.16, 0.13, 1.5, x, y - 0.08, 0);
    }
  }
  m.stick('#8a7250', [[2, 0.95, 0], [3.1, 1.5, 0]], 0.05, 0.03, 4);
};
/** A ship's hull with its deck, bow to +X, her keel at the origin; `tilt` lays her over. */
export function shell(m: Carver, len: number, beam: number, tall: number, side: string, foot: string, tilt = 0) {
  const shaped = (g: THREE.BufferGeometry) => {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [x, y] = [pos.getX(i) / (len / 2), pos.getY(i)];
      // the bow comes to a point and rises, the stern stands high
      pos.setZ(i, pos.getZ(i) * (x > 0 ? 1 - x ** 2 * 0.85 : 1 - x ** 6 * 0.25));
      if (y > 0) pos.setY(i, y + Math.abs(x) ** 2.5 * tall * (x > 0 ? 0.35 : 0.5));
    }
    return g.translate(0, tall / 2, 0).rotateX(tilt);
  };
  m.tint(shaped(new THREE.CylinderGeometry(1, 0.62, 1, 14, 2).scale(len / 2, tall, beam / 2)), side, foot);
  // planks from rail to rail, light and dark, the rail standing round them
  const [deck, seam] = ['#8b7a5e', '#6d5e48'];
  for (let i = -3; i <= 3; i++) {
    const w = beam / 8.6;
    const g = new THREE.PlaneGeometry(len * 0.9 * Math.sqrt(1 - (i / 4.4) ** 2), w * 0.96, 8, 1).rotateX(-Math.PI / 2);
    m.tint(shaped(g.translate(0, tall / 2 + 0.025, i * w)), i % 2 ? deck : seam);
  }
}

/** The bones of a hull, half in the sand: keel, ribs, a few planks still on. */
export const wreck: Model = (m) => {
  m.stick('#4a3f33', [[-2.4, 0.35, 0], [-1, 0.02, 0], [1.4, 0.05, 0], [2.6, 1.1, 0]], 0.12, 0.09, 5);
  for (let i = 0; i < 8; i++) {
    const x = -1.9 + i * 0.55;
    const k = Math.sin(((i + 1.2) / 9.5) * Math.PI);
    for (const s of [-1, 1]) {
      const whole = (i * 7 + (s > 0 ? 3 : 0) + m.seed) % 4 ? 1 : 0.55;
      m.stick('#6b5b49', arc(4, (t) => [x + t * 0.1, 0.05 + t * whole * 1.25 * k + 0.1 * t, s * Math.sin(Math.min(1, t * whole) * 1.7) * 0.85 * k]), 0.075, 0.045, 4, '#3a3a2e');
    }
  }
  for (const [y, z, l] of [[0.35, 0.72, 2.6], [0.62, 0.84, 1.7], [0.3, -0.7, 2.1]]) m.block('#75654f', l, 0.2, 0.05, -0.4, y, z, undefined, '#454232');
};
/** Bow of a drowned ship, standing up out of the weed. */
export const bow: Model = (m) => {
  m.tint(new THREE.ConeGeometry(0.95, 3, 7, 3, true).scale(1, 1, 0.55).rotateZ(-0.45).translate(0.4, 1.2, 0), '#55574a', '#2a3428');
  m.stick('#6b5b49', [[1, 2.3, 0], [2.1, 3.4, 0]], 0.08, 0.04, 5);
  for (let i = 0; i < 4; i++) m.stick('#3f4a2c', [[0.2 + i * 0.25, 1.9 + i * 0.1, 0.4], [0.1 + i * 0.3, 0.9, 0.7]], 0.05, 0.02, 3);
};
/** The bell of the drowned, sunk to its shoulder. */
export const greatBell: Model = (m) => {
  const cup = new THREE.LatheGeometry([[0, 1.5], [0.42, 1.45], [0.62, 1.1], [0.72, 0.5], [0.98, 0.08], [1.05, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 12);
  m.tint(cup.rotateZ(0.5).translate(0, -0.12, 0), '#6f9a86', '#3f5a48');
  m.tint(new THREE.TorusGeometry(0.2, 0.06, 5, 8).rotateZ(0.5).translate(-0.8, 1.42, 0), '#5a7a68');
};

/** The prison ship, black, mastless, on her side; `open`: her ports. */
const hulk = (open: boolean): Model => (m) => {
  // (she leans away from the south, so that her side is what one sees of her)
  const LEAN = -0.22;
  const at = (y: number, z: number): [number, number] => [y * Math.cos(LEAN) - z * Math.sin(LEAN), y * Math.sin(LEAN) + z * Math.cos(LEAN)];
  shell(m, 8.6, 2.7, 2, '#3a3532', '#1c1b1b', LEAN);
  // her house aft, and the hatches they let them out by
  for (const [x, w, h, d] of [[-3, 1.5, 0.8, 1.7], [0.9, 0.7, 0.14, 0.8], [-0.8, 0.7, 0.14, 0.8]]) {
    const lit = open && h < 0.5;
    m.block(h > 0.5 ? '#54483c' : lit ? '#e8a55a' : '#2a2522', w, h, d, x, ...at(2.05 + h / 2, 0), [LEAN, 0, 0], undefined, lit ? 0.6 : 0);
  }
  for (let i = 0; i < 9; i++) for (const row of [0.95, 1.5]) {
    const x = -3.1 + i * 0.62;
    const side = 1.35 * (0.62 + 0.19 * row) * (x > 0 ? 1 - (x / 4.3) ** 2 * 0.85 : 1) + 0.02;
    m.block(open ? '#e8a55a' : '#a39c8c', 0.3, 0.26, 0.08, x, ...at(row, side), [LEAN, 0, 0], undefined, open ? 0.6 : 0);
    if (open) m.block('#4a4440', 0.32, 0.05, 0.26, x, ...at(row + 0.2, side + 0.12), [LEAN - 0.3, 0, 0]);
    else for (const s of [-0.07, 0.07]) m.block('#1c1b1b', 0.035, 0.28, 0.1, x + s, ...at(row, side + 0.01), [LEAN, 0, 0]);
  }
  for (const x of [-2, 0.4, 2.2]) {
    const [y, z] = at(1.9, 0);
    m.stick('#6a5a48', [[x, y, z], [x, y + 0.75, z - 0.16]], 0.2, 0.17, 7);
  }
  m.lump('#cbbd95', 4.4, 0.34, 1.1, 0, -0.05, 1, '#a89a72', 0.2);
  for (let i = 0; i < 3; i++) m.stick('#4a4440', [[4 + i * 0.05, 1.7, 0.7], [4.9 + i * 0.1, 0.05, 1.6 + i * 0.3]], 0.035, 0.035, 3);
};
export const shutHulk = hulk(false);
export const openHulk = hulk(true);

/** The rope works, long, low and burned. */
export const ropeworks: Model = (m) => {
  m.block('#5f5a52', 9.6, 0.5, 2.1, 0, 0.22, 0, undefined, '#46433d');
  for (let i = 0; i <= 12; i++) {
    const x = -4.7 + i * 0.783;
    if (i % 5 === 3) continue;
    for (const s of [-1, 1]) m.stick('#2c2724', [[x, 0.3, s * 1], [x, 1.1, s * 1], [x + 0.05, 1.9, s * 0.05]], 0.08, 0.055, 4);
  }
  for (const [x, w] of [[-3.6, 2.2], [3.4, 1.8]]) for (const s of [-1, 1]) m.block('#4b4541', w, 0.06, 1.25, x, 1.52, s * 0.52, [s * 0.68, 0, 0]);
  m.stick('#2c2724', [[-4.7, 1.92, 0], [1.6, 1.88, 0]], 0.06, 0.05, 4);
  m.block('#6b5a4e', 0.8, 2.6, 0.8, -5.3, 1.2, 0.2);
  for (const [x, z, s] of [[1.6, 1.8, 0.5], [2.8, 1.9, 0.42], [2.2, 2.6, 0.45], [-1.2, 1.9, 0.4]]) for (let k = 0; k < 2; k++) m.tint(new THREE.TorusGeometry(s - k * 0.1, 0.13, 5, 11).rotateX(Math.PI / 2).translate(x, 0.12 + k * 0.2, z), '#c0a468', '#8a7040');
};

/** A pole on a cliff path with a false light on it. */
export const falseLamp: Model = (m) => {
  m.stick('#5b4a38', [[0, 0, 0], [0.05, 1.7, 0], [0.5, 1.85, 0]], 0.06, 0.04, 4);
  m.block('#ffcf70', 0.24, 0.32, 0.24, 0.5, 1.55, 0, undefined, '#ff9d3c', 2.4);
  m.tint(new THREE.ConeGeometry(0.22, 0.16, 4).translate(0.5, 1.8, 0), '#33302c');
};
export const fallenLamp: Model = (m) => {
  m.stick('#5b4a38', [[-0.8, 0.05, 0], [0.8, 0.1, 0.2]], 0.06, 0.04, 4);
  m.block('#7a7468', 0.24, 0.24, 0.3, 1, 0.12, 0.25, [0.5, 0.3, 0]);
};

/** The chapel the tide rings, on its rock, with the ship on a pole that sailors gave. */
export const tideChapel: Model = (m) => {
  m.block('#a9a593', 2.7, 1.3, 1.6, 0.3, 0.65, 0, undefined, '#66705a');
  m.roof('#59636a', 2.7, 1.6, 1.3, 1, 0.3, 0, '#a9a593');
  m.block('#b3af9d', 1.2, 2.7, 1.2, -1.5, 1.35, 0, undefined, '#6d7560');
  m.tint(new THREE.ConeGeometry(0.95, 1.1, 4).rotateY(Math.PI / 4).translate(-1.5, 3.25, 0), '#59636a');
  for (const [x, z] of [[-1.5, 0.61], [-1.5, -0.61]]) m.block('#23282a', 0.4, 0.6, 0.04, x, 2.2, z);
  m.block('#4a382a', 0.5, 0.85, 0.05, -1.5, 0.45, 0.62);
  for (const x of [0, 0.75, 1.3]) m.pane(x, 0.75, 0.82, 0.18);
  m.stick('#8a7250', [[1.9, 0, 1.6], [1.9, 2.1, 1.6]], 0.05, 0.04, 4);
  rowboat(m, 1.9, 2.2, 1.6, 0.4, '#c9a46a', '#e8e0cc', 0.5);
  m.stick('#8a7250', [[1.9, 2.3, 1.6], [1.9, 3, 1.6]], 0.025, 0.02, 3);
  m.tint(new THREE.PlaneGeometry(0.42, 0.42).rotateY(0.4).translate(1.92, 2.7, 1.6), '#efe8d8');
};

/** The customs house of the old port, up to its lintels in the sea, its clock stopped. */
export const customsHouse: Model = (m) => {
  m.block('#8f9a92', 4.8, 1.7, 2.4, 0, 0.55, -0.5, undefined, '#3c4c42');
  for (let i = 0; i < 6; i++) m.post('#b9bfb2', 0.17, 0.14, 1.6, -2 + i * 0.8, -0.1, 1.05, 7, '#4a5c4c');
  m.block('#a9b0a4', 5.1, 0.28, 3.4, 0, 1.6, -0.1);
  const tri = new THREE.Shape([new THREE.Vector2(-2.5, 0), new THREE.Vector2(2.5, 0), new THREE.Vector2(0, 1.05)]);
  m.tint(new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false }).translate(0, 1.74, 1.1), '#a9b0a4');
  m.tint(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12).rotateX(Math.PI / 2).translate(0, 2.1, 1.44), '#ece6d2');
  m.block('#2b2f30', 0.04, 0.24, 0.05, 0.04, 2.16, 1.48, [0, 0, 0.5]);
  m.block('#2b2f30', 0.04, 0.17, 0.05, -0.06, 2.06, 1.48, [0, 0, -1.2]);
  m.roof('#56645f', 2.9, 4.8, 1.74, 1.05, 0, -0.6, '#8f9a92', Math.PI / 2);
};
export const drownedTower: Model = (m) => {
  m.block('#98a096', 1.3, 4, 1.3, 0, 1.4, 0, undefined, '#3c4c42');
  m.block('#2b2f30', 0.42, 0.7, 1.34, 0, 2.7, 0);
  m.tint(new THREE.ConeGeometry(1.05, 1.7, 4).rotateY(Math.PI / 4).translate(0, 4.2, 0), '#4c5a56');
};
/** Only its roof stands out of the water. */
export const sunkenRoof: Model = (m) => {
  m.roof(['#5c6a66', '#6b6155', '#4f5c63'][m.seed % 3], 2.6, 1.9, 0.1, 1, 0, 0, '#7f8a80');
  m.block('#6b6058', 0.32, 1, 0.32, 0.7, 0.95, -0.2, undefined, '#3f4a40');
};

/** A pillar the sea cut off from the land, `tall` units high, white with gulls. */
const stack = (tall: number): Model => (m) => {
  const g = lumpy(new THREE.CylinderGeometry(0.55, 1, tall, 7, 4), 0.42, m.seed).translate(0, tall / 2 - 0.4, 0);
  m.tint(g, '#6a6e6a', '#2a302d');
  m.lump('#eef0ea', 0.62, 0.22, 0.58, 0.02, tall - 0.42, 0, '#b9bdb2', 0.5, 0);
  m.lump(ROCK, 1.5, 0.35, 1.3, 0.2, 0, 0.1, WEED, 0.6);
};
export const highStack = stack(4.6);
export const midStack = stack(3.1);
export const lowStack = stack(1.7);
export const skerry: Model = (m) => {
  for (let i = 0; i < 5; i++) {
    const [a, d] = [m.r() * 6.3, i * 0.42];
    const s = 0.95 - i * 0.12;
    m.lump(i % 2 ? '#565c5a' : '#454b4a', s * 1.25, s * (0.45 + m.r() * 0.6), s * 0.85, Math.cos(a) * d * 1.3, -0.05, Math.sin(a) * d * 0.8, WEED, 0.75);
  }
};
export const crate: Model = (m) => {
  m.block('#9a7c50', 0.9, 0.8, 0.8, 0, 0.7, 0, [0.4, 0.3, 0.2]);
  for (const s of [-0.3, 0.3]) m.block('#6a5234', 0.94, 0.12, 0.84, 0, 0.7 + s, 0, [0.4, 0.3, 0.2]);
};

/** The iron cage at the crossroads; `full`: with him in it. */
const cage = (full: boolean): Model => (m) => {
  m.stick('#4c3d2e', [[0, 0, 0], [0, 3.1, 0], [1, 3.2, 0]], 0.11, 0.08, 5);
  m.stick('#4c3d2e', [[0, 2.4, 0], [0.6, 3.15, 0]], 0.06, 0.06, 4);
  m.block('#3a3836', 0.03, 0.4, 0.03, 0.95, 3, 0);
  for (let i = 0; i < 7; i++) m.stick('#3a3836', arc(4, (t) => [0.95 + Math.cos((i / 7) * TAU) * Math.sin(0.25 + t * 2.5) * 0.36, 2.8 - t * 1.35, Math.sin((i / 7) * TAU) * Math.sin(0.25 + t * 2.5) * 0.36]), 0.022, 0.022, 3);
  if (!full) return;
  m.block('#6b5a4a', 0.26, 0.6, 0.22, 0.95, 1.95, 0, undefined, '#4a4038');
  m.lump('#d8cdb4', 0.13, 0.15, 0.13, 0.95, 2.4, 0.03);
};
export const fullCage = cage(true);
export const emptyCage = cage(false);

/** A landing stage: planks on posts, going out along +Z; a bell on a post, the tide board. */
export const landingStage: Model = (m) => {
  for (let i = 0; i < 9; i++) m.block(i % 2 ? '#a08e70' : '#8e7d62', 1.3, 0.08, 0.5, 0, 0.5, i * 0.56);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) m.post('#5a4c3a', 0.09, 0.08, 1.5, s * 0.62, -0.65, i * 1.5 + 0.1, 5, '#2f3a2c');
  m.stick('#5a4c3a', [[-1.3, 0, -0.3], [-1.3, 1.7, -0.3], [-0.8, 1.7, -0.3]], 0.07, 0.05, 4);
  m.tint(new THREE.CylinderGeometry(0.08, 0.2, 0.3, 8).translate(-0.85, 1.42, -0.3), '#b98d42', '#7a5a28');
  m.block('#e6dfca', 0.9, 1.1, 0.07, 1.5, 1.1, -0.4, [0, -0.2, 0]);
  for (let i = 0; i < 4; i++) m.block('#3f6470', 0.66, 0.07, 0.03, 1.49, 0.78 + i * 0.22, -0.35, [0, -0.2, 0]);
  for (const s of [-0.4, 0.4]) m.post('#5a4c3a', 0.05, 0.05, 1.7, 1.5 + s, 0, -0.42 + s * -0.2, 4);
};
/** A flat ferry. */
export const flatBoat: Model = (m) => {
  m.block('#7f6c50', 2.6, 0.3, 1.3, 0, 0.1, 0, undefined, '#4d4434');
  m.block('#a58f6c', 2.4, 0.06, 1.1, 0, 0.27, 0);
  for (const s of [-1, 1]) m.block('#6a5840', 0.14, 0.24, 1.3, s * 1.25, 0.34, 0);
};

/** A black rock with a hole through it, ferns inside. */
export const seaArch: Model = (m) => {
  const g = lumpy(new THREE.TorusGeometry(1.7, 0.72, 6, 9, Math.PI), 0.36, 5).scale(1, 1.15, 1.25);
  m.tint(g.translate(0, -0.2, -0.4), '#4d5453', '#232a26');
  m.lump('#5a6460', 1.1, 0.7, 1.2, -1.9, 0.1, 0.5, WEED, 0.5);
  m.lump('#5a6460', 0.9, 0.55, 1, 2, 0.05, 0.3, WEED, 0.5);
  for (let i = 0; i < 6; i++) m.stick('#7fa64e', [[-0.5 + i * 0.2, 0.05, -0.2], [-0.6 + i * 0.26, 0.42, 0], [-0.75 + i * 0.32, 0.3, 0.3]], 0.05, 0.01, 3);
  m.tint(new THREE.CircleGeometry(0.62, 12).rotateX(-Math.PI / 2).scale(1.2, 1, 0.7).translate(0, 0.08, 0.35), '#6fd0c0', undefined, 0.35);
};
export const bottleTree: Model = (m) => {
  m.stick('#8a8474', [[0, 0, 0], [0.1, 1, 0], [-0.15, 2, 0.1]], 0.14, 0.06, 5);
  for (const [x, y, z] of [[0.95, 2.1, 0.2], [-0.95, 1.9, -0.2], [0.4, 2.6, -0.5], [-0.5, 2.7, 0.5]]) m.stick('#8a8474', [[0, 1.2 + y * 0.1, 0], [x * 0.6, y * 0.8, z * 0.6], [x, y, z]], 0.06, 0.025, 4);
  const glass = ['#59b08a', '#4a8fc4', '#c98a3c', '#8ad0c0', '#b8d8d8'];
  for (let i = 0; i < 46; i++) {
    const [a, d] = [i * 2.4, 0.45 + Math.sqrt(i) * 0.34];
    m.tint(new THREE.CylinderGeometry(0.03, 0.09, 0.36, 5).rotateZ(i % 3 ? 1.35 : 0.2).rotateY(a * 3).translate(Math.cos(a) * d, 0.1, Math.sin(a) * d * 0.8), glass[i % 5], undefined, 0.45);
  }
};
/** A whale's ribs, like a hall without a roof. */
export const whaleRibs: Model = (m) => {
  const bone = '#e8e0c8';
  m.stick(bone, [[-4, 0.25, 0], [-1, 0.32, 0.12], [2, 0.3, -0.05], [4.4, 0.18, 0.2]], 0.26, 0.12, 5, '#a89c78');
  for (let i = 0; i < 8; i++) {
    const [x, k] = [-2.7 + i * 0.68, Math.sin(((i + 1.6) / 10.5) * Math.PI)];
    for (const s of [-1, 1]) m.stick(bone, arc(5, (t) => [x + t * 0.25, 0.2 + Math.sin(t * 1.95) * 2.35 * k, s * Math.sin(t * 2.75) * 1.35 * k * (1 - t * 0.12)]), 0.12, 0.05, 4, '#a89c78');
  }
  for (const s of [-1, 1]) m.stick(bone, arc(5, (t) => [-3.9 - t * 2.3, 0.2 + Math.sin(t * 3) * 0.4, s * Math.sin(t * 2.6 + 0.35) * 0.72]), 0.15, 0.06, 4, '#a89c78');
  m.lump(bone, 0.8, 0.5, 0.7, -3.9, 0.35, 0, '#a89c78', 0.3);
};
/** The smugglers' door in the cliff, its hoist, what came by night. */
export const caveMouth: Model = (m) => {
  for (const [x, y, s] of [[-1.35, 0.5, 1.1], [1.3, 0.5, 1.05], [-0.7, 1.7, 0.9], [0.75, 1.75, 0.95], [0, 2.1, 0.9]]) m.lump('#5c6260', s, s * 0.95, s * 0.8, x, y, -0.4, '#363c39', 0.45);
  m.block('#0f1112', 1.7, 1.7, 0.2, 0, 0.75, 0.05);
  m.stick('#5a4c3a', [[1.2, 2.4, 0], [1.25, 3.1, 0.2], [1.2, 3.2, 1.5]], 0.09, 0.07, 4);
  m.block('#c9b888', 0.03, 1.7, 0.03, 1.2, 2.35, 1.45);
  m.block('#8a6c44', 0.5, 0.5, 0.5, 1.2, 1.35, 1.45);
  barrels(m, [[-1.5, 1.1], [-1.05, 1.35], [-1.3, 0.75]]);
};
function barrels(m: Carver, at: Array<[number, number]>) {
  for (const [x, z] of at) {
    m.post('#8a6034', 0.17, 0.17, 0.5, x, 0, z, 7);
    for (const y of [0.1, 0.36]) m.post('#3f3a34', 0.185, 0.185, 0.05, x, y, z, 7);
  }
}
/** A raker's hut in the dunes, her baskets by the door. */
export const shellHut: Model = (m) => {
  m.block('#9c927c', 2, 1, 1.5, 0, 0.5, 0);
  m.roof('#b0a070', 2, 1.5, 1, 0.8, 0, 0, '#9c927c');
  m.block('#5a4a38', 0.42, 0.72, 0.05, -0.3, 0.4, 0.77);
  m.pane(0.5, 0.6, 0.77, 0.2);
  m.lump('#ece4d2', 0.7, 0.35, 0.55, 1.6, 0.05, 0.6, '#c8bca4', 0.5);
  m.post('#a88850', 0.16, 0.24, 0.3, 0.9, 0, 1.2, 8);
  m.smoke.push([0.6, 2.1, 0]);
};
/** A boat turned over, with a door in its side: a house of Gull Island. */
export const hullHouse: Model = (m) => {
  const paint = ['#4d6a72', '#8a4a40', '#6b7a58', '#8f7c5a'][m.seed % 4];
  const g = new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2).scale(1.75, 1.25, 0.92);
  m.tint(g.translate(0, 0.35, 0), paint, '#3a3d3a');
  m.block('#8c8a80', 3.1, 0.42, 1.6, 0, 0.18, 0);
  m.stick('#4a3f33', [[-1.8, 0.5, 0], [-0.8, 1.55, 0], [0.8, 1.55, 0], [1.8, 0.5, 0]], 0.07, 0.07, 4);
  m.block('#d9cba8', 0.62, 0.95, 0.3, 0, 0.5, 0.82);
  m.block('#6b3f30', 0.42, 0.78, 0.05, 0, 0.45, 0.99);
  m.pane(0.75, 0.75, 0.76, 0.22);
};
/** The same with a stove in it. */
export const stovePipe: Model = (m) => {
  m.stick('#3a3836', [[0.9, 1.2, 0], [0.9, 2.2, 0]], 0.1, 0.1, 6);
  m.smoke.push([0.9, 2.5, 0]);
};
export const netPoles: Model = (m) => {
  for (const x of [-1.1, 0, 1.1]) m.stick('#7a6a52', [[x, 0, 0], [x * 1.02, 1.35, 0]], 0.05, 0.04, 4);
  for (const x of [-0.55, 0.55]) {
    const net = new THREE.PlaneGeometry(1.05, 0.95, 4, 2);
    const pos = net.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.cos(pos.getX(i) * 3) * 0.16 * (pos.getY(i) < 0.3 ? 1 : 0));
    m.tint(net.translate(x, 0.8, 0.02), '#5f7a78', '#8c9a88');
  }
};
/** A dry stone wall of the downs, some two and a half long. */
export const stoneWall: Model = (m) => {
  for (let i = 0; i < 4; i++) m.block(i % 2 ? '#8f8f86' : '#7d7f78', 0.72, 0.42 + m.r() * 0.14, 0.26, -1.05 + i * 0.7, 0.18, (m.r() - 0.5) * 0.06, [0, (m.r() - 0.5) * 0.1, 0], '#5c6056');
};
/** A post that marks the sands. */
export const wayPost: Model = (m) => {
  m.stick('#6e5e48', [[0, -0.2, 0], [0.04 * (m.seed % 3), 1.05, 0.03]], 0.085, 0.07, 5, '#2c362a');
  // (what is seen of it at the flood: a bright head, banded)
  m.block('#e8e2d2', 0.23, 0.15, 0.23, 0.03 * (m.seed % 3), 0.72, 0.03);
  m.block('#d0402c', 0.25, 0.2, 0.25, 0.04 * (m.seed % 3), 0.96, 0.03);
};
/** A small float on the boats' way. */
export const buoy: Model = (m) => {
  m.tint(new THREE.SphereGeometry(0.22, 7, 4).translate(0, 0.05, 0), m.seed % 2 ? '#d8573f' : '#e9e1c8');
  m.stick('#4a4138', [[0, 0.1, 0], [0.05, 0.75, 0]], 0.03, 0.025, 3);
  m.block(m.seed % 2 ? '#e9e1c8' : '#d8573f', 0.24, 0.15, 0.02, 0.16, 0.66, 0);
};
/** A bell in a cage that rolls with the sea. */
export const bellBuoy: Model = (m) => {
  m.post('#a83c30', 0.62, 0.72, 0.35, 0, -0.08, 0, 9, '#5a2a24');
  for (let i = 0; i < 4; i++) m.stick('#a83c30', [[Math.cos(i * 1.57) * 0.5, 0.25, Math.sin(i * 1.57) * 0.5], [Math.cos(i * 1.57) * 0.14, 1.9, Math.sin(i * 1.57) * 0.14]], 0.05, 0.04, 4);
  m.tint(new THREE.CylinderGeometry(0.1, 0.28, 0.42, 9).translate(0, 1.05, 0), '#c9a24a', '#8a6828');
};
/** The masthead that turns in the whirlpool, and its torn flag. */
export const lostMast: Model = (m) => {
  m.stick('#5a4a3a', [[0, -1.2, 0], [0.35, 1.2, 0.1], [0.85, 3.4, 0.2]], 0.14, 0.07, 6);
  m.block('#5a4a3a', 0.09, 0.09, 2.6, 0.55, 2.1, 0.14, [0.15, 0, 0]);
  for (let i = 0; i < 4; i++) m.stick('#8a7c62', [[0.8, 3.1, 0.2], [0.3 + i * 0.1, 0.2, -0.7 + i * 0.5]], 0.02, 0.02, 3);
  for (let i = 0; i < 3; i++) m.tint(new THREE.PlaneGeometry(0.95 - i * 0.22, 0.19).rotateZ(-0.1 * i).translate(1.35 - i * 0.1, 3.3 - i * 0.19, 0.2), '#b03a30');
};
/** What the last lodger of the skerry left to dry. */
export const dryingShirt: Model = (m) => {
  for (const s of [-1, 1]) m.stick('#7a6a52', [[s * 0.8, 0, 0], [s * 0.8, 1.2, 0]], 0.04, 0.03, 4);
  m.stick('#cfc4a4', [[-0.8, 1.15, 0], [0, 1.05, 0], [0.8, 1.15, 0]], 0.015, 0.015, 3);
  m.block('#ece6d6', 0.42, 0.55, 0.03, 0, 0.78, 0);
  m.block('#ece6d6', 0.85, 0.16, 0.03, 0, 0.98, 0);
};
/** A wall with names cut in it. */
export const nameWall: Model = (m) => {
  m.block('#7f8a8c', 3.4, 1.3, 0.3, 0, 0.6, 0);
  m.block('#99a3a3', 3.6, 0.14, 0.42, 0, 1.3, 0);
  for (let i = 0; i < 24; i++) m.block('#e9e4d2', 0.3 + m.r() * 0.2, 0.05, 0.02, -1.3 + (i % 6) * 0.52, 0.24 + Math.floor(i / 6) * 0.25, 0.16);
};
export const quay: Model = (m) => {
  m.block('#8b887c', 3, 0.7, 0.9, 0, 0.1, 0, undefined, '#454d42');
  m.block('#a5a193', 3.04, 0.08, 0.94, 0, 0.46, 0);
  for (const s of [-1, 1]) m.post('#4a4138', 0.09, 0.07, 0.35, s * 0.9, 0.48, 0.2, 6);
};

/** What the sea has thrown up: a bleached trunk, a heap of shells. */
export const driftwood: Model = (m) => {
  m.stick('#b8ab94', [[-1, 0.06, 0], [0, 0.14, 0.12], [1, 0.1, -0.05]], 0.12, 0.06, 5, '#8a7c66');
  m.stick('#b8ab94', [[0.2, 0.14, 0.1], [0.55, 0.42, 0.35]], 0.06, 0.03, 4);
};
export const shells: Model = (m) => {
  for (let i = 0; i < 6; i++) m.lump(['#f4ead8', '#e0a894', '#d8c8b8'][i % 3], 0.16, 0.08, 0.14, Math.cos(i * 2.4 + m.seed) * 0.3 * Math.sqrt(i), 0.04, Math.sin(i * 2.4 + m.seed) * 0.3 * Math.sqrt(i), undefined, 0.3, 0);
};
/** A gull on its feet. */
export const gull: Model = (m) => {
  m.lump('#f7f7f2', 0.17, 0.13, 0.27, 0, 0.3, 0, '#c8ccd0', 0.1, 1);
  m.lump('#f7f7f2', 0.09, 0.09, 0.1, 0, 0.47, 0.22, undefined, 0.1, 1);
  m.block('#e0a030', 0.03, 0.03, 0.11, 0, 0.46, 0.35);
  m.block('#8a949c', 0.31, 0.06, 0.3, 0, 0.37, -0.08);
  for (const s of [-0.06, 0.06]) m.stick('#e0a030', [[s, 0, 0], [s, 0.22, 0]], 0.015, 0.015, 3);
};
