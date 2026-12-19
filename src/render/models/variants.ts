// The looks of the Deep Vaults' variants: each borrows its kind's figure (MONSTERS[type].base)
// and changes its colour and size, and adds gear made from the shared kit parts on its bones
// (a goblin hexer's staff, a crusher's helm, a bone knight's crest...). The kinds the written
// quests use have no entry, so they look exactly as before.

import * as THREE from 'three';
import type { MonsterType } from '../../engine/types';
import type { FigureLook, GearPiece, Quality } from '../types';
import { T, cached, cyl, instance, sphere, torus, tube, type Kit } from './kit';

/** Gear built once per quality from kit parts, then shared by every figure that wears it. */
const part = (key: string, q: Quality, build: (k: Kit) => void): THREE.Object3D => instance(cached(`gear:${key}`, q, build).parts);

/** A cone of a spike along +y, base at the origin. */
const spike = (r: number, h: number, seg = 6) => T(new THREE.ConeGeometry(r, h, seg), 0, h / 2, 0);

/** A crooked staff, upright, gripped at the origin, a violet light caught in its head. */
function hexStaff(q: Quality) {
  return part('hexStaff', q, (k) => {
    k.add(
      'wood',
      tube(
        [
          [0, -0.16, 0],
          [0.006, 0.05, 0.004],
          [-0.004, 0.2, -0.004],
          [0.01, 0.28, 0],
        ],
        0.009,
        k.seg(6, 10, 14),
        k.seg(5, 6, 8),
      ),
    );
    // the head: three bone prongs round the light
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.add(
        'bone',
        tube(
          [
            [0.01, 0.27, 0],
            [0.01 + Math.cos(a) * 0.03, 0.31, Math.sin(a) * 0.03],
            [0.01 + Math.cos(a) * 0.014, 0.35, Math.sin(a) * 0.014],
          ],
          0.004,
          8,
          4,
        ),
      );
    }
    k.add('glow|#b07aff|3', T(sphere(0.022, k.seg(8, 10, 12), k.seg(6, 8, 10)), 0.01, 0.315, 0));
    k.add('cloth|#4a2a5a', T(cyl(0.012, 0.014, 0.05, 8), 0.004, 0.0, 0));
  });
}

/** A round iron cap with two short horns, centred on the skull. */
function hornedHelm(q: Quality, r: number) {
  return part(`hornedHelm${r}`, q, (k) => {
    const ws = k.seg(10, 14, 18);
    k.add('blackiron', new THREE.SphereGeometry(r, ws, ws / 2, 0, Math.PI * 2, 0, Math.PI * 0.55));
    k.add('iron', T(torus(r * 0.98, r * 0.08, 5, ws), 0, r * Math.cos(Math.PI * 0.55) + 0.004, 0, Math.PI / 2));
    for (const s of [-1, 1]) {
      k.add(
        'bone',
        tube(
          [
            [s * r * 0.8, r * 0.45, 0],
            [s * r * 1.35, r * 0.75, -r * 0.1],
            [s * r * 1.5, r * 1.3, -r * 0.3],
          ],
          r * 0.12,
          10,
          6,
        ),
      );
    }
  });
}

/** A crested iron helm with a nose guard. */
function crestHelm(q: Quality, r: number) {
  return part(`crestHelm${r}`, q, (k) => {
    const ws = k.seg(10, 14, 18);
    k.add('steel', new THREE.SphereGeometry(r, ws, ws / 2, 0, Math.PI * 2, 0, Math.PI * 0.58));
    k.add('steel', T(new THREE.BoxGeometry(r * 0.18, r * 0.75, r * 0.12), 0, r * 0.05, r * 0.98));
    // the crest: a fan of red horsehair from brow to nape
    k.add('cloth|#7a1414', T(new THREE.CylinderGeometry(r * 1.0, r * 1.0, r * 0.12, ws, 1, false, -Math.PI / 2, Math.PI), 0, r * 0.95, -r * 0.05, 0, 0, Math.PI / 2, 1, 1, 0.85));
  });
}

/** A spiked iron dome on a shoulder. */
function pauldron(q: Quality, r: number) {
  return part(`pauldron${r}`, q, (k) => {
    const ws = k.seg(8, 12, 14);
    k.add('blackiron', T(new THREE.SphereGeometry(r, ws, ws / 2, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0, 0, 0, 0, 0, 1.05, 0.62, 1.1));
    for (let i = 0; i < 3; i++) k.add('iron', T(spike(r * 0.18, r * 0.75), 0, r * 0.55, (i - 1) * r * 0.55, 0, 0, 0.35));
  });
}

/** A quiver of arrows and a bow slung across the back (both upright at the origin). */
function quiver(q: Quality) {
  return part('quiver', q, (k) => {
    k.add('leather|#4a3020', T(cyl(0.03, 0.026, 0.22, k.seg(8, 10, 12)), 0, 0, 0));
    for (let i = 0; i < 5; i++) {
      const x = ((i % 3) - 1) * 0.014;
      const z = (Math.floor(i / 3) - 0.5) * 0.014;
      k.add('woodLight', T(cyl(0.003, 0.003, 0.08, 4), x, 0.14, z));
      k.add('cloth|#c8c0a8', T(new THREE.BoxGeometry(0.002, 0.03, 0.014), x, 0.17, z));
    }
    // the bow, strung, across the back
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8 - 0.5;
      pts.push([0.0, t * 0.42, -0.012 - Math.cos(t * Math.PI) * 0.05]);
    }
    k.add('wood', tube(pts, 0.007, k.seg(8, 12, 16), 5));
    k.add('rope', tube([pts[0], pts[8]], 0.0018, 2, 3));
  });
}

/** A spiked collar, its ring in the xy plane (axis along z). */
function collar(q: Quality, r: number) {
  return part(`collar${r}`, q, (k) => {
    const n = k.seg(6, 8, 10);
    k.add('blackiron', torus(r, r * 0.2, 6, k.seg(12, 16, 20)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      k.add('iron', T(spike(r * 0.12, r * 0.55), Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1, 0, 0, 0, a - Math.PI / 2));
    }
  });
}

const gear = (bone: string, object: THREE.Object3D, at: GearPiece['at'], rot?: GearPiece['rot']): GearPiece => ({ bone, object, at, rot });

/** The variants' looks, by kind (positions in the borrowed figure's space, from its bones' joints). */
export const VARIANT_LOOKS: Partial<Record<MonsterType, FigureLook>> = {
  goblin_hexer: {
    tint: '#c9b4e6',
    scale: 0.97,
    rim: '#8a4dff',
    gear: (q) => [gear('itemL', hexStaff(q), [0, 0, 0.005])],
  },
  orc_crusher: {
    tint: '#d8a890',
    scale: 1.14,
    rim: '#ff4a1a',
    gear: (q) => [gear('head', hornedHelm(q, 0.092), [0, 0.078, -0.01]), gear('armR', pauldron(q, 0.1), [-0.02, 0.04, 0], [0, 0, 0.5])],
  },
  bone_archer: {
    tint: '#d6e8dc',
    scale: 1,
    rim: '#6ad6a0',
    gear: (q) => [gear('torso', quiver(q), [0.04, 0.13, -0.075], [-0.15, 0, -0.45])],
  },
  bone_knight: {
    tint: '#a9adb8',
    scale: 1.1,
    rim: '#6a8cff',
    gear: (q) => [
      gear('head', crestHelm(q, 0.066), [0, 0.072, -0.004]),
      gear('armR', pauldron(q, 0.06), [-0.01, 0.025, 0], [0, 0, 0.5]),
      gear('armL', pauldron(q, 0.06), [0.01, 0.025, 0], [0, 0, -0.5]),
    ],
  },
  hound_alpha: {
    tint: '#f0d2c0',
    scale: 1.22,
    rim: '#ff5a1a',
    gear: (q) => [gear('head', collar(q, 0.058), [0, -0.012, -0.03], [-0.42, 0, 0])],
  },
};
