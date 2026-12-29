// What grows and lies about in the four other lands (docs/worlds.md): small painted meshes, instanced
// like the vale's trees and tufts (nature.ts).

import * as THREE from 'three';
import { mergePlain } from '../geometry';
import { rng } from '../../lib/math';
import { limb, lumpy, paint, tuft } from './nature';

type Geo = THREE.BufferGeometry;
const TAU = Math.PI * 2;

/** Long bent blades in a clump: `tall`, and how far they lean out. */
function blades(seed: number, n: number, tall: number, lean: number, wide: number, color: string, foot: string): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  for (let i = 0; i < n; i++) {
    const h = tall * (0.6 + r() * 0.5);
    const g = new THREE.PlaneGeometry(wide, h, 1, 3).translate(0, h / 2, 0);
    const pos = g.attributes.position;
    const bend = lean * (0.4 + r() * 0.8);
    for (let k = 0; k < pos.count; k++) {
      const t = pos.getY(k) / h;
      pos.setXYZ(k, pos.getX(k) * (1 - t * 0.92), pos.getY(k) * (1 - t * bend * 0.35), t * t * bend * h);
    }
    g.computeVertexNormals();
    g.rotateY(r() * TAU).translate((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12);
    parts.push(paint(g, color, foot, seed + i));
  }
  return mergePlain(parts);
}

/** Fronds that arch out from the top of a stem at `y`. */
function fronds(seed: number, n: number, y: number, len: number, wide: number, droop: number, color: string, foot: string): Geo[] {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const g = new THREE.PlaneGeometry(wide, len, 2, 6).translate(0, len / 2, 0);
    const pos = g.attributes.position;
    const up = 0.35 + r() * 0.35;
    for (let k = 0; k < pos.count; k++) {
      const [x, t] = [pos.getX(k), pos.getY(k) / len];
      // narrow at both ends, folded along its middle
      pos.setXYZ(k, x * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) * 1.1, (t * up - t * t * droop) * len - Math.abs(x) * 0.5, t * len * 0.92);
    }
    g.computeVertexNormals();
    g.rotateY((i / n) * TAU + r() * 0.5).translate(0, y, 0);
    return paint(g, color, foot, seed + i, 0.14);
  });
}

/** A pine the wind has bent, dark, snow on its boughs. */
function snowpine(seed: number): Geo {
  const r = rng(seed);
  const lean = 0.18 + r() * 0.22;
  const at = (t: number): [number, number, number] => [lean * t * t * 1.5, t * 1.95, 0];
  const parts = [paint(limb([at(0), at(0.35), at(0.7), at(1)], (t) => 0.075 * (1 - t) + 0.012, 6, 5), '#4a3c32', '#2c2420', seed)];
  for (let i = 0; i < 6; i++) {
    const t = 0.24 + (i / 6) * 0.72;
    const [x, y] = at(t);
    const rad = 0.5 * (1.1 - t) + 0.05;
    const skirt = (size: number, h: number, dy: number) => {
      const g = new THREE.ConeGeometry(size, h, 9, 1, true);
      const pos = g.attributes.position;
      for (let k = 0; k < pos.count; k++) if (pos.getY(k) < 0) pos.setXYZ(k, pos.getX(k) * (k % 2 ? 1.16 : 0.7) + 0.05, pos.getY(k) - (k % 2 ? 0.05 : 0), pos.getZ(k) * (k % 2 ? 1.1 : 0.72));
      g.computeVertexNormals();
      return g.rotateY(i * 1.7).translate(x + 0.05, y + dy, 0);
    };
    parts.push(paint(skirt(rad, 0.42, 0.12), '#3c5a4c', '#1e322c', seed + i, 0.18), paint(skirt(rad * 0.72, 0.27, 0.22), '#f0f5f8', '#bccddb', seed + i + 9, 0.05));
  }
  return mergePlain(parts);
}

function palm(seed: number): Geo {
  const r = rng(seed);
  const lean = (r() - 0.5) * 0.7;
  const trunk = limb([[0, -0.05, 0], [lean * 0.15, 0.6, 0], [lean * 0.55, 1.25, 0], [lean, 1.8, 0]], (t) => 0.085 - t * 0.035, 7, 10);
  const crown = [...fronds(seed, 9, 1.8, 0.95, 0.24, 0.95, '#7c8c48', '#46582f'), ...fronds(seed + 5, 4, 1.84, 0.7, 0.2, 0.45, '#929c58', '#566838')];
  const dates = [0, 1, 2].map((i) => paint(new THREE.IcosahedronGeometry(0.07, 0).scale(0.8, 1.3, 0.8).translate(Math.cos(i * 2.1) * 0.09, 1.68, Math.sin(i * 2.1) * 0.09), '#b8682c', '#7c401e', i));
  for (const g of [...crown, ...dates]) g.translate(lean, 0, 0);
  return mergePlain([paint(trunk, '#a07c50', '#6c5034', seed, 0.18), ...crown, ...dates]);
}

/** A thorny, leafless bush. */
function thorn(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  for (let i = 0; i < 11; i++) {
    const [a, out, h] = [r() * TAU, 0.16 + r() * 0.3, 0.22 + r() * 0.32];
    const tip: [number, number, number] = [Math.cos(a) * out, h, Math.sin(a) * out];
    parts.push(paint(limb([[0, 0, 0], [tip[0] * 0.35, h * 0.62, tip[2] * 0.35], tip], (t) => 0.014 * (1 - t) + 0.003, 3, 3), '#a48a5c', '#5c4830', seed + i));
    for (let k = 0; k < 2; k++) parts.push(paint(new THREE.IcosahedronGeometry(0.028, 0).translate(tip[0] * (0.6 + k * 0.35), h * (0.78 + k * 0.2), tip[2] * (0.6 + k * 0.35)), '#8f9a58', '#6c7440', seed + k));
  }
  return mergePlain(parts);
}

/** Ribbed, fat, armed with spines; now and then in flower. */
function cactus(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  const barrel = (x: number, y: number, z: number, rad: number, h: number) => {
    const g = new THREE.SphereGeometry(rad, 16, 7);
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const a = Math.atan2(pos.getZ(k), pos.getX(k));
      const f = 1 + Math.cos(a * 8) * 0.1;
      pos.setXYZ(k, pos.getX(k) * f, pos.getY(k) * (h / rad / 2), pos.getZ(k) * f);
    }
    g.computeVertexNormals();
    parts.push(paint(g.translate(x, y + h / 2, z), '#75885c', '#46583e', seed, 0.08));
    if (r() < 0.6) parts.push(paint(new THREE.ConeGeometry(rad * 0.4, rad * 0.5, 6, 1, true).rotateX(Math.PI).translate(x, y + h + rad * 0.1, z), '#e0567c', '#d8a03c', seed));
  };
  if (r() < 0.5) {
    barrel(0, -0.03, 0, 0.17, 0.95);
    for (const s of [-1, 1]) {
      const y = 0.32 + r() * 0.2;
      parts.push(paint(limb([[s * 0.1, y, 0], [s * 0.3, y + 0.02, 0], [s * 0.33, y + 0.18, 0]], () => 0.07, 8, 5), '#75885c', '#546846', seed));
      barrel(s * 0.33, y + 0.1, 0, 0.085, 0.4);
    }
  } else {
    barrel(0, -0.05, 0, 0.21, 0.4);
    barrel(0.27, -0.05, 0.1, 0.13, 0.26);
    barrel(-0.18, -0.05, 0.2, 0.1, 0.2);
  }
  return mergePlain(parts);
}

function treefern(seed: number): Geo {
  const r = rng(seed);
  const h = 0.7 + r() * 0.5;
  return mergePlain([paint(limb([[0, -0.05, 0], [0.05, h * 0.5, 0.03], [0, h, 0]], (t) => 0.085 - t * 0.02, 7, 6), '#6c5036', '#3c3026', seed, 0.22), ...fronds(seed, 10, h, 0.85, 0.27, 0.72, '#7c8f48', '#3a5230'), ...fronds(seed + 3, 5, h + 0.03, 0.5, 0.18, 0.2, '#98a45c', '#54703a')]);
}

/** Leaves on black water, one of them in flower. */
function lily(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const [rad, a] = [0.1 + r() * 0.1, (i / n) * TAU + r()];
    const out = i ? 0.17 + r() * 0.14 : 0;
    parts.push(paint(new THREE.CircleGeometry(rad, 11, 0.3 + r(), TAU - 0.5).rotateX(-Math.PI / 2).translate(Math.cos(a) * out, 0.006 + i * 0.002, Math.sin(a) * out), i % 2 ? '#6c9448' : '#527e44', undefined, seed + i, 0.12));
  }
  if (r() < 0.65) for (let i = 0; i < 9; i++) parts.push(paint(new THREE.ConeGeometry(0.022, 0.1, 4).translate(0, 0.05, 0).rotateX(i % 3 ? 0.8 : 0.35).rotateY((i / 9) * TAU).translate(0.05, 0.02, 0.05), '#f4e4ee', '#e08cb0', i));
  return mergePlain(parts);
}

/** Small mushrooms in a ring or a row; the caps are pale, for they shine. */
function glowcap(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  for (let i = 0; i < 6; i++) {
    const [x, z, h, s] = [(r() - 0.5) * 0.26, (r() - 0.5) * 0.26, 0.05 + r() * 0.12, 0.028 + r() * 0.04];
    parts.push(paint(new THREE.CylinderGeometry(s * 0.2, s * 0.3, h, 5).translate(x, h / 2, z), '#cfe0d4', '#7c9488', i));
    parts.push(paint(new THREE.SphereGeometry(s, 8, 4, 0, TAU, 0, Math.PI * 0.55).scale(1, 0.85, 1).translate(x, h - 0.01, z), '#5cbcc4', '#347c94', i, 0.05));
  }
  return mergePlain(parts);
}

/** Shells, a starfish and weed the tide has left. */
function wrack(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  const at = () => [(r() - 0.5) * 0.3, (r() - 0.5) * 0.3] as const;
  for (let i = 0; i < 3; i++) {
    const [x, z] = at();
    parts.push(paint(new THREE.SphereGeometry(0.035 + r() * 0.02, 7, 3, 0, Math.PI, 0, Math.PI / 2).scale(1, 0.6, 1).rotateY(r() * 6).translate(x, 0, z), ['#ecdcc4', '#e0b49c', '#cfc4b8'][i], '#b89a84', i));
  }
  const [sx, sz] = at();
  if (r() < 0.6) for (let i = 0; i < 5; i++) parts.push(paint(new THREE.ConeGeometry(0.018, 0.075, 4).translate(0, 0.035, 0).rotateX(Math.PI / 2).rotateY((i / 5) * TAU).translate(sx, 0.01, sz), '#d8693c', '#c0502c', i));
  for (let i = 0; i < 5; i++) {
    const [x, z] = at();
    const a = r() * 6;
    parts.push(paint(limb([[x, 0.008, z], [x + Math.cos(a) * 0.09, 0.018, z + Math.sin(a) * 0.09], [x + Math.cos(a + 0.7) * 0.19, 0.008, z + Math.sin(a + 0.7) * 0.19]], () => 0.009, 3, 4), '#5f6a34', '#3c4426', i));
  }
  return mergePlain(parts);
}

/** Bones picked clean and bleached. */
function bones(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  for (let i = 0; i < 3; i++) {
    const [x, z, a, l] = [(r() - 0.5) * 0.2, (r() - 0.5) * 0.2, r() * 3, 0.07 + r() * 0.05];
    parts.push(paint(new THREE.CylinderGeometry(0.01, 0.01, l * 2, 5).rotateZ(Math.PI / 2).rotateY(a).translate(x, 0.014, z), '#ece0c4', '#c8b48c', i));
    for (const s of [-1, 1]) parts.push(paint(new THREE.IcosahedronGeometry(0.018, 0).translate(x + s * Math.cos(a) * l, 0.016, z - s * Math.sin(a) * l), '#ece0c4', '#c8b48c', i));
  }
  if (r() < 0.45) parts.push(paint(lumpy(new THREE.SphereGeometry(0.05, 8, 6), 0.1, seed).scale(0.9, 0.85, 1.2).translate(0.05, 0.04, -0.05), '#ece0c4', '#c0aa80', seed));
  return mergePlain(parts);
}

/** Splinters of blue ice, `tall` at most. */
function shards(seed: number, n: number, tall: number): Geo {
  const r = rng(seed);
  return mergePlain(
    Array.from({ length: n }, (_, i) => {
      const h = tall * (0.45 + r() * 0.55);
      const [a, out] = [r() * TAU, r() * tall * 0.4];
      return paint(new THREE.ConeGeometry(h * 0.2, h, 5).translate(0, h * 0.45, 0).rotateZ((r() - 0.5) * 0.7).rotateY(a).translate(Math.cos(a) * out, 0, Math.sin(a) * out), '#dff2fa', '#5fa4c6', seed + i, 0.12);
    }),
  );
}

export const LAND_PLANTS = {
  // the coast
  marram: (s: number) => blades(s, 17, 0.52, 0.85, 0.022, '#b3b070', '#6c7a40'),
  thrift: (s: number) => {
    const r = rng(s);
    const heads = Array.from({ length: 6 }, (_, i) => paint(new THREE.IcosahedronGeometry(0.024, 0).translate((r() - 0.5) * 0.2, 0.1 + r() * 0.06, (r() - 0.5) * 0.2), '#e08cac', '#c0628c', i));
    return mergePlain([tuft(s, '#7f9a54', '#4c6438').scale(1, 0.6, 1), ...heads]);
  },
  kelp: (s: number) => blades(s, 12, 0.26, 1.9, 0.05, '#6c6a2e', '#363a1e'),
  wrack,
  // the waste
  palm,
  thorn,
  cactus,
  bones,
  drygrass: (s: number) => blades(s, 12, 0.24, 0.9, 0.014, '#dcb968', '#94743c'),
  // the marches
  snowpine,
  frostgrass: (s: number) => blades(s, 10, 0.2, 0.7, 0.013, '#e4e8e0', '#a8986c'),
  shards: (s: number) => shards(s, 5, 0.2),
  spikes: (s: number) => shards(s, 7, 1.05),
  // the great wood
  treefern,
  bigfern: (s: number) => mergePlain(fronds(s, 9, 0.02, 0.55, 0.17, 0.55, '#74884a', '#304a2a')),
  sprouts: (s: number) => mergePlain(fronds(s, 6, 0, 0.24, 0.1, 0.4, '#8c9c54', '#4c6636')),
  reed: (s: number) => {
    const r = rng(s);
    const heads = Array.from({ length: 5 }, (_, i) => {
      const [x, z, h] = [(r() - 0.5) * 0.3, (r() - 0.5) * 0.3, 0.7 + r() * 0.35];
      return mergePlain([paint(new THREE.CylinderGeometry(0.007, 0.01, h, 4).translate(x, h / 2, z), '#8a8c4c', '#4c5a34', i), paint(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 6).translate(x, h, z), '#7a5030', '#5a3820', i)]);
    });
    return mergePlain([blades(s, 15, 0.85, 0.45, 0.026, '#8c9c4c', '#3f5630'), ...heads]);
  },
  lily,
  glowcap,
} satisfies Record<string, (seed: number) => Geo>;
export type LandPlant = keyof typeof LAND_PLANTS;
