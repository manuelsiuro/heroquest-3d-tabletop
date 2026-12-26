// The vale's own landmarks, small models that only its map has (render/vale/things.ts says where they
// stand): what tells one place from another at a glance. Built like models/ruins.ts, at the houses'
// scale: merged meshes by material, front to +Z.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import { Mason, type Building, type BuildingMat } from '../models/buildings';
import { lumpy } from '../models/nature';

export const LANDMARK_KINDS = ['millwheel', 'den', 'noose', 'pennants', 'stakes', 'stilts', 'boat', 'hermitage', 'wyrm', 'offerings'] as const;
export type LandmarkKind = (typeof LANDMARK_KINDS)[number];
export const isLandmark = (k: string): k is LandmarkKind => (LANDMARK_KINDS as readonly string[]).includes(k);

/** Old bone wears the stones' material, in a colour of its own (`hue`). */
export const LANDMARK_HUE: Partial<Record<LandmarkKind, Partial<Record<BuildingMat, string>>>> = {
  wyrm: { char: '#d9cba6' },
  den: { char: '#cfc2a0', soot: '#4b4a38' },
};

/** A bent stick from point to point, thinner towards its end. */
function limb(m: Mason, mat: BuildingMat, pts: Array<[number, number, number]>, r0: number, r1: number, sides = 6) {
  const v = pts.map((p) => new THREE.Vector3(...p));
  for (let i = 0; i < v.length - 1; i++) {
    const [a, b] = [v[i], v[i + 1]];
    const [ra, rb] = [i, i + 1].map((k) => r0 + ((r1 - r0) * k) / (v.length - 1));
    const len = a.distanceTo(b);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.add(mat, new THREE.CylinderGeometry(rb, ra, len * 1.04, sides).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
  }
}
const arc = (n: number, f: (t: number) => [number, number, number]) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));

const BUILD: Record<LandmarkKind, (m: Mason) => void> = {
  // the wheel stands still, a few of its paddles gone
  millwheel: (m) => {
    const R = 1.25;
    for (const x of [-0.24, 0.24]) {
      m.add('timber', new THREE.TorusGeometry(R, 0.075, 5, 20).rotateY(Math.PI / 2).translate(x, 0, 0));
      for (let k = 0; k < 4; k++) m.box('timber', 0.06, R * 2, 0.09, x, 0, 0, [(k * Math.PI) / 4, 0, 0]);
    }
    for (let k = 0; k < 14; k++) if (k !== 3 && k !== 4 && k !== 9) m.add('plank', new THREE.BoxGeometry(0.56, 0.34, 0.05).translate(0, R + 0.06, 0).rotateX((k / 14) * Math.PI * 2));
    m.add('timber', new THREE.CylinderGeometry(0.1, 0.1, 1.5, 7).rotateZ(Math.PI / 2).translate(-0.3, 0, 0));
    // the trough that fed it
    m.box('plank', 0.5, 0.05, 2.4, 0, R + 0.42, -1.5);
    for (const s of [-1, 1]) m.box('plank', 0.05, 0.2, 2.4, s * 0.24, R + 0.5, -1.5);
    for (const z of [-0.8, -2.4]) m.box('timber', 0.1, 2.9, 0.1, 0.24, 0.2, z);
  },
  // a mouth in the rock under arches of thorn, and what was eaten before it
  den: (m) => {
    for (const [x, z, s, k] of [[-1.35, -0.5, 1.1, 1], [1.3, -0.55, 1.2, 2], [0, -1.25, 1.55, 3], [0.1, -0.6, 0.8, 7]]) m.add('mossy', lumpy(new THREE.IcosahedronGeometry(s, 1), 0.4, k).scale(1, k === 7 ? 0.55 : 0.95, 0.9).translate(x, k === 7 ? 1.3 : s * 0.35, z));
    m.box('earth', 1.1, 1, 0.1, 0, 0.42, 0.02);
    for (const [z, w, h, lean] of [[0.5, 1.5, 2.1, 0.1], [1.15, 1.75, 2.5, -0.12], [-0.2, 2.1, 2.7, 0.2]]) {
      const pts = arc(9, (t) => [Math.cos(Math.PI * t) * w, Math.sin(Math.PI * t) * h, z + lean * Math.sin(t * 7)]);
      limb(m, 'soot', pts, 0.13, 0.09, 5);
      for (let i = 1; i < 8; i++) {
        const [x, y] = pts[i];
        const a = Math.atan2(y / h, x / w) + (i % 2 ? 0.5 : -0.4);
        m.add('soot', new THREE.ConeGeometry(0.055, 0.42, 4).translate(0, 0.2, 0).rotateZ(a - Math.PI / 2).translate(x, y, pts[i][2]));
      }
    }
    for (let i = 0; i < 7; i++) limb(m, 'char', [[-0.9 + i * 0.3, 0.05, 1 + m.r() * 0.7], [-0.75 + i * 0.3 + m.r() * 0.2, 0.07, 1.25 + m.r() * 0.7]], 0.045, 0.045, 5);
    m.add('char', new THREE.SphereGeometry(0.16, 7, 5).scale(1, 0.8, 1.35).translate(0.55, 0.12, 1.5));
  },
  // from the old oak's lowest branch
  noose: (m) => {
    limb(m, 'timber', [[-1.5, 2.7, 0], [-0.6, 2.85, 0.05], [0.4, 2.8, 0]], 0.16, 0.09);
    m.box('canvas', 0.045, 1.15, 0.045, 0.12, 2.25, 0);
    m.add('canvas', new THREE.TorusGeometry(0.2, 0.035, 5, 12).translate(0.12, 1.5, 0));
    m.box('canvas', 0.045, 0.7, 0.045, -0.7, 2.45, 0.04);
  },
  // strings of cloth that travellers tie between two poles
  pennants: (m) => {
    for (const s of [-1, 1]) m.add('timber', new THREE.CylinderGeometry(0.04, 0.06, 1.9, 6).translate(s * 1.4, 0.95, 0));
    for (const [top, sag] of [[1.85, 0.45], [1.45, 0.35]]) {
      const pts = arc(10, (t) => [(t - 0.5) * 2.8, top - Math.sin(t * Math.PI) * sag, 0]);
      limb(m, 'timber', pts, 0.018, 0.018, 4);
      pts.slice(1, -1).forEach(([x, y], i) => {
        const flag = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.12, 0, 0, 0.12, 0, 0, 0, -0.32, 0.1, 0.12, 0, 0, -0.12, 0, 0, 0, -0.32, 0.1], 3));
        flag.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
        flag.computeVertexNormals();
        m.add(i % 3 === 0 ? 'cloth' : i % 3 === 1 ? 'canvas' : 'slate', flag.translate(x, y, 0));
      });
    }
  },
  // a V of stakes and wattle across the stream, open where the net hangs
  stakes: (m) => {
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) {
        const [x, z] = [s * (0.35 + i * 0.36), -i * 0.3];
        m.add('timber', new THREE.CylinderGeometry(0.05, 0.065, 1.5 + m.r() * 0.3, 5).rotateZ((m.r() - 0.5) * 0.14).translate(x, 0.55, z));
        if (i) for (const y of [0.55, 0.8, 1.02]) m.add('plank', new THREE.CylinderGeometry(0.03, 0.03, 0.5, 4).rotateZ(Math.PI / 2).rotateY(s * 0.695).translate(x - s * 0.18, y, z + 0.15));
      }
    m.add('canvas', new THREE.ConeGeometry(0.34, 1.3, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0.62, 0.5));
    for (const s of [-1, 1]) m.add('timber', new THREE.CylinderGeometry(0.06, 0.07, 2.1, 6).translate(s * 0.4, 0.8, 0.1));
  },
  stilts: (m) => {
    for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.6]) m.add('timber', new THREE.CylinderGeometry(0.075, 0.09, 1.5, 6).translate(x, 0.45, z));
    m.box('plank', 2.3, 0.1, 2.1, 0, 1.2, 0.15);
    m.box('daub', 1.6, 1.05, 1.2, 0, 1.76, -0.1);
    for (const x of [-0.8, 0.8]) for (const z of [-0.7, 0.5]) m.box('timber', 0.1, 1.1, 0.1, x, 1.76, z);
    const slope = Math.atan2(0.75, 0.75);
    for (const s of [-1, 1]) m.add('thatch', new THREE.BoxGeometry(2.1, 0.14, 1.22).rotateX(s * slope).translate(0, 2.62, -0.1 + s * 0.42));
    m.box('earth', 0.42, 0.75, 0.05, 0.25, 1.62, 0.52);
    m.box('window', 0.26, 0.24, 0.04, -0.4, 1.85, 0.52);
    for (let i = 0; i < 5; i++) m.box('plank', 0.6, 0.05, 0.14, 0.25, 0.2 + i * 0.22, 1.85 - i * 0.15);
    // nets hung to dry
    for (const x of [-1.35, -2.3]) m.add('timber', new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5).translate(x, 0.75, 0.9));
    const net = new THREE.PlaneGeometry(0.95, 0.9, 5, 3).translate(-1.82, 0.95, 0.9);
    m.add('canvas', net.clone().scale(1, 1, 1).rotateY(0));
    m.lights.push({ x: -0.4, y: 1.85, z: 0.6, color: 0xffb060, intensity: 1.2, fire: false });
  },
  boat: (m) => {
    const hull = new THREE.CylinderGeometry(0.42, 0.42, 2.1, 9, 4, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2);
    const pos = hull.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const k = 1 - (Math.abs(pos.getX(i)) / 1.05) ** 2.4 * 0.85;
      pos.setZ(i, pos.getZ(i) * k);
      pos.setY(i, pos.getY(i) * (0.4 + 0.5 * k) + (1 - k) * 0.12);
    }
    hull.computeVertexNormals();
    m.add('plank', hull.clone().translate(0, 0.38, 0));
    const inside = hull.scale(0.94, 0.9, 0.9).translate(0, 0.4, 0);
    const idx = inside.index!.array as Uint16Array;
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    m.add('timber', inside);
    for (const x of [-0.4, 0.35]) m.box('plank', 0.16, 0.04, 0.66, x, 0.34, 0);
    m.add('timber', new THREE.CylinderGeometry(0.025, 0.025, 1.7, 5).rotateZ(1.35).rotateY(0.3).translate(0, 0.47, 0.1));
  },
  // a pillar of rock with a room in its head
  hermitage: (m) => {
    m.add('stone', lumpy(new THREE.CylinderGeometry(0.95, 1.75, 5, 9, 5), 0.24, 21).translate(0, 2.4, 0));
    m.add('mossy', lumpy(new THREE.IcosahedronGeometry(1.3, 1), 0.35, 5).scale(1.2, 0.45, 1.1).translate(-0.5, 0.2, 0.7));
    m.add('mossy', lumpy(new THREE.IcosahedronGeometry(0.8, 1), 0.4, 6).scale(1, 0.6, 1).translate(1.6, 0.25, 0.5));
    m.box('plank', 1.9, 0.1, 1.5, 0.1, 4.5, 0.75);
    for (const s of [-1, 1]) m.box('timber', 0.08, 1.1, 0.08, 0.1 + s * 0.75, 4.1, 0.95, [0.6, 0, 0]);
    m.box('daub', 1.35, 1.15, 1.3, 0, 5.3, 0);
    m.add('thatch', new THREE.ConeGeometry(1.35, 1.35, 9).translate(0, 6.5, 0));
    m.box('earth', 0.4, 0.8, 0.06, 0.28, 5, 0.67);
    m.box('window', 0.28, 0.28, 0.05, -0.32, 5.35, 0.67);
    // the rope, and the lamp on its hook
    limb(m, 'canvas', [[0.85, 4.5, 1.35], [0.95, 2.4, 1.6], [1, 0.1, 1.75]], 0.035, 0.035, 4);
    for (let i = 0; i < 11; i++) m.box('timber', 0.34, 0.04, 0.05, 0.9 + i * 0.01, 4.2 - i * 0.38, 1.4 + i * 0.035);
    m.box('timber', 0.05, 0.05, 0.7, 1.05, 5.5, 0.95);
    m.box('fire', 0.14, 0.2, 0.14, 1.05, 5.3, 1.25);
    m.lights.push({ x: 1.05, y: 5.3, z: 1.35, color: 0xffb060, intensity: 3, fire: true }, { x: -0.32, y: 5.35, z: 0.8, color: 0xffb060, intensity: 1.6, fire: false });
    m.smoke.push([-0.4, 7, -0.2]);
  },
  // it lies on its side of the world, its head to the west
  wyrm: (m) => {
    const back = (t: number): [number, number, number] => [-4.6 + t * 9.6, 0.35 + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 1.55 * (1 - t * 0.35), Math.sin(t * 4.4) * 0.9 - 0.4];
    const spine = arc(30, back);
    spine.forEach(([x, y, z], i) => {
      const s = 0.27 * (1 - (i / 30) ** 2 * 0.75);
      m.add('char', new THREE.CylinderGeometry(s, s * 0.9, 0.24, 7).rotateZ(Math.PI / 2).translate(x, y, z));
      if (i > 2 && i < 26) m.add('char', new THREE.ConeGeometry(s * 0.4, s * 2.6, 4).rotateZ(0.35).translate(x + 0.05, y + s * 1.5, z));
    });
    for (let i = 0; i < 9; i++) {
      const [x, y, z] = back(0.24 + i * 0.05);
      const wide = 1.25 * Math.sin(((i + 1.4) / 11) * Math.PI) + 0.25;
      for (const s of [-1, 1]) {
        // two are broken short
        const n = (i === 2 && s > 0) || (i === 6 && s < 0) ? 4 : 8;
        limb(m, 'char', arc(8, (t) => [x + t * 0.35, y - t * t * (y + 0.1), z + s * Math.sin(t * Math.PI * 0.86) * wide]).slice(0, n) as Array<[number, number, number]>, 0.105, 0.05, 5);
      }
    }
    // the skull, jaw on the ground, horns swept back
    const [hx, hz] = [-5.5, -0.4];
    m.add('char', lumpy(new THREE.SphereGeometry(0.62, 9, 7), 0.12, 2).scale(1.05, 0.8, 0.85).translate(hx + 0.3, 0.72, hz));
    m.add('char', new THREE.CylinderGeometry(0.2, 0.48, 1.5, 7).scale(0.7, 1, 1).rotateZ(Math.PI / 2 + 0.12).translate(hx - 0.75, 0.55, hz));
    m.add('char', new THREE.CylinderGeometry(0.12, 0.32, 1.7, 6).scale(0.4, 1, 1).rotateZ(Math.PI / 2 - 0.05).translate(hx - 0.55, 0.12, hz));
    for (const s of [-1, 1]) {
      m.add('earth', new THREE.SphereGeometry(0.17, 7, 5).translate(hx - 0.05, 0.86, hz + s * 0.42));
      limb(m, 'char', [[hx + 0.6, 1.05, hz + s * 0.35], [hx + 1.1, 1.5, hz + s * 0.65], [hx + 1.75, 1.65, hz + s * 0.75], [hx + 2.2, 1.55, hz + s * 0.62]], 0.15, 0.03, 6);
      for (let i = 0; i < 4; i++) m.add('char', new THREE.ConeGeometry(0.055, 0.24, 5).rotateX(Math.PI).translate(hx - 0.6 - i * 0.22, 0.32, hz + s * (0.3 - i * 0.045)));
      // what is left of its wings
      const [wx, wy, wz] = back(0.24);
      limb(m, 'char', [[wx, wy, wz], [wx + 0.5, wy + 0.6, wz + s * 1.3], [wx + 1.4, 0.7, wz + s * 2.4], [wx + 2.9, 0.08, wz + s * 2.9]], 0.13, 0.045, 5);
      limb(m, 'char', [[wx + 0.5, wy + 0.6, wz + s * 1.3], [wx + 1.9, 0.75, wz + s * 1.9], [wx + 3.1, 0.06, wz + s * 2.1]], 0.08, 0.035, 5);
    }
  },
  offerings: (m) => {
    const r = rng(12);
    for (let i = 0; i < 9; i++) m.add(i % 3 ? 'mossy' : 'cloth', lumpy(new THREE.IcosahedronGeometry(0.1 + r() * 0.09, 0), 0.3, i).translate((r() - 0.5) * 1.6, 0.06, (r() - 0.5) * 0.9));
    m.box('fire', 0.07, 0.12, 0.07, 0.3, 0.1, 0.2);
    m.box('fire', 0.07, 0.1, 0.07, -0.4, 0.1, -0.1);
    m.lights.push({ x: 0, y: 0.25, z: 0.2, color: 0xffb060, intensity: 1.5, fire: true });
  },
};

export function landmark(kind: LandmarkKind, seed: number): Building {
  const m = new Mason(seed);
  BUILD[kind](m);
  const b = m.done();
  // (built round its axle, and only its lowest paddles reach the water)
  if (kind === 'millwheel') for (const g of b.parts.values()) g.translate(0, 0.95, 0);
  return b;
}
