// The captive of a Deep Vaults rescue side quest: the companion's figure dressed as a prisoner
// (paler and a little stooped, a ragged sackcloth hood and mantle, iron cuffs on both wrists with
// the broken ends of their chains), its lantern and walking stick folded away. The written
// quest's cartographer wears the figure as it is (no look), so it looks exactly as before.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import type { FigureLook, GearPiece, Quality } from '../types';
import { cached, flip, instance, T, torus, type Kit } from './kit';

/** Gear built once per quality from kit parts, then shared by every captive. */
const part = (key: string, q: Quality, build: (k: Kit) => void): THREE.Object3D => instance(cached(`gear:${key}`, q, build).parts);

const SACK = 'cloth|#5f5b52';
const SACK_IN = 'cloth|#3a3630';

/** Lowers the vertices of `g` below `edge` (y) by a seeded ragged amount: a torn hem. */
function tear(g: THREE.BufferGeometry, edge: number, depth: number, seed: number) {
  const r = rng(seed);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  // the same tear for vertices that share a place (the seam of a lathe or a sphere)
  const cuts = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > edge) continue;
    const key = `${pos.getX(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    let d = cuts.get(key);
    if (d === undefined) cuts.set(key, (d = r() * depth));
    pos.setY(i, y - d);
  }
  g.computeVertexNormals();
  return g;
}

/** A sackcloth hood over the skull, open at the face below the brow, its hem torn (centred on the skull). */
function hood(q: Quality, r: number) {
  return part(`captiveHood${r}`, q, (k) => {
    const ws = k.seg(12, 16, 22);
    const hs = k.seg(7, 9, 12);
    // the crown all round, then the sides and back, open over the face (+z: the sphere's phi = π/2)
    const brow = Math.PI * 0.3;
    const open = 0.95;
    const wide = (g: THREE.BufferGeometry) => T(g, 0, 0, 0, 0, 0, 0, 1.12, 1, 1.05);
    const crown = (rr: number) => wide(new THREE.SphereGeometry(rr, ws, 4, 0, Math.PI * 2, 0, brow));
    const sides = (rr: number) => wide(new THREE.SphereGeometry(rr, ws, hs, Math.PI / 2 + open, Math.PI * 2 - open * 2, brow, Math.PI * 0.74 - brow));
    k.add(SACK, crown(r));
    k.add(SACK_IN, flip(crown(r * 0.95)));
    k.add(SACK, tear(sides(r), -r * 0.35, r * 0.22, 11));
    k.add(SACK_IN, flip(tear(sides(r * 0.95), -r * 0.35, r * 0.22, 11)));
    // a rolled hem over the brow
    const y = r * Math.cos(brow);
    const rr = r * Math.sin(brow);
    k.add(SACK, T(torus(rr * 1.09, r * 0.07, 5, ws, open * 2), 0, y, 0, Math.PI / 2, 0, Math.PI / 2 - open));
  });
}

/** A ragged capelet over the shoulders, a cone round the neck with a torn hem (top at the origin). */
function mantle(q: Quality) {
  return part('captiveMantle', q, (k) => {
    const seg = k.seg(12, 16, 22);
    const cone = (s: number) => T(new THREE.CylinderGeometry(0.055 * s, 0.15 * s, 0.075, seg, 3, true), 0, -0.0375, 0, 0, 0, 0, 1, 1, 0.8);
    k.add(SACK, tear(cone(1), -0.06, 0.04, 23));
    k.add(SACK_IN, flip(tear(cone(0.97), -0.06, 0.04, 23)));
  });
}

/** An iron cuff round a wrist (its axis along +z). */
function cuff(q: Quality) {
  return part('captiveCuff', q, (k) => {
    const ts = k.seg(10, 14, 18);
    k.add('blackiron', T(torus(0.024, 0.0075, 5, ts), 0, 0, 0, 0, 0, 0, 1, 1, 2.2));
    k.add('iron', T(torus(0.0245, 0.003, 4, ts), 0, 0, 0.012));
    k.add('iron', T(torus(0.0245, 0.003, 4, ts), 0, 0, -0.012));
  });
}

/** The broken end of a chain, hanging from its top (the origin) down -y: whole links, then a split one. */
function brokenChain(q: Quality, links: number) {
  return part(`captiveChain${links}`, q, (k) => {
    const rs = k.seg(4, 5, 6);
    const ts = k.seg(8, 10, 12);
    const pitch = 0.017;
    for (let i = 0; i < links; i++) {
      const twist = (i % 2) * (Math.PI / 2);
      const last = i === links - 1;
      // the last link is split open where it broke
      const g = torus(0.0095, 0.0028, rs, ts, last ? Math.PI * 1.45 : Math.PI * 2);
      k.add('blackiron', T(g, 0, -0.006 - i * pitch, 0, 0, twist, Math.PI / 2 + (last ? 0.5 : 0), 1, 1.45, 1));
    }
  });
}

const gear = (bone: string, object: THREE.Object3D, at: GearPiece['at'], rot?: GearPiece['rot']): GearPiece => ({ bone, object, at, rot });

/** Euler angles turning +z onto `dir` (a cuff round a forearm). */
function along(dir: [number, number, number]): [number, number, number] {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...dir).normalize()));
  return [e.x, e.y, e.z];
}

// The companion figure's forearms in its rest pose, elbow to wrist (blender/figures/companion.py):
// the cuffs sit near the wrists, the chains hang from under them.
const FORE_L: [number, number, number] = [0.015, -0.059, 0.104];
const FORE_R: [number, number, number] = [-0.006, -0.079, 0.09];
const near = (v: [number, number, number], t: number): [number, number, number] => [v[0] * t, v[1] * t, v[2] * t];
const below = (v: [number, number, number], dy: number): [number, number, number] => [v[0], v[1] - dy, v[2]];

/** The captive's look on the companion figure. */
export const CAPTIVE_LOOK: FigureLook = {
  tint: '#aeb2b8',
  scale: 0.95,
  rim: '#9aaac4',
  hide: ['itemL', 'itemR'],
  gear: (q) => [
    gear('head', hood(q, 0.082), [0, 0.064, -0.008]),
    gear('torso', mantle(q), [0, 0.165, 0.02]),
    gear('foreL', cuff(q), near(FORE_L, 0.86), along(FORE_L)),
    gear('foreR', cuff(q), near(FORE_R, 0.9), along(FORE_R)),
    gear('foreL', brokenChain(q, 3), below(near(FORE_L, 0.86), 0.026)),
    gear('foreR', brokenChain(q, 2), below(near(FORE_R, 0.9), 0.026)),
  ],
};
