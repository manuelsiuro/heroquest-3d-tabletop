// Plants that only the maps of the other lands have (models/nature.ts has the vale's), each a small
// painted mesh with its foot at the origin; those of `plain` shape are drawn far off and in shadows.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import { mergePlain } from '../geometry';
import { limb, lumpy, PLAIN_TREES, TREES } from '../models/nature';
import { tint } from './scenery';
import { fromAbove } from './woods';

type Geo = THREE.BufferGeometry;
type P3 = [number, number, number];
const TAU = Math.PI * 2;
const ring = (n: number, r: number, f: (x: number, z: number, a: number, i: number) => Geo, turn = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + turn;
    return f(Math.cos(a) * r, Math.sin(a) * r, a, i);
  });
/** A leaf or a frond: a strip folded along its middle, arching from the origin along +X. */
function frond(len: number, wide: number, rise: number, droop: number, steps = 4): Geo {
  const p: number[] = [];
  const at = (t: number): P3 => [Math.sin(t * 1.3) * len * 0.8, rise * Math.sin(t * 2.2) - droop * t * t, 0];
  for (let i = 0; i < steps; i++) {
    const [a, b] = [i / steps, (i + 1) / steps];
    const [wa, wb] = [a, b].map((t) => wide * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.5);
    const [[ax, ay], [bx, by]] = [at(a), at(b)];
    for (const s of [-1, 1]) p.push(ax, ay, 0, bx, by, 0, ax, ay - wa * 0.45, s * wa, bx, by, 0, bx, by - wb * 0.45, s * wb, ax, ay - wa * 0.45, s * wa);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** A tuft of long bleached grass, bent by the wind. */
export function marram(seed: number, color = '#d3c78e', foot = '#7f8353'): Geo {
  const r = rng(seed);
  return mergePlain(Array.from({ length: 11 }, () => {
    const h = 0.16 + r() * 0.16;
    return tint(new THREE.ConeGeometry(0.014, h, 3, 1).translate(0, h / 2, 0).rotateZ(-0.35 - r() * 0.5).rotateY((r() - 0.5) * 1.6).translate((r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2), color, foot);
  }));
}

/** Cushions of small flowers. */
export function cushion(seed: number, bloom: string, leaf: string): Geo {
  const r = rng(seed);
  return mergePlain(Array.from({ length: 9 }, (_, i) => {
    const s = 0.02 + r() * 0.025;
    return tint(lumpy(new THREE.IcosahedronGeometry(s, 0), 0.4, seed + i).scale(1, 0.7, 1).translate((r() - 0.5) * 0.24, s * 0.5, (r() - 0.5) * 0.24), bloom, leaf);
  }));
}

/** A date palm some 2.4 tall. */
export function palm(seed: number, plain = false): Geo {
  const r = rng(seed);
  const lean = 0.35 + r() * 0.3;
  const top: P3 = [lean, 1.9, 0];
  const parts = [tint(limb([[0, 0, 0], [lean * 0.25, 0.9, 0], top], (t) => 0.085 - t * 0.03, plain ? 3 : 5, plain ? 2 : 5), '#9a7a50', '#6e5434')];
  const n = plain ? 7 : 13;
  for (let i = 0; i < n; i++) {
    const up = i % 2;
    parts.push(tint(frond(0.95 + r() * 0.2, 0.26, up ? 0.42 : 0.16, up ? 0.42 : 0.62, plain ? 2 : 4).rotateY((i / n) * TAU + r() * 0.2).translate(...top), up ? '#8fa548' : '#6d8a3c', '#3f5c2a', { seed: seed + i }));
  }
  if (!plain) for (let i = 0; i < 3; i++) parts.push(tint(new THREE.IcosahedronGeometry(0.09, 0).scale(1, 1.4, 1).translate(top[0] + Math.cos(i * 2.1) * 0.12, 1.76, Math.sin(i * 2.1) * 0.12), '#b0602c'));
  return mergePlain(parts);
}

/** A grey thorny bush of the sands. */
export function thornbush(seed: number): Geo {
  const r = rng(seed);
  return mergePlain(Array.from({ length: 8 }, (_, i) => {
    const h = 0.14 + r() * 0.12;
    return tint(new THREE.ConeGeometry(0.02, h, 3, 1).translate(0, h / 2, 0).rotateZ(0.3 + r() * 0.8).rotateY(i * 0.8 + r()), '#c9b27c', '#a08050');
  }));
}

/** A spruce black against the snow it carries. */
export function snowPine(seed: number, plain = false): Geo {
  const r = rng(seed);
  const tiers = plain ? 3 : 5;
  const parts = [tint(new THREE.CylinderGeometry(0.035, 0.07, 0.5, plain ? 3 : 5, 1, true).translate(0, 0.22, 0), '#3a2f28')];
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const [rad, h] = [0.46 - t * 0.33, (plain ? 0.8 : 0.6) - t * 0.12];
    const y = 0.46 + t * 1.3;
    const turn = r() * 3;
    parts.push(tint(new THREE.ConeGeometry(rad, h, plain ? 5 : 8, 1, true).rotateY(turn).translate(0, y, 0), '#33493f', '#182621', { seed: seed + i, uneven: 0.14 }));
    // the snow on it, thicker on one side
    parts.push(tint(new THREE.ConeGeometry(rad * 0.86, h * 0.66, plain ? 5 : 8, 1, true).rotateY(turn + 0.2).translate(-0.025, y + h * 0.215, -0.02), '#eef3f8', '#b9c8d8', { seed: seed + i + 9, uneven: 0.05 }));
  }
  return mergePlain(parts);
}

/** What the axe left, with snow on it if there is any. */
export function stump(cap: string): Geo {
  return mergePlain([
    tint(new THREE.CylinderGeometry(0.1, 0.14, 0.2, 7, 1, true).translate(0, 0.1, 0), '#5c4a3a', '#3a2e24'),
    tint(new THREE.CircleGeometry(0.1, 7).rotateX(-Math.PI / 2).translate(0, 0.2, 0), cap),
  ]);
}

/** A tree fern: a rough stem and a wheel of fronds, some 1.5 tall. */
export function treeFern(seed: number, plain = false): Geo {
  const r = rng(seed);
  const parts = [tint(limb([[0, 0, 0], [0.05, 0.6, 0.02], [0.02, 1.15, 0]], (t) => 0.07 - t * 0.02, plain ? 3 : 5, plain ? 1 : 3), '#5a4630', '#33291c')];
  const n = plain ? 6 : 10;
  for (let i = 0; i < n; i++) parts.push(tint(frond(0.9 + r() * 0.2, 0.3, 0.26 + (i % 2) * 0.16, 0.42, plain ? 2 : 4).rotateY((i / n) * TAU).translate(0.02, 1.14, 0), i % 2 ? '#7fae46' : '#5c8f3e', '#2c5a30', { seed: seed + i }));
  return mergePlain(parts);
}

/** Broad ferns and leaves on the ground. */
export function undergrowth(seed: number): Geo {
  const r = rng(seed);
  return mergePlain(Array.from({ length: 6 }, (_, i) => tint(frond(0.3 + r() * 0.16, 0.13, 0.16, 0.1, 2).rotateY((i / 6) * TAU + r()), i % 3 ? '#5f9440' : '#86b352', '#285030', { seed: seed + i })));
}

/** Pads on still water, one in flower. */
export function pads(seed: number): Geo {
  const r = rng(seed);
  const parts = Array.from({ length: 6 }, (_, i) => tint(new THREE.CircleGeometry(0.055 + r() * 0.05, 6, 0.3, 5.7).rotateX(-Math.PI / 2).rotateY(r() * 6).translate((r() - 0.5) * 0.7, 0.012 + i * 0.002, (r() - 0.5) * 0.7), i % 2 ? '#7fa84a' : '#5c8c44'));
  parts.push(tint(new THREE.ConeGeometry(0.055, 0.07, 5, 1, true).rotateX(Math.PI).translate(0.08, 0.05, 0.05), '#f3d9e6', '#d879a8', { shine: 0.12 }));
  return mergePlain(parts);
}

/** Caps that drink the day and shine by night, in a clump; the tallest one unit. (Their colours are dark: what is bright of them is their `shine`.) */
export function caps(seed: number, color: string, under: string, shine: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  for (let i = 0; i < 3; i++) {
    const h = i ? 0.3 + r() * 0.35 : 0.85;
    const [x, z] = i ? [Math.cos(i * 2.9 + r()) * 0.34, Math.sin(i * 2.9 + r()) * 0.34] : [0, 0];
    parts.push(tint(new THREE.CylinderGeometry(h * 0.07, h * 0.12, h, 3, 1, true).translate(x, h / 2, z), '#a8a48c', '#5c5a46', { shine: shine * 0.12 }));
    parts.push(tint(new THREE.SphereGeometry(h * 0.36, 6, 2, 0, TAU, 0, Math.PI / 2).scale(1, 0.85, 1).translate(x, h * 0.9, z), color, under, { shine, seed: seed + i, uneven: 0.2 }));
  }
  const all = mergePlain(parts);
  return all.setAttribute('folds', new THREE.BufferAttribute(new Float32Array(all.attributes.position.count).fill(1), 1));
}

/** Weed as tall as a man, standing in the water. */
export function kelp(seed: number): Geo {
  const r = rng(seed);
  return mergePlain(Array.from({ length: 6 }, (_, i) => tint(frond(0.13 + r() * 0.13, 0.05, 0.09 + r() * 0.06, 0.02, 3).rotateY(i * 1.05 + r()).translate((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12), i % 2 ? '#7c7a2e' : '#59622a', '#2c3a1e')));
}

/** A tree of the deep wood, as tall as a tower (some 9): buttress roots, a trunk that forks, crowns in tiers with sky between them. */
export function giantTree(seed: number, plain = false): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  const sides = plain ? 5 : 8;
  const bark = '#7a6a4e';
  const foot = '#3f4a2c';
  parts.push(tint(limb([[0, -0.3, 0], [0.12, 2.6, 0.08], [-0.1, 6.4, -0.05]], (t) => 0.95 * (1 - t) ** 1.4 + 0.42, sides, plain ? 3 : 7), bark, foot));
  if (!plain) for (const g of ring(7, 1, (x, z, a) => {
    const [far, up] = [2.1 + r() * 1.2, 1.3 + r() * 0.9];
    const bend = (r() - 0.5) * 0.9;
    return tint(limb([[x * 0.45, up, z * 0.45], [x * 1.15, up * 0.5, z * 1.15], [Math.cos(a + bend * 0.4) * far * 0.72, 0.16, Math.sin(a + bend * 0.4) * far * 0.72], [Math.cos(a + bend) * far, -0.2, Math.sin(a + bend) * far]], (t) => 0.34 - t * 0.22, 5, 5), bark, foot);
  }, r())) parts.push(g);
  const crown: Array<[number, number, number, number]> = [[-0.1, 8, -0.05, 2]];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + r() * 0.5;
    const out = 1.9 + r() * 0.6;
    const y = 5.9 + r() * 1.2;
    crown.push([Math.cos(a) * out, y, Math.sin(a) * out, 1.15 + r() * 0.4]);
    if (!plain) parts.push(tint(limb([[0, 4.7 + r(), 0], [Math.cos(a) * out * 0.5, y - 0.9, Math.sin(a) * out * 0.5], [Math.cos(a) * out, y - 0.3, Math.sin(a) * out]], (t) => 0.3 - t * 0.18, 5, 3), bark, foot));
  }
  crown.forEach(([x, y, z, s], i) => {
    parts.push(tint(lumpy(new THREE.IcosahedronGeometry(s, plain ? 0 : 1), 0.38, seed + i).scale(1, 0.55, 1).translate(x, y, z), i ? '#6f9a42' : '#8db04e', '#24482a', { seed: seed + i, uneven: 0.14 }));
  });
  // creepers hang from the boughs
  if (!plain) for (let i = 0; i < 9; i++) {
    const c = crown[1 + (i % 5)];
    const [x, z, len] = [c[0] + (r() - 0.5) * 1.6, c[2] + (r() - 0.5) * 1.6, 1.2 + r() * 2.2];
    parts.push(tint(new THREE.CylinderGeometry(0.02, 0.035, len, 3, 1, true).translate(x, c[1] - 0.3 - len / 2, z), '#5e8a3c', '#3d6a34'));
  }
  return mergePlain(parts);
}

/** A tree from the vale's kinds in another season's colours. */
export function recoloured(kind: 'spruce' | 'oak' | 'birch' | 'bare', by: readonly [number, number, number], plain = false): Geo {
  const g = (plain ? PLAIN_TREES : TREES)[kind](7);
  const c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * by[0], c.getY(i) * by[1], c.getZ(i) * by[2]);
  return g;
}

/** Both shapes of a plant, without the faces that look at the ground. */
export const bothShapes = (near: Geo, far: Geo, limit?: number) => ({ near: fromAbove(near, limit), far: fromAbove(far, limit) });
