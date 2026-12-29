// The Frost Marches' set pieces: a fleet the ice took whole, a jarl's hall gone to ice round her, four hundred
// sleepers under a field, a hill with tusks in it, a troll's house of doors, lights that dance.

import * as THREE from 'three';
import type { Board } from '../../../engine/board';
import { radialTexture } from '../../materials';
import type { Mason } from '../../models/buildings';
import { LAND_BUILD } from '../../models/landHouses';
import { limb, lumpy } from '../../models/nature';
import type { Kit } from '../instances';
import type { SetPiece, Stage } from '../setPieces';

const TAU = Math.PI * 2;
const [ICE, DEEP] = ['#d4edf8', '#4a93b8'];

/** A splinter of ice, `h` long, leaning out of its foot by `lean` towards +x and turned by `a`. */
const splinter = (m: Mason, h: number, r: number, lean: number, a: number, x = 0, z = 0) =>
  m.paint('ice', new THREE.CylinderGeometry(r * 0.12, r, h, 5, 2).translate(0, h / 2 - 0.1, 0).rotateZ(-lean).rotateY(a).translate(x, 0, z), ICE, DEEP, 0.1);

/** A comb of ice thrown up along x, highest in the middle. */
const comb = (w: number, h: number) => (m: Mason) => {
  const n = Math.round(w * 3);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    splinter(m, h * (0.35 + 0.65 * Math.cos(t * Math.PI)) * (0.75 + m.r() * 0.4), 0.24 + m.r() * 0.16, t * 0.8 + (m.r() - 0.5) * 0.2, (m.r() - 0.5) * 0.6, t * w, (m.r() - 0.5) * 0.35);
  }
};

/** The nine ships: seven lie on the board, two more in the wall of ice beyond, and a wave that froze as it broke. */
function fleet({ put }: Stage) {
  for (const [x, y, w, turn, tip] of [[9.5, -2.6, 7.4, 0.12, 0.5], [23.5, -2, 6.4, -0.35, 0.35]] as const)
    put(
      x,
      y,
      (m) => {
        LAND_BUILD.frozenship(m, w, 3.6);
        for (let i = 0; i < 9; i++) splinter(m, 1 + m.r() * 1.5, 0.3, (m.r() - 0.5) * 0.7, m.r() * TAU, (i / 8 - 0.5) * w, 1.1 + m.r() * 0.5);
      },
      { y0: tip, turn },
    );
  for (let i = 0; i < 9; i++) {
    const x = 1.5 + i * 3.1;
    put(x, -4.6 + Math.sin(i * 1.3) * 0.7, (m) => {
      // a crest that hangs over
      for (let k = 0; k < 5; k++) {
        const [w, h] = [0.75, 2.7 + Math.sin(i + k) * 0.5];
        const at = (k / 4 - 0.5) * 3;
        m.paint('ice', limb([[at, -0.3, -0.7], [at, h * 0.6, -0.5], [at, h, 0.2], [at, h * 0.86, 0.95], [at, h * 0.66, 1.15]], (t) => w * (0.75 - t * 0.55), 6, 9), ICE, '#3f8db4', 0.08);
        for (let j = 0; j < 2; j++) m.paint('ice', new THREE.ConeGeometry(0.05, 0.4 + m.r() * 0.5, 4).rotateX(Math.PI).translate(at + (m.r() - 0.5) * 0.6, h * 0.62, 1.05 - j * 0.3), '#e4f4fb', '#9ccbe0');
      }
    });
  }
  // cables from hull to hull, stiff with rime
  for (const [x0, y0, x1, y1] of [[10.6, 5, 18.2, 5], [6.6, 9, 11.2, 8], [14.8, 8, 19.3, 9.4], [11.6, 12.6, 16.3, 13]]) {
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    put(cx, cy, (m) => {
      const at = (t: number, sag: number): [number, number, number] => [(x1 - x0) * (t - 0.5), 0.86 - sag, (y1 - y0) * (t - 0.5)];
      m.paint('paint', limb([at(0, 0), at(0.25, 0.3), at(0.5, 0.42), at(0.75, 0.3), at(1, 0)], () => 0.026, 5, 12), '#c4ccce', '#8c969a');
      for (let i = 1; i < 12; i++) {
        const p = at(i / 12, 0.42 * Math.sin((i / 12) * Math.PI));
        m.paint('ice', new THREE.ConeGeometry(0.016, 0.1 + m.r() * 0.14, 4).rotateX(Math.PI).translate(p[0], p[1] - 0.09, p[2]), '#e4f4fb');
      }
    });
  }
}

/** Her hall: a fan of ice behind the seat, taller than the walls. */
function winterHall({ b, put }: Stage) {
  put(13.5, 0.35, (m) => {
    for (let i = 0; i < 17; i++) {
      const t = i / 16 - 0.5;
      splinter(m, 3.5 - Math.abs(t) * 3.2 + (i % 2) * 0.55, 0.27, t * 1.9, 0, t * 1.5, -0.1 + (i % 2) * 0.12);
    }
    m.lights.push({ x: 0, y: 1.9, z: 0.7, color: 0x9cdcff, intensity: 3.2, fire: true });
  });
  for (const [x, w, h] of [[8.6, 1.5, 1.3], [18.4, 1.5, 1.3], [10.6, 1.2, 0.9], [16.4, 1.2, 0.9]]) put(x, 0.3, comb(w, h));
  // out of the rock on every side of the keep, the glacier that holds it
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * TAU;
    const [x, y] = [b.w / 2 + Math.cos(a) * (b.w / 2 + 2.4 + (i % 3)), b.h / 2 + Math.sin(a) * (b.h / 2 + 2.2 + (i % 2) * 1.4)];
    put(x, y, comb(2.6, y > b.h ? 1.2 : 2.6 + (i % 3) * 0.6), { turn: -a + Math.PI / 2, reach: 1 });
  }
}

/** Someone asleep under the ice, seen from above: a head, a body under a cover, frost on it. */
function sleeper(m: Mason, color: string) {
  const flat = (g: THREE.BufferGeometry, y: number, c: string) => m.paint('paint', g.rotateX(-Math.PI / 2).translate(0, y, 0), c, c, 0.05);
  flat(new THREE.CircleGeometry(0.3, 20).scale(0.62, 1.5, 1), 0.006, '#8cbcd2');
  flat(new THREE.CircleGeometry(0.24, 14).scale(0.56, 1.25, 1).translate(0, -0.08, 0), 0.008, color);
  flat(new THREE.CircleGeometry(0.075, 12).translate(0, 0.3, 0), 0.009, '#a4bcc4');
  flat(new THREE.PlaneGeometry(0.22, 0.03).translate(0, 0.12, 0), 0.01, '#9cbccb');
}

/** Rows and rows of them, wherever the ice of the field is clear. */
function dormitory({ b, put, isFloor }: Stage) {
  const covers = ['#5c8298', '#64809a', '#74849a', '#5a8494', '#688c98'];
  for (let y = 2; y < b.h - 2; y++)
    for (let x = 1; x < b.w - 1; x++) {
      if (!isFloor(x, y) || y % 3 === 2) continue;
      for (const k of [0.27, 0.73]) put(x + k, y + 0.5, (m) => (m.r() < 0.86 ? sleeper(m, covers[Math.floor(m.r() * covers.length)]) : undefined));
    }
}

/** A hill of blue ice as big as a barn, and what stands in it as it stood the day it froze. */
function hillOfTusks({ put }: Stage) {
  put(
    13,
    8,
    (m) => {
      const [fur, dark, bone] = ['#6c5240', '#33261e', '#eae0c4'];
      // the beast, a dark shape within: its hump, its head and brow to the south, its tusks well out
      m.paint('paint', lumpy(new THREE.SphereGeometry(1.15, 16, 11), 0.12, 3).scale(0.86, 1, 1.12).translate(0, 1.45, -0.35), fur, dark, 0.14);
      m.paint('paint', lumpy(new THREE.SphereGeometry(0.66, 14, 10), 0.1, 6).scale(0.95, 1.15, 0.9).translate(0, 2, 0.98), fur, dark, 0.14);
      m.paint('paint', limb([[0, 1.75, 1.45], [0, 1.1, 1.75], [0.05, 0.5, 1.72], [0.16, 0.3, 1.95]], (t) => 0.2 - t * 0.12, 8, 9), fur, dark);
      for (const s of [-1, 1]) {
        m.paint('paint', limb([[s * 0.3, 1.5, 1.5], [s * 0.62, 0.75, 2], [s * 0.72, 0.55, 2.7], [s * 0.42, 1.15, 3.1], [s * 0.2, 1.5, 3]], (t) => 0.15 * (1 - t * 0.75), 9, 14), bone, '#a89870', 0.05);
        m.paint('paint', new THREE.CircleGeometry(0.3, 10).scale(0.7, 1.1, 1).rotateY(s * 1.1).translate(s * 0.66, 1.95, 0.85), '#5c4436');
        m.paint('paint', new THREE.SphereGeometry(0.05, 7, 5).translate(s * 0.36, 1.95, 1.48), '#120c08');
        for (const z of [-1, 0.5]) m.paint('paint', new THREE.CylinderGeometry(0.28, 0.34, 1.1, 8).translate(s * 0.55, 0.5, z), fur, dark);
      }
      // the ice about it, broken open where they have been cutting
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * TAU;
        const front = Math.max(0, Math.sin(a));
        splinter(m, (1.5 + m.r() * 1.5) * (1 - front * 0.72), 0.34 + m.r() * 0.16, -0.24, -a, Math.cos(a) * (1.65 + m.r() * 0.2), Math.sin(a) * (1.62 + m.r() * 0.2));
      }
      for (let i = 0; i < 12; i++) m.paint('ice', new THREE.IcosahedronGeometry(0.28 + m.r() * 0.22, 0).scale(1, 0.7, 1).translate((m.r() - 0.5) * 2.6, 2.35 + m.r() * 0.4 - Math.abs(m.r() - 0.5), -0.9 + m.r() * 0.9), '#e8f5fb', '#8cc4de');
    },
    { reach: 3 },
  );
}

/** A door by itself, in its frame: planks of one colour, a ring, sometimes a pane. */
const lostDoor = (color: string, w = 0.56, h = 1.25) => (m: Mason) => {
  m.slab('paint', w, h, 0.07, 0, h / 2, 0, color);
  for (let i = 1; i < 4; i++) m.slab('paint', 0.014, h, 0.08, (i / 4 - 0.5) * w, h / 2, 0, '#2c2019');
  for (const s of [-1, 1]) m.slab('paint', 0.09, h + 0.12, 0.14, s * (w / 2 + 0.04), h / 2, 0, '#4c382a');
  m.slab('paint', w + 0.24, 0.1, 0.16, 0, h + 0.08, 0, '#4c382a');
  for (const y of [0.24, 0.78]) m.add('iron', new THREE.BoxGeometry(w * 0.8, 0.045, 0.09).translate(0, y * h, 0));
  m.add('bronze', new THREE.TorusGeometry(0.05, 0.014, 5, 12).translate(w * 0.3, h * 0.46, 0.055));
};
const DOORS = ['#a83c30', '#8a6a44', '#3f6470', '#5c7440', '#c89a48', '#6c4a6c', '#d8d0bc', '#7c3a2c'];

/** Thirty of them under an arch of rock: stood in rows, leaned, laid for a roof. */
function houseOfDoors({ put, isFloor }: Stage) {
  put(
    13.5,
    3.2,
    (m) => {
      // the arch springs from the rock on both sides of the way
      m.paint('crag', limb([[-5, 0, 0.6], [-4.4, 1.9, 0.3], [-1.8, 3.3, 0], [1.6, 3.35, 0], [4.4, 1.9, 0.3], [5, 0, 0.6]], (t) => 0.95 - Math.sin(t * Math.PI) * 0.35, 9, 20), '#8c9094', '#565c62', 0.12);
      m.paint('paint', limb([[-4.2, 2.6, 0.15], [-1.7, 3.85, -0.05], [1.6, 3.9, -0.05], [4.2, 2.6, 0.15]], (t) => 0.42 - Math.abs(t - 0.5) * 0.4, 8, 14), '#f0f5f9', '#c4d4e2');
    },
    { reach: 4 },
  );
  let n = 0;
  for (let y = 0; y < 8; y++)
    for (let x = 5; x < 22; x++) {
      if (isFloor(x, y)) continue;
      for (const [dx, dy, turn] of [[0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const)
        if (isFloor(x + dx, y + dy) && n < 26) put(x + 0.5 + dx * 0.36, y + 0.5 + dy * 0.36, lostDoor(DOORS[n++ % DOORS.length], 0.5 + (n % 3) * 0.08, 1.1 + (n % 4) * 0.12), { turn: turn + ((n % 3) - 1) * 0.1 });
    }
}

/** Lights come down to dance: pale flames that go round one another over the ice, two by two. */
function dancers(k: Kit, b: Board) {
  const pairs = 7;
  const lights: Array<{ body: THREE.Sprite; pool: THREE.Sprite; n: number; s: number }> = [];
  for (let n = 0; n < pairs; n++)
    for (const s of [-1, 1]) {
      const make = (opacity: number) => {
        const m = new THREE.SpriteMaterial({ map: radialTexture(), color: ['#8ce8ff', '#a8ffd8', '#d0c0ff'][n % 3], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
        k.owned.push(m);
        const sprite = new THREE.Sprite(m);
        sprite.userData.noAO = true;
        k.group.add(sprite);
        return sprite;
      };
      lights.push({ body: make(0.9), pool: make(0.35), n, s });
    }
  return (t: number) => {
    for (const { body, pool, n, s } of lights) {
      // each pair keeps to its place in a ring, and the ring turns
      const ring = (n / pairs) * TAU + t * 0.07;
      const turn = t * (0.7 + (n % 3) * 0.12) + n;
      const [x, z] = [Math.cos(ring) * b.w * 0.4 + Math.cos(turn) * 0.55 * s, Math.sin(ring) * b.h * 0.38 + Math.sin(turn) * 0.55 * s];
      const y = 1.15 + Math.sin(t * 1.3 + n + s) * 0.18;
      body.position.set(x, y, z);
      body.scale.set(0.34, 0.95 + Math.sin(t * 5 + n) * 0.08, 1);
      pool.position.set(x, y, z);
      pool.scale.setScalar(1.7);
    }
  };
}

export const RIME_PIECES: Record<string, SetPiece> = {
  // the wheel stopped, and the lamps in the mill did not: warm wood, and light enough to read a ledger by
  stillmill: { setting: { hemi: 0.85, sky: 0xb09c80, keyIntensity: 0.9, fogDensity: 0.013 } },
  // a church cut into the living ice
  icenave: {
    setting: {
      stone: '#a4c4d8', trim: '#6c94ac', floor: [0.92, 1.02, 1.1], rock: '#8cb4c8', rockGlow: undefined, outside: 'rock',
      background: 0x12283c, fog: 0x1a3850, fogDensity: 0.013, sky: 0x9cccec, ground: 0x1c3040, hemi: 0.95, key: 0xc4e8ff, keyIntensity: 1.2,
      floorOf: { hall: 'sweptice', corridor: 'blueice', cell: 'blueice', crypt: 'packed' },
      marks: { crack: 2, moss: 0, soot: 0, stain: 0, puddle: 0.5, straw: 0, rubble: 0.6 },
    },
  },
  frozenfleet: { build: fleet },
  winterkeep: {
    setting: {
      stone: '#8c9cac',
      trim: '#5c6c7c',
      floor: [0.94, 1.02, 1.12],
      rock: '#9cb4c4',
      rockGlow: undefined,
      outside: 'rock',
      background: 0x1a2c40,
      fog: 0x1e3248,
      fogDensity: 0.016,
      sky: 0x9cc4e4,
      ground: 0x1c2834,
      hemi: 0.95,
      key: 0xc4e0ff,
      keyIntensity: 1.35,
      air: 'flurry',
      airColor: 0xffffff,
      waterTint: 0x2c6480,
      shafts: { per100: 1, color: 0xc4e4ff },
    },
    build: winterHall,
  },
  sleepers: { setting: { thinIce: true }, build: dormitory },
  'rime.mammoth': { plots: [[11, 6, 4, 4]], build: hillOfTusks },
  'rime.trollbridge': { build: houseOfDoors },
  'rime.witchlights': { live: dancers },
};
