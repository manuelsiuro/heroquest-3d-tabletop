// What stands on the land round the boards of the four other lands (biomes.ts OpenAir `dress`), on the
// rock between the paths and beyond the board: stacks and driftwood on the coast, bones and fallen
// columns in the sand, hoodoos, standing stones in the snow, towers of ice, trunks as wide as houses,
// trees on stilts in black water. Built as people's buildings are (Mason), drawn and faded with them.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import { Mason } from '../models/buildings';
import { mushroom, roots, trunk } from '../models/landHouses';
import { limb, lumpy } from '../models/nature';
import type { Raised } from './deadStreets';
import type { Heights } from './landForms';

export type LandDress = 'shore' | 'skerries' | 'dunes' | 'canyon' | 'tundra' | 'glacier' | 'greendeep' | 'mire';

export interface DressGround {
  w: number;
  h: number;
  isFloor(x: number, y: number): boolean;
  /** Taken by what people built. */
  isPlot(x: number, y: number): boolean;
  heightAt: Heights;
  /** Where the water stands, if there is any. */
  water?: number;
}

/** One kind of thing: how it is built, and where it goes. */
interface Thing {
  /** Per hundred tiles that would do. */
  per100: number;
  /** Tiles left clear round it, to the floor and to the next big thing. */
  clear: number;
  /** Only in the water, or only out of it. */
  on?: 'water' | 'land';
  /** How much further than a house it still hides the view (cutaway.ts), by how tall it is. */
  reach?: number;
  build(m: Mason, size: number): void;
}

const TAU = Math.PI * 2;
type P = [number, number, number];

/** A lump of rock standing up: `r` wide, `h` tall, in `rings` uneven courses. */
function stack(m: Mason, x: number, z: number, r: number, h: number, color: string, foot: string, neck = 0.75, sides = 8) {
  const g = new THREE.CylinderGeometry(r * neck, r * 1.1, h, sides, 5);
  const pos = g.attributes.position;
  const [a, b] = [m.r() * 9, m.r() * 9];
  for (let i = 0; i < pos.count; i++) {
    const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const t = Math.atan2(pz, px);
    const k = 1 + Math.sin(py * 5 + a) * 0.1 + Math.sin(t * 3 + b) * 0.12 + Math.sin(t * 5 + py * 3 + a) * 0.07;
    pos.setXYZ(i, px * k, py + (py > h / 2 - 0.01 ? Math.sin(t * 2 + b) * h * 0.05 : 0), pz * k);
  }
  g.computeVertexNormals();
  m.paint('crag', g.rotateZ((m.r() - 0.5) * 0.12).translate(x, h / 2 - 0.15, z), color, foot, 0.1);
}
const cap = (m: Mason, x: number, y: number, z: number, r: number, h: number, color: string, foot = color) =>
  m.paint('crag', lumpy(new THREE.SphereGeometry(r, 10, 4, 0, TAU, 0, Math.PI / 2), 0.16, 1 + Math.floor(m.r() * 99)).scale(1, h / r, 1).translate(x, y, z), color, foot, 0.06);
const boulderAt = (m: Mason, x: number, y: number, z: number, r: number, color: string, foot: string) =>
  m.paint('crag', lumpy(new THREE.IcosahedronGeometry(r, 1), 0.35, 1 + Math.floor(m.r() * 99)).scale(1.15, 0.75, 1).translate(x, y, z), color, foot, 0.1);

/** Ribs in two rows along X, a spine, and a skull at one end: what is left of something vast. */
function carcass(m: Mason, len: number, bone: string, old: string) {
  const n = Math.round(len * 2.6);
  const rise = (t: number) => Math.sin(t * Math.PI * 0.85 + 0.35);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const [x, h] = [(t - 0.5) * len, 0.5 + rise(t) * 0.85];
    for (const s of [-1, 1]) if (m.r() > 0.12) m.paint('paint', limb([[x, h, 0], [x + 0.05, h * 0.92, s * h * 0.45], [x + 0.08, h * 0.45, s * h * 0.66], [x + 0.05, -0.1, s * h * 0.4]], (k) => 0.055 * (1 - k * 0.55), 6, 8), bone, old, 0.07);
  }
  m.paint('paint', limb([0, 0.3, 0.6, 1].map((t): P => [(t - 0.5) * len * 1.15, 0.5 + rise(t) * 0.85, 0]), (t) => 0.09 - Math.abs(t - 0.4) * 0.06, 7, 12), bone, old, 0.1);
  const x = len * 0.68;
  m.paint('paint', lumpy(new THREE.SphereGeometry(0.34, 10, 7), 0.1, 5).scale(1.35, 0.8, 0.9).translate(x, 0.24, 0.06), bone, old, 0.06);
  for (const s of [-1, 1]) {
    m.paint('paint', new THREE.SphereGeometry(0.09, 7, 5).translate(x + 0.16, 0.32, 0.06 + s * 0.22), '#3c2a1c');
    m.paint('paint', limb([[x - 0.16, 0.42, s * 0.2], [x - 0.42, 0.72, s * 0.42], [x - 0.3, 1.08, s * 0.5]], (t) => 0.075 * (1 - t) + 0.012, 6, 7), bone, old);
  }
}

/** A fluted column: standing to `h`, or lying where it fell in its drums. */
function column(m: Mason, h: number, fallen: boolean, stone: string, foot: string) {
  const drum = (g: THREE.BufferGeometry) => m.paint('crag', g, stone, foot, 0.06);
  const fluted = (r: number, len: number) => {
    const g = new THREE.CylinderGeometry(r * 0.94, r, len, 14, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) if (i % 2) pos.setXYZ(i, pos.getX(i) * 0.92, pos.getY(i), pos.getZ(i) * 0.92);
    g.computeVertexNormals();
    return g;
  };
  drum(new THREE.BoxGeometry(0.78, 0.18, 0.78).translate(0, 0.02, 0));
  const n = Math.max(2, Math.round(h / 0.5));
  for (let i = 0; i < n; i++) {
    if (fallen && i > 1) drum(fluted(0.26, 0.46).rotateZ(Math.PI / 2 + (m.r() - 0.5) * 0.3).rotateY(-0.5 + (m.r() - 0.5) * 0.3).translate(0.2 + (i - 1) * 0.52, 0.16, 0.12 + (i - 1) * 0.24));
    else drum(fluted(0.27 - i * 0.008, 0.49).rotateY(m.r()).translate((m.r() - 0.5) * 0.03, 0.34 + i * 0.5, (m.r() - 0.5) * 0.03));
  }
  if (!fallen && h > 2) {
    drum(new THREE.CylinderGeometry(0.4, 0.24, 0.22, 12).translate(0, 0.34 + (n - 0.5) * 0.5 + 0.02, 0));
    drum(new THREE.BoxGeometry(0.8, 0.12, 0.8).rotateY(0.1).translate(0, 0.34 + (n - 0.5) * 0.5 + 0.18, 0));
  }
}

/** A tree on stilts of its own roots, moss hanging from its boughs. */
function stiltTree(m: Mason, size: number) {
  const [bark, low] = ['#5c5440', '#241f18'];
  const [r, h, lift] = [0.13 * size, 2.5 * size, 0.8 * size];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + m.r() * 0.5;
    const out = (0.45 + m.r() * 0.3) * size;
    m.paint('bark', limb([[0, lift + 0.1, 0], [Math.cos(a) * out * 0.55, lift * 0.75, Math.sin(a) * out * 0.55], [Math.cos(a) * out * 0.95, lift * 0.1, Math.sin(a) * out * 0.95], [Math.cos(a) * out, -0.6, Math.sin(a) * out]], (t) => r * (0.6 - t * 0.3), 6, 8), bark, low, 0.12, 0.8);
  }
  const lean = (m.r() - 0.5) * 0.5;
  m.paint('bark', limb([[0, lift - 0.1, 0], [lean * 0.4, h * 0.6, 0.05], [lean, h, 0]], (t) => r * (1.25 - t * 0.6), 9, 8), bark, low, 0.1, 0.8);
  const crown = (x: number, y: number, z: number, s: number) => {
    m.paint('paint', lumpy(new THREE.IcosahedronGeometry(s, s > 0.6 ? 2 : 1), 0.24, 1 + Math.floor(m.r() * 99)).scale(1.2, 0.5, 1.2).translate(x, y, z), '#55663a', '#1f2c1a', 0.1);
    for (let k = 0; k < 6; k++) {
      const [a, d, len] = [m.r() * TAU, s * (0.6 + m.r() * 0.55), (0.35 + m.r() * 0.7) * size];
      m.paint('paint', new THREE.ConeGeometry(0.05 * size, len, 3).rotateX(Math.PI).translate(x + Math.cos(a) * d, y - len * 0.45, z + Math.sin(a) * d), '#5c7044', '#8c9c64');
    }
  };
  crown(lean, h + 0.1, 0, 0.72 * size);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + m.r();
    const tip: P = [lean * 0.7 + Math.cos(a) * 0.85 * size, h * (0.72 + i * 0.08), Math.sin(a) * 0.85 * size];
    m.paint('bark', limb([[lean * 0.6, h * 0.62, 0], [(lean * 0.6 + tip[0]) / 2, tip[1] - 0.05, tip[2] / 2], tip], (t) => r * 0.5 * (1 - t * 0.6), 5, 4), bark, low);
    crown(tip[0], tip[1] + 0.06, tip[2], 0.42 * size);
  }
}

/** A trunk of the great wood, up out of sight: buttress roots, moss, shelves of fungus, ropes of ivy. */
function giant(m: Mason, size: number) {
  const [bark, low] = [['#a08460', '#4c3e2c'], ['#8c7a60', '#443a2c'], ['#a48858', '#544230']][Math.floor(m.r() * 3)];
  const [r, h] = [0.62 * size, 13];
  trunk(m, r, h, bark, low);
  roots(m, 7, r, 0.95 * size, bark, low, 1.15 * size);
  for (let i = 0; i < 7; i++) {
    const [a, y] = [m.r() * TAU, 0.3 + m.r() * 2.6];
    m.paint('paint', lumpy(new THREE.OctahedronGeometry(0.22 * size, 1), 0.3, i + 2).scale(1, 1.7, 1).translate(Math.cos(a) * r * 0.82, y, Math.sin(a) * r * 0.82), '#5c7036', '#34481f', 0.18);
  }
  for (let i = 0; i < 5; i++) {
    const [a, y, s] = [m.r() * TAU, 0.8 + i * 0.32 + m.r() * 0.2, (0.16 + m.r() * 0.16) * size];
    const g = new THREE.CylinderGeometry(s, s * 0.7, 0.06, 8, 1);
    m.paint('paint', g.translate(Math.cos(a) * r * 0.98, y, Math.sin(a) * r * 0.98), '#c49464', '#7c5638', 0.08);
    m.add('gleam', new THREE.CylinderGeometry(s * 0.72, s * 0.5, 0.02, 7, 1, true).translate(Math.cos(a) * r, y - 0.045, Math.sin(a) * r));
  }
  for (let i = 0; i < 4; i++) {
    const a = m.r() * TAU;
    m.paint('paint', limb([0, 1, 2, 3, 4, 5].map((k): P => [Math.cos(a + k * 0.35) * r * 1.02, k * 1.3, Math.sin(a + k * 0.35) * r * 1.02]), () => 0.035, 3, 8), '#6c8c3c', '#4c6030');
  }
}

const THINGS: Record<LandDress, Thing[]> = {
  shore: [
    {
      per100: 5, clear: 1.6, on: 'water', reach: 1,
      // stacks the sea has cut off, pale-topped with birds
      build: (m, s) => {
        for (let i = 0; i < 3; i++) {
          const [x, z, r, h] = [(m.r() - 0.5) * 1.4 * s, (m.r() - 0.5) * 1.4 * s, (0.3 + m.r() * 0.3) * s, (0.8 + m.r() * 1.7) * s];
          stack(m, x, z, r, h, '#b8a684', '#4c4c3e', 0.7);
          cap(m, x, h - 0.2, z, r * 0.72, 0.14, '#8a9a54', '#6c7a44');
        }
      },
    },
    {
      per100: 5, clear: 0.7, on: 'land',
      // driftwood, silver with salt
      build: (m, s) => {
        for (let i = 0; i < 3; i++) {
          const [a, z, len] = [m.r() * 0.7 - 0.3, (i - 1) * 0.2, (0.6 + m.r() * 0.5) * s];
          m.paint('bark', limb([[-len, 0.05, z - a * len], [0, 0.1 + i * 0.03, z], [len, 0.07, z + a * len]], (t) => 0.085 - t * 0.045, 7, 6), '#b8ae9c', '#7c7262');
        }
        m.paint('bark', limb([[0.1, 0.08, 0], [0.25, 0.34, 0.1], [0.5, 0.46, 0.05]], (t) => 0.05 * (1 - t) + 0.01, 5, 5), '#b8ae9c', '#7c7262');
      },
    },
    {
      per100: 6, clear: 0.8, on: 'land',
      build: (m, s) => {
        for (let i = 0; i < 3; i++) boulderAt(m, (m.r() - 0.5) * 0.7, 0.08, (m.r() - 0.5) * 0.7, (0.14 + m.r() * 0.2) * s, '#a89a7e', '#5c5a48');
      },
    },
    {
      per100: 2.5, clear: 0.9, on: 'land',
      // posts of an old jetty, a rope between them
      build: (m) => {
        const tops: P[] = [];
        for (let i = 0; i < 4; i++) {
          const [x, h] = [(i - 1.5) * 0.55, 0.45 + m.r() * 0.35];
          tops.push([x, h - 0.05, 0]);
          m.paint('paint', limb([[x, -0.4, 0], [x + 0.03, h, (m.r() - 0.5) * 0.1]], () => 0.055, 7, 2), '#8c806c', '#3c4038');
          if (i) m.paint('paint', limb([tops[i - 1], [x - 0.27, 0.22, 0], tops[i]], () => 0.016, 4, 6), '#c0aa7c');
        }
      },
    },
  ],
  skerries: [
    {
      per100: 15, clear: 0.95, reach: 0.6,
      // black rock in six-sided pillars, like organ pipes
      build: (m, s) => {
        for (let i = 0; i < 13; i++) {
          const [q, k] = [i % 4, Math.floor(i / 4)];
          const [x, z] = [(q - 1.5 + (k % 2) * 0.5) * 0.3 * s, (k - 1.4) * 0.26 * s];
          const h = (0.35 + m.r() * 0.75 + Math.max(0, 0.9 - Math.hypot(x, z)) * 1.1) * s;
          m.paint('crag', new THREE.CylinderGeometry(0.165 * s, 0.172 * s, h + 0.8, 6).rotateX((m.r() - 0.5) * 0.05).translate(x, h / 2 - 0.4, z), m.r() < 0.3 ? '#767c7c' : '#5a6064', '#22282a', 0.1);
          if (m.r() < 0.3) cap(m, x, h - 0.01, z, 0.14 * s, 0.03, '#dcdcd0');
        }
        for (let i = 0; i < 6; i++) m.paint('paint', new THREE.ConeGeometry(0.09, 0.2, 4).rotateZ((m.r() - 0.5) * 2).translate((m.r() - 0.5) * 1.1 * s, -0.02, (0.35 + m.r() * 0.2) * s), '#5c5a28', '#33361c');
      },
    },
    {
      per100: 7, clear: 1.6, on: 'water', reach: 1.5,
      build: (m, s) => {
        for (let i = 0; i < 2; i++) {
          const [x, z, r, h] = [(m.r() - 0.5) * s, (m.r() - 0.5) * s, (0.35 + m.r() * 0.3) * s, (1 + m.r() * 1.9) * s];
          stack(m, x, z, r, h, '#666c6e', '#23292b', 0.5, 7);
          cap(m, x, h - 0.25, z, r * 0.52, 0.12, '#d8d8cc', '#9ca09a');
        }
      },
    },
    {
      per100: 4, clear: 0.7, on: 'land',
      // a mooring post, rope coiled on it
      build: (m) => {
        m.paint('paint', limb([[0, -0.3, 0], [0.04, 0.6, 0.02]], () => 0.07, 8, 2), '#8c806c', '#3c4038');
        for (const y of [0.3, 0.36, 0.42]) m.paint('paint', new THREE.TorusGeometry(0.085, 0.022, 5, 12).rotateX(Math.PI / 2).translate(0.02, y, 0.01), '#c0aa7c');
        boulderAt(m, 0.25, 0, 0.15, 0.2, '#5c6264', '#2c3234');
      },
    },
  ],
  dunes: [
    { per100: 1.6, clear: 1.7, build: (m) => carcass(m, 3, '#ecdcb8', '#b89868') },
    { per100: 5, clear: 0.9, reach: 0.8, build: (m, s) => column(m, (1 + m.r() * 1.6) * s, m.r() < 0.45, '#e4c89c', '#b08450') },
    {
      per100: 7, clear: 0.7,
      build: (m, s) => {
        for (let i = 0; i < 3; i++) boulderAt(m, (m.r() - 0.5) * 0.8, 0.05, (m.r() - 0.5) * 0.8, (0.14 + m.r() * 0.2) * s, '#c08a50', '#8c5a30');
      },
    },
    {
      per100: 1.2, clear: 1.5, reach: 0.5,
      // a face of stone, sunk to its mouth
      build: (m) => {
        const put = (g: THREE.BufferGeometry, c = '#dcbc8c') => m.paint('crag', g.rotateZ(0.16).rotateX(-0.12), c, '#a87c4c', 0.07);
        put(lumpy(new THREE.SphereGeometry(0.8, 14, 10), 0.06, 4).scale(0.82, 1.1, 0.85).translate(0, 0.35, 0));
        put(new THREE.BoxGeometry(1, 0.12, 0.2).translate(0, 0.72, 0.58));
        put(new THREE.ConeGeometry(0.13, 0.46, 4).rotateY(Math.PI / 4).translate(0, 0.48, 0.68));
        for (const s of [-1, 1]) put(new THREE.SphereGeometry(0.12, 8, 5).scale(1.3, 0.7, 0.6).translate(s * 0.26, 0.58, 0.6), '#94683c');
        put(new THREE.CylinderGeometry(0.72, 0.78, 0.24, 14).translate(0, 1.02, -0.02), '#c8985c');
        put(new THREE.CylinderGeometry(0.5, 0.7, 0.3, 14).translate(0, 1.28, -0.02));
      },
    },
  ],
  canyon: [
    {
      per100: 13, clear: 0.95, reach: 1.2,
      // hoodoos: soft rock under a hard hat
      build: (m, s) => {
        for (let i = 0; i < 2; i++) {
          const [x, z, r] = [(i - 0.5) * 0.7 * s, (m.r() - 0.5) * 0.5, (0.2 + m.r() * 0.12) * s];
          let y = -0.2;
          const n = 4 + Math.floor(m.r() * 4);
          for (let k = 0; k < n; k++) {
            const [w, h] = [r * (1.5 - (k / n) * 0.7) * (k % 2 ? 0.78 : 1.05), (0.24 + m.r() * 0.16) * s];
            m.paint('crag', lumpy(new THREE.CylinderGeometry(w * 0.94, w, h, 9, 1), 0.14, k + 3).translate(x, y + h / 2, z), ['#d08a5c', '#b0603c', '#e0a878'][k % 3], ['#b46c44', '#94482e', '#c88858'][k % 3], 0.06);
            y += h * 0.94;
          }
          m.paint('crag', lumpy(new THREE.CylinderGeometry(r * 1.05, r * 1.4, 0.2 * s, 9), 0.2, 7).translate(x, y + 0.08, z), '#8c4a34', '#6c3424');
        }
      },
    },
    {
      per100: 9, clear: 0.7,
      build: (m, s) => {
        for (let i = 0; i < 4; i++) boulderAt(m, (m.r() - 0.5) * 0.8, 0.05, (m.r() - 0.5) * 0.8, (0.12 + m.r() * 0.2) * s, '#c07a50', '#7c3e28');
      },
    },
    {
      per100: 1.6, clear: 1.7, reach: 1,
      // an arch the wind has worn
      build: (m) =>
        m.paint('crag', limb([[-1, -0.3, 0], [-0.95, 0.9, 0.05], [-0.4, 1.75, 0], [0.4, 1.8, 0.05], [0.95, 1, 0], [1.05, -0.3, 0]], (t) => 0.34 - Math.sin(t * Math.PI) * 0.14 + Math.sin(t * 23) * 0.025, 9, 22), '#d48e60', '#9c4e32', 0.08),
    },
    { per100: 1.2, clear: 1.6, build: (m) => carcass(m, 2.2, '#ecdcc0', '#b88c68') },
  ],
  tundra: [
    {
      per100: 6, clear: 0.9, reach: 0.6,
      // stones somebody stood up, capped with snow
      build: (m, s) => {
        for (let i = 0; i < 1 + Math.floor(m.r() * 3); i++) {
          const [x, z, h] = [(i - 0.6) * 0.5, (m.r() - 0.5) * 0.4, (0.7 + m.r() * 1.1) * s];
          m.paint('crag', lumpy(new THREE.CylinderGeometry(0.13, 0.22, h, 6, 3), 0.16, i + 4).scale(1, 1, 0.62).rotateZ((m.r() - 0.5) * 0.22).translate(x, h / 2 - 0.1, z), '#7c8690', '#4c545c');
          cap(m, x, h - 0.14, z, 0.16, 0.08, '#f2f7fb');
        }
      },
    },
    {
      per100: 11, clear: 0.6,
      // rocks the snow has nearly covered
      build: (m, s) => {
        for (let i = 0; i < 3; i++) {
          const [x, z, r] = [(m.r() - 0.5) * 0.8, (m.r() - 0.5) * 0.8, (0.16 + m.r() * 0.2) * s];
          boulderAt(m, x, 0.04, z, r, '#7c8690', '#4c545c');
          cap(m, x - 0.03, r * 0.42, z, r * 0.92, r * 0.42, '#f2f7fb', '#cfdde8');
        }
      },
    },
    {
      per100: 2.5, clear: 0.8,
      // a cairn, its pole and what is left of the cloths tied to it
      build: (m) => {
        for (let i = 0; i < 6; i++) m.paint('crag', lumpy(new THREE.CylinderGeometry(0.3 - i * 0.04, 0.33 - i * 0.04, 0.13, 7), 0.2, i + 2).rotateY(i).translate((m.r() - 0.5) * 0.04, 0.02 + i * 0.12, 0), '#828c94', '#5c646c');
        m.paint('paint', limb([[0, 0.5, 0], [0.05, 1.7, 0]], () => 0.025, 6, 2), '#7c5c40');
        for (let i = 0; i < 4; i++) m.paint('paint', new THREE.PlaneGeometry(0.36, 0.13, 4, 1).rotateY(0.3 + i * 0.12).rotateZ(-0.2).translate(0.24, 1.6 - i * 0.17, 0), ['#b83c34', '#e0b04c', '#3c6c8c', '#e8e0cc'][i]);
      },
    },
    { per100: 0.9, clear: 1.7, build: (m) => carcass(m, 2.4, '#e4e0d0', '#a4a498') },
  ],
  glacier: [
    {
      per100: 14, clear: 0.95, reach: 1,
      // towers of ice, broken through blue
      build: (m, s) => {
        for (let i = 0; i < 4; i++) {
          const [x, z, r, h] = [(m.r() - 0.5) * 0.9 * s, (m.r() - 0.5) * 0.9 * s, (0.2 + m.r() * 0.22) * s, (0.7 + m.r() * 1.7) * s];
          const g = lumpy(new THREE.CylinderGeometry(r * (0.3 + m.r() * 0.55), r, h, 5, 2), 0.2, i + 3).rotateZ((m.r() - 0.5) * 0.35).rotateX((m.r() - 0.5) * 0.35);
          m.paint('ice', g.translate(x, h / 2 - 0.2, z), '#dcf2fb', '#3a8cba', 0.16);
        }
      },
    },
    {
      per100: 6, clear: 0.8,
      build: (m, s) => {
        for (let i = 0; i < 5; i++) {
          const b = (0.2 + m.r() * 0.3) * s;
          m.paint('ice', new THREE.BoxGeometry(b * 1.3, b, b).rotateY(m.r() * 3).rotateX((m.r() - 0.5) * 0.7).translate((m.r() - 0.5) * 0.8, b * 0.25, (m.r() - 0.5) * 0.8), '#d0ecf8', '#5ca8cc', 0.14);
        }
      },
    },
    {
      per100: 2, clear: 1.5, reach: 1,
      // something of old that the ice took and has not let go: tusks and a great brow in the block
      build: (m) => {
        m.paint('ice', lumpy(new THREE.BoxGeometry(1.5, 1.7, 1.2, 3, 3, 3), 0.12, 6).translate(0, 0.6, -0.2), '#c4e8f6', '#3a86b4', 0.14);
        m.paint('paint', lumpy(new THREE.SphereGeometry(0.5, 10, 8), 0.12, 3).scale(0.9, 1.1, 0.9).translate(0, 0.75, 0.28), '#6c4c38', '#3c2c24', 0.16);
        for (const s of [-1, 1]) m.paint('paint', limb([[s * 0.24, 0.55, 0.62], [s * 0.42, 0.28, 0.95], [s * 0.36, 0.3, 1.3], [s * 0.16, 0.6, 1.42]], (t) => 0.075 * (1 - t) + 0.015, 7, 9), '#ece4cc', '#b8a888');
        m.paint('paint', limb([[0, 0.6, 0.7], [0, 0.2, 0.86], [0.06, -0.1, 0.9]], (t) => 0.12 - t * 0.05, 8, 6), '#6c4c38', '#3c2c24');
      },
    },
  ],
  greendeep: [
    { per100: 10, clear: 1.45, reach: 11, build: (m, s) => giant(m, 1.05 * s) },
    { per100: 6, clear: 0.75, reach: 9, build: (m, s) => giant(m, 0.52 * s) },
    {
      per100: 4, clear: 0.8,
      build: (m, s) => {
        mushroom(m, 0, 0, 0.7 * s, 0.42 * s, '#c8693c', '#8c3b2a', 'gleam', 0.06);
        mushroom(m, 0.36, 0.2, 0.36, 0.2 * s, '#c8693c', '#8c3b2a');
        mushroom(m, -0.3, 0.25, 0.26, 0.15 * s, '#d88a4c', '#94482e');
      },
    },
    {
      per100: 4, clear: 0.8,
      // steps and a stele of the people who were here first
      build: (m) => {
        for (let i = 0; i < 3; i++) m.paint('crag', lumpy(new THREE.BoxGeometry(1.1 - i * 0.26, 0.2, 0.9 - i * 0.2, 2, 1, 2), 0.05, i + 3).translate(0, 0.02 + i * 0.19, -i * 0.1), '#8a9080', '#566050', 0.08);
        m.paint('crag', lumpy(new THREE.BoxGeometry(0.36, 0.95, 0.2, 1, 3, 1), 0.06, 8).rotateZ(0.08).translate(0, 0.95, -0.24), '#949a88', '#5c6654');
        m.add('gleam', new THREE.TorusGeometry(0.09, 0.018, 5, 14).rotateZ(0.08).translate(-0.02, 1.12, -0.13));
        for (let i = 0; i < 4; i++) m.paint('paint', lumpy(new THREE.IcosahedronGeometry(0.14, 1), 0.3, i + 3).scale(1.4, 0.45, 1.2).translate((m.r() - 0.5) * 0.9, 0.12 + m.r() * 0.3, (m.r() - 0.4) * 0.6), '#7d9444', '#4a6030');
      },
    },
  ],
  mire: [
    { per100: 10, clear: 0.95, reach: 2.5, build: (m, s) => stiltTree(m, 1.1 * s) },
    {
      per100: 8, clear: 0.6, reach: 0.4,
      build: (m, s) => {
        const amber = m.r() < 0.4;
        const [c, e, g] = amber ? (['#b87c3c', '#7c4a28', 'window'] as const) : (['#3c7c9c', '#24506c', 'gleam'] as const);
        mushroom(m, 0, 0, 0.9 * s, 0.4 * s, c, e, g, 0.1);
        mushroom(m, 0.3, 0.24, 0.5, 0.22 * s, c, e, g, -0.04);
        mushroom(m, -0.26, 0.2, 0.32, 0.15 * s, c, e, g);
      },
    },
    {
      per100: 6, clear: 0.7,
      // a drowned trunk, moss on its back
      build: (m, s) => {
        m.paint('bark', limb([[-0.9 * s, 0.02, 0.1], [0, 0.1, 0], [0.9 * s, -0.12, 0.05]], (t) => 0.17 - t * 0.05, 9, 7), '#54492f', '#1c1812');
        m.paint('bark', limb([[-0.3, 0.1, 0], [-0.42, 0.45, 0.12], [-0.3, 0.7, 0.2]], (t) => 0.07 * (1 - t) + 0.015, 6, 6), '#54492f', '#1c1812');
        for (let i = 0; i < 5; i++) m.paint('paint', lumpy(new THREE.IcosahedronGeometry(0.12, 1), 0.3, i + 2).scale(1.6, 0.6, 1).translate((i / 4 - 0.5) * 1.3 * s, 0.16 - i * 0.02, 0.02), '#6c8440', '#38502a', 0.18);
        mushroom(m, 0.35, 0.02, 0.32, 0.09, '#b87c3c', '#7c4a28', 'window');
        mushroom(m, 0.47, 0.05, 0.27, 0.06, '#b87c3c', '#7c4a28', 'window');
      },
    },
  ],
};

/** How many of each thing are built. */
const SHAPES = 4;

/** Each land's things in their places, the big ones first; the same board always the same. `share`: 0..1, how much beyond the board. */
export function dressLand(land: LandDress, { w, h, isFloor, isPlot, heightAt, water }: DressGround, beyond: number, share: number, seed: number): Raised[] {
  const r = rng(seed + 6151);
  const out: Raised[] = [];
  /** To the nearest tile that must stay clear, up to 3. */
  const free = (px: number, py: number) => {
    let best = 3;
    for (let y = Math.floor(py) - 3; y <= py + 3; y++)
      for (let x = Math.floor(px) - 3; x <= px + 3; x++) if (isFloor(x, y) || isPlot(x, y)) best = Math.min(best, Math.hypot(Math.max(x - px, 0, px - x - 1), Math.max(y - py, 0, py - y - 1)));
    return best;
  };
  const spots: Array<{ x: number; y: number; free: number }> = [];
  for (let y = -beyond; y < h + beyond; y++)
    for (let x = -beyond; x < w + beyond; x++) {
      const inside = x >= 0 && y >= 0 && x < w && y < h;
      if ((inside && (isFloor(x, y) || isPlot(x, y))) || (!inside && r() > share)) continue;
      const [px, py] = [x + 0.3 + r() * 0.4, y + 0.3 + r() * 0.4];
      spots.push({ x: px, y: py, free: free(px, py) });
    }
  const taken: Array<{ x: number; y: number; clear: number }> = [];
  for (const thing of THINGS[land]) {
    // a few of each are built and stand about turned: nobody sees it, and a phone builds the board in half the time
    const built: Array<ReturnType<Mason['done']>['parts']> = [];
    for (const s of spots) {
      // near the floor a thing may stand closer than its full room, never on it
      if (r() * 100 >= thing.per100 || s.free < thing.clear * 0.62) continue;
      const wet = water !== undefined && heightAt(s.x, s.y) < water - 0.1;
      if (thing.on && wet !== (thing.on === 'water')) continue;
      if (taken.some((t) => Math.hypot(t.x - s.x, t.y - s.y) < (t.clear + thing.clear) * 0.62)) continue;
      taken.push({ x: s.x, y: s.y, clear: thing.clear });
      const nth = taken.length % SHAPES;
      if (!built[nth]) {
        const m = new Mason(Math.floor(r() * 1e6));
        thing.build(m, 0.85 + r() * 0.35);
        built[nth] = m.done().parts;
      }
      const turn = r() * TAU;
      const parts = new Map([...built[nth]].map(([mat, g]) => [mat, g.clone().rotateY(turn)]));
      out.push({ parts, x: s.x, y: s.y, reach: thing.reach });
    }
  }
  return out;
}
