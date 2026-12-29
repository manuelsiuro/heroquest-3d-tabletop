// The eight villages' squares: what hangs across them from pole to pole, and the beasts that live there.
// Beasts keep to the rock beside the square, poles and birds to the corners between tiles: nobody walks through them.

import * as THREE from 'three';
import type { Mason } from '../../models/buildings';
import { limb, lumpy } from '../../models/nature';
import type { SetPiece, Stage } from '../setPieces';

type P = readonly [number, number, number];
type Spot = readonly [x: number, y: number];

/** What hangs on a line, at its point (0, 0, 0), the `i`th of them. */
type Hung = (m: Mason, i: number, at: P) => void;

const flag = (colors: readonly string[], long = 0.26): Hung => (m, i, [x, y, z]) => {
  const g = new THREE.BufferGeometry().setFromPoints([[-0.1, 0], [0.1, 0], [0, -long]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  m.paint('paint', g.rotateY(0.5 + Math.sin(i) * 0.3).translate(x, y, z), colors[i % colors.length], colors[i % colors.length], 0.04);
};
const lamp = (colors: readonly string[], r = 0.085): Hung => (m, i, [x, y, z]) => {
  m.paint('shine', new THREE.SphereGeometry(r, 9, 7).scale(1, 1.15, 1).translate(x, y - r - 0.05, z), colors[i % colors.length], colors[i % colors.length], 0.03);
  for (const dy of [-0.04, -2 * r - 0.07]) m.paint('paint', new THREE.CylinderGeometry(r * 0.4, r * 0.4, 0.025, 7).translate(x, y + dy, z), '#4a3626');
};
const washing = (colors: readonly string[]): Hung => (m, i, [x, y, z]) => {
  const [w, h] = [0.2 + (i % 3) * 0.05, 0.24 + ((i * 7) % 4) * 0.06];
  m.paint('paint', new THREE.PlaneGeometry(w, h, 1, 2).rotateY(0.4).translate(x, y - h / 2, z), colors[i % colors.length], colors[i % colors.length], 0.08);
};
const float: Hung = (m, i, [x, y, z]) => {
  if (i % 2) m.paint('paint', new THREE.ConeGeometry(0.035, 0.22, 5).scale(1, 1, 0.45).rotateX(Math.PI).translate(x, y - 0.12, z), i % 4 > 2 ? '#8c9ca4' : '#a4aeb0', '#d0d2cc');
  else m.paint('paint', new THREE.SphereGeometry(0.06, 7, 5).translate(x, y - 0.06, z), i % 4 ? '#e0d8c0' : '#c8553a');
};

/** A line strung between two poles, `top` up, with something hung on it every so often; lamps light it when they are lamps. */
function festoon({ put }: Stage, [x0, y0]: Spot, [x1, y1]: Spot, hung: Hung, o: { top?: number; each?: number; pole?: string; light?: number } = {}) {
  const { top = 2, each = 0.36, pole = '#6e5842', light } = o;
  const [dx, dz] = [x1 - x0, y1 - y0];
  const len = Math.hypot(dx, dz);
  put(
    (x0 + x1) / 2,
    (y0 + y1) / 2,
    (m) => {
      const at = (t: number): P => [(t - 0.5) * dx, top - Math.sin(t * Math.PI) * Math.min(0.5, len * 0.07), (t - 0.5) * dz];
      m.paint('paint', limb([0, 0.25, 0.5, 0.75, 1].map(at), () => 0.012, 4, 14), '#4a3a2a');
      const n = Math.max(2, Math.round(len / each));
      for (let i = 1; i < n; i++) hung(m, i, at(i / n));
      if (light !== undefined) m.lights.push({ x: 0, y: top - 0.4, z: 0, color: light, intensity: 2.6, fire: false });
    },
    { reach: 1 },
  );
  for (const [x, y] of [[x0, y0], [x1, y1]]) put(x, y, (m) => m.paint('paint', limb([[0, -0.1, 0], [0.02, top * 0.5, 0], [0, top + 0.1, 0]], (t) => 0.05 - t * 0.02, 6, 4), pole, '#3c2e22'));
}

/** A four-footed beast standing or lying: a dog, a goat, a mule by its size and colours. */
const beast = (o: { s: number; coat: string; belly: string; lies?: boolean; horns?: boolean; tail?: 'up' | 'down'; ears?: number }) => (m: Mason) => {
  const { s, coat, belly, lies, horns, tail = 'down', ears = 0.07 } = o;
  const y = (lies ? 0.12 : 0.34) * s;
  const p = (g: THREE.BufferGeometry, c = coat, foot = belly) => m.paint('paint', g, c, foot, 0.08);
  p(lumpy(new THREE.CapsuleGeometry(0.12 * s, 0.3 * s, 4, 9), 0.06, 3).rotateZ(Math.PI / 2).translate(0, y, 0));
  p(limb([[0.2 * s, y + 0.03 * s, 0], [0.3 * s, y + 0.16 * s, 0], [0.34 * s, y + 0.24 * s, 0]], (t) => (0.085 - t * 0.02) * s, 7, 4));
  p(lumpy(new THREE.SphereGeometry(0.085 * s, 9, 7), 0.05, 5).scale(1.15, 0.95, 0.9).translate(0.37 * s, y + 0.27 * s, 0));
  p(new THREE.ConeGeometry(0.05 * s, 0.16 * s, 7).rotateZ(-Math.PI / 2 - 0.25).translate(0.48 * s, y + 0.24 * s, 0), belly);
  m.paint('paint', new THREE.SphereGeometry(0.018 * s, 6, 5).translate(0.555 * s, y + 0.23 * s, 0), '#1c1613');
  for (const z of [-1, 1]) {
    p(new THREE.ConeGeometry(0.03 * s, ears * 2 * s, 5).rotateX(z * 0.35).translate(0.34 * s, y + 0.37 * s, z * 0.05 * s));
    m.paint('paint', new THREE.SphereGeometry(0.012 * s, 5, 4).translate(0.43 * s, y + 0.3 * s, z * 0.055 * s), '#1c1613');
    if (horns) p(limb([[0.36 * s, y + 0.35 * s, z * 0.04 * s], [0.3 * s, y + 0.48 * s, z * 0.08 * s], [0.2 * s, y + 0.46 * s, z * 0.1 * s]], (t) => 0.018 * s * (1 - t * 0.7), 5, 6), '#c8b890', '#8c7c5c');
    for (const x of [-0.17, 0.17]) p(lies ? limb([[x * s, y - 0.04 * s, z * 0.1 * s], [(x + 0.14) * s, 0.04 * s, z * 0.13 * s]], () => 0.034 * s, 5, 2) : limb([[x * s, y - 0.04 * s, z * 0.07 * s], [(x - 0.02) * s, y * 0.5, z * 0.075 * s], [x * s, 0, z * 0.075 * s]], (t) => (0.042 - t * 0.014) * s, 5, 4));
  }
  p(limb(tail === 'up' ? [[-0.24 * s, y + 0.04 * s, 0], [-0.34 * s, y + 0.2 * s, 0], [-0.24 * s, y + 0.28 * s, 0.02]] : [[-0.24 * s, y + 0.04 * s, 0], [-0.32 * s, y - 0.06 * s, 0], [-0.33 * s, y - 0.18 * s, 0.02]], (t) => (0.04 - t * 0.015) * s, 6, 6));
};

/** A bird on its feet: a hen, a gull. */
const bird = (body: string, wing: string, beak: string, comb?: string) => (m: Mason) => {
  m.paint('paint', new THREE.SphereGeometry(0.09, 9, 7).scale(1.35, 0.95, 0.85).rotateZ(0.2).translate(0, 0.15, 0), body);
  m.paint('paint', limb([[0.08, 0.18, 0], [0.12, 0.26, 0]], () => 0.036, 6, 2), body);
  m.paint('paint', new THREE.SphereGeometry(0.042, 8, 6).translate(0.13, 0.29, 0), body);
  m.paint('paint', new THREE.ConeGeometry(0.016, 0.06, 5).rotateZ(-Math.PI / 2).translate(0.19, 0.285, 0), beak);
  m.paint('paint', new THREE.ConeGeometry(0.06, 0.16, 5).scale(1, 1, 0.4).rotateZ(1.1).translate(-0.15, 0.21, 0), wing);
  for (const z of [-1, 1]) {
    m.paint('paint', new THREE.SphereGeometry(0.07, 7, 5).scale(1.4, 0.7, 0.3).translate(-0.02, 0.165, z * 0.075), wing);
    m.paint('paint', new THREE.CylinderGeometry(0.007, 0.007, 0.09, 4).translate(0.01, 0.045, z * 0.035), beak);
  }
  if (comb) m.paint('paint', new THREE.BoxGeometry(0.05, 0.035, 0.012).translate(0.13, 0.34, 0), comb);
};

const HEN = bird('#b87440', '#8c5030', '#d8a848', '#c03c2c');
const GULL = bird('#f0efe8', '#9ca6ac', '#d8a030');
const [SLED, GREY] = [
  { s: 0.95, coat: '#5c6068', belly: '#d4d8dc', tail: 'up', ears: 0.055 },
  { s: 0.95, coat: '#8c8478', belly: '#e4dccc', tail: 'up', ears: 0.055 },
] as const;

const herd = ({ put, r }: Stage, build: (m: Mason) => void, at: readonly Spot[]) => at.forEach(([x, y]) => put(x, y, build, { turn: r() * 6.28 }));

/** A village: its beasts, on rock kept flat for them, and what else is built. */
const village = (beasts: ReadonlyArray<readonly [(m: Mason) => void, ...Spot[]]>, build: (s: Stage) => void): SetPiece => ({
  plots: beasts.flatMap(([, ...at]) => at.map(([x, y]) => [Math.floor(x), Math.floor(y), 1, 1] as const)),
  build(s) {
    for (const [b, ...at] of beasts) herd(s, b, at);
    build(s);
  },
});

const MULE = beast({ s: 1.5, coat: '#8c7458', belly: '#d8c8a8', ears: 0.09 });

const [SEA, SUN, FROST, WOOD] = [
  ['#c8553a', '#e8e0cc', '#3f6f8c', '#d8b04a'],
  ['#ff9c40', '#ffcf6a', '#e86a5a', '#6ab0c0', '#c880c8'],
  ['#a83c30', '#d8d0b8', '#2f5a72'],
  ['#ffc860', '#a8e07c', '#7cd8d0'],
] as const;

export const VILLAGE_PIECES: Record<string, SetPiece> = {
  'coast.saltmere': village([[beast({ s: 0.8, coat: '#c8a878', belly: '#efe4cc', tail: 'up' }), [22.4, 2.5]]], (s) => {
    festoon(s, [11.05, 8.05], [18.1, 10.95], flag(SEA), { top: 2.1 });
    festoon(s, [11.05, 10.95], [18.1, 8.05], flag(SEA), { top: 2.1 });
    festoon(s, [14.9, 13.9], [19, 11], float, { top: 1.5, each: 0.22 });
    herd(s, GULL, [[2, 14], [9, 15], [18, 15], [23, 14], [24, 15], [7, 2]]);
  }),
  'coast.gullrest': village([], (s) => {
    festoon(s, [9.1, 2.9], [14, 4], washing(['#e8e0d0', '#8ca4b0', '#c8553a', '#d8c08c']), { top: 1.6, each: 0.34 });
    festoon(s, [8.9, 9.1], [14.1, 10.9], float, { top: 1.7, each: 0.2 });
    festoon(s, [19.1, 7.1], [22.6, 4.1], flag(SEA), { top: 1.9 });
    herd(s, GULL, [[3, 6], [2, 9], [12, 3], [20, 9], [5, 13], [11, 13], [12, 14]]);
    herd(s, HEN, [[9, 7], [10, 6], [10, 5]]);
  }),
  'dunes.sunfold': village([[MULE, [25.4, 10], [25.4, 3.6]], [beast({ s: 0.8, coat: '#e4d8c0', belly: '#b8a480', horns: true }), [3.5, 14.5], [2.3, 15.5], [3.4, 16.4]]], (s) => {
    festoon(s, [6.05, 9.05], [12, 5.1], lamp(SUN), { top: 2.1, each: 0.5, light: 0xffb860 });
    festoon(s, [16.1, 7], [20, 11.9], lamp(SUN), { top: 2.1, each: 0.5, light: 0xffb860 });
    festoon(s, [6.1, 5.9], [9, 8.9], washing(['#c8553a', '#ecdcb4', '#3f7f8a', '#d8982e']), { top: 1.7, each: 0.32 });
    herd(s, HEN, [[16, 11], [17, 12], [4, 13]]);
  }),
  'dunes.lanternhalt': village([[MULE, [2.3, 12.7], [22.5, 4.4], [22.6, 3.2]], [beast({ s: 0.75, coat: '#d8b070', belly: '#f0e0b8', tail: 'up' }), [9.5, 1.5]]], (s) => {
    const top = 2.3;
    // a hundred lanterns, from every wagon to the fire's pole and on
    for (const [x, y] of [[7, 5], [15.9, 4.9], [16, 10.1], [7, 10], [11.5, 3.1], [11.5, 12]] as const) festoon(s, [x, y], [11.95, 8.05], lamp(SUN), { top, each: 0.34, light: 0xffb060 });
  }),
  'rime.hearthhold': village([[beast({ ...SLED, lies: true }), [13.6, 1.6], [14.6, 1.4]], [beast({ s: 0.9, coat: '#e8e4da', belly: '#a8a090', horns: true }), [25.6, 11.6], [26.5, 11.4], [26.5, 12.5]]], (s) => {
    festoon(s, [11.1, 7.1], [11, 11], flag(FROST, 0.34), { top: 2, pole: '#5c4430' });
    festoon(s, [15.1, 7], [15.9, 11], flag(FROST, 0.34), { top: 2, pole: '#5c4430' });
    festoon(s, [18, 7.95], [23.9, 7.95], float, { top: 1.5, each: 0.24 });
    herd(s, HEN, [[9, 10], [10, 11]]);
  }),
  // nine dogs announce you
  'rime.farcamp': village([[beast(SLED), [8.5, 12.4], [7.5, 13.5], [21.5, 4.5], [10.5, 2.5]], [beast(GREY), [9.5, 12.5], [8.5, 13.5], [1.4, 3.5]], [beast({ ...GREY, lies: true }), [22.4, 5.4], [1.4, 4.5]]], (s) => {
    festoon(s, [6, 6.9], [12.6, 5], flag(FROST, 0.3), { top: 1.8, pole: '#5c4430' });
    festoon(s, [11, 9.9], [15, 8.1], float, { top: 1.4, each: 0.2 });
  }),
  'deep.rootfast': village([[beast({ s: 0.8, coat: '#8c5c38', belly: '#e0c8a0', tail: 'up' }), [7.4, 1.5]], [beast({ s: 0.9, coat: '#b8a890', belly: '#e4dcc8', horns: true }), [25.5, 11.5], [26.5, 11.4]]], (s) => {
    festoon(s, [8.05, 8.05], [15, 8.05], lamp(WOOD), { top: 2, each: 0.55, light: 0xffd080 });
    festoon(s, [11, 10.9], [6, 8.1], lamp(WOOD), { top: 2, each: 0.55, light: 0xffd080 });
    festoon(s, [15, 13.9], [19, 11], washing(['#d8ccb0', '#7c8c50', '#a8683c', '#e0d8c0']), { top: 1.6, each: 0.33 });
    herd(s, HEN, [[4, 9], [5, 10], [6, 9], [17, 14]]);
  }),
  'deep.highbough': village([], (s) => {
    festoon(s, [9, 5.95], [14, 5], lamp(WOOD), { top: 2.2, each: 0.5, light: 0xffd080 });
    festoon(s, [15, 12.05], [22, 12.9], lamp(WOOD), { top: 2.1, each: 0.5, light: 0xffd080 });
    festoon(s, [4, 10.1], [9.9, 14], lamp(WOOD), { top: 2.1, each: 0.5, light: 0xffd080 });
    festoon(s, [16, 14.95], [20.9, 14.95], washing(['#d8ccb0', '#7c8c50', '#a8683c']), { top: 1.6, each: 0.33 });
    herd(s, HEN, [[4, 13], [17, 12], [18, 13]]);
  }),
};
