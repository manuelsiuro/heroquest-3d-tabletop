// The Greendeep's own models (../scenery.ts): houses in roots and in branches, drowned stairs and squat
// stone figures, caps as large as houses, a throne of living wood. Some three units to a house; front to +Z.

import * as THREE from 'three';
import { lumpy } from '../../models/nature';
import { arc, type Carver, type Model } from '../scenery';

const TAU = Math.PI * 2;
const [BARK, EARTH] = ['#8a7452', '#3f4a2c'];
const [STONE, MOSS] = ['#8c9280', '#4f6a38'];
const ROOF = ['#6a7a3c', '#7a6a3e', '#5c7440'];
const round = (n: number, r: number, f: (x: number, z: number, a: number, i: number) => void, turn = 0) => {
  for (let i = 0; i < n; i++) f(Math.cos((i / n) * TAU + turn) * r, Math.sin((i / n) * TAU + turn) * r, (i / n) * TAU + turn, i);
};

/** A small house of planks at a height, its thatch mossy. */
function hut(m: Carver, x: number, y: number, z: number, turn: number, nth: number, size = 1) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (g: THREE.BufferGeometry) => g.scale(size, size, size).rotateY(turn).translate(x, y, z);
  m.tint(at(new THREE.CylinderGeometry(0.72, 0.64, 1, 7).translate(0, 0.5, 0)), ['#a08456', '#8f7a54', '#b09262'][nth % 3], '#6a5436');
  m.tint(at(new THREE.ConeGeometry(1.12, 1.05, 7).translate(0, 1.45, 0)), ROOF[nth % 3], '#3f5228');
  m.tint(at(new THREE.BoxGeometry(0.36, 0.62, 0.08).translate(0, 0.32, 0.66)), '#3a2a1c');
  m.pane(x + (c * 0.38 + s * 0.6) * size, y + 0.55 * size, z + (-s * 0.38 + c * 0.6) * size, 0.2 * size, turn);
}
/** A house on stilts among roots. */
export const rootHouse: Model = (m) => {
  for (const [x, z] of [[-0.55, -0.5], [0.55, -0.5], [0.55, 0.5], [-0.55, 0.5]]) m.stick('#6a5436', [[x * 1.25, -0.3, z * 1.25], [x, 0.75, z]], 0.08, 0.07, 4);
  m.post('#8f7a54', 1.02, 1.02, 0.1, 0, 0.7, 0, 8);
  hut(m, 0, 0.8, 0, 0, m.seed, 1.05);
  for (let i = 0; i < 4; i++) m.block('#a08456', 0.4, 0.05, 0.16, 0, 0.62 - i * 0.18, 1.1 + i * 0.16);
  m.stick(BARK, [[-1.4, -0.1, -0.4], [-0.9, 1.3, -0.6], [0.2, 2.2, -0.75], [1.1, 1.2, -0.7], [1.5, -0.1, -0.5]], 0.16, 0.12, 5, EARTH);
};
export const stoveSmoke: Model = (m) => {
  m.post('#4a4a46', 0.07, 0.07, 0.6, 0.4, 2.3, -0.1, 5);
  m.smoke.push([0.4, 3.1, -0.1]);
};
/** A giant that died standing: a hollow trunk, broken off, its roots a town's walls. */
export const deadGiant: Model = (m) => {
  m.tint(lumpy(new THREE.CylinderGeometry(1.35, 2.1, 4.6, 11, 4, true), 0.12, 3).translate(0, 2.1, 0), '#9a8a6a', '#5c5238');
  m.tint(lumpy(new THREE.CylinderGeometry(1.05, 1.3, 1.6, 11, 1, true), 0.1, 4).scale(-1, 1, 1).translate(0, 3.7, 0), '#5a4a34', '#2a2118');
  m.tint(new THREE.CircleGeometry(1.2, 11).rotateX(-Math.PI / 2).translate(0, 3.2, 0), '#241c12');
  round(6, 1.25, (x, z, _a, i) => m.tint(new THREE.ConeGeometry(0.34, 1 + (i % 3) * 0.7, 4).translate(x, 4.6 + (i % 3) * 0.2, z), '#9a8a6a', '#7a6a4c'), 0.3);
  round(8, 1.6, (x, z, a, i) => {
    const far = 4 + (i % 3) * 0.9;
    m.stick('#8a7a5a', [[x * 0.9, 2 - (i % 2) * 0.5, z * 0.9], [x * 1.7, 0.95, z * 1.7], [Math.cos(a + 0.2) * far * 0.8, 0.35, Math.sin(a + 0.2) * far * 0.8], [Math.cos(a + 0.35) * far, -0.2, Math.sin(a + 0.35) * far]], 0.5, 0.14, 6, EARTH);
  });
  for (let i = 0; i < 3; i++) m.pane(-0.6 + i * 0.65, 1.3 + (i % 2) * 0.9, 1.72 - (i % 2) * 0.14, 0.24);
  m.block('#33261a', 0.7, 1.1, 0.12, 0.1, 0.5, 2.02);
  for (let i = 0; i < 7; i++) m.lump('#6f8f3e', 0.4, 0.16, 0.35, Math.cos(i * 2) * 1.5, 2.2 + i * 0.35, Math.sin(i * 2) * 1.4, '#44602c', 0.4, 0);
};
export const millWheel: Model = (m) => {
  round(10, 1.05, (x, y, a) => {
    m.stick('#6a5436', [[0, 1, 0], [0, 1 + y, x]], 0.045, 0.045, 4);
    m.block('#8f7a54', 0.5, 0.06, 0.4, 0, 1 + y, x, [-a, 0, 0]);
  });
  m.tint(new THREE.TorusGeometry(1.05, 0.05, 4, 14).rotateY(Math.PI / 2).translate(0, 1, 0), '#6a5436');
  for (const s of [-0.5, 0.5]) m.stick('#5a4630', [[s, -0.2, 0.7], [s, 1.1, 0], [s, -0.2, -0.7]], 0.08, 0.08, 4);
};
export const plankStack: Model = (m) => {
  for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) m.block(['#c9a468', '#b8925a', '#d4b47c'][(i + k) % 3], 2.2, 0.09, 0.24, (m.r() - 0.5) * 0.2, 0.1 + i * 0.16, -0.42 + k * 0.28);
};
/** A post with a lamp, and the rail that leads to it. */
export const handrail: Model = (m) => {
  m.stick('#8f7a54', [[0, 0, 0], [0, 0.95, 0]], 0.055, 0.045, 4);
  m.block('#a08456', 1.7, 0.05, 0.05, 0.85, 0.72, 0);
  if (m.seed % 3 === 0) m.tint(new THREE.IcosahedronGeometry(0.13, 0).translate(0, 1.1, 0), '#ffc870', undefined, 2.2);
};
/** One tree with a village in it: three rounds of huts up its trunk, a crown over all. */
export const villageTree: Model = (m) => {
  m.stick(BARK, [[0, -0.3, 0], [0.12, 3.6, 0.05], [-0.08, 7, 0], [0.05, 9.4, 0]], 1.5, 0.75, 9, EARTH, 0, 9);
  round(8, 1, (x, z, a, i) => m.stick(BARK, [[x * 0.8, 1.7, z * 0.8], [x * 2, 0.75, z * 2], [Math.cos(a + 0.3) * (3.6 + (i % 3) * 0.7), -0.2, Math.sin(a + 0.3) * (3.6 + (i % 3) * 0.7)]], 0.55, 0.12, 5, EARTH));
  [[2, 3.1, 7], [4.4, 2.75, 6], [6.6, 2.3, 5]].forEach(([y, r, n], k) => {
    m.post('#8f7a54', r + 0.35, r + 0.35, 0.11, 0, y, 0, 16);
    m.tint(new THREE.TorusGeometry(r + 0.35, 0.03, 3, 20).rotateX(Math.PI / 2).translate(0, y + 0.42, 0), '#c9b283');
    round(n, r - 0.35, (x, z, a, i) => {
      if (Math.sin(a) > -0.75) hut(m, x, y + 0.1, z, -a + Math.PI / 2, i + k, 0.72);
      m.stick('#6a5436', [[Math.cos(a) * 1, y - 0.9, Math.sin(a) * 1], [Math.cos(a) * (r + 0.2), y, Math.sin(a) * (r + 0.2)]], 0.07, 0.06, 4);
    }, 0.25 + k * 0.5);
  });
  // its crown, high and in tufts, so that the rounds show under it
  round(7, 2.5, (x, z, a, i) => {
    m.stick(BARK, [[0, 8, 0], [x * 0.6, 9.2, z * 0.6], [x, 9.6 + (i % 2) * 0.5, z]], 0.32, 0.12, 5);
    if (Math.sin(a) < 0.8) m.lump('#7aa444', 1.35, 0.72, 1.25, x, 9.9 + (i % 2) * 0.5, z, '#2c5230', 0.4);
  });
  m.lump('#94b852', 1.7, 0.85, 1.6, 0, 11, -0.2, '#346036', 0.35);
};
/** Its neighbour, joined to it by a bridge of rope: a trunk with one round of huts, `turn` leads to the great one. */
export const villageSprout: Model = (m) => {
  m.stick(BARK, [[0, -0.3, 0], [0.1, 3, 0], [0, 6, 0.05]], 0.85, 0.42, 8, EARTH, 0, 6);
  round(6, 0.6, (x, z, a) => m.stick(BARK, [[x * 0.8, 1.1, z * 0.8], [x * 2.6, 0.3, z * 2.6], [Math.cos(a) * 2.5, -0.2, Math.sin(a) * 2.5]], 0.3, 0.08, 5, EARTH));
  m.post('#8f7a54', 1.7, 1.7, 0.1, 0, 3, 0, 12);
  round(4, 1.2, (x, z, a, i) => hut(m, x, 3.1, z, -a + Math.PI / 2, i + m.seed, 0.68), 0.6);
  for (let i = 0; i < 9; i++) m.block('#a08456', 0.3, 0.04, 0.36, 1.8 + i * 0.42, 3.05 - Math.sin((i / 8) * Math.PI) * 0.35, 0);
  for (const s of [-0.22, 0.22]) m.stick('#c9b283', arc(6, (t) => [1.7 + t * 3.6, 3.45 - Math.sin(t * Math.PI) * 0.35, s]), 0.025, 0.025, 3);
  round(5, 1.35, (x, z, _a, i) => m.lump('#7aa444', 1.05, 0.6, 1, x, 6.2 + (i % 2) * 0.45, z, '#2c5230', 0.4), 0.4);
  m.lump('#94b852', 1.05, 0.6, 1, 0, 7, 0, '#346036', 0.35);
};
/** A long hut whose walls are slips of white paper. */
export const slipHouse: Model = (m) => {
  m.post('#8f7a54', 0.1, 0.1, 0.8, -1.4, 0, 0, 4);
  for (const x of [-1.4, 0, 1.4]) for (const z of [-0.6, 0.6]) m.stick('#6a5436', [[x, -0.2, z], [x, 1.9, z]], 0.06, 0.05, 4);
  m.block('#a08456', 3.2, 0.09, 1.5, 0, 0.6, 0);
  m.roof(ROOF[0], 3.1, 1.5, 1.9, 0.75, 0, 0, '#a08456');
  for (let i = 0; i < 26; i++) m.block(i % 3 ? '#fffaf0' : '#efe4cc', 0.17, 0.42 + m.r() * 0.3, 0.02, -1.45 + (i % 13) * 0.24, 1.2 + (i > 12 ? 0.3 : -0.15), 0.64 + m.r() * 0.1, [m.r() * 0.5 - 0.25, m.r() * 0.4, 0], undefined, 0.25);
};

/** Two long pits where trunks were cut to planks; `young`: saplings grow in them. */
const pits = (young: boolean): Model => (m) => {
  for (const z of [-0.95, 0.95]) {
    m.block('#c9a468', 4.6, 0.12, 1.35, 0, 0.03, z, undefined, '#8a6c40');
    m.block('#2a1f14', 4.2, 0.06, 0.95, 0, 0.09, z);
    if (young) for (let i = 0; i < 6; i++) {
      const x = -1.8 + i * 0.72;
      m.stick('#7a6442', [[x, 0, z], [x + 0.05, 0.8, z]], 0.045, 0.03, 4);
      m.lump('#8fc04c', 0.3, 0.32, 0.3, x + 0.05, 1, z, '#4f8038', 0.4, 0);
    }
  }
  for (const x of [-1.5, 1.5]) for (const s of [-1, 1]) m.stick('#8a7452', [[x, 0, -0.95 + s * 0.75], [x, 1.15, -0.95 + s * 0.15]], 0.07, 0.07, 4);
  if (young) return;
  m.tint(new THREE.CylinderGeometry(0.42, 0.48, 5.2, 9).rotateZ(Math.PI / 2).translate(0, 1.5, -0.95), '#7a6442', '#5a4a30');
  for (const s of [-1, 1]) m.tint(new THREE.CircleGeometry(0.43, 9).rotateY((s * Math.PI) / 2).translate(s * 2.62, 1.5, -0.95), '#d8b880');
  m.block('#c8ccd0', 0.05, 2.1, 0.32, 0.5, 1.3, -0.95);
};
export const sawPits = pits(false);
export const greenPits = pits(true);

/** A stair of mossy stone that goes down into the water, wider at each step. */
export const drownedStair: Model = (m) => {
  for (let i = 0; i < 7; i++) m.block(i % 2 ? STONE : '#7e8672', 2.4 + i * 0.62, 0.34, 0.75, 0, 0.62 - i * 0.2, i * -0.62, undefined, MOSS);
  for (const s of [-1, 1]) {
    m.block(STONE, 0.6, 1.7, 0.6, s * 1.7, 0.85, 0.5, undefined, MOSS);
    m.lump('#6f8f3e', 0.42, 0.2, 0.42, s * 1.7, 1.75, 0.5, MOSS, 0.3, 0);
    m.block(STONE, 0.45, 0.8, 0.45, s * 3.3, 0.1, -2.6, [0.1, 0.4, s * 0.2], MOSS);
  }
};
/** Broken stairs and walls, as they lie along the ring road. */
export const stairRuin: Model = (m) => {
  for (let i = 0; i < 4; i++) m.block(i % 2 ? STONE : '#7e8672', 2.6 - i * 0.55, 0.34, 2.1 - i * 0.45, (m.seed % 2 ? 1 : -1) * i * 0.12, 0.15 + i * 0.32, -i * 0.12, undefined, MOSS);
  m.block(STONE, 0.4, 1.5, 0.4, 1.7, 0.6, 0.6, [0.05, 0.3, 0.12], MOSS);
  m.block(STONE, 1.1, 0.35, 0.4, -1.7, 0.12, 1.1, [0, 0.8, 0.1], MOSS);
  for (let i = 0; i < 4; i++) m.lump('#7a9a42', 0.42, 0.16, 0.36, (m.r() - 0.5) * 2.2, 0.35 + i * 0.32, (m.r() - 0.5) * 0.9, MOSS, 0.4, 0);
};
/** A grey trunk with amber running down it. */
export const weepingTrunk: Model = (m) => {
  const h = 4 + (m.seed % 3);
  m.stick('#a8a89a', [[0, -0.2, 0], [0.12, h * 0.5, 0], [-0.1, h, 0.08]], 0.42, 0.2, 7, '#5a5e50', 0, 6);
  round(5, 0.4, (x, z, a) => m.stick('#a8a89a', [[x * 0.6, 0.7, z * 0.6], [Math.cos(a) * 1.4, -0.15, Math.sin(a) * 1.4]], 0.17, 0.05, 4, '#5a5e50'), m.seed);
  round(4, 1, (x, z, _a, i) => m.stick('#a8a89a', [[0, h * 0.78, 0], [x * 0.7, h * 0.95, z * 0.7], [x * 1.2, h * 0.9 + i * 0.2, z * 1.2]], 0.12, 0.03, 4), m.seed);
  for (let i = 0; i < 4; i++) m.stick('#ffae34', [[Math.cos(i * 0.8 + 0.6) * 0.4, h * (0.45 + (i % 2) * 0.16), Math.sin(i * 0.8 + 0.6) * 0.4], [Math.cos(i * 0.8 + 0.6) * 0.47, 0.35, Math.sin(i * 0.8 + 0.6) * 0.47]], 0.07, 0.1, 4, undefined, 0.8);
};
/** People who stand asleep. */
export const sleepers: Model = (m) => {
  for (let i = 0; i < 7; i++) {
    const [x, z] = [Math.cos(i * 2.4) * (0.7 + i * 0.26), Math.sin(i * 2.4) * (0.5 + i * 0.2)];
    m.tint(new THREE.ConeGeometry(0.17, 0.75, 5).translate(x, 0.37, z), ['#8a8a7a', '#7a6a5a', '#9a8a6a'][i % 3]);
    m.tint(new THREE.IcosahedronGeometry(0.1, 0).translate(x + 0.04, 0.8, z + 0.05), '#c8a888');
  }
};
export const redScarf: Model = (m) => {
  m.stick('#a8a89a', [[0, 0, 0], [0, 1.7, 0], [0.8, 1.95, 0]], 0.08, 0.04, 4);
  m.stick('#d8342c', [[0.5, 1.85, 0.03], [0.55, 1.2, 0.12], [0.75, 0.75, 0.05]], 0.09, 0.05, 4);
};

/** A cap as large as a house; blue ones and amber ones. */
export const greatCap: Model = (m) => {
  const [top, under] = m.seed % 3 === 1 ? ['#c8842c', '#8a4a18'] : ['#2f86a8', '#1f4a78'];
  const h = 2.4 + (m.seed % 4) * 0.7;
  const r = h * 0.55;
  m.stick('#e4dcc4', [[0, -0.1, 0], [0.18, h * 0.5, 0], [0, h, 0]], 0.42, 0.26, 7, '#9a9a7c', 0.25);
  m.tint(new THREE.LatheGeometry([[0, h + r * 0.62], [r * 0.5, h + r * 0.52], [r * 0.88, h + r * 0.22], [r, h - 0.08]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 13), top, under, 1.6);
  m.tint(new THREE.ConeGeometry(r * 0.96, 0.4, 13, 1, true).rotateX(Math.PI).translate(0, h - 0.24, 0), '#d8d0b0', '#a89870', 0.7);
  for (let i = 0; i < 6; i++) m.lump('#f4f8e8', 0.17, 0.09, 0.17, Math.cos(i * 2.2) * r * 0.5, h + r * 0.5 - (i % 2) * 0.06, Math.sin(i * 2.2) * r * 0.5, undefined, 0.2, 0, 0.6);
  m.stick('#d8d0b4', [[0.7, 0, 0.5], [0.75, 0.55, 0.55]], 0.08, 0.06, 5);
  m.tint(new THREE.SphereGeometry(0.34, 7, 3, 0, TAU, 0, Math.PI / 2).translate(0.75, 0.52, 0.55), top, under, 1.6);
};
export const puff: Model = (m) => m.smoke.push([0, 3.6, 0]);

/** A squat stone figure. `up`: on its feet; else it sits. */
const idol = (up: boolean): Model => (m) => {
  const y = up ? 0.85 : 0.35;
  m.block(STONE, 1.15, 0.3, 1, 0, 0.12, 0, undefined, MOSS);
  if (up) for (const s of [-0.28, 0.28]) m.block('#7e8672', 0.34, 0.8, 0.4, s, 0.6, 0, undefined, MOSS);
  else for (const s of [-0.32, 0.32]) m.block('#7e8672', 0.32, 0.3, 0.85, s, 0.4, 0.22, undefined, MOSS);
  m.tint(new THREE.CylinderGeometry(0.42, 0.52, 0.95, 7).translate(0, y + 0.55, 0), STONE, '#6a7860');
  m.block('#9aa08c', 0.95, 0.75, 0.72, 0, y + 1.35, 0.03, undefined, '#7e8672');
  for (const s of [-1, 1]) {
    m.block('#2c3024', 0.18, 0.14, 0.05, s * 0.22, y + 1.42, 0.4);
    m.stick(STONE, [[s * 0.45, y + 0.85, 0], [s * 0.7, y + 0.4, 0.15], [s * 0.3, y + 0.25, 0.45]], 0.14, 0.11, 5);
  }
  m.lump('#7a9a42', 0.5, 0.16, 0.38, 0, y + 1.75, 0, MOSS, 0.4, 0);
};
export const standingIdol = idol(true);
export const sittingIdol = idol(false);

/** A mound in steps with a round door; `open`; the shoots that were sown grow on their own. */
const vault = (open: boolean): Model => (m) => {
  for (let i = 0; i < 5; i++) m.block(i % 2 ? '#7e8672' : STONE, 5.6 - i * 1.02, 0.62, 4.6 - i * 0.84, 0, 0.28 + i * 0.58, -0.4 - i * 0.12, undefined, '#66764c');
  m.block('#7a9a42', 1.5, 0.12, 1.2, 0, 2.95, -0.9);
  m.block(STONE, 2.3, 1.9, 0.6, 0, 0.9, 1.75, undefined, MOSS);
  m.tint(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 18).rotateX(Math.PI / 2).translate(0, 0.92, 2.06), open ? '#0c1008' : '#a8ac94', open ? '#0c1008' : '#7e8672');
  if (open) m.tint(new THREE.CylinderGeometry(0.78, 0.78, 0.2, 18).rotateX(Math.PI / 2).translate(1.65, 0.8, 2.15), '#a8ac94', '#7e8672');
  else round(6, 0.42, (x, y) => m.block('#66764c', 0.13, 0.13, 0.05, x, 0.92 + y, 2.16));
};
export const shutVault = vault(false);
export const openVault = vault(true);
export const shoots: Model = (m) => {
  for (let i = 0; i < 5; i++) for (let k = 0; k < 14 - i * 2; k++) {
    const [w, d, y] = [5.4 - i * 1.02, 4.4 - i * 0.84, 0.6 + i * 0.58];
    const [x, z] = [(m.r() - 0.5) * w, d / 2 - 0.4 - i * 0.12 - m.r() * 0.35];
    m.stick('#a4e04c', [[x, y, z], [x + 0.03, y + 0.34, z], [x + 0.16, y + 0.42, z]], 0.045, 0.02, 3);
  }
};

/** The biggest tree of all. `cut`: with a wedge out of it, and the scaffold; else bound with ropes. */
const heartTree = (cut: boolean): Model => (m) => {
  m.stick('#96795a', [[0, -0.3, 0], [0.2, 3.5, 0.1], [-0.15, 7.6, 0]], 2.3, 1.15, 11, '#4a4c30', 0, 9);
  round(9, 1.5, (x, z, a, i) => m.stick('#96795a', [[x * 0.85, 2.4, z * 0.85], [x * 1.9, 1.1, z * 1.9], [Math.cos(a + 0.25) * (5 + (i % 3)), -0.25, Math.sin(a + 0.25) * (5 + (i % 3))]], 0.8, 0.16, 6, EARTH));
  m.block(cut ? '#ffb45a' : '#d8a05c', 2.3, 0.75, 0.9, 0.1, 1.95, 1.45, [0.25, 0, 0], '#a86a34', cut ? 0.5 : 0);
  if (cut) {
    for (const x of [-2.2, -0.7, 0.8, 2.3]) m.stick('#c9a468', [[x, 0, 2.9], [x, 4, 2.6]], 0.07, 0.06, 4);
    for (const y of [1.2, 2.5, 3.7]) m.block('#b8925a', 4.9, 0.09, 0.8, 0.05, y, 2.75);
    for (const s of [-1, 1]) m.stick('#c9a468', [[s * 2.2, 0.1, 3], [s * -0.6, 3.8, 2.7]], 0.05, 0.05, 4);
  } else for (const y of [1.5, 1.95, 2.4]) m.tint(new THREE.TorusGeometry(2.12 - y * 0.13, 0.09, 4, 18).rotateX(Math.PI / 2).translate(0.1, y, 0.05), '#d8c49a');
  round(9, 3.6, (x, z, a, i) => {
    m.stick('#96795a', [[0, 6.4, 0], [x * 0.55, 7.9, z * 0.55], [x, 8.6 + (i % 3) * 0.4, z]], 0.55, 0.18, 5, '#7a6448');
    if (Math.sin(a) < 0.85) m.lump(i % 2 ? '#8ab04a' : '#6c9a40', 1.8, 0.95, 1.7, x, 9 + (i % 3) * 0.4, z, '#28502c', 0.42);
  });
  for (const [x, z, s] of [[0, -0.6, 2.5], [1.4, 0.6, 1.5], [-1.5, 0.3, 1.6]]) m.lump('#a0c458', s, s * 0.52, s * 0.95, x, 10.4, z, '#3a6c38', 0.4);
};
export const cutHeart = heartTree(true);
export const boundHeart = heartTree(false);

/** A hall of living roots. */
export const rootHall: Model = (m) => {
  round(11, 2.9, (x, z, a, i) => m.stick(BARK, [[x * 1.25, -0.2, z * 1.1], [x * 1.12, 1.7, z], [x * 0.55, 3.3, z * 0.5], [Math.cos(a + 0.5) * 0.35, 4 + (i % 2) * 0.3, Math.sin(a + 0.5) * 0.35]], 0.36, 0.14, 6, EARTH), 0.28);
  for (const [r, y] of [[2.9, 1.5], [2.1, 2.8]]) m.tint(new THREE.TorusGeometry(r, 0.13, 5, 18).scale(1.1, 0.95, 1).rotateX(Math.PI / 2).translate(0, y, 0), '#7a6446', '#4c5a30');
  m.post('#7a6446', 0.9, 0.7, 0.35, 0, 0, 0, 9, MOSS);
  m.stick(BARK, [[-0.5, 0.3, -0.35], [-0.6, 2, -0.45], [0, 2.5, -0.5], [0.6, 2, -0.45], [0.5, 0.3, -0.35]], 0.15, 0.15, 5);
};
export const throned: Model = (m) => {
  m.tint(new THREE.ConeGeometry(0.42, 1.3, 7).translate(0, 0.95, 0), '#5f8a4a', '#33502c');
  m.tint(new THREE.IcosahedronGeometry(0.22, 1).translate(0, 1.75, 0.02), '#d8e8b0', undefined, 0.8);
  for (const s of [-1, 1]) m.stick('#e8d8a0', [[s * 0.12, 1.9, 0], [s * 0.4, 2.3, 0], [s * 0.35, 2.6, 0.1]], 0.05, 0.02, 4, undefined, 0.6);
};
export const youngTree: Model = (m) => {
  m.stick('#a88a64', [[0, 0, 0], [0.1, 1.2, 0], [0, 2.3, 0]], 0.16, 0.08, 6);
  for (let i = 0; i < 6; i++) m.lump(i % 2 ? '#ffd0e0' : '#fff0f4', 0.7, 0.5, 0.65, Math.cos(i * 1.05) * 0.75, 2.4 + (i % 3) * 0.35, Math.sin(i * 1.05) * 0.7, '#e88aac', 0.4, 1, 0.35);
};
/** One of the ring of nine that nobody remembers: bare. */
export const bareGiant: Model = (m) => {
  m.stick('#9a968a', [[0, -0.3, 0], [0.12, 2.6, 0.08], [-0.1, 6.6, 0]], 1.2, 0.35, 8, '#55584a', 0, 7);
  round(7, 1, (x, z, a, i) => {
    m.stick('#9a968a', [[x * 0.5, 1.2, z * 0.5], [x * 1.3, 0.5, z * 1.3], [Math.cos(a) * (2.6 + (i % 2) * 0.6), -0.2, Math.sin(a) * (2.6 + (i % 2) * 0.6)]], 0.32, 0.08, 5, '#55584a');
    m.stick('#9a968a', [[0, 4.8 + i * 0.25, 0], [x * 1.3, 6.2 + i * 0.2, z * 1.3], [x * 2.1, 6.5 + i * 0.3, z * 2.1]], 0.2, 0.04, 4);
  });
};
/** Slips of paper on a trunk and its boughs. */
export const slips: Model = (m) => {
  for (let i = 0; i < 40; i++) {
    const [a, y] = [i * 2.4, 0.9 + (i / 40) * 4.4];
    const r = 1.35 - y * 0.12;
    m.block('#fffaf0', 0.2, 0.32, 0.02, Math.cos(a) * r, y, Math.sin(a) * r, [0, -a + Math.PI / 2, 0], undefined, 0.4);
  }
};

/** Jars that shine on a jetty. */
export const jetty: Model = (m) => {
  for (let i = 0; i < 7; i++) m.block(i % 2 ? '#8a7452' : '#7a6646', 1, 0.08, 0.42, 0, 0.42, i * 0.46);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    m.post('#5a4a34', 0.06, 0.06, 1.1, s * 0.5, -0.4, i * 0.9 + 0.1, 4);
    m.post(i % 2 ? '#9cf0a0' : '#ffd070', 0.12, 0.12, 0.24, s * 0.5, 0.7, i * 0.9 + 0.1, 6, undefined, 2);
  }
};
export const puntBoat: Model = (m) => {
  m.block('#5e4a34', 2.6, 0.26, 0.8, 0, 0.1, 0, undefined, '#2f2a1e');
  m.block('#8a7252', 2.3, 0.04, 0.6, 0, 0.24, 0);
};
export const jarPost: Model = (m) => {
  m.stick('#5a4a34', [[0, -0.4, 0], [0.04, 0.95, 0]], 0.06, 0.05, 4);
  m.post('#c8f070', 0.13, 0.13, 0.26, 0.04, 0.95, 0, 6, undefined, 2);
};
/** A stump wide enough to dance on, an old saw in it; `flowers` lie there for somebody. */
export const danceStump: Model = (m) => {
  m.tint(lumpy(new THREE.CylinderGeometry(2.1, 2.6, 0.9, 14), 0.06, 2).translate(0, 0.4, 0), '#7a6446', EARTH);
  m.tint(new THREE.CircleGeometry(2.05, 18).rotateX(-Math.PI / 2).translate(0, 0.9, 0), '#d8b880');
  for (let i = 1; i < 6; i++) m.tint(new THREE.RingGeometry(i * 0.34, i * 0.34 + 0.06, 18).rotateX(-Math.PI / 2).translate(0.05, 0.905 + i * 0.001, 0), '#a88450');
  round(8, 2.2, (x, z, a) => m.stick('#7a6446', [[x, 0.5, z], [Math.cos(a) * 3.6, -0.2, Math.sin(a) * 3.6]], 0.34, 0.1, 5, EARTH), 0.2);
  m.block('#a85a34', 0.05, 0.9, 1.9, 0.9, 1.1, 0.3, [0.2, 0.3, 0.1]);
};
export const flowers: Model = (m) => {
  for (let i = 0; i < 26; i++) m.lump(['#ffd0e0', '#fff4d0', '#c8a8f0', '#ff9a8a'][i % 4], 0.13, 0.1, 0.13, Math.cos(i * 2.4) * Math.sqrt(i) * 0.36, 0.97, Math.sin(i * 2.4) * Math.sqrt(i) * 0.36, undefined, 0.3, 0);
};
/** A hollow tree that drips gold, hives of straw. */
export const honeyTree: Model = (m) => {
  m.stick(BARK, [[0, -0.2, 0], [0.2, 2, 0], [0, 4.2, 0.1]], 1.15, 0.6, 9, EARTH, 0, 6);
  m.tint(new THREE.CircleGeometry(0.62, 10).scale(0.75, 1.5, 1).rotateX(-0.12).translate(0.14, 1.6, 1.04), '#3a2410');
  for (let i = 0; i < 7; i++) m.stick('#ffb524', [[-0.3 + i * 0.13, 2.3 - Math.abs(i - 3) * 0.12, 1.05], [-0.3 + i * 0.13, 0.9 - (i % 3) * 0.35, 1.22]], 0.09, 0.05, 4, '#e08a10', 0.7);
  round(5, 1.3, (x, z, _a, i) => m.lump('#7aa444', 1.1, 0.65, 1, x, 4.5 + (i % 2) * 0.5, z, '#2c5230', 0.4), 0.5);
  for (const [x, z] of [[-2.1, 0.9], [2, 1.1], [2.8, 0.3], [-2.7, 0]]) {
    m.block('#7a6446', 0.7, 0.3, 0.6, x, 0.15, z);
    m.tint(new THREE.SphereGeometry(0.38, 8, 5, 0, TAU, 0, Math.PI / 2).scale(1, 1.35, 1).translate(x, 0.3, z), '#e0b85c', '#b08a3a');
  }
};
/** A stone giant asleep on his side, moss for a blanket. */
export const mossGiant: Model = (m) => {
  m.lump(STONE, 2.3, 1.35, 1.15, 0, 0.6, 0, MOSS, 0.16);
  m.lump('#7a9a42', 1.7, 0.75, 1, 0.5, 1.45, -0.15, MOSS, 0.25);
  m.lump(STONE, 0.95, 0.85, 0.85, -2.75, 0.62, 0.15, '#6a7860', 0.14);
  m.block('#6a7860', 0.3, 0.24, 0.4, -2.85, 0.55, 0.98);
  for (const x of [-3.12, -2.55]) m.block('#3c4430', 0.3, 0.06, 0.1, x, 0.85, 0.88);
  m.stick(STONE, [[-1.6, 1.1, 0.7], [-1.4, 0.55, 1.6], [-2.5, 0.2, 1.5]], 0.42, 0.3, 6, MOSS);
  m.stick(STONE, [[1.9, 0.85, 0.3], [3.3, 1.05, 0.9], [4.1, 0.25, 0.5]], 0.62, 0.36, 7, MOSS);
  m.stick(STONE, [[1.9, 0.4, -0.3], [3.4, 0.4, -0.1], [4.6, 0.2, -0.3]], 0.58, 0.34, 7, MOSS);
  for (const [x, y, z, s] of [[0.4, 2.1, -0.1, 0.8], [1.2, 1.95, -0.2, 0.62], [-0.4, 1.95, 0.1, 0.6]]) {
    m.stick('#6a5436', [[x, y - 0.2, z], [x + 0.05, y + s, z]], 0.09, 0.05, 4);
    m.lump('#7aa444', s * 0.75, s * 0.62, s * 0.75, x + 0.05, y + s * 1.3, z, '#2c5230', 0.4);
  }
};
/** A nest as large as a barn on a broken trunk. */
export const greatNest: Model = (m) => {
  m.stick(BARK, [[0, -0.3, 0], [0.15, 1.6, 0], [0, 3.2, 0]], 1, 0.75, 8, EARTH, 0, 5);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const r = 1.55 + (i % 4) * 0.16;
    const y = 3.1 + (i % 6) * 0.17;
    m.stick(['#8a7452', '#a08a60', '#6e5a3e'][i % 3], [[Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a + 1.1) * (r + 0.12), y + 0.14, Math.sin(a + 1.1) * (r + 0.12)]], 0.07, 0.05, 3);
  }
  m.tint(new THREE.CircleGeometry(1.5, 12).rotateX(-Math.PI / 2).translate(0, 3.4, 0), '#5e4c34');
  for (const [x, z] of [[-0.4, 0.2], [0.42, 0.05], [0, -0.45]]) m.tint(new THREE.SphereGeometry(0.36, 8, 6).scale(1, 1.3, 1).translate(x, 3.75, z), '#d8f0e8', '#8cc0b8');
};
export const appleTree: Model = (m) => {
  m.stick('#8a6a48', [[0, 0, 0], [0.12, 0.7, 0], [0, 1.3, 0]], 0.15, 0.1, 6);
  for (let i = 0; i < 5; i++) m.lump('#6fae48', 0.62, 0.5, 0.6, Math.cos(i * 1.26) * 0.55, 1.6 + (i % 2) * 0.35, Math.sin(i * 1.26) * 0.5, '#4c8038', 0.35);
  for (let i = 0; i < 12; i++) m.lump('#e03a2c', 0.13, 0.13, 0.13, Math.cos(i * 2.4) * 1.08, 1.45 + (i % 4) * 0.22, Math.sin(i * 2.4) * 1.02, undefined, 0.1, 0);
};
/** Stones to step on, in a mire. */
export const steppingStone: Model = (m) => m.lump(STONE, 0.42, 0.13, 0.34, 0, 0.02, 0, MOSS, 0.4, 0);
