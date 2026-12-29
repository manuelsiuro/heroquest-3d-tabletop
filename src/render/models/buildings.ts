// What people and time have set up in the vale: timbered houses, a chapel, a smithy, standing stones,
// tents, charcoal kilns, a beacon, a cart, a cairn. Each is a few merged meshes by material, standing
// on a w × h plot centred at the origin with its front to +Z. The boards (scene/outdoors.ts) and the
// vale's map (render/vale) build the same ones.

import * as THREE from 'three';
import type { SceneryDef, SceneryKind } from '../../engine/types';
import { mergePlain, plain } from '../geometry';
import { barkMaterial, clothMaterial, glowMaterial, houseMaterial, metalMaterial, stoneMaterial, woodMaterial } from '../materials';
import { rng } from '../../lib/math';
import { LAND_BUILD } from './landHouses';
import { lumpy, paint, paintedMaterial } from './nature';

type Geo = THREE.BufferGeometry;

export type BuildingMat = 'daub' | 'timber' | 'plank' | 'thatch' | 'slate' | 'stone' | 'mossy' | 'earth' | 'canvas' | 'iron' | 'window' | 'fire' | 'brick' | 'soot' | 'char' | 'cloth' | 'bronze' | 'glass' | 'gleam' | TintedMat;
/** These bring no colour: each piece is painted (Mason.paint), so whatever its colour one mesh holds them all. */
export type TintedMat = 'paint' | 'shine' | 'crag' | 'bark' | 'ice';
export const isTinted = (m: BuildingMat): m is TintedMat => m === 'paint' || m === 'shine' || m === 'crag' || m === 'bark' || m === 'ice';

const own = new Map<BuildingMat, THREE.MeshStandardMaterial>();
/** A material of this file's own, made once. */
const once = (key: BuildingMat, make: () => THREE.MeshStandardMaterial) => {
  let m = own.get(key);
  if (!m) own.set(key, (m = make()));
  return m;
};
const worn = (key: TintedMat, of: () => THREE.MeshStandardMaterial) =>
  once(key, () => {
    const m = of().clone();
    m.vertexColors = true;
    return m;
  });

/** `window` and `fire` glow: windows by the hour, a fire always. */
export const BUILDING_MATS: Record<BuildingMat, () => THREE.MeshStandardMaterial> = {
  daub: () => houseMaterial('daub'),
  thatch: () => houseMaterial('thatch'),
  slate: () => houseMaterial('slate'),
  timber: () => woodMaterial('dark'),
  plank: () => woodMaterial('light'),
  stone: () => stoneMaterial('#8a8478'),
  mossy: () => stoneMaterial('#747a68'),
  earth: () => stoneMaterial('#5c4a36'),
  canvas: () => clothMaterial('#a89468'),
  iron: () => metalMaterial('blackiron'),
  window: () => glowMaterial('#ffb45a', 1.6),
  fire: () => glowMaterial('#ff7a2a', 3),
  // the dead city's
  brick: () => stoneMaterial('#8a6a5a'),
  soot: () => stoneMaterial('#4a4540'),
  char: () => stoneMaterial('#2a2522'),
  cloth: () => clothMaterial('#8a2f26'),
  // the other lands' (landHouses.ts, scene/lands): `gleam` is what glows by itself in the dark
  bronze: () => metalMaterial('bronze'),
  glass: () => once('glass', () => new THREE.MeshStandardMaterial({ color: '#eef2f0', metalness: 1, roughness: 0.07, emissive: '#93a8a8', emissiveIntensity: 0.3 })),
  gleam: () => glowMaterial('#46d2dc', 1.7),
  paint: () => once('paint', paintedMaterial),
  // (the boards make it shine by night: outdoors.ts)
  shine: () => once('paint', paintedMaterial),
  crag: () => worn('crag', () => stoneMaterial('#c8c4bc')),
  bark: () => worn('bark', barkMaterial),
  ice: () => once('ice', () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.16, emissive: '#1a5a7c', emissiveIntensity: 0.22, envMapIntensity: 1.6 })),
};

/** Stones that differ in colour alone can share one mesh and material (its `vertexColors` on), tinted against the plain one. */
const STONES: Partial<Record<BuildingMat, string>> = { stone: '#8a8478', mossy: '#747a68', brick: '#8a6a5a', soot: '#4a4540', char: '#2a2522' };
/** Tints a piece of any stone so that the plain one's material can wear it; tells which material it takes now. `hue`: a colour of its own. */
export function asOneStone(m: BuildingMat, g: Geo, hue = STONES[m]): BuildingMat {
  if (!hue) return m;
  const [c, base] = [new THREE.Color(hue), new THREE.Color(STONES.stone)];
  const n = g.attributes.position.count;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) out.set([c.r / base.r, c.g / base.g, c.b / base.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return 'stone';
}

export interface Building {
  parts: Map<BuildingMat, Geo>;
  /** Firelight and lit windows, in the building's space. */
  lights: Array<{ x: number; y: number; z: number; color: number; intensity: number; fire: boolean }>;
  /** Where smoke rises from. */
  smoke: Array<[number, number, number]>;
}

export class Mason {
  private list = new Map<BuildingMat, Geo[]>();
  readonly lights: Building['lights'] = [];
  readonly smoke: Building['smoke'] = [];
  readonly r: () => number;
  constructor(seed: number) {
    this.r = rng(seed);
  }
  /** Adds a piece, its texture laid flat on each face at `rep` tiles to a repeat. */
  add(mat: BuildingMat, g: Geo, rep = 1.2) {
    this.lay(mat, plain(g), rep);
  }
  /** Adds a piece in a colour of its own: `color` at its top, `foot` at its lowest point. */
  paint(mat: TintedMat, g: Geo, color: string, foot = color, uneven = 0.1, rep = 1.2) {
    this.lay(mat, paint(g, color, foot, 1 + Math.floor(this.r() * 1e6), uneven), rep);
  }
  /** A painted box. */
  slab(mat: TintedMat, w: number, h: number, d: number, x: number, y: number, z: number, color: string, rot: [number, number, number] = [0, 0, 0], foot = color) {
    this.paint(mat, new THREE.BoxGeometry(w, h, d).rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(x, y, z), color, foot, 0.06);
  }
  private lay(mat: BuildingMat, n: Geo, rep: number) {
    const pos = n.attributes.position;
    const nor = n.attributes.normal;
    const uv = n.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      // bark keeps to its limb: its furrows run along it
      if (mat === 'bark') {
        uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 1.6);
        continue;
      }
      const [ax, ay, az] = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      // a roof's slope takes its courses down the slope, along the ridge
      if (ax > az) uv.setXY(i, z / rep, (ay > 0.2 ? y * 1.4 : y) / rep);
      else if (az > 0.3 || ay < 0.9) uv.setXY(i, x / rep, (ay > 0.2 ? y * 1.4 : y) / rep);
      else uv.setXY(i, x / rep, z / rep);
    }
    const l = this.list.get(mat);
    if (l) l.push(n);
    else this.list.set(mat, [n]);
  }
  box(mat: BuildingMat, w: number, h: number, d: number, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0]) {
    this.add(mat, new THREE.BoxGeometry(w, h, d).rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(x, y, z));
  }
  done(): Building {
    return { parts: new Map([...this.list].map(([m, l]) => [m, mergePlain(l)])), lights: this.lights, smoke: this.smoke };
  }
}

interface House {
  w: number;
  d: number;
  wall: number;
  roof: 'thatch' | 'slate';
  /** How steep: the ridge's height over the walls, by half the span. */
  pitch: number;
  body: 'daub' | 'stone';
  chimney?: boolean;
  door?: number;
}

/** A gabled house: a stone footing, walls (timbered when daubed), a thick roof along its longer side, a door and windows. */
function house(m: Mason, o: House) {
  const { w, d, wall, body } = o;
  const foot = 0.14;
  m.box('stone', w + 0.06, foot, d + 0.06, 0, foot / 2, 0);
  m.box(body, w, wall, d, 0, foot + wall / 2, 0);
  const top = foot + wall;
  const alongX = w >= d;
  const [run, span] = alongX ? [w, d] : [d, w];
  const rise = (span / 2) * o.pitch;
  // the gables, a prism under the roof
  const tri = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rise)]);
  const gable = new THREE.ExtrudeGeometry(tri, { depth: run - 0.02, bevelEnabled: false }).translate(0, top, -(run - 0.02) / 2);
  if (alongX) gable.rotateY(Math.PI / 2);
  m.add(body, gable);
  // two thick slopes, overhanging, and a ridge
  const eave = 0.14;
  const slope = Math.atan2(rise, span / 2);
  const len = (span / 2 + eave) / Math.cos(slope);
  const thick = o.roof === 'thatch' ? 0.13 : 0.06;
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(run + 0.24, thick, len, 6, 1, 3);
    if (o.roof === 'thatch') lumpy(g, 0.03, 7 + s);
    g.rotateX(s * slope).translate(0, top + rise - (Math.sin(slope) * len) / 2 + thick / 2, (s * (Math.cos(slope) * len)) / 2);
    if (!alongX) g.rotateY(Math.PI / 2);
    m.add(o.roof, g, 0.9);
  }
  const ridge = new THREE.CylinderGeometry(0.07, 0.07, run + 0.26, 6).rotateZ(Math.PI / 2).translate(0, top + rise + thick * 0.75, 0);
  if (!alongX) ridge.rotateY(Math.PI / 2);
  m.add(o.roof === 'thatch' ? 'thatch' : 'stone', ridge);
  // the frame, proud of the daub
  if (body === 'daub') {
    const t = 0.07;
    for (const sz of [-1, 1]) {
      const n = Math.max(1, Math.round(w / 0.85));
      for (let i = 0; i <= n; i++) m.box('timber', t, wall, t, -w / 2 + (i / n) * w, foot + wall / 2, sz * (d / 2));
      m.box('timber', w + t, t, t, 0, top - t / 2, sz * (d / 2));
      m.box('timber', w + t, t, t, 0, foot + t / 2, sz * (d / 2));
      for (const sx of [-1, 1]) m.box('timber', t * 0.8, wall * 0.95, t * 0.7, sx * (w / 2 - w / n / 2), foot + wall / 2, sz * (d / 2 + 0.005), [0, 0, sx * 0.55]);
    }
    for (const sx of [-1, 1]) {
      const n = Math.max(1, Math.round(d / 0.85));
      for (let i = 1; i < n; i++) m.box('timber', t, wall, t, sx * (w / 2), foot + wall / 2, -d / 2 + (i / n) * d);
      m.box('timber', t, t, d, sx * (w / 2), top - t / 2, 0);
    }
  }
  // the door, its lintel and step
  const dx = o.door ?? 0;
  const front = d / 2;
  const dh = Math.min(0.78, wall - 0.08);
  m.box('plank', 0.42, dh, 0.06, dx, foot + dh / 2, front + 0.03);
  m.box('timber', 0.56, 0.08, 0.1, dx, foot + dh + 0.03, front + 0.04);
  for (const s of [-1, 1]) m.box('timber', 0.06, dh, 0.09, dx + s * 0.25, foot + dh / 2, front + 0.04);
  m.box('iron', 0.05, 0.05, 0.03, dx + 0.13, foot + dh * 0.5, front + 0.07);
  m.box('stone', 0.6, 0.07, 0.24, dx, 0.035, front + 0.14);
  // windows with shutters
  const window = (x: number, z: number, ry: number, y = foot + wall * 0.58) => {
    const at = (g: Geo) => g.rotateY(ry).translate(x, y, z);
    m.add('window', at(new THREE.BoxGeometry(0.24, 0.26, 0.03)));
    m.add('timber', at(new THREE.BoxGeometry(0.3, 0.035, 0.07).translate(0, 0.145, 0)));
    m.add('timber', at(new THREE.BoxGeometry(0.34, 0.04, 0.1).translate(0, -0.15, 0)));
    m.add('timber', at(new THREE.BoxGeometry(0.025, 0.28, 0.05)));
    for (const s of [-1, 1]) m.add('plank', at(new THREE.BoxGeometry(0.12, 0.28, 0.03).rotateY(-s * 0.35).translate(s * 0.2, 0, 0.03)));
  };
  for (const s of [-1, 1]) if (Math.abs(dx - s * (w * 0.33)) > 0.5) window(s * w * 0.33, front + 0.015, 0);
  for (const s of [-1, 1]) window(s * (w / 2 + 0.015), 0, (s * Math.PI) / 2);
  m.lights.push({ x: dx + 0.3, y: 0.7, z: front + 0.5, color: 0xffb060, intensity: 2.2, fire: false });
  if (o.chimney) {
    const [cx, cz] = alongX ? [w * 0.34, 0] : [0, -d * 0.34];
    const h = top + rise + 0.32;
    m.box('stone', 0.28, h, 0.28, cx, h / 2, cz);
    m.box('stone', 0.36, 0.07, 0.36, cx, h, cz);
    m.smoke.push([cx, h + 0.1, cz]);
  }
  return { top, rise, front };
}

const BUILD: Record<SceneryKind, (m: Mason, w: number, d: number) => void> = {
  cottage: (m, w, d) => {
    house(m, { w: w - 0.5, d: d - 0.7, wall: 0.82, roof: 'thatch', pitch: 0.95, body: 'daub', chimney: true, door: (m.r() - 0.5) * 0.4 });
    // a wood pile and a barrel by the wall
    for (let i = 0; i < 7; i++) m.add('timber', new THREE.CylinderGeometry(0.05, 0.05, 0.34, 6).rotateZ(Math.PI / 2).translate(-w / 2 + 0.52, 0.06 + Math.floor(i / 3) * 0.09, d / 2 - 0.24 + (i % 3) * 0.1 - 0.1));
    m.add('plank', new THREE.CylinderGeometry(0.11, 0.1, 0.3, 9).translate(w / 2 - 0.42, 0.15, d / 2 - 0.2));
  },
  inn: (m, w, d) => {
    const h = house(m, { w: w - 0.5, d: d - 0.7, wall: 1.3, roof: 'thatch', pitch: 0.85, body: 'daub', chimney: true });
    // a sign on a bracket by the door, a bench, casks
    const z = h.front;
    m.box('timber', 0.05, 0.05, 0.5, 0.55, 1.14, z + 0.25);
    m.box('plank', 0.03, 0.28, 0.34, 0.55, 0.94, z + 0.3);
    m.box('iron', 0.036, 0.13, 0.13, 0.55, 0.94, z + 0.3, [Math.PI / 4, 0, 0]);
    m.box('plank', 0.8, 0.04, 0.18, -1.15, 0.24, z + 0.18);
    for (const s of [-1, 1]) m.box('timber', 0.05, 0.24, 0.16, -1.15 + s * 0.33, 0.12, z + 0.18);
    for (const [x, r] of [[1.35, 0.16], [1.7, 0.14]]) {
      m.add('plank', new THREE.CylinderGeometry(r, r * 0.9, r * 2.5, 10).translate(x, r * 1.25, z + 0.2));
      for (const y of [0.6, 1.9]) m.add('iron', new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.025, 10, 1, true).translate(x, r * y, z + 0.2));
    }
    // lamps either side of the door
    for (const s of [-1, 1]) m.box('fire', 0.06, 0.09, 0.06, s * 0.36, 0.95, z + 0.12);
  },
  chapel: (m, w, d) => {
    const h = house(m, { w: w - 1.3, d: d - 0.7, wall: 1.25, roof: 'slate', pitch: 1.35, body: 'stone' });
    // buttresses down the sides, a bell cote over the front, and a sun disc
    for (const sx of [-1, 1]) for (const k of [-0.3, 0.05, 0.4]) m.box('stone', 0.22, 0.95, 0.18, sx * ((w - 1.3) / 2 + 0.08), 0.48, k * (d - 0.7));
    const y = h.top + h.rise;
    for (const sx of [-1, 1]) m.box('stone', 0.1, 0.5, 0.16, sx * 0.17, y + 0.2, h.front - 0.1);
    m.add('slate', new THREE.ConeGeometry(0.36, 0.36, 4).rotateY(Math.PI / 4).translate(0, y + 0.62, h.front - 0.1));
    m.add('iron', new THREE.CylinderGeometry(0.03, 0.1, 0.18, 8).translate(0, y + 0.26, h.front - 0.1));
    m.add('window', new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16).rotateX(Math.PI / 2).translate(0, h.top + 0.18, h.front));
    m.add('stone', new THREE.TorusGeometry(0.2, 0.035, 6, 18).translate(0, h.top + 0.18, h.front));
  },
  smithy: (m, w, d) => {
    // a stone back room and an open, posted front with the forge
    const back = d * 0.5;
    m.box('stone', w - 0.5, 1.05, back, 0, 0.52, -d / 2 + back / 2 + 0.12);
    const roof = new THREE.BoxGeometry(w - 0.1, 0.07, d - 0.1, 4, 1, 4).rotateX(0.2).translate(0, 1.36, -0.05);
    m.add('slate', roof, 0.9);
    for (const sx of [-1, 1]) m.box('stone', 0.3, 0.44, back, sx * ((w - 0.5) / 2 - 0.15), 1.2, -d / 2 + back / 2 + 0.12);
    for (const x of [-1, 0.1, 1]) m.box('timber', 0.1, 1.08, 0.1, x * (w / 2 - 0.4), 0.54, d / 2 - 0.35);
    m.box('timber', w - 0.6, 0.09, 0.1, 0, 1.08, d / 2 - 0.35);
    m.box('stone', 0.8, 0.5, 0.5, w * 0.2, 0.25, 0.28);
    m.box('fire', 0.55, 0.06, 0.3, w * 0.2, 0.52, 0.28);
    m.box('stone', 0.5, 1.5, 0.4, w * 0.2, 1.1, -0.1);
    m.add('plank', new THREE.CylinderGeometry(0.13, 0.15, 0.3, 9).translate(-w * 0.14, 0.15, 0.45));
    m.box('iron', 0.4, 0.09, 0.14, -w * 0.14, 0.36, 0.45);
    m.box('iron', 0.16, 0.08, 0.1, -w * 0.14, 0.3, 0.45);
    m.smoke.push([w * 0.2, 1.95, -0.1]);
    m.lights.push({ x: w * 0.2, y: 0.8, z: 0.5, color: 0xff8a40, intensity: 3.4, fire: true });
  },
  menhir: (m, w, d) => {
    const g = lumpy(new THREE.CylinderGeometry(0.17, 0.27, 1.55, 7, 4), 0.2, 1 + Math.floor(m.r() * 900));
    g.scale(1, 1, 0.62).rotateZ((m.r() - 0.5) * 0.14).rotateY(m.r() * 3).translate(0, 0.74, 0);
    m.add('mossy', g);
    for (let i = 0; i < 4; i++) m.add('mossy', lumpy(new THREE.IcosahedronGeometry(0.1, 0), 0.4, i + 3).translate((m.r() - 0.5) * w * 0.7, 0.04, (m.r() - 0.5) * d * 0.7));
  },
  tent: (m, w, d) => {
    const span = Math.min(w, 2) - 0.3;
    const g = new THREE.CylinderGeometry(span * 0.58, span * 0.58, d - 0.3, 3, 1).rotateX(-Math.PI / 2).translate(0, span * 0.29, 0);
    m.add('canvas', g);
    m.box('timber', 0.04, span, 0.04, 0, span / 2, d / 2 - 0.12);
  },
  kiln: (m, w) => {
    const r = w * 0.4;
    m.add('earth', lumpy(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.08, 5).scale(1, 1.05, 1));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      m.add('timber', new THREE.CylinderGeometry(0.035, 0.045, r * 1.15, 5).translate(0, r * 0.5, 0).rotateX(-0.62).translate(0, 0, r * 1.02).rotateY(a));
    }
    m.box('fire', 0.2, 0.14, 0.06, 0, 0.12, r * 0.99);
    m.add('iron', new THREE.CylinderGeometry(0.12, 0.14, 0.06, 9).translate(0, r * 1.06, 0));
    m.smoke.push([0, r * 1.1, 0]);
    m.lights.push({ x: 0, y: 0.3, z: r + 0.3, color: 0xff8038, intensity: 2.4, fire: true });
  },
  beacon: (m, w) => {
    const r = w * 0.4;
    m.add('stone', lumpy(new THREE.CylinderGeometry(r * 0.72, r, 1.1, 12, 3), 0.05, 3).translate(0, 0.55, 0));
    for (let i = 0; i < 8; i++) m.box('stone', 0.16, 0.16, 0.16, Math.cos((i * Math.PI) / 4) * r * 0.66, 1.16, Math.sin((i * Math.PI) / 4) * r * 0.66, [0, i, 0]);
    for (let i = 0; i < 9; i++) m.add('timber', new THREE.CylinderGeometry(0.035, 0.035, 0.6, 5).translate(0, 0.28, 0).rotateX(0.42).translate(0, 1.08, -0.2).rotateY((i / 9) * Math.PI * 2));
    m.add('iron', new THREE.TorusGeometry(0.22, 0.025, 5, 14).rotateX(Math.PI / 2).translate(0, 1.36, 0));
  },
  cart: (m, w, d) => {
    m.box('plank', w * 0.72, 0.05, d * 0.52, 0, 0.3, 0);
    for (const s of [-1, 1]) {
      m.box('plank', w * 0.72, 0.16, 0.03, 0, 0.4, s * d * 0.26);
      m.add('timber', new THREE.TorusGeometry(0.19, 0.028, 5, 16).translate(0.02, 0.21, s * d * 0.31));
      for (let k = 0; k < 3; k++) m.box('timber', 0.36, 0.025, 0.025, 0.02, 0.21, s * d * 0.31, [0, 0, (k * Math.PI) / 3]);
      m.box('timber', 0.36, 0.035, 0.035, -w * 0.42, 0.22, s * 0.13, [0, 0, 0.35]);
    }
    for (let i = 0; i < 4; i++) m.add('canvas', lumpy(new THREE.IcosahedronGeometry(0.12, 1), 0.2, i).scale(1.1, 0.8, 1).translate(-0.18 + (i % 2) * 0.27, 0.42, i < 2 ? -0.11 : 0.12));
  },
  cairn: (m) => {
    let y = 0;
    for (let i = 0; i < 6; i++) {
      const s = 0.28 - i * 0.035;
      m.add('stone', lumpy(new THREE.IcosahedronGeometry(s, 1), 0.3, i + 11).scale(1.1, 0.5, 1).rotateY(i * 1.3).translate((m.r() - 0.5) * 0.05, y + s * 0.42, (m.r() - 0.5) * 0.05));
      y += s * 0.78;
    }
  },
  ...LAND_BUILD,
};

/** The way out of an open-air board: a finger post with two boards, stones at its foot, a small lamp. */
export function waymark(): Building {
  const m = new Mason(5);
  m.add('timber', new THREE.CylinderGeometry(0.035, 0.05, 1.1, 7).rotateZ(0.04).translate(0, 0.55, 0));
  for (const [y, ry, s] of [[0.92, 0.5, 1], [0.74, 2.5, 0.85]]) {
    const board = new THREE.Shape([new THREE.Vector2(-0.12, -0.055), new THREE.Vector2(0.32, -0.055), new THREE.Vector2(0.41, 0), new THREE.Vector2(0.32, 0.055), new THREE.Vector2(-0.12, 0.055)]);
    m.add('plank', new THREE.ExtrudeGeometry(board, { depth: 0.03, bevelEnabled: false }).scale(s, s, 1).translate(0, 0, 0.035).rotateY(ry).translate(0, y, 0));
  }
  for (let i = 0; i < 5; i++) m.add('mossy', lumpy(new THREE.IcosahedronGeometry(0.09, 0), 0.4, i + 1).translate(Math.cos(i * 1.3) * 0.13, 0.03, Math.sin(i * 1.3) * 0.13));
  m.box('iron', 0.2, 0.02, 0.02, -0.1, 1.06, 0);
  m.box('fire', 0.05, 0.08, 0.05, -0.18, 0.97, 0);
  m.lights.push({ x: -0.18, y: 1, z: 0.1, color: 0xffb060, intensity: 1.8, fire: true });
  return m.done();
}

const TURN: Record<NonNullable<SceneryDef['face']>, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

/** One piece of scenery, turned to its front, its foot at the origin (the middle of its plot). */
export function building(def: Pick<SceneryDef, 'kind' | 'w' | 'h' | 'face'>, seed: number): Building {
  const m = new Mason(seed);
  const [w, h] = [def.w ?? 1, def.h ?? 1];
  const side = def.face === 'E' || def.face === 'W';
  BUILD[def.kind](m, side ? h : w, side ? w : h);
  const out = m.done();
  const turn = TURN[def.face ?? 'S'];
  if (turn) {
    for (const g of out.parts.values()) g.rotateY(turn);
    const v = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const l of out.lights) [l.x, l.y, l.z] = v.set(l.x, l.y, l.z).applyAxisAngle(up, turn).toArray();
    out.smoke = out.smoke.map((p) => v.set(...p).applyAxisAngle(up, turn).toArray() as [number, number, number]);
  }
  return out;
}
