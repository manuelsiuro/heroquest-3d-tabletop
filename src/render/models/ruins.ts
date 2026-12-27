// What is left of Varnhold, for the vale's map (render/vale): a broken watchtower, crypts, a pit
// wheel, the smoking forge, drowned roofs, the archive's porch, the stewards' hall and its rubble, the
// citadel, the city's wall and its dead houses (deadHouses.ts), and the survivors' camp. Built like
// buildings.ts: merged meshes by material, front to +Z. A name ending in `Fire` is the light of the
// one before it, set apart so it can go out.

import * as THREE from 'three';
import { Mason, type Building } from './buildings';
import { blocks, DEAD, DEAD_KINDS } from './deadHouses';
import { lumpy } from './nature';

export const RUIN_KINDS = [...DEAD_KINDS, 'tower', 'wall', 'crypt', 'lamp', 'lampFire', 'bell', 'grave', 'pithead', 'forge', 'forgeFire', 'drowned', 'archive', 'hall', 'rubble', 'citadel', 'citadelFire',
  // the survivors' camp before the gate
  'campfire', 'pyre', 'palisade', 'awning', 'banner', 'stores'] as const;
export type RuinKind = (typeof RUIN_KINDS)[number];

/** A wall along X from x0 to x1, its top broken into steps between `low` and `high`. */
function broken(m: Mason, x0: number, x1: number, z: number, low: number, high: number, thick = 0.2, turned = false) {
  const n = Math.max(2, Math.round((x1 - x0) / 0.34));
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const h = low + (high - low) * m.r();
    const x = x0 + (i + 0.5) * w;
    if (turned) m.box('stone', thick, h, w * 1.02, z, h / 2, x);
    else m.box('stone', w * 1.02, h, thick, x, h / 2, z);
  }
}

/** A slate roof with stone gables, its ridge from front to back (or along X with `turned`), its eaves at `y`. */
function roof(m: Mason, w: number, d: number, y: number, rise: number, turned = false, z = 0) {
  const turn = (g: THREE.BufferGeometry) => (turned ? g.rotateY(Math.PI / 2) : g).translate(0, 0, z);
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
  m.add('stone', turn(new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false }).translate(0, y, -d / 2)));
  const slope = Math.atan2(rise, w / 2);
  const len = Math.hypot(rise, w / 2) + 0.16;
  for (const s of [-1, 1]) m.add('slate', turn(new THREE.BoxGeometry(len, 0.08, d + 0.26).rotateZ(-s * slope).translate(s * (Math.cos(slope) * len) / 2, y + rise + 0.05 - (Math.sin(slope) * len) / 2, 0)), 0.9);
  m.add('stone', turn(new THREE.BoxGeometry(0.14, 0.1, d + 0.3).translate(0, y + rise + 0.07, 0)));
}

/** A round tower with a spire, for the citadel. */
function spire(m: Mason, x: number, z: number, r: number, h: number) {
  m.add('stone', new THREE.CylinderGeometry(r * 0.9, r * 1.08, h, 10).translate(x, h / 2, z));
  m.add('stone', new THREE.CylinderGeometry(r * 1.16, r * 0.95, 0.2, 10).translate(x, h, z));
  m.add('slate', new THREE.ConeGeometry(r * 1.2, r * 3.4, 10).translate(x, h + 0.1 + r * 1.7, z));
}

const gate = (m: Mason, w: number, h: number, z: number) => {
  m.box('earth', w, h, 0.08, 0, h / 2, z);
  m.box('stone', w + 0.3, 0.16, 0.2, 0, h + 0.06, z);
  for (const s of [-1, 1]) m.box('stone', 0.16, h, 0.2, s * (w / 2 + 0.07), h / 2, z);
};

const CHIMNEYS: ReadonlyArray<[number, number, number]> = [[-0.95, -0.55, 2.9], [1.05, -0.4, 3.4]];
const TOPS: ReadonlyArray<[number, number, number, number]> = [[-1.7, 0.6, 0.42, 2.1], [1.7, 0.6, 0.42, 2.4], [-1.05, -0.8, 0.46, 3.3], [1.1, -0.9, 0.44, 2.9], [0, -0.5, 0.62, 4.6]];

const BUILD: Record<RuinKind, (m: Mason, w: number, d: number) => void> = {
  ...DEAD,
  tower: (m) => {
    m.add('stone', new THREE.CylinderGeometry(0.78, 0.98, 2.1, 12).translate(0, 1.05, 0));
    // the broken crown: a ring of courses, higher on one side
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const h = 0.15 + Math.max(0, Math.cos(a - 2.4)) * 1.15 + m.r() * 0.2;
      m.box('stone', 0.42, h, 0.22, Math.sin(a) * 0.7, 2.05 + h / 2, Math.cos(a) * 0.7, [0, a, 0]);
    }
    gate(m, 0.5, 0.85, 0.95);
    for (const y of [1.3, 1.75]) m.box('earth', 0.1, 0.26, 0.1, 0.15, y, 0.86);
    blocks(m, 12, 3, 1.6, 0.24, 1.1);
  },
  wall: (m) => {
    broken(m, -0.95, 0.95, 0, 0.35, 1.05, 0.3);
    blocks(m, 4, 1.8, 0.9, 0.16);
  },
  crypt: (m) => {
    m.box('stone', 1.9, 1.1, 1.5, 0, 0.55, 0);
    roof(m, 1.9, 1.5, 1.1, 0.6);
    gate(m, 0.55, 0.85, 0.77);
    for (const s of [-1, 1]) m.add('stone', new THREE.CylinderGeometry(0.09, 0.11, 1.1, 8).translate(s * 0.72, 0.55, 0.84));
    for (let i = 0; i < 3; i++) m.box('stone', 1.5 - i * 0.2, 0.08, 0.2, 0, 0.12 - i * 0.03, 0.98 + i * 0.2);
  },
  lamp: (m) => {
    m.add('stone', new THREE.CylinderGeometry(0.08, 0.14, 0.85, 7).translate(0, 0.42, 0));
    m.box('stone', 0.34, 0.07, 0.34, 0, 0.88, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box('stone', 0.05, 0.24, 0.05, x * 0.12, 1.03, z * 0.12);
    m.add('stone', new THREE.ConeGeometry(0.28, 0.2, 4).rotateY(Math.PI / 4).translate(0, 1.25, 0));
  },
  lampFire: (m) => m.box('fire', 0.16, 0.2, 0.16, 0, 1.02, 0),
  bell: (m) => {
    for (const s of [-1, 1]) {
      m.box('timber', 0.1, 1.5, 0.1, s * 0.45, 0.75, 0);
      m.box('timber', 0.07, 0.9, 0.07, s * 0.45, 0.4, 0.22, [-0.5, 0, 0]);
    }
    m.box('timber', 1.15, 0.12, 0.14, 0, 1.52, 0);
    m.add('iron', new THREE.CylinderGeometry(0.1, 0.27, 0.42, 12).translate(0, 1.2, 0));
    m.add('iron', new THREE.SphereGeometry(0.1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.4, 0));
  },
  grave: (m) => {
    m.box('mossy', 0.32, 0.5, 0.09, 0, 0.23, 0, [(m.r() - 0.5) * 0.3, 0, (m.r() - 0.5) * 0.4]);
    m.add('earth', new THREE.SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.9, 0.35, 1.7).translate(0, 0, 0.4));
  },
  pithead: (m) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box('timber', 0.11, 2, 0.11, x * 0.42, 0.97, z * 0.3, [-z * 0.16, 0, x * 0.13]);
    m.box('timber', 0.8, 0.1, 0.6, 0, 1.92, 0);
    m.add('timber', new THREE.TorusGeometry(0.42, 0.045, 6, 18).translate(0, 2.2, 0));
    for (let k = 0; k < 3; k++) m.box('timber', 0.82, 0.04, 0.04, 0, 2.2, 0, [0, 0, (k * Math.PI) / 3]);
    m.box('earth', 0.8, 0.06, 0.7, 0, 0.05, 0);
    m.box('iron', 0.025, 1.9, 0.025, 0, 1.1, 0);
    for (const [x, z, s] of [[1.35, -0.5, 0.75], [1.9, 0.2, 0.5], [-1.4, -0.7, 0.55]]) m.add('earth', lumpy(new THREE.ConeGeometry(s, s * 0.95, 9, 2), 0.12, 3).translate(x, s * 0.4, z));
  },
  forge: (m) => {
    m.box('stone', 3.2, 1.15, 1.7, 0, 0.57, 0);
    roof(m, 1.7, 3.2, 1.15, 0.6, true);
    for (const [x, z, h] of CHIMNEYS) {
      m.add('stone', new THREE.CylinderGeometry(0.22, 0.36, h, 9).translate(x, h / 2, z));
      m.add('iron', new THREE.CylinderGeometry(0.27, 0.25, 0.12, 9).translate(x, h, z));
    }
    for (const x of [-1.35, -0.6, 0.6, 1.35]) m.box('stone', 0.18, 1.3, 0.24, x, 0.6, 0.9);
    m.box('earth', 0.75, 0.85, 0.06, 0, 0.42, 0.87);
    blocks(m, 6, 3.4, 0.8, 0.2, 1.3);
  },
  forgeFire: (m) => {
    m.box('fire', 0.55, 0.62, 0.05, 0, 0.32, 0.89);
    for (const x of [-0.98, 0.98]) m.box('fire', 0.3, 0.2, 0.05, x, 0.72, 0.86);
    for (const [x, z, h] of CHIMNEYS) for (const dy of [0.05, 0.3]) m.smoke.push([x + dy * 0.3, h + dy, z]);
  },
  drowned: (m) => {
    // only the roof is out of the water, gone down at one end
    const tilt = (m.r() - 0.5) * 0.35;
    const g = new THREE.CylinderGeometry(0.85, 0.85, 1.9, 3, 1).rotateX(-Math.PI / 2).scale(1, 0.62, 1).rotateX(tilt).translate(0, 0.42, 0);
    m.add('slate', g);
    m.box('stone', 0.24, 1.25, 0.24, 0.12, 0.6, -0.55, [0, 0, tilt * 0.4]);
  },
  archive: (m) => {
    for (let i = 0; i < 3; i++) m.box('stone', 3.4 - i * 0.25, 0.14, 2.3 - i * 0.25, 0, 0.07 + i * 0.13, 0);
    m.box('stone', 2.5, 1.5, 1, 0, 1.1, -0.55);
    gate(m, 0.55, 1.35, 0);
    // the porch: its columns, one of them short, and the pediment
    for (const [i, x] of [-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].entries()) {
      const h = i === 5 ? 0.7 : 1.5;
      m.add('stone', new THREE.CylinderGeometry(0.1, 0.12, h, 9).translate(x, 0.38 + h / 2, 0.8));
    }
    m.box('stone', 2.2, 0.14, 0.34, -0.2, 1.95, 0.8);
    // the roof is gone over the porch
    roof(m, 1, 2.5, 1.85, 0.45, true, -0.55);
    blocks(m, 5, 3, 0.8, 0.2, 1.4);
  },
  hall: (m) => {
    m.box('stone', 2.5, 1.7, 3.1, 0, 0.85, 0);
    roof(m, 2.5, 3.1, 1.7, 1.5);
    for (const s of [-1, 1]) for (const z of [-1.3, -0.4, 0.5, 1.35]) {
      m.box('stone', 0.28, 1.6, 0.24, s * 1.4, 0.8, z);
      m.box('stone', 0.2, 0.5, 0.2, s * 1.32, 1.75, z, [0, 0, s * 0.5]);
    }
    gate(m, 0.8, 1.2, 1.58);
    m.add('stone', new THREE.TorusGeometry(0.34, 0.06, 6, 18).translate(0, 2.2, 1.58));
    m.add('earth', new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16).rotateX(Math.PI / 2).translate(0, 2.2, 1.57));
  },
  rubble: (m) => {
    broken(m, -1.2, 1.2, -1.5, 0.2, 0.9);
    broken(m, -1.4, 0.4, -1.25, 0.1, 0.6, 0.24, true);
    blocks(m, 34, 3.2, 3.4, 0.34);
    for (let i = 0; i < 7; i++) m.box('slate', 0.7, 0.07, 0.5, (m.r() - 0.5) * 2.4, 0.2 + m.r() * 0.25, (m.r() - 0.5) * 2.6, [m.r() - 0.5, m.r() * 3, m.r() - 0.5]);
  },
  citadel: (m) => {
    m.add('stone', lumpy(new THREE.CylinderGeometry(2.35, 2.7, 0.6, 14, 2), 0.1, 4).translate(0, 0.25, -0.2));
    m.box('stone', 3.4, 1.7, 1.5, 0, 1.2, 0);
    m.box('stone', 1.9, 2.8, 1.4, 0, 1.8, -0.6);
    for (let i = 0; i < 9; i++) m.box('stone', 0.2, 0.2, 0.2, -1.6 + i * 0.4, 2.14, 0.66);
    for (const [x, z, r, h] of TOPS) spire(m, x, z, r, h);
    gate(m, 0.62, 1.05, 0.78);
    m.box('stone', 0.9, 0.5, 1, 0, 0.2, 1.6);
  },
  citadelFire: (m) => {
    const [x, z, r, h] = TOPS[TOPS.length - 1];
    m.box('fire', 0.2, 0.36, 0.08, x, h - 0.45, z + r * 0.92);
  },
  campfire: (m) => {
    for (let i = 0; i < 8; i++) m.box('stone', 0.14, 0.12, 0.12, Math.cos(i * 0.785) * 0.3, 0.05, Math.sin(i * 0.785) * 0.3, [0, i, 0]);
    for (let i = 0; i < 5; i++) m.add('char', new THREE.CylinderGeometry(0.035, 0.045, 0.42, 5).translate(0, 0.18, 0).rotateX(0.85).rotateY(i * 1.26));
    m.smoke.push([0, 0.4, 0]);
  },
  pyre: (m) => {
    // the great fire of Lastlight, laid crosswise, that is never let go out
    for (let i = 0; i < 12; i++) m.box('stone', 0.24, 0.2, 0.2, Math.cos(i * 0.524) * 0.72, 0.08, Math.sin(i * 0.524) * 0.72, [0, i, 0]);
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) m.add('char', new THREE.CylinderGeometry(0.07, 0.07, 1, 6).rotateX(Math.PI / 2).rotateY((k % 2) * (Math.PI / 2)).translate(k % 2 ? 0 : s * 0.3, 0.1 + k * 0.13, k % 2 ? s * 0.3 : 0));
    for (let i = 0; i < 6; i++) m.add('timber', new THREE.CylinderGeometry(0.05, 0.06, 1.1, 5).translate(0, 0.5, 0).rotateX(0.5).translate(0, 0, -0.42).rotateY(i * 1.05));
    m.smoke.push([0, 1.1, 0], [0.2, 1.3, 0.05]);
  },
  palisade: (m, w) => {
    const n = Math.round(w / 0.17);
    for (let i = 0; i < n; i++) {
      const [x, h] = [((i + 0.5) / n - 0.5) * w, 0.75 + m.r() * 0.2];
      const lean = (m.r() - 0.5) * 0.12;
      m.add('timber', new THREE.CylinderGeometry(0.075, 0.085, h, 6).translate(0, h / 2, 0).rotateZ(lean).translate(x, 0, 0));
      m.add('plank', new THREE.ConeGeometry(0.075, 0.17, 6).translate(0, h + 0.08, 0).rotateZ(lean).translate(x, 0, 0));
    }
    m.box('plank', w, 0.06, 0.04, 0, 0.42, 0.1);
  },
  awning: (m, w, d) => {
    // a sheet over poles: the kitchen, the sick, whatever needs a roof
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box('timber', 0.05, z < 0 ? 1 : 0.72, 0.05, (x * w) / 2 * 0.86, z < 0 ? 0.5 : 0.36, (z * d) / 2 * 0.8);
    const g = new THREE.PlaneGeometry(w, d, 6, 4).rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, 0.88 - (pos.getZ(i) / d) * 0.3 - Math.cos((pos.getX(i) / w) * Math.PI) * 0.09);
    g.computeVertexNormals();
    m.add('canvas', g);
    m.box('plank', w * 0.6, 0.05, 0.3, 0, 0.34, 0);
    for (const s of [-1, 1]) m.box('timber', 0.05, 0.32, 0.26, s * w * 0.26, 0.17, 0);
    m.add('iron', new THREE.SphereGeometry(0.12, 9, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0.1, 0.5, 0));
  },
  banner: (m) => {
    m.add('timber', new THREE.CylinderGeometry(0.03, 0.04, 2.2, 6).translate(0, 1.1, 0));
    m.box('timber', 0.62, 0.04, 0.04, 0.2, 2.05, 0);
    const g = new THREE.PlaneGeometry(0.5, 0.95, 4, 6).translate(0.24, 1.55, 0);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 9 + pos.getY(i) * 3) * 0.05);
    g.computeVertexNormals();
    m.add('cloth', g.clone().scale(1, 1, -1));
    m.add('cloth', g);
  },
  stores: (m) => {
    for (const [x, z, s] of [[-0.35, 0, 0.36], [0.06, -0.06, 0.32], [-0.18, 0.02, 0.28]]) m.box('plank', s, s, s, x, x === -0.18 ? 0.5 : s / 2, z, [0, x * 2, 0]);
    for (const [x, z] of [[0.42, 0.1], [0.55, -0.2]]) m.add('plank', new THREE.CylinderGeometry(0.13, 0.12, 0.34, 9).translate(x, 0.17, z));
    for (let i = 0; i < 3; i++) m.add('canvas', lumpy(new THREE.IcosahedronGeometry(0.14, 1), 0.2, i).scale(1.2, 0.7, 1).translate(-0.4 + i * 0.27, 0.08, 0.36));
  },
};

export function ruin(kind: RuinKind, w: number, h: number, seed: number): Building {
  const m = new Mason(seed);
  BUILD[kind](m, w, h);
  return m.done();
}
