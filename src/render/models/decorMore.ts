// Decor of the Deep Vaults (generated floors only; decor.ts lists them in DECOR but keeps them out
// of the written quests' scatter, so those look as they did). Floor kinds are centred on the
// origin on y = 0 and fit inside a tile; wall kinds have their origin at the wall face at the
// attachment point and reach towards +Z and down, like the others.

import * as THREE from 'three';
import type { Quality } from '../types';
import type { FlameSpec } from './flame';
import { addBone, addCandle, addSkull, cached, chipBlock, cyl, extrude, instance, lathe, mtx, rbox, rock, sphere, T, torus, tube, type Kit } from './kit';
import { cachedGeo, cachedMat, ownTex } from './kitCache';
import { rng } from '../../lib/math';

// ---------------------------------------------------------------- floor: cloth and chalk

const RUGS: Array<[string, string, string]> = [
  ['#5c1d1a', '#c8964a', '#2a120e'],
  ['#1f3048', '#b8a070', '#121a26'],
  ['#3c4a26', '#d0b27a', '#1c2412'],
];

/** A worn woven rug: border, field and a row of lozenges, frayed at its ends. */
export function rugTexture(v: number): THREE.Texture {
  return ownTex(`rug:${v}`, 256, (c, s) => {
    const [field, trim, dark] = RUGS[v];
    const r = rng(5100 + v);
    c.clearRect(0, 0, s, s);
    const y0 = s * 0.16;
    const y1 = s * 0.84;
    c.fillStyle = dark;
    c.fillRect(0, y0, s, y1 - y0);
    c.fillStyle = field;
    c.fillRect(10, y0 + 10, s - 20, y1 - y0 - 20);
    c.strokeStyle = trim;
    c.lineWidth = 4;
    c.strokeRect(18, y0 + 18, s - 36, y1 - y0 - 36);
    // lozenges down the middle
    c.fillStyle = trim;
    for (let i = 0; i < 4; i++) {
      const x = 48 + i * 53;
      const y = s / 2;
      c.beginPath();
      c.moveTo(x, y - 28);
      c.lineTo(x + 18, y);
      c.lineTo(x, y + 28);
      c.lineTo(x - 18, y);
      c.closePath();
      c.fill();
      c.fillStyle = dark;
      c.fillRect(x - 4, y - 4, 8, 8);
      c.fillStyle = trim;
    }
    // fringe at both ends
    c.strokeStyle = trim;
    c.lineWidth = 2;
    for (let x = 6; x < s - 4; x += 7) {
      c.beginPath();
      c.moveTo(x, y0);
      c.lineTo(x + (r() - 0.5) * 3, y0 - 10 - r() * 14);
      c.moveTo(x, y1);
      c.lineTo(x + (r() - 0.5) * 3, y1 + 10 + r() * 14);
      c.stroke();
    }
    // wear and dirt
    for (let i = 0; i < 900; i++) {
      c.fillStyle = r() < 0.6 ? 'rgba(0,0,0,0.18)' : 'rgba(255,240,210,0.06)';
      c.fillRect(r() * s, y0 + r() * (y1 - y0), 2, 1);
    }
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(r() * s, y0 + r() * (y1 - y0), 3 + r() * 6, 0, Math.PI * 2);
      c.fill();
    }
  });
}

/** A chalk circle with runes between its rings and old wax stains (white on clear). */
function chalkTexture(v: number): THREE.Texture {
  return ownTex(`chalk:${v}`, 256, (c, s) => {
    const r = rng(5200 + v);
    const m = s / 2;
    c.clearRect(0, 0, s, s);
    c.strokeStyle = v ? 'rgba(170,40,30,0.85)' : 'rgba(235,230,215,0.85)';
    c.lineCap = 'round';
    const ring = (rad: number, w: number) => {
      c.lineWidth = w;
      c.beginPath();
      // drawn by hand: a little wobble
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const rr = rad + (r() - 0.5) * 2;
        if (i === 0) c.moveTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr);
        else c.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr);
      }
      c.stroke();
    };
    ring(118, 4);
    ring(96, 2.5);
    // a five-pointed figure inside
    c.lineWidth = 3;
    c.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = ((i * 2) / 5) * Math.PI * 2 - Math.PI / 2;
      const x = m + Math.cos(a) * 94;
      const y = m + Math.sin(a) * 94;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    // runes: short strokes between the rings
    c.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const x = m + Math.cos(a) * 107;
      const y = m + Math.sin(a) * 107;
      c.beginPath();
      c.moveTo(x - 4, y - 4);
      c.lineTo(x + 4 * (r() - 0.5), y + 5);
      c.lineTo(x + 5, y - 3 * r());
      c.stroke();
    }
    // scuffs where feet crossed it
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.ellipse(r() * s, r() * s, 10 + r() * 14, 5 + r() * 6, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
  });
}

function flatDecal(key: string, map: THREE.Texture, w: number, d: number, y: number, opts: THREE.MeshStandardMaterialParameters) {
  const geo = cachedGeo(`decor:${key}`, () => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  });
  const m = cachedMat(
    `decor:${key}`,
    () => new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...opts }),
  );
  const mesh = new THREE.Mesh(geo, m);
  mesh.receiveShadow = true;
  return mesh;
}

export function makeRug(inner: THREE.Group, v: number) {
  inner.add(flatDecal(`rug:${v}`, rugTexture(v), 0.66, 0.66, 0.004, { alphaTest: 0.5 }));
}

export function makeRitualCircle(inner: THREE.Group, v: number, q: Quality) {
  inner.add(flatDecal(`chalk:${v}`, chalkTexture(v), 0.72, 0.72, 0.003, { transparent: true, depthWrite: false }));
  // candle stubs burnt down around it, and a bowl at its heart
  instance(
    cached(`decor:ritual_circle:v${v}`, q, (k) => {
      for (let i = 0; i < 5; i++) {
        const a = ((i * 2) / 5) * Math.PI * 2 - Math.PI / 2;
        k.add(i % 2 ? 'waxRed' : 'wax', T(cyl(0.016, 0.019, 0.02 + (i % 3) * 0.012, 7), Math.cos(a) * 0.3, 0.012, Math.sin(a) * 0.3));
      }
      k.add(
        'blackiron',
        lathe(
          [
            [0, 0],
            [0.05, 0.004],
            [0.06, 0.03],
            [0.054, 0.03],
            [0.045, 0.01],
            [0, 0.008],
          ],
          k.seg(8, 12, 14),
        ),
      );
      k.add('coal', T(sphere(0.045, 8, 4), 0, 0.012, 0, 0, 0, 0, 1, 0.2, 1));
    }).parts,
    inner,
  );
}

// ---------------------------------------------------------------- floor: built from parts

/** Pale, red-spotted or glowing mushrooms in a mossy clump. */
export function buildMushrooms(k: Kit, v: number) {
  const r = rng(5300 + v * 11);
  const cap = v === 0 ? 'paint|#cdbb9a|0.7|0' : v === 1 ? 'glow|#7fe0c8|0.9' : 'paint|#8a2a1c|0.6|0';
  k.add('paint|#3d4a24|0.95|0', T(rock(v + 3, 0.16, 1, 0.35), 0, -0.01, 0, 0, 0, 0, 1, 0.12, 1));
  const n = k.seg(5, 7, 9);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.15;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const h = 0.03 + r() * (i === 0 ? 0.12 : 0.07);
    const cr = 0.02 + h * 0.35 + r() * 0.01;
    const lean = (r() - 0.5) * 0.4;
    k.push(mtx(x, 0, z, lean, r() * 6, (r() - 0.5) * 0.4));
    k.add('paint|#d8ccb0|0.8|0', T(cyl(cr * 0.22, cr * 0.3, h, 6), 0, h / 2, 0));
    k.add(
      cap,
      lathe(
        [
          [0, h + cr * 0.55],
          [cr * 0.6, h + cr * 0.45],
          [cr, h + cr * 0.1],
          [cr * 0.95, h],
          [0, h + cr * 0.05],
        ],
        k.seg(7, 9, 12),
      ),
    );
    if (v === 2) for (let s = 0; s < 3; s++) k.add('paint|#e8dcc0|0.7|0', T(sphere(cr * 0.12, 5, 3), Math.cos(s * 2.1) * cr * 0.5, h + cr * 0.42, Math.sin(s * 2.1) * cr * 0.5));
    k.pop();
  }
}

/** A heap of bones over a mound of grave dirt, skulls on top. */
export function buildBoneHeap(k: Kit, v: number) {
  const r = rng(5400 + v * 7);
  k.add('stone|#5e554a', T(rock(v + 9, 0.26, 1, 0.3), 0, -0.02, 0, 0, 0, 0, 1, 0.38, 1));
  const n = k.seg(8, 12, 15);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.24;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const y = 0.08 * (1 - d / 0.26) + 0.01;
    const yaw = r() * Math.PI;
    const len = 0.08 + r() * 0.08;
    addBone(
      k,
      [x - (Math.cos(yaw) * len) / 2, y, z - (Math.sin(yaw) * len) / 2],
      [x + (Math.cos(yaw) * len) / 2, y + (r() - 0.5) * 0.04, z + (Math.sin(yaw) * len) / 2],
      0.008 + r() * 0.004,
    );
  }
  addSkull(k, mtx(0.02, 0.07, 0, -0.2, r() * 6, 0.1, 1));
  if (v === 1) addSkull(k, mtx(-0.15, 0.02, 0.1, 0.3, r() * 6, 0.4, 0.9));
  for (let i = 0; i < 2; i++) k.add('bone', T(torus(0.05, 0.005, 4, 10, Math.PI * 0.8), (r() - 0.5) * 0.3, 0.03, (r() - 0.5) * 0.3, Math.PI / 2 + 0.3, 0, r() * 6, 1, 0.6, 1));
}

/** A toppled column: two drums and the capital, chips round them. */
export function buildFallenColumn(k: Kit, v: number) {
  const r = rng(5500 + v * 5);
  const s = k.seg(8, 14, 18);
  k.add('stonePale', T(cyl(0.12, 0.125, 0.42, s), -0.08, 0.12, 0, 0, 0.2, Math.PI / 2), { uv: 1.8 });
  k.add('stonePale', T(cyl(0.115, 0.12, 0.22, s), 0.24, 0.115, 0.14, 0, -0.5 + v * 0.4, Math.PI / 2 - 0.05), { uv: 1.8 });
  k.add('stoneWarm', T(chipBlock(k, 0.3, 0.09, 0.3, v + 51, 0.02), -0.2, 0.05, -0.2, 0.1, 0.4, 0.05));
  for (let i = 0; i < k.seg(3, 5, 7); i++) {
    const a = r() * Math.PI * 2;
    k.add('stonePale', T(rock(i + 60, 0.02 + r() * 0.02, 0, 0.35), Math.cos(a) * 0.3, 0.012, Math.sin(a) * 0.3));
  }
}

/** Grain sacks, tied at the neck; one spilt in variant 2. */
export function buildSacks(k: Kit, v: number) {
  const r = rng(5600 + v * 3);
  const sack = (x: number, z: number, s: number, tipped: boolean, cloth: string) => {
    k.push(mtx(x, 0, z, tipped ? Math.PI / 2 - 0.2 : 0, r() * 6, 0, s));
    k.add(cloth, T(sphere(0.12, k.seg(7, 10, 12), 7), 0, tipped ? 0.0 : 0.11, 0, 0, 0, 0, 1, 1.15, 0.9));
    k.add(cloth, T(cyl(0.035, 0.05, 0.06, 7), 0, tipped ? 0.13 : 0.24, 0));
    k.add('rope', T(torus(0.04, 0.008, 4, 10), 0, tipped ? 0.12 : 0.235, 0, Math.PI / 2));
    k.pop();
  };
  sack(0, 0, 1, false, 'cloth|#8a7550');
  if (v >= 1) sack(0.2, 0.1, 0.85, false, 'cloth|#6e5c40');
  if (v === 2) {
    sack(-0.16, 0.12, 0.8, true, 'cloth|#7d6a48');
    for (let i = 0; i < k.seg(6, 12, 16); i++) k.add('paint|#c8a860|0.9|0', T(rock(i + 70, 0.012, 0, 0.3), -0.25 + r() * 0.12, 0.006, 0.2 + r() * 0.12));
  }
}

// ---------------------------------------------------------------- wall kinds

const CRESTS: Array<[string, string]> = [
  ['paint|#5a1418|0.6|0', 'gold'],
  ['paint|#1b2340|0.6|0', 'bronze'],
  ['paint|#25252b|0.6|0', 'iron'],
];

/** A painted shield on the wall with two spears crossed behind it. */
export function buildShieldCrest(k: Kit, v: number) {
  const [field, metal] = CRESTS[v];
  // spears first, behind the shield
  for (const sx of [-1, 1]) {
    k.push(mtx(0, -0.2, 0.02, 0, 0, sx * (Math.PI / 4)));
    k.add('wood', T(cyl(0.008, 0.008, 0.6, 6), 0, 0, 0));
    k.add('blade', T(new THREE.ConeGeometry(0.02, 0.07, 4), 0, 0.33, 0));
    k.pop();
  }
  // the heater shield: flat top, curved sides to a point
  const sh = new THREE.Shape();
  sh.moveTo(-0.14, 0);
  sh.lineTo(0.14, 0);
  sh.quadraticCurveTo(0.15, -0.2, 0, -0.34);
  sh.quadraticCurveTo(-0.15, -0.2, -0.14, 0);
  k.add(field, T(extrude(sh, 0.025, 0.006, 8, 1), 0, -0.04, 0.05));
  k.add(metal, T(torus(0.03, 0.008, 4, 10), 0, -0.16, 0.066));
  k.add(metal, T(sphere(0.025, 8, 5), 0, -0.16, 0.066, 0, 0, 0, 1, 1, 0.6));
  k.add(metal, T(rbox(k, 0.29, 0.02, 0.03, 0.006), 0, -0.04, 0.052));
  k.add('blackiron', T(rbox(k, 0.05, 0.05, 0.012, 0.004), 0, -0.02, 0.006));
}

/** An iron wall sconce with one or two candles (lit). */
export function buildSconce(k: Kit, v: number): FlameSpec[] {
  const flames: FlameSpec[] = [];
  k.add('blackiron', T(rbox(k, 0.08, 0.16, 0.012, 0.004), 0, -0.02, 0.006));
  k.add('blackiron', T(sphere(0.014, 6, 4), 0, 0.06, 0.012));
  const arms = v === 0 ? [0] : [-0.1, 0.1];
  for (const x of arms) {
    k.add(
      'blackiron',
      tube(
        [
          [0, -0.07, 0.012],
          [x * 0.5, -0.08, 0.07],
          [x, -0.04, 0.12],
        ],
        0.006,
        8,
        4,
      ),
    );
    k.add(
      'blackiron',
      lathe(
        [
          [0, 0],
          [0.035, 0.002],
          [0.038, 0.014],
          [0.032, 0.014],
          [0, 0.006],
        ],
        k.seg(8, 10, 12),
      ).translate(x, -0.04, 0.12),
    );
    flames.push(addCandle(k, x, -0.03, 0.12, 0.07 + Math.abs(x) * 0.2, 0.013));
  }
  return flames;
}

/** A stone shelf on brackets holding skulls (a candle stub among them in variant 1). */
export function buildSkullNiche(k: Kit, v: number) {
  const r = rng(5700 + v);
  k.add('stoneWarm', T(chipBlock(k, 0.46, 0.04, 0.15, v + 81, 0.01), 0, 0, 0.075));
  for (const sx of [-1, 1]) k.add('stoneWarm', T(chipBlock(k, 0.04, 0.12, 0.1, v + 82 + sx, 0.01), sx * 0.17, -0.08, 0.05));
  const n = v === 0 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const x = n === 3 ? (i - 1) * 0.14 : (i - 0.5) * 0.26;
    addSkull(k, mtx(x, 0.02, 0.07, 0, (r() - 0.5) * 0.5, 0, 0.9));
  }
  if (v === 1) k.add('wax', T(cyl(0.016, 0.019, 0.05, 7), 0, 0.045, 0.08));
  // a bone or two hanging over the edge
  addBone(k, [0.12, 0.03, 0.13], [0.2, 0.015, 0.16], 0.008);
}

/** Roots that broke through the vault, creeping down the wall. */
export function buildRoots(k: Kit, v: number) {
  const r = rng(5800 + v * 13);
  const n = 3 + v;
  for (let i = 0; i < n; i++) {
    let x = (r() - 0.5) * 0.4;
    let y = 0;
    let z = 0.015;
    let rad = 0.018 + r() * 0.01;
    const len = 0.35 + r() * 0.5;
    const steps = k.seg(3, 4, 6);
    for (let sIdx = 0; sIdx < steps; sIdx++) {
      const nx = x + (r() - 0.5) * 0.12;
      const ny = y - len / steps;
      const nz = 0.015 + r() * 0.03;
      k.add(
        'paint|#5c4330|0.9|0',
        tube(
          [
            [x, y, z],
            [(x + nx) / 2 + (r() - 0.5) * 0.04, (y + ny) / 2, (z + nz) / 2 + 0.01],
            [nx, ny, nz],
          ],
          rad,
          4,
          5,
        ),
      );
      // a hair root now and then
      if (r() < 0.5)
        k.add(
          'paint|#6a5038|0.9|0',
          tube(
            [
              [nx, ny, nz],
              [nx + (r() - 0.5) * 0.1, ny - 0.04, nz + 0.02],
              [nx + (r() - 0.5) * 0.14, ny - 0.1, nz + 0.01],
            ],
            rad * 0.35,
            3,
            3,
          ),
        );
      x = nx;
      y = ny;
      z = nz;
      rad *= 0.78;
    }
  }
  // earth spilling from the crack they came through
  k.add('stone|#4a4034', T(rock(v + 2, 0.12, 1, 0.4), 0, -0.04, 0.02, 0, 0, 0, 1.6, 0.35, 0.5));
}
