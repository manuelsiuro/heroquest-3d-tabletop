// The Glass Waste's set pieces: a square that is a sundial, a terrace where it is always noon, the furrow of
// something that swims in sand, a nest of lenses.

import * as THREE from 'three';
import type { Mason } from '../../models/buildings';
import { limb, lumpy } from '../../models/nature';
import type { SetPiece, Stage } from '../setPieces';

const TAU = Math.PI * 2;
const [SAND, SHADE] = ['#dcb67e', '#a87a4a'];

/** A tower of cut sandstone, battered, with a bronze sun over its foot and a cap. */
const pylon = (h: number, w = 0.86) => (m: Mason) => {
  m.paint('crag', new THREE.CylinderGeometry(w * 0.52, w * 0.7, h, 4, 5).rotateY(Math.PI / 4).translate(0, h / 2, 0), SAND, SHADE, 0.07);
  m.slab('crag', w * 0.9, 0.14, w * 0.9, 0, h + 0.05, 0, '#e8c890');
  m.slab('crag', w * 1.02, 0.1, w * 1.02, 0, h * 0.62, 0, '#c89a60');
  m.add('bronze', new THREE.ConeGeometry(0.16, 0.42, 4).rotateY(Math.PI / 4).translate(0, h + 0.32, 0));
  for (let s = 0; s < 4; s++) {
    const g = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16).rotateX(Math.PI / 2).translate(0, h * 0.78, w * 0.42);
    m.add('bronze', g.rotateY((s * Math.PI) / 2));
  }
};

/** Flat bronze let into the ground: the dial's hours. */
const inlay = (m: Mason, g: THREE.BufferGeometry) => m.add('bronze', g.rotateX(-Math.PI / 2).translate(0, 0.014, 0));

/** The court: a gnomon as high as a house, the hours let into the paving, a tower on each side of each gate. */
function court({ put, isFloor }: Stage) {
  const [cx, cy] = [13.5, 11.5];
  // the blade slants up from the north to its needle: what it throws is the hour
  put(
    cx,
    9.6,
    (m) => {
      const side = new THREE.Shape([new THREE.Vector2(-2.55, 0), new THREE.Vector2(2.1, 0), new THREE.Vector2(2.1, 3.5), new THREE.Vector2(1.7, 3.5)]);
      m.paint('crag', new THREE.ExtrudeGeometry(side, { depth: 0.34, bevelEnabled: false }).translate(0, 0, -0.17).rotateY(-Math.PI / 2), '#e8c890', SHADE, 0.06);
      m.add('bronze', limb([[0, 0.06, -2.6], [0, 3.6, 1.72], [0, 3.6, 2.14]], () => 0.075, 6, 8));
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.add('bronze', new THREE.TorusGeometry(0.16 + i * 0.05, 0.02, 5, 18).rotateY(Math.PI / 2).translate(s * 0.18, 0.45 + i * 0.52, 0.35 + i * 0.42));
    },
    { reach: 2 },
  );
  // four and twenty hours: a mark to each, a bar to every third; and the two rings they stand on
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const [far, long] = [6.6, i % 3 ? 0.35 : 0.85];
    const [x, y] = [cx + Math.sin(a) * far, cy - Math.cos(a) * far * 0.94];
    if (isFloor(Math.floor(x), Math.floor(y))) put(x, y, (m) => inlay(m, new THREE.PlaneGeometry(i % 3 ? 0.09 : 0.2, long).rotateZ(-a)));
  }
  for (const far of [6, 7.2])
    for (let i = 0; i < 72; i++) {
      const a = ((i + 0.5) / 72) * TAU;
      const [x, y] = [cx + Math.sin(a) * far, cy - Math.cos(a) * far * 0.94];
      if (isFloor(Math.floor(x), Math.floor(y))) put(x, y, (m) => inlay(m, new THREE.PlaneGeometry((far * TAU) / 72 + 0.02, 0.05).rotateZ(-a)));
    }
  for (const [x, y] of [[11.4, 2.5], [15.6, 2.5], [11.4, 22.5], [15.6, 22.5], [3.4, 10.4], [3.4, 14.6], [23.6, 10.4], [23.6, 14.6]]) put(x, y, pylon(2.3), { reach: 1 });
}

/** A sun's mirror on a tall stand, tipped towards what lies before it (+z). */
const tallMirror = (h: number, r: number, tip: number) => (m: Mason) => {
  m.paint('crag', new THREE.CylinderGeometry(0.24, 0.42, h - r * 0.6, 4, 3).rotateY(Math.PI / 4).translate(0, (h - r * 0.6) / 2, 0), SAND, SHADE, 0.07);
  const lean = (g: THREE.BufferGeometry) => g.rotateX(tip).translate(0, h, 0.14);
  m.add('glass', lean(new THREE.CylinderGeometry(r, r, 0.03, 30).rotateX(Math.PI / 2)));
  m.add('bronze', lean(new THREE.TorusGeometry(r, 0.07, 7, 30)));
  for (let i = 0; i < 16; i++) m.add('bronze', lean(new THREE.ConeGeometry(0.05, 0.2, 4).translate(0, r + 0.14, 0).rotateZ((i / 16) * TAU)));
};

/** The terrace at the top of the tower: mirrors in two ranks behind the throne and down both sides, and a sun behind it. */
function terrace({ b, put }: Stage) {
  for (let i = 0; i < 11; i++) {
    const x = 1.6 + i * 2.18;
    put(x, -0.5 - (i % 2) * 1.5, tallMirror(2.5 + (i % 2) * 1.5, 0.82, 0.35), { turn: (12.5 - x) * 0.05 });
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(12.5 + s * (13.8 + (i % 2) * 1.2), 2 + i * 4.2, tallMirror(2.1 + (i % 2) * 1.1, 0.74, 0.35), { turn: (-s * Math.PI) / 2, reach: 1 });
  // the bronze sun his back is to
  put(12.5, 0.45, (m) => {
    const y = 2.1;
    m.add('bronze', new THREE.TorusGeometry(1.05, 0.09, 8, 36).translate(0, y, 0));
    m.add('bronze', new THREE.TorusGeometry(0.62, 0.05, 6, 28).translate(0, y, 0));
    m.add('glass', new THREE.CylinderGeometry(0.58, 0.58, 0.04, 28).rotateX(Math.PI / 2).translate(0, y, 0));
    for (let i = 0; i < 24; i++) m.add('bronze', new THREE.ConeGeometry(0.075, i % 2 ? 0.45 : 0.9, 4).translate(0, i % 2 ? 1.32 : 1.55, 0).rotateZ((i / 24) * TAU).translate(0, y, 0));
    for (const s of [-1, 1]) m.paint('crag', new THREE.CylinderGeometry(0.16, 0.22, 1.3, 8).translate(s * 0.8, 0.65, 0), SAND, SHADE);
  });
  // what lies below: roofs, in the haze
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const [x, y] = [b.w / 2 + Math.cos(a) * (b.w * 0.86), b.h / 2 + Math.sin(a) * (b.h * 0.92)];
    put(x, y, (m) => {
      const [w, d, h] = [1.2 + m.r() * 1.4, 1.2 + m.r() * 1.2, 0.5 + m.r() * 1.1];
      m.slab('crag', w, h, d, 0, h / 2, 0, SAND, [0, a, 0], SHADE);
      if (m.r() < 0.5) m.paint('crag', new THREE.SphereGeometry(Math.min(w, d) * 0.36, 12, 6, 0, TAU, 0, Math.PI / 2).translate(0, h, 0), '#5a9a9c', '#3f7a80');
    });
  }
}

/** The way something as thick as a tower went through the sand: two banks thrown up along a path of points. */
function furrow({ put, isFloor }: Stage, path: ReadonlyArray<readonly [number, number]>) {
  const curve = new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(x, 0, y)));
  const n = Math.round(curve.getLength() * 2.2);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const [p, dir] = [curve.getPointAt(t), curve.getTangentAt(t)];
    for (const s of [-1, 1]) {
      const [x, y] = [p.x - dir.z * s * 1.15, p.z + dir.x * s * 1.15];
      const low = isFloor(Math.floor(x), Math.floor(y));
      put(x, y, (m) => m.paint('crag', lumpy(new THREE.SphereGeometry(0.42, 9, 5, 0, TAU, 0, Math.PI / 2), 0.2, i + 3).scale(1.1, low ? 0.24 : 0.7, 0.62).rotateY(Math.atan2(-dir.z, dir.x)), '#d08a5c', '#a0603c', 0.06));
    }
  }
}

/** The nest: on the far rocks a lens as big as a cartwheel, and round it everything that ever shone. */
function starHouse({ put }: Stage) {
  put(11.5, 4.3, (m) => lens(m, 0.62), { turn: 0.9, y0: 0.9 });
  put(
    22.6,
    2.2,
    (m) => {
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU * 3;
        const at = (k: number, y: number): [number, number, number] => [Math.cos(a + k) * 1.05, y, Math.sin(a + k) * 1.05];
        m.paint('paint', limb([at(0, 0.1 + i * 0.012), at(0.35, 0.24 + i * 0.012), at(0.7, 0.12 + i * 0.012)], () => 0.035, 5, 5), i % 3 ? '#8a6c48' : '#a48a5c', '#4c3826');
      }
      lens(m, 0.95);
      for (let i = 0; i < 16; i++) m.add(i % 3 ? 'bronze' : 'glass', new THREE.IcosahedronGeometry(0.07 + m.r() * 0.05, 0).translate(Math.cos(i * 2.4) * (0.4 + m.r() * 0.5), 0.5, Math.sin(i * 2.4) * (0.4 + m.r() * 0.5)));
      m.lights.push({ x: -0.4, y: 1.4, z: 0.8, color: 0xa8d8ff, intensity: 3, fire: true });
    },
    { turn: -0.6, y0: 0.5, reach: 1 },
  );
}
/** A lens in a ring, on a fork. */
function lens(m: Mason, r: number) {
  const y = r + 0.45;
  for (const s of [-1, 1]) m.add('bronze', limb([[0, 0, 0], [s * r * 0.8, 0.35, 0], [s * (r + 0.09), y, 0]], () => 0.045, 6, 6));
  const tip = (g: THREE.BufferGeometry) => g.rotateX(-0.5).translate(0, y, 0);
  m.add('bronze', tip(new THREE.TorusGeometry(r, 0.06, 7, 30)));
  m.paint('ice', tip(new THREE.SphereGeometry(r * 0.97, 24, 10).scale(1, 1, 0.16)), '#cfeeff', '#7cc0e8');
}

export const DUNES_PIECES: Record<string, SetPiece> = {
  // the kilns' own light, and enough of it to see who tends them
  glasskiln: { setting: { hemi: 0.95, sky: 0xc88a60, keyIntensity: 1.1, fogDensity: 0.013, floor: [1.3, 1.12, 1] } },
  // pale stone, cold and clean: somebody sweeps here
  stilltomb: { setting: { hemi: 0.8, sky: 0x9cb0c4, keyIntensity: 0.9, fogDensity: 0.014, stone: '#98948a', trim: '#6c6860' } },
  dialcourt: { plots: [[11, 7, 5, 6]], build: court },
  // it came down out of the west, went round, and lies in its own track
  'dunes.wyrmtrack': { build: (s) => furrow(s, [[8.5, 17], [8.2, 13], [6.4, 9], [7, 5.4], [11, 3.6], [16, 3.9], [19.8, 6], [19.4, 9.5], [16, 12], [11.6, 11.6]]) },
  'dunes.stargazer': { build: starHouse },
  mirrorfield: { setting: { burning: true } },
  // white noon, whatever the hour: the tower is over the clouds of dust
  noonthrone: {
    setting: {
      burning: true,
      stone: '#c8a070',
      trim: '#8c6238',
      floor: [1.12, 1.02, 0.86],
      rock: '#b08450',
      background: 0xe6cc98,
      fog: 0xe6cc98,
      fogDensity: 0.014,
      sky: 0xfff0d4,
      ground: 0x8c6438,
      hemi: 1.25,
      key: 0xfff0cc,
      keyIntensity: 2.7,
      airColor: 0xffe8b0,
      night: { zenith: 0xc8a468, horizon: 0xf4e0b0, moon: 0xfffbe8 },
      shafts: { per100: 2.6, color: 0xffe6a8 },
    },
    build: terrace,
  },
};
