// The Rootdeep's set pieces: the biggest tree there is, with a wedge cut in it; the last gardener's ring of
// trees, and the throne that she has grown into; logs over the saw pits; bridges that were grown.

import * as THREE from 'three';
import type { Mason } from '../../models/buildings';
import { mushroom, roots, trunk } from '../../models/landHouses';
import { limb, lumpy } from '../../models/nature';
import type { SetPiece, Stage } from '../setPieces';

type P = readonly [number, number, number];
const TAU = Math.PI * 2;
const [BARK, FOOT, HEART] = ['#7c6248', '#3a2e22', '#d8a468'];
const moss = (m: Mason, x: number, y: number, z: number, r: number) => m.paint('paint', lumpy(new THREE.SphereGeometry(r, 9, 5, 0, TAU, 0, Math.PI / 2), 0.25, 1 + Math.floor(m.r() * 99)).scale(1.3, 0.35, 1).translate(x, y, z), '#5c7436', '#38502a', 0.14);

/** A great trunk with a wedge out of its side towards +x, between the heights `lo` and `hi`, `deep` of its width. */
function notched(m: Mason, r: number, h: number, lo: number, hi: number, deep: number) {
  const [sides, rows] = [40, 26];
  const g = new THREE.CylinderGeometry(r * 0.8, r, h, sides, rows, true).translate(0, h / 2, 0);
  const pos = g.attributes.position;
  const mid = (lo + hi) / 2;
  const mouth = r * (1 - 2 * deep);
  for (let i = 0; i < pos.count; i++) {
    let [x, z] = [pos.getX(i), pos.getZ(i)];
    const y = pos.getY(i);
    const a = Math.atan2(z, x);
    const foot = 1 + 0.42 * Math.max(0, 1 - y / 1.5) ** 2;
    const k = foot * (1 + Math.sin(a * 9 + 1) * 0.05 + Math.sin(a * 17 + y * 0.6) * 0.03);
    [x, z] = [x * k, z * k];
    // the wedge runs from its full width at the bark to an edge deep in the wood
    const open = Math.max(0, 1 - Math.abs(y - mid) / ((hi - lo) / 2));
    const most = r * 1.1 + (mouth - r * 1.1) * open;
    if (open > 0) x = Math.min(x, most);
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  m.paint('bark', g, BARK, FOOT, 0.1, 0.8);
  // the cut's two faces, pale, with rings and the marks of axes
  for (const s of [1, -1]) {
    const face = new THREE.Shape();
    const wide = r * 0.98;
    const from = -Math.acos(mouth / wide);
    face.moveTo(wide * Math.cos(from), wide * Math.sin(from));
    for (let i = 1; i <= 16; i++) face.lineTo(wide * Math.cos(from * (1 - i / 8)), wide * Math.sin(from * (1 - i / 8)));
    const tilt = Math.atan2((hi - lo) / 2, wide - mouth);
    m.paint('paint', new THREE.ShapeGeometry(face, 1).rotateX((-s * Math.PI) / 2).translate(-mouth, 0, 0).rotateZ(-s * tilt).translate(mouth, mid, 0), HEART, s > 0 ? '#b87c44' : '#9c6838', 0.1);
    for (let i = 1; i < 6; i++) {
      const ring = new THREE.TorusGeometry(mouth + (i / 6) * (wide - mouth), 0.018, 4, 22, -from * 1.5).rotateZ(from * 0.75).rotateX((-s * Math.PI) / 2).translate(-mouth, 0.02 * s, 0).rotateZ(-s * tilt).translate(mouth, mid, 0);
      m.paint('paint', ring, '#8c5a30');
    }
  }
}

/** The last heartwood: as wide as a barn, cut nearly through, held up by ropes. */
function heartwood({ put, r }: Stage) {
  const [x, y, R] = [11.9, 10, 3.5];
  put(
    x,
    y,
    (m) => {
      notched(m, R, 11, 0.9, 3.1, 0.42);
      roots(m, 13, R * 1.12, 1.4, BARK, FOOT, 1.15);
      for (let i = 0; i < 9; i++) {
        const a = 1 + m.r() * 4.4;
        moss(m, Math.cos(a) * R * 1.06, 0.6 + m.r() * 1.8, Math.sin(a) * R * 1.06, 0.4 + m.r() * 0.3);
      }
      for (const [a, up, s] of [[2.2, 2.2, 0.5], [2.6, 2.7, 0.35], [4, 1.7, 0.45], [3.4, 3.2, 0.4]]) mushroom(m, Math.cos(a) * (R + 0.15), Math.sin(a) * (R + 0.15), up, s, '#3f7f96', '#27566c');
      // boughs far up, and what is left of its crown
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.3;
        const out = 3.4 + m.r() * 2;
        const h = 7.4 + (i % 3) * 1.1;
        m.paint('bark', limb([[Math.cos(a) * R * 0.7, h, Math.sin(a) * R * 0.7], [Math.cos(a) * (R + out * 0.5), h + 0.7, Math.sin(a) * (R + out * 0.5)], [Math.cos(a) * (R + out), h + 1.8, Math.sin(a) * (R + out)]], (t) => 0.55 - t * 0.42, 8, 8), BARK, FOOT);
      }
      // where they stand to cut: a stage on trestles, two ladders, saws left in the wood
      for (const s of [-1, 1]) {
        m.slab('paint', 0.9, 0.06, 1.5, R + 0.35, 0.86, s * 1.25, '#a88a60');
        for (const k of [-0.6, 0.6]) m.slab('paint', 0.08, 0.86, 0.08, R + 0.66, 0.43, s * 1.25 + k, '#7c6040');
        m.slab('paint', 1.9, 0.02, 0.14, R - 0.2, 1.24, s * 0.8, '#b8bcc0', [0, s * 0.3, 0]);
      }
      m.lights.push({ x: R + 0.6, y: 1.6, z: 0, color: 0xffc070, intensity: 4, fire: true });
    },
    { reach: 9 },
  );
  // ropes, from as high as a man would climb to stakes in the clearing's edge
  for (const [tx, ty] of [[26.2, 4.2], [27.2, 15.6], [21.5, 1.2], [21.4, 18.7]]) {
    const [cx, cy] = [(x + tx) / 2, (y + ty) / 2];
    put(
      cx,
      cy,
      (m) => {
        const [dx, dz] = [tx - x, ty - y];
        const far = Math.hypot(dx, dz);
        const from: P = [(-dx / 2) + (dx / far) * R * 0.85, 6.4, (-dz / 2) + (dz / far) * R * 0.85];
        m.paint('paint', limb([from, [dx * 0.12, 2.6, dz * 0.12], [dx / 2, 0.5, dz / 2]], () => 0.035, 5, 14), '#c8b080', '#8c7448');
      },
      { reach: 6 },
    );
    put(tx, ty, (m) => {
      m.paint('paint', new THREE.CylinderGeometry(0.11, 0.14, 0.9, 7).translate(0, 0.35, 0), '#8a6a48', FOOT);
      for (const h of [0.42, 0.5, 0.58]) m.paint('paint', new THREE.TorusGeometry(0.13, 0.032, 5, 12).rotateX(Math.PI / 2).translate(0, h, 0), '#c8b080');
    });
  }
  // chips as long as an arm
  for (let i = 0; i < 26; i++) put(16.4 + r() * 3.4, 7.2 + r() * 5.6, (m) => m.slab('paint', 0.16 + m.r() * 0.2, 0.03, 0.07 + m.r() * 0.06, 0, 0.02, 0, HEART, [0, m.r() * 6, 0], '#b87c44'));
}

/** Nine trees that lean in over their gardener, three stumps where the saws have been, and her seat of roots. */
function lastGarden({ put }: Stage) {
  const [cx, cy] = [13.5, 9.5];
  const standing = [[10, 3], [16, 3], [7, 5], [19, 5], [4, 8], [22, 8], [4, 13], [22, 13], [6, 17]] as const;
  const felled = [[20, 17], [10, 19], [16, 19]] as const;
  for (const [x, y] of standing)
    put(
      x + 0.5,
      y + 0.5,
      (m) => {
        const [dx, dz] = [cx - x - 0.5, cy - y - 0.5];
        const far = Math.hypot(dx, dz);
        const at = (t: number, h: number): P => [(dx / far) * t, h, (dz / far) * t];
        m.paint('bark', limb([at(0, -0.1), at(-0.25, 1.6), at(0.1, 3.4), at(1, 5)], (t) => 0.42 - t * 0.2, 11, 12), '#a89478', '#4c3e2e', 0.12, 0.8);
        roots(m, 7, 0.4, 0.42, '#a89478', '#4c3e2e', 0.6);
        // their crowns meet over her: leaves gone gold
        for (let i = 0; i < 3; i++) {
          const a = i * 2.1 + x;
          const tip = at(1.4 + i * 0.5, 5.4 + i * 0.35);
          m.paint('bark', limb([at(0.9, 4.8), [tip[0] + Math.cos(a) * 0.5, tip[1], tip[2] + Math.sin(a) * 0.5]], (t) => 0.16 - t * 0.1, 6, 3), '#a89478', '#6c5a44');
          m.paint('paint', lumpy(new THREE.IcosahedronGeometry(0.85, 1), 0.3, i + x).scale(1.3, 0.5, 1.3).translate(tip[0] + Math.cos(a) * 0.6, tip[1] + 0.2, tip[2] + Math.sin(a) * 0.6), i % 2 ? '#c8a03c' : '#98983c', '#5c6428', 0.16);
        }
        // a name cut in each, and a lamp hung by it
        m.box('window', 0.1, 0.13, 0.1, (dx / far) * 0.52, 1.25, (dz / far) * 0.52);
        m.lights.push({ x: (dx / far) * 0.7, y: 1.2, z: (dz / far) * 0.7, color: 0xffcc78, intensity: 1.7, fire: true });
      },
      { reach: 6 },
    );
  for (const [x, y] of felled)
    put(x + 0.5, y + 0.5, (m) => {
      trunk(m, 0.42, 0.5, '#a89478', '#4c3e2e');
      roots(m, 7, 0.4, 0.42, '#a89478', '#4c3e2e', 0.3);
      m.paint('paint', new THREE.CylinderGeometry(0.33, 0.33, 0.04, 16).translate(0, 0.5, 0), HEART);
      for (const k of [0.11, 0.2, 0.28]) m.paint('paint', new THREE.TorusGeometry(k, 0.012, 4, 18).rotateX(Math.PI / 2).translate(0, 0.525, 0), '#8c5a30');
    });
  // her seat grew up behind her out of the ground, and the ground is hers as far as the water
  put(
    cx,
    cy - 0.62,
    (m) => {
      for (let i = 0; i < 13; i++) {
        const t = i / 12 - 0.5;
        const h = 2.7 - Math.abs(t) * 2.6 + (i % 2) * 0.3;
        m.paint('bark', limb([[t * 1.3, -0.05, 0.1], [t * 1.7, h * 0.5, -0.08], [t * 2.5, h * 0.85, -0.02], [t * 3, h, 0.12]], (k) => 0.1 * (1 - k * 0.8), 6, 9), '#9c8464', '#4c3e2e', 0.12, 0.8);
      }
      for (const s of [-1, 1]) m.paint('bark', limb([[s * 0.6, -0.05, 0], [s * 0.68, 0.5, 0.1], [s * 0.62, 0.62, 0.55], [s * 0.72, 0.1, 0.8]], () => 0.085, 6, 10), '#9c8464', '#4c3e2e');
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI;
        m.paint('paint', new THREE.IcosahedronGeometry(0.075, 0).translate(Math.cos(a) * (1 + m.r() * 0.2), 0.9 + Math.sin(a) * 1.5, 0.06), i % 3 ? '#e8d8e8' : '#e8b84c');
      }
      m.lights.push({ x: 0, y: 1.6, z: 0.8, color: 0xc8ff9c, intensity: 2.6, fire: true });
    },
    { reach: 1 },
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.1;
    const [ux, uz] = [Math.cos(a), Math.sin(a)];
    for (const [near, far] of [[0.5, 2.3], [2.2, 4.4]]) {
      const mid = (near + far) / 2;
      const w = Math.sin(i * 3.7 + near) * 0.35;
      put(cx + ux * mid, cy + uz * mid, (m) => m.paint('bark', limb([[ux * (near - mid), 0, uz * (near - mid)], [-uz * w, 0.03, ux * w], [ux * (far - mid), -0.02, uz * (far - mid)]], (t) => (near < 1 ? 0.085 : 0.055) * (1 - t * 0.6), 5, 8), '#8c7456', '#4c3e2e', 0.1, 0.8));
    }
  }
}

/** A log as thick as a man is tall, on trestles, half sawn, its long saw standing in it. */
const sawLog = (len: number) => (m: Mason) => {
  const y = 0.85;
  m.paint('bark', new THREE.CylinderGeometry(0.42, 0.46, len, 14, 3).rotateZ(Math.PI / 2).translate(0, y, 0), BARK, FOOT, 0.1, 0.8);
  for (const s of [-1, 1]) {
    m.paint('paint', new THREE.CylinderGeometry(0.42, 0.42, 0.03, 16).rotateZ(Math.PI / 2).translate((s * len) / 2, y, 0), HEART);
    for (const k of [0.13, 0.25, 0.36]) m.paint('paint', new THREE.TorusGeometry(k, 0.013, 4, 18).rotateY(Math.PI / 2).translate(s * (len / 2 + 0.018), y, 0), '#8c5a30');
    for (const z of [-1, 1]) m.paint('paint', limb([[s * len * 0.34, -0.05, z * 0.62], [s * len * 0.34, 0.62, z * 0.2]], () => 0.07, 6, 1), '#8a6a48', FOOT);
  }
  m.slab('paint', 0.03, 0.9, 0.16, len * 0.1, y + 0.32, 0, '#a8acb0');
  m.paint('paint', new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6).rotateX(Math.PI / 2).translate(len * 0.1, 1.62, 0), '#7c5c3c');
};

/** Living vines arched over a bridge's end, grown through each other for forty years. */
const vineArch = (m: Mason) => {
  for (let i = 0; i < 6; i++) {
    const [z, k] = [(i - 2.5) * 0.09, i % 2 ? 1 : 0.86];
    m.paint('bark', limb([[z * 0.6, -0.05, -1.05 * k], [z, 0.95, -1.02 * k], [-z, 1.75 * k, -0.4], [z, 1.8 * k, 0.4], [-z, 0.95, 1.02 * k], [z * 0.6, -0.05, 1.05 * k]], () => 0.055, 6, 18), '#8c7c50', '#4c4a2c', 0.12, 0.8);
  }
  for (let i = 0; i < 22; i++) {
    const a = m.r() * Math.PI;
    m.paint('paint', lumpy(new THREE.IcosahedronGeometry(0.12 + m.r() * 0.08, 0), 0.3, i + 2).scale(1, 0.6, 1).translate((m.r() - 0.5) * 0.4, 0.55 + Math.sin(a) * 1.25, -Math.cos(a) * 0.98), i % 4 ? '#6c8c3c' : '#e0a8c0');
  }
};

export const DEEP_PIECES: Record<string, SetPiece> = {
  // the caps and the moss light it, green and violet
  sporehall: { setting: { hemi: 0.9, sky: 0x8cb8a0, key: 0xb4e8c8, keyIntensity: 1, fogDensity: 0.013, floor: [1, 1.14, 1], stone: '#6c7460', rock: '#38403a', floorOf: { corridor: 'rootmoss', hall: 'rootmoss' } } },
  heartwood: { plots: [[7, 6, 10, 8]], build: heartwood },
  rootthrone: { plots: [[10, 3, 1, 1], [16, 3, 1, 1], [7, 5, 1, 1], [19, 5, 1, 1], [4, 8, 1, 1], [22, 8, 1, 1], [4, 13, 1, 1], [22, 13, 1, 1], [6, 17, 1, 1], [20, 17, 1, 1], [10, 19, 1, 1], [16, 19, 1, 1]], build: lastGarden },
  sawpit: {
    build: ({ put }) => {
      put(9, 3.6, sawLog(3.6), { reach: 1 });
      put(18, 5.5, sawLog(3.4), { reach: 1 });
      put(18, 12.6, sawLog(3), { reach: 1 });
    },
  },
  'deep.vinebridge': {
    build: ({ put }) => {
      for (const [x, y] of [[8.7, 5], [13.3, 5], [17.7, 6], [22.3, 6], [8.7, 12], [14.3, 12], [17.7, 12], [22.3, 12]]) put(x, y, vineArch, { reach: 1 });
    },
  },
};
