// The White Marches' own models (../scenery.ts): turf halls and snow huts, a gate, ships the ice holds, a
// keep, a beast in its block. Some three units to a house; front to +Z.

import * as THREE from 'three';
import { arc, type Carver, type Model } from '../scenery';
import { shell } from './coastModels';

const TAU = Math.PI * 2;
const [SNOW, SHADE] = ['#f2f6fa', '#c2d2e2'];
const [SLATE, DARK] = ['#646c78', '#3a404c'];
const WOOD = '#6e5238';

/** A long house of turf and timber, `len` long; its roof under snow, or green. */
function longhouse(m: Carver, len: number, wide: number, tall: number, green: boolean, lit: boolean) {
  const roof = green ? '#7f9a4a' : SNOW;
  m.block('#5e4a38', len, tall, wide, 0, tall / 2, 0, undefined, '#3f3228');
  // the roof bows like a ship's keel
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * (len / 4);
    m.roof(roof, len / 4 - 0.1, wide + 0.5, tall - 0.1, 1.05 + (1 - Math.abs(i - 1.5) / 3) * 0.35, x, 0, '#5e4a38');
  }
  for (const s of [-1, 1]) for (const z of [-1, 1]) m.stick(WOOD, [[s * (len / 2 + 0.15), tall + 0.9, z * 0.25], [s * (len / 2 + 0.3), tall + 1.7, -z * 0.3]], 0.05, 0.03, 4);
  m.block('#2e2119', 0.55, tall * 0.8, 0.06, len * 0.2, tall * 0.42, wide / 2 + 0.03);
  for (let i = 0; i < 4; i++) m.lump(green ? '#6a8440' : SNOW, 0.55, 0.3, 0.4, -len / 2 + 0.4 + i * (len / 3.4), 0, wide / 2 + 0.2, green ? '#4f6430' : SHADE, 0.3, 0);
  if (lit) {
    m.pane(-len * 0.15, tall * 0.6, wide / 2 + 0.04, 0.2);
    m.pane(len * 0.36, tall * 0.6, wide / 2 + 0.04, 0.2);
  }
}
export const hall = (green: boolean): Model => (m) => longhouse(m, 2.7 + (m.seed % 3) * 0.4, 1.5, 0.8, green, m.seed % 3 === 0);
/** The great hall, whose fire is the last one. */
export const greatHall = (green: boolean): Model => (m) => {
  longhouse(m, 5, 2.2, 1.25, green, true);
  m.block('#ffb050', 0.5, 0.95, 0.05, 1, 0.5, 1.15, undefined, '#ff8a3c', 1.4);
  m.smoke.push([0.2, 3, 0]);
};
export const secondSmoke: Model = (m) => m.smoke.push([-1.2, 2.6, 0]);
export const tileStove: Model = (m) => {
  m.block('#7f9fb8', 0.75, 2.9, 0.75, -1.6, 1.5, -0.6, undefined, '#5a7a94');
  m.block('#e8eef2', 0.9, 0.16, 0.9, -1.6, 2.95, -0.6);
  m.smoke.push([-1.6, 3.4, -0.6]);
};
/** What should have been burned: beds in a stack, under sailcloth. */
export const bedStack: Model = (m) => {
  for (let i = 0; i < 5; i++) for (const x of [-0.5, 0.5]) {
    m.block(i % 2 ? '#8a6a44' : '#75583a', 0.9, 0.1, 1.5, x + (m.r() - 0.5) * 0.15, 0.2 + i * 0.36, 0);
    for (const z of [-0.7, 0.7]) m.block(WOOD, 0.9, 0.34, 0.07, x, 0.3 + i * 0.36, z);
  }
  m.tint(new THREE.ConeGeometry(1.35, 0.9, 4, 1, true).rotateY(Math.PI / 4).scale(1.05, 1, 1).translate(0, 2.35, 0), '#b8a888', '#94866a');
};

/** A hut of cut snow. */
export const snowHut: Model = (m) => {
  m.tint(new THREE.SphereGeometry(1.15, 12, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.85, 1), SNOW, '#a9c0d8');
  for (const y of [0.3, 0.6]) m.tint(new THREE.TorusGeometry(1.15 * Math.cos(Math.asin(y / 1.02)), 0.012, 3, 14).rotateX(Math.PI / 2).translate(0, y, 0), '#8fa8c4');
  m.tint(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 8, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.02, 1.2), '#dfe8f0', '#a9c0d8');
  m.block('#ffb050', 0.4, 0.36, 0.04, 0, 0.18, 1.56, undefined, '#ff9040', 1.5);
};
export const sledgeOnEnd: Model = (m) => {
  for (const s of [-0.22, 0.22]) m.stick('#8a6a44', [[s, 0, 0], [s, 1.5, -0.2], [s, 1.85, 0.05]], 0.045, 0.035, 3);
  for (let i = 0; i < 5; i++) m.block(WOOD, 0.5, 0.05, 0.05, 0, 0.3 + i * 0.28, -0.04 - i * 0.04);
};
/** A lantern on a pole, over the ice. */
export const firePole: Model = (m) => {
  m.stick('#4a3a2c', [[0, 0, 0], [0.03, 1.6, 0], [0.3, 1.8, 0]], 0.05, 0.035, 4);
  m.block('#ffc060', 0.2, 0.28, 0.2, 0.3, 1.55, 0, undefined, '#ff9a3c', 2.4);
};
/** A pole banded red, with snow on its head: this way under the drifts. */
export const snowPole: Model = (m) => {
  m.stick('#4a3a2c', [[0, 0, 0], [0.03 * ((m.seed % 3) - 1), 1.35, 0]], 0.055, 0.05, 4);
  m.post('#b83c2e', 0.075, 0.075, 0.24, 0, 0.95, 0, 5);
  m.lump('#f4f8fc', 0.1, 0.07, 0.1, 0, 1.38, 0, undefined, 0.2, 0);
};
/** A stake with a rag: this way over the ice. */
export const iceStake: Model = (m) => {
  m.stick('#4a3a2c', [[0, 0, 0], [0.04 * ((m.seed % 3) - 1), 1.25, 0]], 0.045, 0.035, 4);
  m.block('#c8402f', 0.34, 0.17, 0.02, 0.19, 1.12, 0, [0, 0.3, -0.1]);
};

/** Twin towers and their doors across the only way up. */
const snowGate = (open: boolean): Model => (m) => {
  for (const s of [-1, 1]) {
    m.block(SLATE, 1.5, 4.1, 1.5, s * 1.9, 2.05, 0, undefined, DARK);
    m.block('#7a828e', 1.75, 0.35, 1.75, s * 1.9, 4.1, 0);
    m.tint(new THREE.ConeGeometry(1.25, 1.2, 4).rotateY(Math.PI / 4).translate(s * 1.9, 4.85, 0), SNOW, SHADE);
    m.block('#1c2028', 0.22, 0.6, 0.05, s * 1.9, 2.9, 0.77);
    const leaf = new THREE.BoxGeometry(1.1, 2.2, 0.14).translate(s * -0.55, 1.1, 0);
    m.tint(open ? leaf.rotateY(s * 1.25).translate(s * 1.12, 0, 0.1) : leaf.translate(s * 1.12, 0, 0), '#6e4a30', '#4a3020');
  }
  m.block(SLATE, 2.5, 0.7, 1, 0, 2.6, 0, undefined, DARK);
  m.block(SNOW, 2.5, 0.14, 1.05, 0, 3, 0);
};
export const shutGate = snowGate(false);
export const openGate = snowGate(true);
/** A length of cut stone with snow along its top. */
export const stoneWall: Model = (m) => {
  m.block(SLATE, 2.5, 1.7, 0.8, 0, 0.7, 0, undefined, DARK);
  for (const x of [-0.85, 0, 0.85]) m.block('#747c88', 0.5, 0.4, 0.84, x, 1.7, 0);
  m.block(SNOW, 2.5, 0.09, 0.8, 0, 1.58, 0);
};
/** A mill whose wheel the ice holds. */
export const iceMill = (green: boolean): Model => (m) => {
  m.block('#7a828e', 2.1, 1.3, 1.8, 0, 0.65, 0, undefined, DARK);
  m.block('#6b4f36', 2.2, 0.8, 1.9, 0, 1.65, 0);
  m.roof(green ? '#8a7250' : SNOW, 2.2, 1.9, 2.05, 1.2, 0, 0, '#6b4f36');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    m.stick(WOOD, [[1.35, 0.8, 0], [1.35, 0.8 + Math.sin(a) * 1.15, Math.cos(a) * 1.15]], 0.05, 0.05, 4);
    m.block('#7f6244', 0.42, 0.06, 0.5, 1.35, 0.8 + Math.sin(a) * 1.15, Math.cos(a) * 1.15, [-a, 0, 0]);
    if (!green && i % 2) m.tint(new THREE.ConeGeometry(0.1, 0.8, 4).rotateX(Math.PI).translate(1.35, 0.55 + Math.sin(a) * 1.05, Math.cos(a) * 1.15), '#d4ecfa', '#7fb8dc');
  }
  if (!green) m.lump('#bfe2f4', 0.75, 0.6, 1.2, 1.35, 0.05, 0, '#6fa8d0', 0.4);
};
export const cairn: Model = (m) => {
  for (let i = 0; i < 5; i++) m.lump(i % 2 ? '#7a828e' : SLATE, 0.6 - i * 0.1, 0.24, 0.55 - i * 0.09, (m.r() - 0.5) * 0.12, 0.2 + i * 0.32, 0, DARK, 0.4, 0);
  m.lump(SNOW, 0.26, 0.1, 0.24, 0, 1.72, 0, SHADE, 0.3, 0);
};
export const sledgeShelter: Model = (m) => {
  for (const [x, a] of [[-0.5, 0.75], [0.5, -0.75]]) m.block('#8a6a44', 0.1, 1.7, 1.6, x, 0.7, 0, [0, 0, a]);
  m.block(SNOW, 0.09, 1.3, 1.6, -0.62, 0.8, 0, [0, 0, 0.75]);
};
/** An arch in the wall of ice, blue light behind it. */
export const iceArch: Model = (m) => {
  const half = (s: number, z: number, r: number, c: string, f: string, h: number) => m.stick(c, arc(6, (t) => [s * (1.75 - t * t * 1.75), t * h, z]), r, r * 0.55, 5, f);
  for (const s of [-1, 1]) {
    half(s, 0.2, 0.48, '#d8f0fc', '#5fa4d4', 4.1);
    half(s, -0.35, 0.36, '#a8daf4', '#4488c0', 3.6);
    for (let i = 0; i < 3; i++) m.tint(new THREE.ConeGeometry(0.28 - i * 0.05, 1.7 - i * 0.3, 5).translate(s * (2.2 + i * 0.45), 0.7, 0.2 + i * 0.15), '#c4e8fa', '#5fa4d4');
  }
  const door = new THREE.Shape(arc(8, (t) => [1.5 - t * t * 1.5, t * 3.5, 0]).map(([x, y]) => new THREE.Vector2(x, y)).concat(arc(8, (t) => [-(1.5 - (1 - t) ** 2 * 1.5), (1 - t) * 3.5, 0]).map(([x, y]) => new THREE.Vector2(x, y))));
  m.tint(new THREE.ShapeGeometry(door).translate(0, 0, -0.4), '#6fd0ff', '#1f5fa8', 0.9);
};
/** Rows of low mounds in level snow; a broom. */
export const mounds: Model = (m) => {
  for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) {
    m.tint(new THREE.SphereGeometry(0.34, 6, 3, 0, TAU, 0, Math.PI / 2).scale(0.75, 0.62, 1.35).translate(-3.6 + i * 0.9, 0, -2 + j * 1.05), SNOW, '#9fb6d0');
    if ((i * 3 + j) % 4 === 0) m.block(SLATE, 0.2, 0.32, 0.07, -3.6 + i * 0.9, 0.14, -2.5 + j * 1.05);
  }
  m.stick('#a88850', [[4.4, 0, 0.5], [4.55, 1.5, 0.3]], 0.04, 0.035, 4);
  m.tint(new THREE.ConeGeometry(0.2, 0.45, 5).translate(4.4, 0.2, 0.5), '#c9a860');
};
/** Four hundred stones on a green field. */
export const fieldStones: Model = (m) => {
  for (let j = 0; j < 10; j++) for (let i = 0; i < 16; i++) m.block(i % 3 ? '#9aa0a8' : SLATE, 0.16, 0.3 + m.r() * 0.14, 0.08, -4 + i * 0.53, 0.14, -2.4 + j * 0.5, [0, m.r() * 0.4, 0]);
};
/** An upright stone; `n` of its signs are painted. */
const rune = (painted: boolean): Model => (m) => {
  const h = 1.5 + (m.seed % 4) * 0.28;
  m.tint(new THREE.CylinderGeometry(0.2, 0.4, h, 5).scale(1, 1, 0.55).rotateY(m.seed).translate(0, h / 2 - 0.05, 0), '#7a828e', DARK);
  m.lump(SNOW, 0.22, 0.09, 0.16, 0, h - 0.05, 0, SHADE, 0.3, 0);
  if (painted) for (let i = 0; i < 3; i++) m.block('#ff5a3c', 0.24 - (i % 2) * 0.08, 0.06, 0.05, 0, h * 0.35 + i * 0.26, 0.2, [0, 0, (i - 1) * 0.6], undefined, 0.7);
};
export const bareRune = rune(false);
export const paintedRune = rune(true);
/** A thin tower on a needle of rock. */
export const skyTower: Model = (m) => {
  for (const [r0, r1, h, x, z] of [[1.7, 0.75, 5, 0, 0], [1, 0.25, 3, -1.2, 0.4], [0.9, 0.2, 2.3, 1.2, 0.5]]) m.tint(new THREE.CylinderGeometry(r1, r0, h, 6, 3).rotateY(x).translate(x, h / 2 - 0.4, z), '#6e7682', DARK);
  m.lump(SNOW, 0.95, 0.22, 0.9, 0, 4.6, 0, SHADE, 0.3);
  m.post('#c4ccd6', 0.5, 0.36, 3, 0, 4.6, 0, 9, '#8a94a4');
  m.post('#8a94a4', 0.6, 0.6, 0.12, 0, 7.55, 0, 9);
  for (let i = 0; i < 5; i++) m.post(DARK, 0.04, 0.04, 0.6, Math.cos((i / 5) * TAU) * 0.42, 7.6, Math.sin((i / 5) * TAU) * 0.42, 4);
  m.tint(new THREE.ConeGeometry(0.66, 0.9, 9).translate(0, 8.6, 0), '#3f5a78', '#2c3f58');
  for (let i = 0; i < 9; i++) m.block('#8a94a4', 0.5, 0.09, 0.3, Math.cos(i * 0.5 + 0.6) * (1.55 - i * 0.07), 0.3 + i * 0.5, Math.sin(i * 0.5 + 0.6) * (1.55 - i * 0.07), [0, -i * 0.5 - 0.6, 0]);
};
export const skyLamp: Model = (m) => m.tint(new THREE.IcosahedronGeometry(0.33, 1).translate(0, 7.95, 0), '#ffe0a0', undefined, 3);

/** A ship the ice holds, bare masts, snow along her deck. `free`: afloat in the thaw. */
export const iceShip = (free: boolean): Model => (m) => {
  const len = 4.2 + (m.seed % 3) * 1.1;
  const tilt = free ? 0 : ((m.seed % 5) - 2) * 0.09;
  shell(m, len, 1.5, 1.35, free ? '#7a5236' : '#4a4240', '#2c2624', tilt);
  for (let i = 0; i < (len > 5 ? 3 : 2); i++) {
    const x = -len * 0.22 + i * len * 0.26;
    const h = 3.6 + (i % 2) * 0.6;
    m.stick('#4a3a2e', [[x, 0.8, 0], [x + 0.05, h, Math.sin(tilt) * h]], 0.08, 0.045, 5);
    for (const k of [0.55, 0.82]) m.block('#4a3a2e', 0.06, 0.06, 1.9 - k, x, h * k, Math.sin(tilt) * h * k, [tilt, 0, 0]);
    if (free) m.tint(new THREE.PlaneGeometry(1.25, 1.2, 3, 3).rotateY(Math.PI / 2).translate(x + 0.12, h * 0.68, 0), '#c8503c');
  }
  if (free) return;
  m.lump(SNOW, len * 0.36, 0.16, 0.46, -0.1, 1.42, -Math.sin(tilt) * -1.4, SHADE, 0.35);
  // plates the ice has pushed up round her
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + m.r();
    m.block('#d4ecfa', 0.8, 0.12, 0.6, Math.cos(a) * len * 0.54, 0.1, Math.sin(a) * 1.05, [m.r() - 0.5, a, 0.5 * (m.r() - 0.5)], '#7ab4dc');
  }
};
/** Where a ship was: black water. */
export const blackHole: Model = (m) => {
  m.tint(new THREE.CircleGeometry(1.6, 11).rotateX(-Math.PI / 2).scale(1.7, 1, 0.8).translate(0, 0.09, 0), '#0a1826');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    m.block('#dff2fc', 0.75, 0.14, 0.45, Math.cos(a) * 2.75, 0.1, Math.sin(a) * 1.32, [0.2, a, 0.25 * (i % 2 ? 1 : -1)], '#7ab4dc');
  }
};
/** A white keep. */
export const keep: Model = (m) => {
  m.block('#dfe6ee', 4.4, 1.9, 2.7, 0, 0.7, 0, undefined, '#8a96aa');
  for (const [x, z, h, r] of [[-2.2, 1.2, 3, 0.62], [2.2, 1.2, 3, 0.62], [-2.2, -1.2, 3.5, 0.66], [2.2, -1.2, 3.5, 0.66], [0.3, -0.5, 5.6, 0.95]]) {
    m.post('#e8eef4', r * 1.12, r, h, x, -0.1, z, 9, '#8a96aa');
    m.post('#ffffff', r * 1.18, r * 1.18, 0.2, x, h - 0.12, z, 9);
    m.tint(new THREE.ConeGeometry(r * 1.12, r * 2.3, 9).translate(x, h + r * 1.2, z), '#5f7fa4', '#46628a');
  }
  m.block('#dfe6ee', 2.1, 3, 1.7, -0.9, 1.5, -0.6, undefined, '#8a96aa');
  m.roof(SNOW, 2.1, 1.7, 3, 0.9, -0.9, -0.6, '#dfe6ee');
  m.block('#2a3244', 0.8, 1.15, 0.08, 0, 0.55, 1.37);
  for (let i = 0; i < 6; i++) m.block('#3a465c', 0.12, 0.4, 0.05, -1.65 + i * 0.65, 1.15, 1.37);
};
export const lastWindow: Model = (m) => m.block('#ffc86a', 0.32, 0.6, 0.12, 0.3, 4.1, 0.42, undefined, '#ffa040', 2.6);
/** A beast of old in a block of blue ice. */
export const iceBeast: Model = (m) => {
  const fur = '#6a4a34';
  m.lump(fur, 1.15, 0.95, 0.72, 0, 1.6, 0, '#3e2a1e', 0.2);
  m.lump(fur, 0.62, 0.72, 0.58, 1.25, 2.1, 0, '#3e2a1e', 0.2);
  m.stick(fur, [[1.7, 1.9, 0], [2.05, 1.2, 0], [1.95, 0.5, 0.1]], 0.2, 0.1, 6);
  for (const s of [-1, 1]) {
    m.stick('#f4ead0', [[1.6, 1.6, s * 0.25], [2.3, 0.9, s * 0.45], [2.8, 1.2, s * 0.3], [2.75, 1.7, s * 0.12]], 0.1, 0.03, 5);
    for (const x of [-0.65, 0.65]) m.post(fur, 0.24, 0.28, 1.1, x, 0.1, s * 0.38, 6, '#3e2a1e');
  }
  // the ice: slabs at its back and foot, spikes round it, so that the beast shows
  for (const [x, y, z, w, h, d] of [[0.3, 1.5, -1.05, 4.4, 3, 0.35], [-1.9, 1.2, -0.3, 0.45, 2.4, 1.7], [0.3, 0.14, 0, 5, 0.3, 2.5]]) m.block('#bfe6fa', w, h, d, x, y, z, [0, 0.05, 0], '#4f98d0');
  for (let i = 0; i < 11; i++) {
    const a = 2.6 + (i / 10) * 4.1;
    m.tint(new THREE.ConeGeometry(0.34, 1.1 + (i % 3) * 0.7, 5).rotateZ((i % 2 ? 1 : -1) * 0.15).translate(0.3 + Math.cos(a) * 2.5, 0.5, Math.sin(a) * 1.35), '#d4f0fc', '#5fa4d8');
  }
};
export const spring: Model = (m) => {
  m.smoke.push([0, 0.4, 0]);
  for (let i = 0; i < 8; i++) m.lump(['#c98a4a', '#b8a070', '#8a7a68'][i % 3], 0.24, 0.13, 0.2, Math.cos((i / 8) * TAU) * 1.5, 0.05, Math.sin((i / 8) * TAU) * 1.2, '#6a5644', 0.5, 0);
};
export const benchAndBoots: Model = (m) => {
  m.block('#8a6a44', 1.3, 0.09, 0.4, 0, 0.45, 0);
  for (const x of [-0.5, 0.5]) m.block(WOOD, 0.1, 0.42, 0.36, x, 0.22, 0);
  for (const x of [0.85, 1.05]) m.block('#3a2a20', 0.13, 0.3, 0.16, x, 0.15, 0.1);
};
/** A hut on runners, a hole in the ice, a rod. */
export const sledgeHut: Model = (m) => {
  for (const s of [-0.7, 0.7]) m.stick(WOOD, [[-1.4, 0.35, s], [-1.1, 0.08, s], [1.1, 0.08, s], [1.4, 0.35, s]], 0.08, 0.08, 4);
  m.block('#9a4438', 2, 1.3, 1.4, 0, 0.9, 0, undefined, '#6e2f28');
  m.roof(SNOW, 2, 1.4, 1.5, 0.75, 0, 0, '#9a4438');
  m.block('#3a2a20', 0.4, 0.85, 0.05, -0.4, 0.7, 0.72);
  m.pane(0.45, 1, 0.72, 0.22);
  m.post('#3a3c42', 0.09, 0.09, 0.8, 0.6, 1.9, -0.3, 6);
  m.smoke.push([0.6, 2.9, -0.3]);
  m.tint(new THREE.CircleGeometry(0.4, 10).rotateX(-Math.PI / 2).translate(1.9, 0.07, 1), '#0e2236');
  m.stick('#8a6a44', [[2.5, 0, 1.3], [2.2, 0.8, 1.1], [1.9, 1, 1]], 0.03, 0.015, 3);
};
/** A painted boat on trestles, waiting. */
export const boatOnTrestles: Model = (m) => {
  for (const x of [-0.9, 0.9]) for (const s of [-1, 1]) m.stick(WOOD, [[x, 0, s * 0.55], [x, 0.55, 0]], 0.05, 0.05, 4);
  const paint = ['#2f6f8f', '#b8442f', '#d8a03c', '#4a7a4c'][m.seed % 4];
  const g = new THREE.CylinderGeometry(0.62, 0.35, 0.6, 9, 1).scale(2.5, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, 0.3 + (Math.abs(p.getX(i)) / 1.55) ** 2 * 0.35);
  m.tint(g.translate(0, 0.85, 0), paint, paint);
  m.tint(new THREE.CircleGeometry(0.5, 9).rotateX(-Math.PI / 2).scale(2.5, 1, 1).translate(0, 1.17, 0), SNOW);
};
/** Roots over a warm hollow. */
export const den: Model = (m) => {
  m.lump('#6e7682', 1.7, 1, 1.2, 0, 0.3, -0.8, DARK, 0.4);
  m.lump(SNOW, 1.5, 0.5, 1, 0, 1.15, -0.9, SHADE, 0.3);
  m.tint(new THREE.CircleGeometry(0.7, 10, 0, Math.PI).translate(0, 0.02, 0.42), '#0e0a08');
  for (let i = 0; i < 6; i++) m.stick('#5c4632', [[-0.9 + i * 0.36, 1.25, -0.1], [-1 + i * 0.4, 0.8, 0.5], [-1.2 + i * 0.48, 0, 0.75]], 0.11, 0.05, 4);
  m.smoke.push([0, 0.8, 0.5]);
};
/** The last pine, hung with mittens, a swing on its lowest branch. */
export const mittenPine: Model = (m) => {
  m.post('#5c4632', 0.28, 0.18, 1.6, 0, 0, 0, 7);
  for (let i = 0; i < 6; i++) {
    m.tint(new THREE.ConeGeometry(1.75 - i * 0.26, 1.2, 9).rotateY(i).translate(0, 1.7 + i * 0.68, 0), '#3f6350', '#1f3a30');
    m.tint(new THREE.ConeGeometry(1.35 - i * 0.22, 0.6, 9).rotateY(i + 0.3).translate(0, 2.06 + i * 0.68, 0), SNOW, SHADE);
  }
  for (let i = 0; i < 18; i++) {
    const [a, k] = [i * 2.4, i / 18];
    m.block(['#d8402f', '#3f7fc0', '#e8b03c', '#5aa04c'][i % 4], 0.15, 0.24, 0.12, Math.cos(a) * (1.7 - k * 1.25), 1.5 + k * 3.3, Math.sin(a) * (1.7 - k * 1.25));
  }
  for (const x of [1.55, 2]) m.block('#c9b888', 0.03, 1.3, 0.03, x, 0.95, 0.3);
  m.stick('#5c4632', [[0, 1.5, 0], [2.3, 1.62, 0.3]], 0.1, 0.06, 5);
  m.block('#8a6a44', 0.6, 0.06, 0.26, 1.78, 0.32, 0.3);
};
export const antlers: Model = (m) => {
  m.stick(WOOD, [[0, 0, 0], [0, 1.2, 0]], 0.07, 0.06, 4);
  for (const s of [-1, 1]) for (const p of [[[0, 1.1, 0], [s * 0.6, 1.5, 0], [s * 0.75, 2.2, 0]], [[s * 0.45, 1.4, 0], [s * 0.4, 1.95, 0.1]], [[s * 0.68, 1.75, 0], [s * 1.1, 2.1, 0]]] as Array<Array<[number, number, number]>>) m.stick('#f0e6cc', p, 0.07, 0.025, 4);
};
/** Flat ice adrift on open water. */
export const floe: Model = (m) => {
  const g = new THREE.CylinderGeometry(1, 1.06, 0.2, 7).scale(1 + m.r() * 0.6, 1, 0.8 + m.r() * 0.4);
  m.tint(g.rotateY(m.r() * 6), '#f4fafe', '#8fc4e4');
};
export const icicleRock: Model = (m) => m.lump('#bfe4f8', 0.5, 0.7, 0.45, 0, 0.2, 0, '#5a9cd0', 0.7, 0);
/** A front door, far from any house, leaning on what there is. */
export const lostDoor: Model = (m) => {
  m.block(['#9a4438', '#3f6f8f', '#4a7a4c'][m.seed % 3], 0.85, 1.6, 0.1, 0, 0.75, 0, [-0.3, 0, 0]);
  m.block('#d8a03c', 0.09, 0.09, 0.14, 0.28, 0.75, 0.06);
};
/** A small lake of yellow ice with the flowers of a summer in it. */
export const amberIce: Model = (m) => {
  const disc = (r: number, y: number) => {
    const g = new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2).scale(1.35, 1, 0.9);
    const p = g.attributes.position;
    for (let i = 1; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + Math.sin(i * 2.6) * 0.08), y, p.getZ(i) * (1 + Math.sin(i * 1.9) * 0.08));
    return g;
  };
  m.tint(disc(2, 0.09), '#fff0c0');
  m.tint(disc(1.8, 0.11), '#f0a428', undefined, 0.35);
  m.tint(disc(1.1, 0.125), '#ffc04a', undefined, 0.5);
  for (let i = 0; i < 22; i++) {
    const [a, d] = [i * 2.4, 0.3 + Math.sqrt(i) * 0.31];
    m.tint(new THREE.CircleGeometry(0.11, 5).rotateX(-Math.PI / 2).translate(Math.cos(a) * d * 1.3, 0.14, Math.sin(a) * d * 0.85), ['#e8486a', '#ffffff', '#6a7ae0', '#f07a3c'][i % 4], undefined, 0.3);
  }
};
