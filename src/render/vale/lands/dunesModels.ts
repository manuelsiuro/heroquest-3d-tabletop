// The Amber Waste's own models (../scenery.ts): clay towns and white Dial, dry wells, kilns, stone
// giants, and the mirrors that hold noon up. Some three units to a house; front to +Z.

import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { lumpy } from '../../models/nature';
import { arc, type Carver, type Model } from '../scenery';

const TAU = Math.PI * 2;
const CLAY = ['#d8a06a', '#e8bd86', '#cc8c58', '#f0dcb4'];
const CLOTH = ['#c0463c', '#2f7f86', '#d9a23c', '#7a4a80', '#e4d3ae'];
const [BRONZE, VERDIGRIS] = ['#a8743a', '#5f8f80'];

/** A flat clay house with a stair to its roof, beams through its walls, a rug to air. */
export const clayHouse: Model = (m) => {
  const c = CLAY[m.seed % 4];
  const [w, d, h] = [2 + (m.seed % 3) * 0.35, 1.9, 1.15 + (m.seed % 2) * 0.3];
  const wall = (ww: number, hh: number, dd: number, x: number, y: number, z: number) => {
    m.tint(new THREE.CylinderGeometry(Math.SQRT1_2 * 0.93, Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(ww, hh, dd).translate(x, y + hh / 2, z), c, '#a06a3c');
    m.block('#a97645', ww * 0.8, 0.03, dd * 0.8, x, y + hh + 0.005, z);
    for (const [ox, oz, a, b] of [[0, 1, ww * 0.95, 0.1], [0, -1, ww * 0.95, 0.1], [1, 0, 0.1, dd * 0.95], [-1, 0, 0.1, dd * 0.95]]) m.block(c, a, 0.16, b, x + ox * ww * 0.44, y + hh + 0.05, z + oz * dd * 0.44);
  };
  wall(w, h, d, 0, 0, 0);
  if (m.seed % 3 !== 1) wall(w * 0.5, 0.8, d * 0.55, -w * 0.2, h, -d * 0.16);
  for (let i = 0; i < 4; i++) m.block('#6b4a2c', 0.08, 0.08, 0.3, -w * 0.32 + i * w * 0.21, h - 0.18, d / 2 - 0.02);
  m.block('#3f2a1c', 0.42, 0.75, 0.06, 0.25, 0.38, d / 2 - 0.02);
  m.pane(-w * 0.27, 0.68, d / 2 - 0.03, 0.18);
  for (let i = 0; i < 5; i++) m.block('#b8814d', 0.34, 0.2, 0.3, w / 2 + 0.14, 0.1 + i * 0.22, 0.7 - i * 0.3);
  if (m.seed % 2) m.block(CLOTH[m.seed % 5], 0.7, 0.55, 0.03, -w * 0.05, h - 0.12, d / 2 + 0.06, [-0.1, 0, 0]);
};
/** Cloths from pole to pole over a square. */
export const shadeCloths: Model = (m) => {
  for (let i = 0; i < 4; i++) {
    const [x, z] = [-1.6 + (i % 2) * 3.2, -1 + Math.floor(i / 2) * 2.2];
    for (const s of [-1, 1]) m.stick('#6b4a2c', [[x + s * 1.3, 0, z - 0.9 + (s + 1) * 0.1], [x + s * 1.3, 2.1, z - 0.9]], 0.05, 0.04, 4);
    const g = new THREE.PlaneGeometry(2.7, 1.9, 5, 4).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setY(k, ((p.getX(k) / 1.35) ** 2 + (p.getZ(k) / 0.95) ** 2) * 0.17);
    m.tint(g.translate(x, 1.85, z), CLOTH[i], CLOTH[i]);
  }
};
/** The well of a town, its bucket and who waits there. */
export const cityWell: Model = (m) => {
  m.tint(new THREE.CylinderGeometry(0.62, 0.72, 0.55, 10, 1, true).translate(0, 0.27, 0), '#c9b08a', '#94744c');
  m.tint(new THREE.TorusGeometry(0.62, 0.09, 4, 10).rotateX(Math.PI / 2).translate(0, 0.55, 0), '#d8c39c');
  m.post('#2f7f86', 0.55, 0.55, 0.05, 0, 0.3, 0, 10, undefined, 0.2);
  for (const s of [-1, 1]) m.stick('#6b4a2c', [[s * 0.75, 0, 0], [s * 0.6, 1.5, 0]], 0.06, 0.05, 4);
  m.block('#6b4a2c', 1.4, 0.09, 0.09, 0, 1.45, 0);
  for (let i = 0; i < 6; i++) figure(m, 1.3 + i * 0.42, 0.25 + Math.sin(i) * 0.12, CLOTH[i % 5]);
};
/** A person, very small: a robe and a head. */
function figure(m: Carver, x: number, z: number, robe: string, y = 0) {
  m.tint(new THREE.ConeGeometry(0.15, 0.62, 5).translate(x, y + 0.31, z), robe);
  m.tint(new THREE.IcosahedronGeometry(0.09, 0).translate(x, y + 0.66, z), '#a8744c');
}
export const people: Model = (m) => {
  for (let i = 0; i < 9; i++) figure(m, Math.cos(i * 2.4) * (0.8 + i * 0.28), Math.sin(i * 2.4) * (0.7 + i * 0.22), CLOTH[(i + m.seed) % 5]);
};
/** Tall towers with slits, that drink the wind; ribbons fly from them. */
export const windTowers: Model = (m) => {
  for (const [x, z, h, i] of [[0, 0, 4.2, 0], [1.6, 0.6, 3.1, 1], [-1.5, 0.5, 3.5, 2]]) {
    m.block(CLAY[i + 1], 1, h, 1, x, h / 2, z, undefined, '#a06a3c');
    for (const s of [-0.28, 0, 0.28]) {
      m.block('#4a2e1c', 0.13, 0.85, 1.02, x + s, h - 0.6, z);
      m.block('#4a2e1c', 1.02, 0.85, 0.13, x, h - 0.6, z + s);
    }
    m.block(CLAY[i], 1.16, 0.12, 1.16, x, h, z);
    for (let k = 0; k < 3; k++) m.stick(CLOTH[(i + k) % 5], [[x + 0.5, h - 0.2 - k * 0.3, z], [x + 1.1, h - 0.1 - k * 0.3, z + 0.12], [x + 1.75, h - 0.35 - k * 0.3, z - 0.05]], 0.035, 0.02, 3);
  }
};
/** A caravan's waggon with its hooped cloth and lamps. */
export const wagon: Model = (m) => {
  m.block('#7a4c2c', 2.1, 0.35, 1.1, 0, 0.55, 0);
  const hood = new THREE.CylinderGeometry(0.62, 0.62, 2, 8, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  m.tint(hood.scale(1, 1.15, 1).translate(0, 0.72, 0), CLOTH[m.seed % 5], CLOTH[m.seed % 5]);
  for (const x of [-0.75, 0.75]) for (const z of [-0.6, 0.6]) m.tint(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 9).rotateX(Math.PI / 2).translate(x, 0.36, z), '#5a3820', '#3f2616');
  for (const z of [-0.2, 0.2]) m.stick('#6b4a2c', [[1, 0.5, z], [2, 0.2, z]], 0.04, 0.03, 4);
  m.pane(0, 0.9, 0.67, 0.22, 0, '#ffc870');
};
export const lampPole: Model = (m) => {
  m.stick('#6b4a2c', [[0, 0, 0], [0.04, 1.7, 0], [0.4, 1.95, 0]], 0.05, 0.035, 4);
  m.tint(new THREE.IcosahedronGeometry(0.17, 0).translate(0.42, 1.68, 0), ['#ffc060', '#ff8a50', '#ffe0a0'][m.seed % 3], undefined, 2.2);
};
/** A small house for a well: columns, a dome. */
export const wellHouse: Model = (m) => {
  m.post('#d8c39c', 1.05, 1.05, 0.22, 0, 0, 0, 8);
  for (let i = 0; i < 6; i++) m.post('#e4d3ae', 0.09, 0.08, 1.2, Math.cos((i / 6) * TAU) * 0.8, 0.2, Math.sin((i / 6) * TAU) * 0.8, 5);
  m.tint(new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.85, 1).translate(0, 1.4, 0), '#2f7f86', '#8fc0b0');
  m.post('#4fb0b0', 0.42, 0.42, 0.04, 0, 0.24, 0, 8, undefined, 0.4);
};
export const bellFrame: Model = (m) => {
  for (const s of [-1, 1]) m.stick('#6b4a2c', [[s * 1.1, 0, 0.5], [s * 0.7, 2.7, 0], [s * 1.1, 0, -0.5]], 0.09, 0.09, 4);
  m.block('#6b4a2c', 1.8, 0.14, 0.14, 0, 2.6, 0);
  m.tint(new THREE.CylinderGeometry(0.2, 0.55, 0.85, 9).translate(0, 2, 0), '#c9a24a', '#8a6828');
};

/** A stepped pit, sunk in the sand like a funnel: its rim is level with the ground, and the ground is dug out under it. */
export const PIT = { wide: 3.3, deep: 1.7 };
const pit = (green: boolean): Model => (m) => {
  const ring = (g: THREE.BufferGeometry, y: number) => g.rotateY(Math.PI / 4).translate(0, y, 0);
  m.tint(ring(new THREE.RingGeometry(2.4, PIT.wide + 0.5, 4, 1).rotateX(-Math.PI / 2), 0.06), '#d6a56c');
  for (let i = 0; i < 7; i++) {
    const b = 2.4 - i * 0.3;
    m.tint(ring(new THREE.CylinderGeometry(b, b, 0.24, 4, 1, true).scale(-1, 1, 1), -0.06 - i * 0.24), '#b0784a', '#8a5834');
    m.tint(ring(new THREE.RingGeometry(b - 0.3, b, 4, 1).rotateX(-Math.PI / 2), -0.18 - i * 0.24), i % 2 ? '#d6a56c' : '#c48e58');
  }
  m.tint(ring(new THREE.CircleGeometry(0.42, 4).rotateX(-Math.PI / 2), -1.58), green ? '#5a9a4a' : '#20140c');
  for (const s of [-1, 1]) m.stick('#6b4a2c', [[s * 2, 0, -1.3], [s * 0.5, 1.5, -0.3], [s * 2, 0, 1.3]], 0.08, 0.08, 4);
  m.block('#6b4a2c', 1.3, 0.1, 0.1, 0, 1.45, 0);
  for (const x of [-0.3, 0.1, 0.4]) m.block('#d8c49a', 0.03, 2.8, 0.03, x, 0, 0);
  if (green) for (let i = 0; i < 9; i++) m.stick('#7fc05a', [[Math.cos(i) * 0.15, -1.55, Math.sin(i) * 0.15], [Math.cos(i) * 0.6, -0.75, Math.sin(i) * 0.5]], 0.06, 0.02, 3);
};
export const dryPit = pit(false);
export const greenPit = pit(true);

/** The ribs of a beast as long as a street. */
export const beastBones: Model = (m) => {
  const bone = '#efe2c0';
  m.stick(bone, arc(9, (t) => [-6 + t * 11.5, 0.5 + Math.sin(t * 3.1) * 0.5, Math.sin(t * 4) * 0.5]), 0.32, 0.12, 6, '#b89c68');
  for (let i = 0; i < 9; i++) {
    const [x, k] = [-3.6 + i * 0.95, Math.sin(((i + 2) / 12) * Math.PI)];
    for (const s of [-1, 1]) m.stick(bone, arc(6, (t) => [x + Math.sin(t * 2) * 0.3, 0.7 + Math.sin(t * 2.2) * 2.7 * k - t * 0.5, s * Math.sin(t * 2.7) * 2.1 * k]), 0.16, 0.05, 5, '#b89c68');
  }
  // the skull, its jaw in the sand
  m.lump(bone, 1.3, 0.75, 0.85, -6.8, 0.7, 0, '#b89c68', 0.25);
  m.lump(bone, 0.95, 0.4, 0.5, -8, 0.4, 0, '#b89c68', 0.25);
  for (const s of [-1, 1]) {
    m.lump('#3a2616', 0.24, 0.24, 0.2, -7.1, 1, s * 0.72, undefined, 0.1, 0);
    m.stick(bone, [[-6.3, 1.2, s * 0.6], [-5.6, 2.1, s * 1.4], [-6.4, 2.9, s * 1.9]], 0.18, 0.03, 5, '#b89c68');
  }
};
/** A stall's awning; `n` picks its cloth. */
export const awning: Model = (m) => {
  for (const x of [-0.8, 0.8]) for (const [z, h] of [[-0.6, 1.5], [0.6, 1.1]]) m.stick('#6b4a2c', [[x, 0, z], [x, h, z]], 0.04, 0.035, 4);
  for (let i = 0; i < 4; i++) m.block(i % 2 ? '#e8d9b4' : CLOTH[m.seed % 5], 0.45, 0.04, 1.45, -0.67 + i * 0.45, 1.33, 0, [0.31, 0, 0]);
  m.block('#8a6238', 1.5, 0.5, 0.5, 0, 0.25, 0.2);
  for (let i = 0; i < 4; i++) m.lump(CLOTH[(m.seed + i) % 5], 0.13, 0.12, 0.13, -0.55 + i * 0.36, 0.58, 0.2, undefined, 0.2, 0);
};
export const foldedAwning: Model = (m) => {
  m.stick('#6b4a2c', [[-0.8, 0.06, 0], [0.8, 0.1, 0.2]], 0.04, 0.035, 4);
  m.lump(CLOTH[m.seed % 5], 0.65, 0.14, 0.18, 0, 0.1, 0.05, undefined, 0.3);
};
/** A beehive kiln with its mouth of fire. */
const kiln = (hot: boolean): Model => (m) => {
  const cup = new THREE.LatheGeometry([[1.15, 0], [1.2, 0.5], [1.02, 1.2], [0.62, 1.85], [0.32, 2.2], [0.3, 2.5]].map(([x, y]) => new THREE.Vector2(x, y)), 11);
  m.tint(cup, hot ? '#b06a44' : '#a88464', '#7c4630');
  for (const y of [0.55, 1.15]) m.tint(new THREE.TorusGeometry(y < 1 ? 1.2 : 1.04, 0.05, 4, 11).rotateX(Math.PI / 2).translate(0, y, 0), '#8c5236');
  m.block('#6e3c28', 0.95, 0.95, 0.4, 0, 0.45, 1.05);
  m.block(hot ? '#ff9a3c' : '#1c100a', 0.55, 0.62, 0.1, 0, 0.36, 1.24, undefined, hot ? '#ffd070' : '#1c100a', hot ? 2.4 : 0);
  if (hot) m.smoke.push([0, 2.8, 0]);
};
export const hotKiln = kiln(true);
export const coldKiln = kiln(false);
export const glassHeap: Model = (m) => {
  for (let i = 0; i < 7; i++) m.lump(['#7fd0c8', '#a8e0d0', '#e0b060'][i % 3], 0.2 + m.r() * 0.2, 0.18 + m.r() * 0.2, 0.2, (m.r() - 0.5) * 1.4, 0.1, (m.r() - 0.5) * 0.9, undefined, 0.6, 0, 0.25);
};

/** The gate of the lands of Dial, bronze between two pylons; `open` stands its leaves back. */
const gate = (open: boolean): Model => (m) => {
  for (const s of [-1, 1]) {
    m.tint(new THREE.CylinderGeometry(0.85, 1.15, 5, 4).rotateY(Math.PI / 4).translate(s * 3, 2.2, 0), '#b4613a', '#8f4528');
    m.block('#d8a56b', 1.5, 0.3, 1.5, s * 3, 4.75, 0);
    m.tint(new THREE.SphereGeometry(0.42, 9, 6).translate(s * 3, 5.25, 0), BRONZE, VERDIGRIS);
    const leaf = (g: THREE.BufferGeometry) => (open ? g.rotateY(s * -1.25).translate(s * 2.25, 0, 0.1) : g.translate(s * 2.25, 0, 0));
    m.tint(leaf(new THREE.BoxGeometry(2.2, 3.7, 0.22).translate(s * -1.1, 1.75, 0)), BRONZE, VERDIGRIS);
    for (let i = 0; i < 6; i++) m.tint(leaf(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 9).rotateX(Math.PI / 2).translate(s * (-0.6 - (i % 2) * 1), 0.9 + Math.floor(i / 2) * 1.05, 0.13)), '#d8a65c', '#8a6a3c');
  }
  m.block('#b4613a', 5, 0.6, 0.9, 0, 4, 0);
  // sand banked against it
  if (!open) m.lump('#dba45c', 2.6, 0.75, 1.2, 0.5, 0, 0.8, '#d09a54', 0.2);
};
export const shutGate = gate(false);
export const openGate = gate(true);
export const gateLamps: Model = (m) => {
  for (const s of [-1, 1]) m.tint(new THREE.IcosahedronGeometry(0.46, 1).translate(s * 3, 5.3, 0), '#ffd27a', undefined, 2.4);
};

/** A tall mirror on a post, looking along +Z and up. `down`: turned to the sand; `veiled`: a cloth on it. */
const mirror = (look: 'up' | 'down' | 'veiled'): Model => (m) => {
  m.stick('#8a6a44', [[0, 0, 0], [0, 1.1, 0]], 0.07, 0.06, 4);
  const lean = look === 'down' ? 1.1 : -0.55;
  const place = (g: THREE.BufferGeometry) => g.rotateX(lean).translate(0, 1.55, 0);
  m.tint(place(new THREE.BoxGeometry(1.02, 1.42, 0.07)), BRONZE, '#7c5228');
  if (look === 'veiled') m.tint(place(new THREE.BoxGeometry(1.1, 1.5, 0.13).translate(0, -0.04, 0)), CLOTH[m.seed % 5]);
  else m.tint(place(new THREE.PlaneGeometry(0.86, 1.26).translate(0, 0, 0.045)), '#eaf6fa', '#9fd0e0', look === 'up' ? 2 : 0);
};
export const mirrorUp = mirror('up');
export const mirrorDown = mirror('down');
export const mirrorVeiled = mirror('veiled');

/** A white house of Dial, a glass dome or a parapet on it. */
export const whiteHouse: Model = (m) => {
  const [w, h] = [1.9 + (m.seed % 3) * 0.3, 1.3 + (m.seed % 4) * 0.45];
  m.block('#d8cbb2', w, h, 1.9, 0, h / 2, 0, undefined, '#b8a47e');
  m.block('#e6dcc6', w + 0.14, 0.12, 2.04, 0, h, 0, undefined, '#d8cbb2');
  if (m.seed % 3) {
    m.tint(new THREE.SphereGeometry(0.72, 10, 5, 0, TAU, 0, Math.PI / 2).translate(0, h + 0.05, 0), m.seed % 2 ? '#3fa4b4' : '#d09a34', m.seed % 2 ? '#1f6478' : '#8a5a1c', 0.06);
    // rings of tile, and the sun on the glass: one glint, not a lamp
    m.tint(new THREE.TorusGeometry(0.71, 0.035, 3, 12).rotateX(Math.PI / 2).translate(0, h + 0.12, 0), '#f0e4c4');
    m.tint(new THREE.TorusGeometry(0.46, 0.025, 3, 10).rotateX(Math.PI / 2).translate(0, h + 0.6, 0), m.seed % 2 ? '#a8e0e0' : '#f0d088');
    m.tint(new THREE.CircleGeometry(0.1, 6).rotateX(-0.7).rotateY(-0.5).translate(-0.22, h + 0.59, 0.45), '#ffffff', undefined, 0.3);
    m.post('#d8a840', 0.04, 0.015, 0.34, 0, h + 0.76, 0, 4);
  } else m.block('#d2c4a6', w * 0.5, 0.8, 0.95, -w * 0.2, h + 0.4, -0.3);
  m.block('#3f6f80', 0.4, 0.75, 0.05, 0, 0.38, 0.96);
  // (one window has a lamp that shines out: with all of them the town is one white blaze)
  m.pane(w * 0.3, h * 0.62, 0.96, 0.18, 0, '#ffd890');
  if (m.seed % 3) m.lights.length = 0;
  m.block('#ffd890', 0.18, 0.22, 0.04, -w * 0.3, h * 0.62, 0.96, undefined, undefined, 1.2);
};
/** A piece of its wall, with a merlon at each end. */
export const whiteWall: Model = (m) => {
  m.block('#eadfc6', 2.6, 1.3, 0.5, 0, 0.6, 0, undefined, '#c4a878');
  for (const x of [-1, 0, 1]) m.block('#fffaf0', 0.5, 0.3, 0.54, x, 1.38, 0);
};
/** The great sundial of the court. */
export const sundial: Model = (m) => {
  m.post('#efe4ca', 2.5, 2.4, 0.18, 0, 0, 0, 24);
  m.tint(new THREE.RingGeometry(1.75, 2.1, 24).rotateX(-Math.PI / 2).translate(0, 0.19, 0), '#c98f57');
  for (let i = 0; i < 12; i++) m.block('#4a5f70', 0.4, 0.03, 0.1, Math.cos((i / 12) * TAU) * 1.45, 0.2, Math.sin((i / 12) * TAU) * 1.45, [0, (-i / 12) * TAU, 0]);
  m.tint(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.9, 0), new THREE.Vector2(0.9, 0), new THREE.Vector2(0.9, 1.9)]), { depth: 0.12, bevelEnabled: false }).rotateY(0.6).translate(0, 0.18, 0), BRONZE, '#7c5228');
};
/** The glass tower that wears the second sun. */
export const glassTower: Model = (m) => {
  m.post('#f3ead6', 2.3, 2, 0.6, 0, 0, 0, 10, '#d3bd96');
  const cuts = [[1.45, 0.6], [1.15, 2.6], [0.92, 4.6], [0.66, 6.6], [0.42, 8.4]];
  for (let i = 1; i < cuts.length; i++) {
    const [[a, y0], [b, y1]] = [cuts[i - 1], cuts[i]];
    m.post(i % 2 ? '#a8e4ee' : '#7cc8dc', a, b, y1 - y0, 0, y0, 0, 8, '#4a94ac', 0.55);
    m.tint(new THREE.TorusGeometry(b * 1.07, 0.09, 4, 16).rotateX(Math.PI / 2).translate(0, y1, 0), '#e0b860', '#a8743a');
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    m.stick('#f3ead6', arc(5, (t) => [Math.cos(a) * (2.3 - t * 1.55), t * 4.4, Math.sin(a) * (2.3 - t * 1.55)]), 0.2, 0.1, 5, '#d3bd96');
  }
  // the cup that holds it
  for (let i = 0; i < 6; i++) m.stick('#e0b860', arc(4, (t) => [Math.cos((i / 6) * TAU) * (0.4 + Math.sin(t * 2) * 0.55), 8.4 + t * 1.1, Math.sin((i / 6) * TAU) * (0.4 + Math.sin(t * 2) * 0.55)]), 0.07, 0.03, 4);
};
/** The well the light falls into. */
export const lightWell: Model = (m) => {
  m.tint(new THREE.CylinderGeometry(0.95, 1.1, 0.5, 12, 1, true).translate(0, 0.25, 0), '#f3ead6', '#c4a878');
  m.post('#fff2c0', 0.92, 0.92, 0.05, 0, 0.3, 0, 12, undefined, 3);
  m.tint(new THREE.CylinderGeometry(0.16, 0.5, 7, 9, 1, true).translate(0, 3.9, 0), '#fff4d0', '#ffd98a', 1.6);
};

/** A stone giant in the sand to its ribs, one hand held up against the light. */
export const stoneGiant: Model = (m) => {
  const [s, f] = ['#c08058', '#9a5c3c'];
  m.tint(lumpy(new THREE.CylinderGeometry(1.55, 1.75, 2.6, 9, 2), 0.1, 3).scale(1.25, 1, 0.8).rotateZ(0.1).translate(0, 0.7, 0), s, f);
  m.tint(lumpy(new THREE.SphereGeometry(0.62, 7, 5), 0.12, 5).translate(-2, 1.5, 0), s, f);
  m.tint(lumpy(new THREE.SphereGeometry(0.62, 7, 5), 0.12, 6).translate(1.95, 1.75, 0), s, f);
  m.block(s, 1, 1.35, 1.1, -0.15, 2.9, 0.1, [0.12, 0.2, 0.12], f);
  m.block(s, 1.2, 0.42, 1.2, -0.22, 3.6, 0.1, [0.12, 0.2, 0.12]);
  m.block(f, 0.3, 0.5, 0.3, -0.1, 2.85, 0.72, [0.12, 0.2, 0.12]);
  for (const x of [-0.4, 0.13]) m.block('#4a2a1c', 0.24, 0.12, 0.1, x, 3.12, 0.7, [0.12, 0.2, 0.12]);
  m.stick(s, [[2, 1.6, 0], [2.9, 2.8, 0.5], [2.7, 4.4, 0.9]], 0.5, 0.36, 7, f);
  m.block(s, 0.95, 0.85, 0.35, 2.7, 4.85, 0.95, [-0.3, 0, 0]);
  for (let i = 0; i < 4; i++) m.block(s, 0.19, 0.75, 0.22, 2.34 + i * 0.24, 5.55 - Math.abs(i - 1.4) * 0.1, 0.78, [-0.3, 0, (1.5 - i) * 0.07]);
  m.stick(s, [[2.2, 4.7, 0.95], [1.95, 5.1, 1]], 0.14, 0.1, 5);
  // the sand against him
  m.lump('#dba45c', 3.1, 0.5, 1.8, 0.2, 0, 0.5, '#d6a056', 0.16);
};
export const bigToe: Model = (m) => {
  m.lump('#c08058', 0.75, 0.95, 0.7, 0, 0.35, 0, '#9a5c3c', 0.12);
  m.lump('#d8a884', 0.42, 0.42, 0.18, 0, 0.75, 0.55, undefined, 0.1);
};
/** The pointer of a sundial as long as a street, fallen. */
export const fallenPointer: Model = (m) => {
  const g = new THREE.CylinderGeometry(0.14, 0.95, 9.5, 4, 5).rotateY(Math.PI / 4).rotateZ(1.42);
  m.tint(lumpy(g, 0.04, 2).translate(0.6, 0.85, 0), '#e4cfa0', '#a87c4c');
  m.lump('#c9965c', 1.6, 0.5, 1.1, -4.1, 0, 0.3, undefined, 0.5);
  m.post('#d8c39c', 1.6, 1.45, 0.45, -4.9, 0, -0.5, 10, '#a87c4c');
  for (let i = 0; i < 6; i++) m.block('#e4cfa0', 0.65, 0.3, 0.4, 5.2 - i * 0.5, 0.1, 1.7 + Math.sin(i * 2) * 0.5, [0, i, 0.2]);
};
/** A small domed tomb. */
export const domedTomb: Model = (m) => {
  m.block('#8a8fae', 3.2, 0.3, 2.7, 0, 0.15, 0);
  m.block('#a4a8c4', 2.3, 1.4, 1.9, 0, 0.9, -0.1, undefined, '#6e7294');
  m.tint(new THREE.SphereGeometry(1, 11, 6, 0, TAU, 0, Math.PI / 2).translate(0, 1.6, -0.1), '#5a74a8', '#8a98c4');
  m.post('#e0b860', 0.05, 0.02, 0.5, 0, 2.55, -0.1, 4);
  m.block('#181a2c', 0.62, 1, 0.08, 0, 0.8, 0.86);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    m.block('#7c80a4', 0.34, 0.8 + (i % 3) * 0.3, 0.3, Math.cos(a) * 3.6, 0.35, Math.sin(a) * 2.7, [0, -a, (i % 4) * 0.05]);
  }
};
export const tombLamp: Model = (m) => m.tint(new THREE.IcosahedronGeometry(0.24, 1).translate(0, 1, 1.05), '#9fc4ff', undefined, 3);
/** A round tower with a slit dome, where the stars are counted. */
export const starTower: Model = (m) => {
  m.post('#c98f57', 1.35, 1.05, 3, 0, 0, 0, 12, '#9a5c3c');
  m.tint(new THREE.TorusGeometry(1.1, 0.12, 4, 14).rotateX(Math.PI / 2).translate(0, 3, 0), '#e4cfa0');
  m.tint(new THREE.SphereGeometry(1.05, 14, 7, 0.55, TAU - 0.75, 0, Math.PI / 2).rotateY(-1.4).translate(0, 3.05, 0), '#4f8f92', '#2f6f78');
  m.stick('#e0b860', [[0, 3.3, 0.1], [0.1, 4.5, 1.35]], 0.18, 0.13, 7);
  m.block('#3f2a1c', 0.5, 0.95, 0.1, 0.1, 0.5, 1.28);
  m.block('#c98f57', 1.7, 1, 1.4, 1.6, 0.5, -0.1, undefined, '#9a5c3c');
};
export const starLamp: Model = (m) => m.tint(new THREE.IcosahedronGeometry(0.55, 1).translate(0, 3.4, 0.3), '#ffdc98', undefined, 2.6);
/** A water cart fallen on its side. */
export const waterCart: Model = (m) => {
  m.tint(new THREE.CylinderGeometry(0.6, 0.6, 1.7, 10).rotateZ(Math.PI / 2).rotateY(0.3).translate(0, 0.6, 0), '#8a5c34', '#5a3a20');
  for (const x of [-0.55, 0.55]) m.tint(new THREE.CylinderGeometry(0.63, 0.63, 0.08, 10).rotateZ(Math.PI / 2).rotateY(0.3).translate(x * 0.95, 0.6, x * -0.3), '#4a4440');
  m.tint(new THREE.TorusGeometry(0.55, 0.07, 4, 10).rotateY(0.4).translate(0.5, 0.85, -0.85), '#5a3820');
  m.tint(new THREE.TorusGeometry(0.55, 0.07, 4, 10).rotateX(1.4).translate(-1.4, 0.1, 0.7), '#5a3820');
  m.tint(new THREE.CircleGeometry(0.9, 12).rotateX(-Math.PI / 2).scale(1.3, 1, 0.7).translate(0.3, 0.03, 0.9), '#a87440');
};
export const wayLamp: Model = (m) => {
  m.stick('#8a6a44', [[0, 0, 0], [0, 1.35, 0]], 0.06, 0.05, 4);
  m.block('#ffcf78', 0.24, 0.3, 0.24, 0, 1.5, 0, undefined, '#ffb050', 2.2);
  m.tint(new THREE.ConeGeometry(0.24, 0.18, 4).translate(0, 1.74, 0), BRONZE);
};
export const saltPost: Model = (m) => {
  m.stick('#a89878', [[0, 0, 0], [0.05, 1.2, 0]], 0.07, 0.05, 4, '#f4f0e8');
  m.block(m.seed % 2 ? '#c0463c' : '#2f7f86', 0.36, 0.2, 0.02, 0.2, 1.05, 0);
};
/** A sloughed skin over the rocks, as long as a road is wide. */
export const sloughedSkin: Model = (m) => {
  m.stick('#e6d8b4', arc(11, (t) => [-3.6 + t * 7.2, 0.35 + Math.abs(Math.sin(t * 9)) * 0.3, Math.sin(t * 7) * 1.1]), 0.5, 0.12, 7, '#c4a878', 0, 22);
};
/** Steps down under a rock that hangs over. */
export const cisternSteps: Model = (m) => {
  for (const [x, y, z, s] of [[-1.9, 0.7, -0.7, 1.2], [1.9, 0.7, -0.8, 1.25], [0, 1.9, -1.1, 1.5], [-1, 1.7, -0.9, 1.1], [1.1, 1.75, -1, 1.1]]) m.lump('#a8542f', s, s * 0.7, s * 0.8, x, y, z, '#7c3a22', 0.35);
  m.block('#150c08', 2.4, 1.5, 0.3, 0, 0.7, -0.7);
  for (let i = 0; i < 5; i++) m.block('#d8a56b', 1.9 - i * 0.1, 0.14, 0.36, 0, 0.62 - i * 0.12, 1.4 - i * 0.36, undefined, '#a87440');
  m.post('#58d0c4', 0.75, 0.75, 0.04, 0, 0.1, -0.35, 12, undefined, 0.9);
};
/** A flat red rock of the canyon, for strewing. */
export const redRock = (seed: number) => lumpy(new THREE.CylinderGeometry(0.4, 0.55, 0.6, 6, 2), 0.35, seed);
/** Trees of glass in a garden, a bed of reeds, a tuft that came with the water. */
export const greenTuft: Model = (m) => {
  const r = rng(m.seed);
  for (let i = 0; i < 10; i++) {
    const a = r() * TAU;
    m.stick(i % 3 ? '#79b04a' : '#a0c45c', [[Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [Math.cos(a) * 0.65, 0.7 + r() * 0.5, Math.sin(a) * 0.65]], 0.07, 0.015, 3, '#3f6a30');
  }
  for (let i = 0; i < 3; i++) m.lump('#f0c0c8', 0.09, 0.09, 0.09, r() - 0.5, 0.75, r() - 0.5, undefined, 0.2, 0);
};
