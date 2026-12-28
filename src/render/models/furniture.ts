// Procedural furniture: every FurnitureType's build (tables, bookcases, altars, sarcophagi, thrones,
// weapon racks, alchemy benches, cages, braziers, pillars, rubble, wells; the Deep Vaults' own are in
// furnitureMore.ts), built with the geometry kit (kit.ts, kitMaterials.ts) and cached per size and variant.

import * as THREE from 'three';
import type { FurnitureType } from '../../engine/types';
import type { LightAnchor, Prop, Quality, TorchProp } from '../types';
import { WALL_HEIGHT } from '../types';
import { flameFlicker, type FlameSpec, type FlameStyle } from './flame';
import { rng, vnoise } from '../../lib/math';
import { addBone, addCandle, addSkull, box, cached, chipBlock, cyl, extrude, flip, Kit, lathe, mtx, rbox, rock, sphere, T, torus, tube } from './kit';
import { buildBrokenStatue, buildCandelabrum, buildCrateStack, buildFountain } from './furnitureMore';
import { addFlames, finish, shell } from './propShell';

/** Small iron candle dish. */
function addDish(k: Kit, x: number, y: number, z: number, r: number) {
  k.add('iron', T(lathe([[0, 0], [r, 0.002], [r * 1.05, 0.012], [r * 0.9, 0.012], [0, 0.006]], k.seg(8, 12, 16)), x, y, z));
}

interface FurnitureDef {
  /** Builds the parts (long side L along X, short side S, variant v); returns the flames, with a light's position for the lit ones. */
  build(k: Kit, L: number, S: number, v: number): FlameSpec[] | { flames: FlameSpec[]; light: THREE.Vector3 } | void;
  /** Round or square things: built and cached by the short side only. */
  bySide?: boolean;
  /** Spins freely when placed; the others get a tiny yaw jitter. */
  freeYaw?: boolean;
  flameStyle?: FlameStyle;
  /** The light the scene may give it (positioned by `build`). */
  light?: { color: number; intensity: number; flicker: number };
}

/** Every furniture type (a new FurnitureType fails to compile until it has an entry). */
const FURNITURE: Record<FurnitureType, FurnitureDef> = {
  table: { build: buildTable },
  bookcase: { build: buildBookcase },
  altar: { build: buildAltar },
  sarcophagus: { build: buildSarcophagus },
  throne: { build: buildThrone },
  weapon_rack: { build: buildWeaponRack },
  alchemy_bench: { build: buildAlchemy, flameStyle: 'blue' },
  cage: { build: buildCage, freeYaw: true },
  brazier: { build: buildBrazier, bySide: true, freeYaw: true, light: { color: 0xff8a3a, intensity: 2.4, flicker: 0.6 } },
  pillar: { build: buildPillar, bySide: true },
  rubble: { build: buildRubble, freeYaw: true },
  well: { build: buildWell, bySide: true, freeYaw: true },
  // the Deep Vaults' own (furnitureMore.ts)
  fountain: { build: buildFountain, bySide: true, freeYaw: true },
  broken_statue: { build: buildBrokenStatue, bySide: true },
  candelabrum: { build: buildCandelabrum, bySide: true, freeYaw: true, light: { color: 0xffc27a, intensity: 1.4, flicker: 0.35 } },
  crate_stack: { build: buildCrateStack },
  // (only seen when its model did not load)
  fixture: { build: buildRubble, freeYaw: true },
};

/**
 * A piece's build: its footprint rounded (at least 1 by 1) to a long side L and a short side S, the
 * variant its seed picks and its cache key; `turned` when the long side runs along Y; the seeded
 * draw goes on to the yaw jitter.
 */
function furnitureBuild(type: FurnitureType, w: number, h: number, seed: number) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  const L = Math.max(w, h);
  const S = Math.min(w, h);
  const r = rng(seed * 7919 + 17);
  const variant = Math.floor(r() * 3);
  const def = FURNITURE[type];
  const key = def.bySide ? `${type}:${S}:v${variant}` : `${type}:${L}x${S}:v${variant}`;
  return { def, r, turned: h > w, cache: (quality: Quality) => cached(key, quality, (k) => def.build(k, L, S, variant)) };
}

/**
 * Builds the kit parts of these pieces of furniture into the cache now (a big board, at load):
 * the chunk that first holds a kind then only places copies. Only the parts stay.
 */
export function warmFurniture(pieces: Iterable<{ type: FurnitureType; w: number; h: number; seed: number }>, quality: Quality) {
  for (const p of pieces) furnitureBuild(p.type, p.w, p.h, p.seed).cache(quality);
}

/** Footprint-normalised build: long axis along X (the instance rotates when h > w). */
export function createFurniture(type: FurnitureType, w: number, h: number, seed: number, quality: Quality): Prop {
  const { def, r, turned, cache } = furnitureBuild(type, w, h, seed);
  const c = cache(quality);
  const out = c.data;
  const built = shell(c.parts, type);
  addFlames(built, Array.isArray(out) ? out : (out?.flames ?? []), def.flameStyle);
  if (turned) built.inner.rotation.y = Math.PI / 2;
  // a hand-placed feel: tiny yaw jitter (round things spin freely)
  built.inner.rotation.y += def.freeYaw ? r() * Math.PI * 2 : (r() - 0.5) * 0.05;
  if (def.light && out && !Array.isArray(out)) {
    const light: LightAnchor = { position: out.light.clone(), ...def.light };
    built.inner.updateMatrix();
    light.position.applyMatrix4(built.inner.matrix);
    const base = light.intensity;
    const prop = finish(built, (_dt, t) => {
      light.intensity = base * flameFlicker(t, seed * 0.13);
    }) as TorchProp;
    prop.light = light;
    return prop;
  }
  return finish(built);
}

// ---------------------------------------------------------------- table

function buildTable(k: Kit, L: number, S: number, v: number): FlameSpec[] {
  const r = rng(9100 + v * 31 + L * 7 + S);
  const TOP = 0.46;
  const TH = 0.065;
  const len = L * 0.9 - 0.04;
  const wid = Math.min(S * 0.78, 0.86);
  const n = Math.max(3, Math.round(wid / 0.19));
  const pw = wid / n;
  for (let i = 0; i < n; i++) {
    const z = -wid / 2 + pw * (i + 0.5);
    k.add('wood', T(rbox(k, len - r() * 0.04, TH, pw - 0.01, 0.014), (r() - 0.5) * 0.025, TOP - TH / 2 + (r() - 0.5) * 0.006, z, 0, 0, (r() - 0.5) * 0.006), {
      uv: 0.8,
    });
  }
  const tx = len / 2 - 0.24;
  for (const sx of [-1, 1]) {
    const x = sx * tx;
    for (const sz of [-1, 1]) {
      k.add('wood', T(rbox(k, 0.075, 0.47, 0.075, 0.016), x, 0.225, sz * wid * 0.24, -sz * 0.3), { swap: true });
    }
    k.add('wood', T(rbox(k, 0.1, 0.05, wid * 0.82, 0.015), x, 0.025, 0), { uv: 0.8 });
    k.add('wood', T(rbox(k, 0.09, 0.055, wid * 0.9, 0.015), x, TOP - TH - 0.027, 0), { uv: 0.8 });
    k.add('wood', T(rbox(k, 0.03, 0.1, 0.035, 0.006), x + sx * 0.075, 0.17, 0, 0, 0, sx * 0.1));
    // iron end bands wrapping the plank ends
    k.add('blackiron', T(rbox(k, 0.035, TH + 0.014, wid + 0.012, 0.006), sx * (len / 2 - 0.09), TOP - TH / 2, 0));
    for (const sz of [-1, 1]) k.add('iron', T(sphere(0.009, 6, 4), sx * (len / 2 - 0.09), TOP + 0.005, sz * wid * 0.3));
  }
  k.add('wood', T(rbox(k, 2 * tx + 0.1, 0.07, 0.055, 0.015), 0, 0.17, 0), { uv: 0.8 });

  // items on top
  const flames: FlameSpec[] = [];
  const slots = Math.max(2, Math.floor((len - 0.2) / 0.32));
  const pool = ['candles', 'map', 'tankard', 'plate', 'coins', 'tankard', 'book', 'skull', 'candles', 'dagger'];
  // deterministic shuffle by variant
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  if (!pool.slice(0, slots).includes('candles')) pool[0] = 'candles';
  for (let i = 0; i < slots; i++) {
    const x = -len / 2 + 0.2 + ((len - 0.4) * (i + 0.5)) / slots + (r() - 0.5) * 0.06;
    const z = (r() - 0.5) * wid * 0.45;
    const ry = r() * Math.PI * 2;
    addTableItem(k, pool[i], x, TOP, z, ry, r, flames);
  }
  return flames;
}

function addTableItem(k: Kit, item: string, x: number, y: number, z: number, ry: number, r: () => number, flames: FlameSpec[]) {
  switch (item) {
    case 'candles': {
      addDish(k, x, y, z, 0.05);
      const n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const a = ry + (i / n) * Math.PI * 2;
        const d = i === 0 ? 0 : 0.028;
        flames.push(addCandle(k, x + Math.cos(a) * d, y + 0.008, z + Math.sin(a) * d, 0.06 + r() * 0.09, 0.013 + r() * 0.006));
      }
      break;
    }
    case 'map': {
      const g = new THREE.PlaneGeometry(0.4, 0.28, 12, 1);
      g.rotateX(-Math.PI / 2);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i);
        const e = Math.max(0, Math.abs(px) - 0.15);
        p.setY(i, e * e * 9 + 0.003);
        p.setX(i, px - Math.sign(px) * e * e * 4);
      }
      g.computeVertexNormals();
      k.add('mapSheet', T(g, x, y, z, 0, ry, 0), { uv: false });
      break;
    }
    case 'tankard': {
      const m = mtx(x, y, z, 0, ry, 0);
      k.push(m);
      const s = k.seg(8, 12, 16);
      k.add('iron', lathe([[0, 0], [0.04, 0], [0.043, 0.006], [0.041, 0.05], [0.038, 0.09], [0.042, 0.096], [0.036, 0.098], [0.033, 0.03], [0, 0.03]], s));
      k.add('ale', T(cyl(0.034, 0.034, 0.002, s), 0, 0.082, 0));
      k.add('iron', T(torus(0.03, 0.006, 5, 10, Math.PI), 0.04, 0.05, 0, 0, 0, -Math.PI / 2));
      k.pop();
      break;
    }
    case 'plate': {
      const s = k.seg(10, 14, 18);
      k.add('iron', T(lathe([[0, 0], [0.07, 0.002], [0.09, 0.012], [0.095, 0.014], [0, 0.006]], s), x, y, z));
      k.add('paint|#9a6533|0.75|0', T(sphere(0.045, 10, 8), x, y + 0.02, z, 0, ry, 0, 1.3, 0.55, 0.85));
      k.add('paint|#7a2b1a|0.5|0', T(sphere(0.022, 8, 6), x + 0.05 * Math.cos(ry + 1.4), y + 0.028, z + 0.05 * Math.sin(ry + 1.4)));
      break;
    }
    case 'coins': {
      for (let i = 0; i < 7; i++) {
        k.add('gold', T(cyl(0.016, 0.016, 0.005, 8), x, y + 0.003 + i * 0.0052, z, (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06));
      }
      for (let i = 0; i < 5; i++) {
        const a = r() * Math.PI * 2;
        const d = 0.03 + r() * 0.05;
        k.add('gold', T(cyl(0.016, 0.016, 0.005, 8), x + Math.cos(a) * d, y + 0.003, z + Math.sin(a) * d, (r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2));
      }
      k.add('leather|#4a2e1a', T(sphere(0.035, 8, 6), x - 0.05, y + 0.025, z + 0.04, 0, 0, 0, 1, 0.75, 1));
      break;
    }
    case 'book': {
      addClosedBook(k, mtx(x, y, z, 0, ry, 0), r() > 0.5 ? '#5a1e1e' : '#23324a');
      addClosedBook(k, mtx(x, y + 0.042, z, 0, ry + 0.3, 0, 0.85), '#2f3f26');
      break;
    }
    case 'skull': {
      addSkull(k, mtx(x, y, z, 0, ry, 0));
      addDish(k, x + 0.06, y, z + 0.04, 0.03);
      flames.push(addCandle(k, x + 0.06, y + 0.008, z + 0.04, 0.05, 0.012));
      break;
    }
    case 'dagger':
      addDagger(k, mtx(x, y + 0.006, z, 0, ry, 0));
      break;
  }
}

function addClosedBook(k: Kit, m: THREE.Matrix4, color: string) {
  k.push(m);
  const c = `leather|${color}`;
  k.add(c, T(rbox(k, 0.17, 0.008, 0.125, 0.003), 0, 0.004, 0));
  k.add(c, T(rbox(k, 0.17, 0.008, 0.125, 0.003), 0, 0.036, 0));
  k.add(c, T(rbox(k, 0.012, 0.04, 0.125, 0.005), -0.082, 0.02, 0));
  k.add('pages', T(box(0.155, 0.026, 0.115), 0.004, 0.02, 0));
  k.add('gold', T(box(0.002, 0.012, 0.03), -0.089, 0.02, 0));
  k.pop();
}

function addDagger(k: Kit, m: THREE.Matrix4) {
  k.push(m);
  const blade = new THREE.Shape();
  blade.moveTo(-0.012, 0);
  blade.lineTo(0.012, 0);
  blade.quadraticCurveTo(0.016, 0.07, 0.006, 0.12);
  blade.lineTo(0, 0.165);
  blade.lineTo(-0.006, 0.12);
  blade.quadraticCurveTo(-0.016, 0.07, -0.012, 0);
  k.add('blade', T(extrude(blade, 0.006, 0.002, 6, 1), 0, 0, 0, -Math.PI / 2, 0, 0), { uv: 6 });
  k.add('blackiron', T(rbox(k, 0.06, 0.012, 0.012, 0.004), 0, 0.0, 0.004));
  k.add('blackiron', T(sphere(0.007, 6, 4), 0.032, 0, 0.004));
  k.add('blackiron', T(sphere(0.007, 6, 4), -0.032, 0, 0.004));
  k.add('leather|#2a1a12', T(cyl(0.007, 0.0075, 0.06, 6), 0, 0, 0.04, Math.PI / 2));
  k.add('gold', T(sphere(0.011, 8, 6), 0, 0, 0.075));
  k.pop();
}

// ---------------------------------------------------------------- bookcase

const BOOK_COLORS = ['#7a2a24', '#2f4466', '#3f5530', '#6e4a2a', '#4e3852', '#8a6a3a'];

function buildBookcase(k: Kit, L: number, S: number, v: number) {
  const r = rng(4200 + v * 97 + L * 13 + S);
  const W = L * 0.94;
  const D = Math.min(0.46, S * 0.46);
  const H = 1.02;
  const bays = L;
  const bw = W / bays;
  // carcass
  for (let i = 0; i <= bays; i++) {
    const x = -W / 2 + i * bw;
    k.add('wood', T(rbox(k, 0.06, H - 0.04, D, 0.012), x, H / 2, 0), { swap: true });
  }
  k.add('wood', T(rbox(k, W + 0.06, 0.08, D + 0.02, 0.015), 0, 0.04, 0.005));
  k.add('wood', T(rbox(k, W + 0.12, 0.05, D + 0.07, 0.018), 0, H - 0.01, 0.02));
  k.add('wood', T(rbox(k, W + 0.06, 0.035, D + 0.035, 0.012), 0, H - 0.05, 0.01));
  k.add('woodRed', T(box(W, H - 0.06, 0.02), 0, H / 2, -D / 2 + 0.012), { swap: true, uv: 1.4 });
  const shelves = [0.08, 0.31, 0.54, 0.77];
  for (const y of shelves.slice(1)) k.add('wood', T(rbox(k, W - 0.02, 0.03, D - 0.02, 0.008), 0, y, 0.005));
  // iron corner straps
  for (const sx of [-1, 1]) {
    k.add('blackiron', T(rbox(k, 0.08, 0.035, 0.012, 0.004), sx * (W / 2 - 0.01), H - 0.13, D / 2 + 0.004));
    k.add('blackiron', T(rbox(k, 0.08, 0.035, 0.012, 0.004), sx * (W / 2 - 0.01), 0.16, D / 2 + 0.004));
  }
  // books
  const front = D / 2 - 0.035;
  for (let b = 0; b < bays; b++) {
    const x0 = -W / 2 + b * bw + 0.04;
    const x1 = -W / 2 + (b + 1) * bw - 0.04;
    for (let s = 0; s < shelves.length; s++) {
      const y = shelves[s] + 0.015;
      const space = (s + 1 < shelves.length ? shelves[s + 1] : H - 0.07) - y - 0.02;
      let x = x0 + r() * 0.03;
      while (x < x1 - 0.03) {
        const roll = r();
        if (roll < 0.07 && x < x1 - 0.18) {
          // a lying stack
          const n = 2 + Math.floor(r() * 3);
          let yy = y;
          for (let i = 0; i < n; i++) {
            const th = 0.025 + r() * 0.015;
            const bw2 = 0.13 + r() * 0.04;
            k.add(`leather|${BOOK_COLORS[Math.floor(r() * BOOK_COLORS.length)]}`, T(box(bw2, th, 0.17 + r() * 0.04), x + 0.08, yy + th / 2, front - 0.1, 0, (r() - 0.5) * 0.2, 0));
            yy += th;
          }
          x += 0.18;
          continue;
        }
        if (roll < 0.12 && x < x1 - 0.14) {
          // scrolls
          for (let i = 0; i < 3; i++) {
            k.add('parchment', T(cyl(0.018, 0.018, D * 0.75, 8), x + 0.025 + i * 0.038, y + 0.018, 0, Math.PI / 2));
          }
          k.add('parchment', T(cyl(0.018, 0.018, D * 0.75, 8), x + 0.045, y + 0.05, 0, Math.PI / 2));
          k.add('waxRed', T(cyl(0.02, 0.02, 0.012, 8), x + 0.045, y + 0.05, D * 0.37, Math.PI / 2));
          x += 0.14;
          continue;
        }
        if (roll < 0.135 && s > 0 && x < x1 - 0.14) {
          addSkull(k, mtx(x + 0.07, y, front - 0.06, 0, (r() - 0.5) * 0.8, 0, 0.9));
          x += 0.14;
          continue;
        }
        if (roll < 0.17) {
          x += 0.015 + r() * 0.03; // gap
          continue;
        }
        const tw = 0.022 + r() * 0.035;
        const th = Math.min(space, 0.12 + r() * 0.08);
        const td = 0.17 + r() * 0.08;
        const lean = r() < 0.08 ? (r() - 0.5) * 0.5 : 0;
        const col = BOOK_COLORS[Math.floor(r() * BOOK_COLORS.length)];
        const bx = x + tw / 2 + Math.abs(lean) * th * 0.5;
        k.add(`leather|${col}`, T(box(tw, th, td), bx, y + th / 2, front - td / 2 + 0.01, 0, 0, lean), { uv: 4 });
        if (r() < 0.55) {
          k.add('gold', T(box(tw + 0.002, 0.006, 0.004), bx, y + th * 0.78, front + 0.011, 0, 0, lean));
          if (r() < 0.5) k.add('gold', T(box(tw + 0.002, 0.006, 0.004), bx, y + th * 0.25, front + 0.011, 0, 0, lean));
        }
        x += tw + 0.003 + Math.abs(lean) * th;
      }
    }
  }
  // a candle stub and a scroll on top
  if (v !== 1) addSkull(k, mtx(-W / 2 + 0.2 + r() * 0.2, H + 0.015, 0, 0, 0.4, 0, 0.9));
  k.add('parchment', T(cyl(0.02, 0.02, 0.2, 8), W / 2 - 0.2, H + 0.035, 0, 0, 0.3, Math.PI / 2));
}

// ---------------------------------------------------------------- altar (furniture)

function buildAltar(k: Kit, L: number, S: number, v: number): FlameSpec[] {
  const r = rng(5100 + v * 13 + L);
  const len = Math.min(L * 0.85, 1.7);
  const dep = Math.min(S * 0.62, 0.66);
  k.add('stoneBlack', T(chipBlock(k, len + 0.16, 0.08, dep + 0.16, v * 3 + 1, 0.02), 0, 0.04, 0));
  k.add('stoneDark', T(chipBlock(k, len, 0.42, dep, v * 3 + 2, 0.025), 0, 0.29, 0));
  k.add('stoneBlack', T(rbox(k, len + 0.1, 0.075, dep + 0.1, 0.02), 0, 0.535, 0));
  // carved front & back panels with ember runes
  for (const sz of [-1, 1]) {
    const np = Math.max(1, Math.round(len / 0.45));
    for (let i = 0; i < np; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / np;
      k.add('stoneBlack', T(rbox(k, len / np - 0.08, 0.28, 0.03, 0.01), x, 0.29, sz * (dep / 2 + 0.008)));
      for (let j = 0; j < 3; j++) {
        const ry = 0.2 + j * 0.09;
        k.add('emberDim', T(box(0.012, 0.05, 0.006), x + (j - 1) * 0.05, ry + 0.02, sz * (dep / 2 + 0.025), 0, 0, (r() - 0.5) * 0.9));
        k.add('emberDim', T(box(0.03, 0.01, 0.006), x + (j - 1) * 0.05, ry, sz * (dep / 2 + 0.025), 0, 0, (r() - 0.5) * 1.2));
      }
    }
  }
  // cloth runner draped over the middle
  const TOP = 0.573;
  k.add('cloth|#5a1418', T(box(0.32, 0.006, dep + 0.1), 0, TOP + 0.003, 0));
  for (const sz of [-1, 1]) {
    k.add('cloth|#5a1418', T(box(0.32, 0.2, 0.006), 0, TOP - 0.1, sz * (dep / 2 + 0.054)));
    k.add('gold', T(box(0.32, 0.012, 0.008), 0, TOP - 0.19, sz * (dep / 2 + 0.054)));
  }
  // dagger and a bowl
  addDagger(k, mtx(0.02, TOP + 0.01, 0, 0, Math.PI / 2 + (r() - 0.5) * 0.3, 0));
  const bx = len / 2 - 0.32;
  k.add('bronze', T(lathe([[0, 0], [0.04, 0.005], [0.07, 0.04], [0.075, 0.05], [0.065, 0.05], [0.035, 0.012], [0, 0.012]], k.seg(10, 14, 18)), -bx, TOP, 0.05));
  k.add('blood', T(cyl(0.063, 0.063, 0.002, k.seg(10, 14, 18)), -bx, TOP + 0.04, 0.05));
  // candle clusters at both ends
  const flames: FlameSpec[] = [];
  for (const sx of [-1, 1]) {
    const cx = sx * (len / 2 - 0.1);
    k.add('wax', T(cyl(0.07, 0.08, 0.008, 12), cx, TOP + 0.004, 0, 0, 0, 0, 1, 1, 1.4));
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = i === 0 ? 0 : 0.04 + r() * 0.04;
      flames.push(addCandle(k, cx + Math.cos(a) * d * 0.7, TOP + 0.006, Math.sin(a) * d * 1.2, 0.06 + r() * 0.16, 0.014 + r() * 0.008, r() < 0.3 ? 'waxRed' : 'wax'));
    }
  }
  if (v === 2) addSkull(k, mtx(len / 2 - 0.32, TOP, -0.04, 0, -0.3, 0));
  return flames;
}

// ---------------------------------------------------------------- sarcophagus

function buildSarcophagus(k: Kit, L: number, S: number, v: number) {
  const r = rng(6100 + v * 41 + L);
  const len = Math.min(L * 0.9, 1.85);
  const wid = Math.min(S * 0.72, 0.7);
  const body = 'stoneWarm';
  k.add('stoneDark', T(chipBlock(k, len + 0.08, 0.07, wid + 0.08, v + 3, 0.015), 0, 0.035, 0));
  k.add(body, T(chipBlock(k, len, 0.38, wid, v + 4, 0.02), 0, 0.26, 0));
  // raised panels (long sides) and ends
  const np = 3;
  for (const sz of [-1, 1]) {
    for (let i = 0; i < np; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / np;
      k.add('stoneDark', T(rbox(k, len / np - 0.1, 0.24, 0.025, 0.008), x, 0.26, sz * (wid / 2 + 0.006)));
      k.add(body, T(rbox(k, 0.06, 0.06, 0.02, 0.01), x, 0.26, sz * (wid / 2 + 0.02), 0, 0, Math.PI / 4));
    }
  }
  for (const sx of [-1, 1]) k.add('stoneDark', T(rbox(k, 0.025, 0.24, wid - 0.12, 0.008), sx * (len / 2 + 0.006), 0.26, 0));
  // lid, askew in variant 2
  const lidX = v === 2 ? 0.07 : 0;
  const lidZ = v === 2 ? 0.05 : 0;
  const lidR = v === 2 ? 0.07 : 0;
  if (v === 2) k.add('void', T(box(len - 0.08, 0.004, wid - 0.08), 0, 0.452, 0));
  k.push(mtx(lidX, 0, lidZ, 0, lidR, 0));
  k.add(body, T(rbox(k, len + 0.06, 0.06, wid + 0.06, 0.02), 0, 0.48, 0));
  k.add(body, T(rbox(k, len - 0.02, 0.04, wid - 0.04, 0.02), 0, 0.525, 0));
  // effigy: head towards +X
  const E = 'stone|#b3ab9c';
  const y0 = 0.545;
  const s = k.seg(8, 12, 16);
  const hx = len / 2 - 0.17;
  k.add(E, T(rbox(k, 0.14, 0.04, 0.22, 0.02), hx + 0.02, y0 + 0.02, 0)); // pillow
  k.add(E, T(sphere(0.075, s, s - 2), hx, y0 + 0.1, 0, 0, 0, 0, 1.1, 0.95, 0.9)); // head
  k.add(E, T(rbox(k, 0.05, 0.05, 0.13, 0.02), hx + 0.06, y0 + 0.1, 0)); // hood back
  k.add('bronze', T(torus(0.07, 0.01, 5, 16), hx + 0.005, y0 + 0.11, 0, 0, 0, Math.PI / 2 - 0.25, 1, 1, 0.9)); // circlet
  // robe: tapered body from shoulders to feet
  const bodyLen = len - 0.42;
  const robe = cyl(0.12, 0.17, bodyLen, s + 2);
  k.add(E, T(robe, hx - 0.09 - bodyLen / 2, y0 + 0.055, 0, 0, 0, Math.PI / 2, 0.55, 1, 1));
  k.add(E, T(sphere(0.12, s, 6), hx - 0.1, y0 + 0.055, 0, 0, 0, 0, 0.6, 0.5, 1.15)); // shoulders
  // feet
  for (const sz of [-1, 1]) k.add(E, T(rbox(k, 0.05, 0.08, 0.05, 0.02), -len / 2 + 0.24, y0 + 0.08, sz * 0.045));
  // hands on a sword
  const sx = hx - 0.28;
  k.add(E, T(sphere(0.035, 8, 6), sx, y0 + 0.12, -0.03, 0, 0, 0, 1.3, 0.8, 1));
  k.add(E, T(sphere(0.035, 8, 6), sx, y0 + 0.12, 0.03, 0, 0, 0, 1.3, 0.8, 1));
  k.add(E, T(box(0.5, 0.014, 0.04), sx - 0.3, y0 + 0.115, 0)); // blade
  k.add(E, T(box(0.03, 0.022, 0.14), sx - 0.04, y0 + 0.12, 0)); // guard
  k.add(E, T(sphere(0.022, 8, 6), sx + 0.08, y0 + 0.12, 0)); // pommel
  k.pop();
  // chips of fallen stone
  for (let i = 0; i < 3; i++) {
    k.add(body, T(rock(i + v * 5, 0.025 + r() * 0.02, 0, 0.3), (r() - 0.5) * len, 0.015, (r() > 0.5 ? 1 : -1) * (wid / 2 + 0.08 + r() * 0.05)));
  }
}

// ---------------------------------------------------------------- throne

function buildThrone(k: Kit, L: number, S: number, v: number) {
  const r = rng(7100 + v * 5 + L);
  const sc = Math.min(S, 1.6);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  // dais
  k.add('stoneDark', T(chipBlock(k, 0.96, 0.07, 0.96, v + 11, 0.02), 0, 0.035, 0));
  k.add('stoneDark', T(chipBlock(k, 0.78, 0.07, 0.74, v + 12, 0.02), 0, 0.105, -0.06));
  // seat block
  k.add('stoneBlack', T(rbox(k, 0.56, 0.24, 0.46, 0.03), 0, 0.26, -0.08));
  k.add('cloth|#4a1016', T(rbox(k, 0.48, 0.05, 0.4, 0.022), 0, 0.395, -0.07));
  k.add('gold', T(box(0.5, 0.012, 0.012), 0, 0.37, 0.14));
  // back: pointed gable slab
  const back = new THREE.Shape();
  back.moveTo(-0.3, 0);
  back.lineTo(0.3, 0);
  back.lineTo(0.3, 0.82);
  back.lineTo(0.12, 0.96);
  back.lineTo(0, 1.12);
  back.lineTo(-0.12, 0.96);
  back.lineTo(-0.3, 0.82);
  back.closePath();
  k.add('stoneBlack', T(extrude(back, 0.12, 0.02, 2, k.seg(1, 2, 2)), 0, 0.37, -0.28));
  // inset cloth panel with an ember sigil
  const panel = new THREE.Shape();
  panel.moveTo(-0.2, 0);
  panel.lineTo(0.2, 0);
  panel.lineTo(0.2, 0.66);
  panel.lineTo(0, 0.86);
  panel.lineTo(-0.2, 0.66);
  panel.closePath();
  k.add('cloth|#3a0c12', T(extrude(panel, 0.02, 0.005, 2, 1), 0, 0.43, -0.215));
  const sig = 0.43 + 0.5;
  k.add('ember', T(torus(0.06, 0.008, 5, 18), 0, sig, -0.2));
  k.add('ember', T(box(0.012, 0.16, 0.008), 0, sig, -0.2));
  k.add('ember', T(box(0.08, 0.012, 0.008), 0, sig - 0.03, -0.2, 0, 0, 0.5));
  // iron framing along the back edges
  const edge: Array<[number, number, number]> = [
    [-0.31, 0.37, -0.21],
    [-0.31, 1.19, -0.21],
    [-0.13, 1.33, -0.21],
    [0, 1.5, -0.21],
    [0.13, 1.33, -0.21],
    [0.31, 1.19, -0.21],
    [0.31, 0.37, -0.21],
  ];
  k.add('blackiron', tube(edge, 0.016, k.seg(12, 24, 36), k.seg(4, 6, 8)));
  // armrests with skull finials
  for (const sx of [-1, 1]) {
    k.add('stoneBlack', T(rbox(k, 0.09, 0.22, 0.44, 0.025), sx * 0.31, 0.49, -0.08));
    k.add('blackiron', T(rbox(k, 0.11, 0.025, 0.46, 0.01), sx * 0.31, 0.61, -0.08));
    addSkull(k, mtx(sx * 0.31, 0.62, 0.12, 0, 0, 0, 0.8));
  }
  // ember spikes fanning from the crown
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = ((i - (n - 1) / 2) / n) * 1.5;
    const len = i === 2 ? 0.34 : 0.22 + r() * 0.06;
    const bx = Math.sin(a) * 0.1;
    const by = 1.38 + Math.cos(a) * 0.05;
    k.push(mtx(bx, by, -0.22, 0, 0, -a));
    k.add('blackiron', T(cyl(0.004, 0.026, len, k.seg(5, 8, 10)), 0, len / 2, 0));
    k.add('emberHot', T(cyl(0.002, 0.008, len * 0.25, 6), 0, len * 0.88, 0));
    k.pop();
  }
  for (const sx of [-1, 1]) {
    k.push(mtx(sx * 0.31, 1.19, -0.22, 0, 0, -sx * 0.5));
    k.add('blackiron', T(cyl(0.003, 0.022, 0.18, k.seg(5, 8, 10)), 0, 0.09, 0));
    k.add('emberHot', T(cyl(0.002, 0.007, 0.05, 6), 0, 0.16, 0));
    k.pop();
  }
  k.pop();
}

// ---------------------------------------------------------------- weapon rack

function buildWeaponRack(k: Kit, L: number, _S: number, v: number) {
  const r = rng(8100 + v * 19 + L);
  const W = Math.min(L * 0.88, 2.6);
  const s = k.seg(5, 8, 10);
  for (const sx of [-1, 1]) {
    k.add('wood', T(rbox(k, 0.065, 0.86, 0.065, 0.014), sx * W / 2, 0.43, 0), { swap: true });
    k.add('wood', T(rbox(k, 0.08, 0.06, 0.4, 0.015), sx * W / 2, 0.03, 0));
    for (const sz of [-1, 1]) k.add('wood', T(rbox(k, 0.04, 0.2, 0.04, 0.01), sx * W / 2, 0.11, sz * 0.09, sz * 0.75), { swap: true });
    k.add('blackiron', T(rbox(k, 0.075, 0.03, 0.075, 0.006), sx * W / 2, 0.66, 0));
  }
  // base slotted rail (two bars) and top rail with pegs
  k.add('wood', T(rbox(k, W, 0.05, 0.04, 0.012), 0, 0.14, 0.05), { uv: 0.9 });
  k.add('wood', T(rbox(k, W, 0.05, 0.04, 0.012), 0, 0.14, -0.05), { uv: 0.9 });
  k.add('wood', T(rbox(k, W, 0.06, 0.05, 0.014), 0, 0.66, -0.09), { uv: 0.9 });
  k.add('wood', T(rbox(k, W + 0.08, 0.04, 0.08, 0.012), 0, 0.88, 0), { uv: 0.9 });
  const n = Math.max(3, Math.floor((W - 0.12) / 0.16));
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.1 + ((W - 0.2) * i) / (n - 1);
    k.add('woodLight', T(cyl(0.008, 0.008, 0.06, 5), x - 0.06, 0.66, -0.04, Math.PI / 2));
    const kind = (i + v + Math.floor(r() * 2)) % 4;
    const lean = -0.1 - r() * 0.06;
    k.push(mtx(x, 0.14, 0, lean, 0, (r() - 0.5) * 0.06));
    if (kind === 0 || kind === 3) {
      // spear / glaive
      k.add('wood', T(cyl(0.011, 0.013, 0.95, s), 0, 0.42, 0), { swap: true });
      const leaf = new THREE.Shape();
      leaf.moveTo(0, 0);
      leaf.quadraticCurveTo(0.03, 0.06, 0, 0.17);
      leaf.quadraticCurveTo(-0.03, 0.06, 0, 0);
      if (kind === 3) {
        // a curved glaive blade instead
        leaf.moveTo(0, 0);
        leaf.quadraticCurveTo(0.06, 0.08, 0.01, 0.22);
        leaf.quadraticCurveTo(-0.02, 0.1, 0, 0);
      }
      k.add('blade', T(extrude(leaf, 0.008, 0.003, 6, 1), 0, 0.88, 0), { uv: 6 });
      k.add('blackiron', T(cyl(0.016, 0.014, 0.04, s), 0, 0.88, 0));
    } else if (kind === 1) {
      // sword, hilt up
      const blade = new THREE.Shape();
      blade.moveTo(-0.022, 0);
      blade.lineTo(0.022, 0);
      blade.lineTo(0.02, -0.5);
      blade.lineTo(0, -0.56);
      blade.lineTo(-0.02, -0.5);
      blade.closePath();
      k.add('blade', T(extrude(blade, 0.008, 0.003, 2, 1), 0, 0.62, 0), { uv: 6 });
      k.add('blackiron', T(rbox(k, 0.13, 0.018, 0.024, 0.006), 0, 0.625, 0));
      k.add('blackiron', T(sphere(0.012, 6, 4), 0.068, 0.63, 0));
      k.add('blackiron', T(sphere(0.012, 6, 4), -0.068, 0.63, 0));
      k.add('leather|#2a1a12', T(cyl(0.012, 0.013, 0.12, s), 0, 0.695, 0));
      k.add('bronze', T(sphere(0.02, 8, 6), 0, 0.765, 0));
    } else {
      // bearded axe
      k.add('wood', T(cyl(0.013, 0.015, 0.75, s), 0, 0.33, 0), { swap: true });
      const head = new THREE.Shape();
      head.moveTo(0, 0.04);
      head.lineTo(0.06, 0.05);
      head.quadraticCurveTo(0.14, 0.09, 0.16, 0.13);
      head.quadraticCurveTo(0.12, 0.0, 0.17, -0.12);
      head.quadraticCurveTo(0.1, -0.06, 0.06, -0.02);
      head.lineTo(0, -0.03);
      head.closePath();
      k.add('blade', T(extrude(head, 0.016, 0.005, 6, 1), 0, 0.62, 0), { uv: 6 });
      k.add('blackiron', T(cyl(0.02, 0.02, 0.08, s), 0, 0.62, 0));
    }
    k.pop();
  }
  // a round shield leaning on one end
  const shx = (v % 2 ? 1 : -1) * (W / 2 - 0.18);
  k.push(mtx(shx, 0.2, 0.17, -0.35, 0, 0));
  k.add('wood', T(cyl(0.19, 0.19, 0.03, k.seg(12, 20, 28)), 0, 0, 0, Math.PI / 2), { uv: 1.4, swap: true });
  k.add('blackiron', T(torus(0.19, 0.012, 5, k.seg(12, 20, 28)), 0, 0, 0));
  k.add('iron', T(sphere(0.05, 12, 8), 0, 0, 0.012, 0, 0, 0, 1, 1, 0.55));
  k.add('bronze', T(torus(0.11, 0.008, 4, 20), 0, 0, 0.017));
  k.pop();
}

// ---------------------------------------------------------------- alchemy bench

const LIQUIDS = ['glow|#6dff8a|1.8', 'glow|#b48cff|2', 'glow|#ffb347|1.8', 'glow|#ff4d6d|1.6'];

function buildAlchemy(k: Kit, L: number, S: number, v: number): FlameSpec[] {
  const r = rng(9900 + v * 23 + L);
  const len = L * 0.9 - 0.04;
  const dep = Math.min(S * 0.6, 0.62);
  const TOP = 0.46;
  const s = k.seg(8, 12, 16);
  const nP = 3;
  for (let i = 0; i < nP; i++) {
    k.add('wood', T(rbox(k, len, 0.05, dep / nP - 0.008, 0.012), 0, TOP - 0.025, -dep / 2 + (dep * (i + 0.5)) / nP), { uv: 0.8 });
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.add('wood', T(rbox(k, 0.06, TOP - 0.05, 0.06, 0.012), sx * (len / 2 - 0.06), (TOP - 0.05) / 2, sz * (dep / 2 - 0.06)), { swap: true });
    // back shelf uprights
    k.add('wood', T(rbox(k, 0.05, 0.42, 0.05, 0.012), sx * (len / 2 - 0.06), TOP + 0.21, -dep / 2 + 0.04), { swap: true });
  }
  k.add('wood', T(rbox(k, len - 0.06, 0.03, dep - 0.1, 0.01), 0, 0.12, 0), { uv: 0.8 }); // lower shelf
  k.add('wood', T(rbox(k, len, 0.03, 0.16, 0.01), 0, TOP + 0.3, -dep / 2 + 0.07), { uv: 0.8 }); // upper shelf
  k.add('wood', T(rbox(k, len, 0.025, 0.12, 0.01), 0, TOP + 0.43, -dep / 2 + 0.05));

  const liquids = [LIQUIDS[v % 4], LIQUIDS[(v + 1) % 4], LIQUIDS[(v + 2) % 4]];
  const flask = (x: number, y: number, z: number, kind: number, liq: string, sc = 1) => {
    k.push(mtx(x, y, z, 0, 0, 0, sc));
    if (kind === 0) {
      k.add('glass', lathe([[0, 0], [0.03, 0.004], [0.05, 0.03], [0.052, 0.05], [0.045, 0.075], [0.018, 0.095], [0.014, 0.15], [0.018, 0.156]], s));
      k.add(liq, lathe([[0, 0.006], [0.028, 0.009], [0.046, 0.03], [0.047, 0.045], [0, 0.045]], s));
      k.add('paint|#a07a4e|0.8|0', T(cyl(0.013, 0.011, 0.025, 6), 0, 0.16, 0));
    } else if (kind === 1) {
      k.add('glass', lathe([[0, 0], [0.045, 0], [0.047, 0.006], [0.016, 0.09], [0.016, 0.13], [0.02, 0.135]], s));
      k.add(liq, lathe([[0, 0.004], [0.042, 0.004], [0.028, 0.045], [0, 0.045]], s));
    } else {
      k.add('glass', T(cyl(0.016, 0.016, 0.11, s), 0, 0.055, 0));
      k.add(liq, T(cyl(0.013, 0.013, 0.06, s), 0, 0.032, 0));
      k.add('waxRed', T(cyl(0.017, 0.017, 0.012, 6), 0, 0.115, 0));
    }
    k.pop();
  };
  // alembic over a blue burner
  const ax = -len / 2 + 0.22;
  k.add('iron', T(torus(0.07, 0.006, 4, 16), ax, TOP + 0.1, 0.02, Math.PI / 2));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.between('iron', { x: ax + Math.cos(a) * 0.07, y: TOP + 0.1, z: 0.02 + Math.sin(a) * 0.07 }, { x: ax + Math.cos(a) * 0.09, y: TOP, z: 0.02 + Math.sin(a) * 0.09 }, (l) => cyl(0.005, 0.005, l, 4));
  }
  k.add('bronze', T(cyl(0.025, 0.03, 0.03, s), ax, TOP + 0.015, 0.02));
  k.add('bronze', T(lathe([[0, 0], [0.06, 0.01], [0.078, 0.05], [0.062, 0.1], [0.028, 0.12], [0.024, 0.15], [0.042, 0.17], [0.03, 0.2], [0, 0.21]], s), ax, TOP + 0.1, 0.02));
  k.add('bronze', tube([[ax + 0.03, TOP + 0.29, 0.02], [ax + 0.15, TOP + 0.3, 0.03], [ax + 0.26, TOP + 0.2, 0.05], [ax + 0.3, TOP + 0.14, 0.05]], 0.007, k.seg(8, 16, 20), 5));
  flask(ax + 0.3, TOP, 0.05, 0, liquids[0], 0.9);
  // flasks across the bench
  let x = ax + 0.42;
  let i = 0;
  while (x < len / 2 - 0.12) {
    if (r() < 0.25) {
      // mortar & pestle
      k.add('stoneDark', T(lathe([[0, 0], [0.05, 0], [0.055, 0.045], [0.046, 0.05], [0.04, 0.014], [0, 0.014]], s), x, TOP, (r() - 0.3) * 0.15));
      k.add('stoneDark', T(cyl(0.008, 0.013, 0.11, 6), x + 0.02, TOP + 0.06, 0, 0, 0, -0.5));
      x += 0.15;
    } else if (r() < 0.2) {
      addClosedBook(k, mtx(x, TOP, 0.06, 0, r() * 0.6, 0), BOOK_COLORS[Math.floor(r() * 5)]);
      x += 0.2;
    } else {
      flask(x, TOP, (r() - 0.4) * dep * 0.5, Math.floor(r() * 3), liquids[i % 3], 0.85 + r() * 0.4);
      x += 0.1 + r() * 0.06;
      i++;
    }
  }
  // shelf jars and vials
  x = -len / 2 + 0.12;
  while (x < len / 2 - 0.1) {
    flask(x, TOP + 0.315, -dep / 2 + 0.07, 2, liquids[Math.floor(r() * 3)], 0.9 + r() * 0.3);
    x += 0.07 + r() * 0.08;
  }
  // lower shelf: clay jars
  for (let j = 0; j < Math.max(2, L * 2); j++) {
    const jx = -len / 2 + 0.15 + j * ((len - 0.3) / Math.max(1, L * 2 - 1));
    k.add('paint|#7a4a2e|0.8|0', T(lathe([[0, 0], [0.04, 0], [0.055, 0.05], [0.045, 0.1], [0.03, 0.11], [0.032, 0.12], [0, 0.12]], s), jx, 0.135, (r() - 0.5) * 0.1));
  }
  return [{ x: ax, y: TOP + 0.032, z: 0.02, w: 0.05, h: 0.07 }];
}

// ---------------------------------------------------------------- cage

function buildCage(k: Kit, _L: number, S: number, v: number) {
  const r = rng(1300 + v * 7);
  const sc = Math.min(S, 1.5);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const R = 0.33;
  const H = 0.86;
  const bars = k.seg(10, 14, 16);
  const s = k.seg(4, 6, 6);
  k.add('blackiron', T(cyl(R + 0.03, R + 0.04, 0.035, k.seg(12, 20, 28)), 0, 0.0175, 0));
  for (const y of [0.045, 0.45, H]) k.add('blackiron', T(torus(R, y === 0.045 ? 0.018 : 0.012, s, k.seg(16, 24, 32)), 0, y, 0, Math.PI / 2));
  for (let i = 0; i < bars; i++) {
    const a = (i / bars) * Math.PI * 2;
    // the front door bars are bent open in variant 1
    const bend = v === 1 && Math.abs(Math.sin(a / 2 - Math.PI / 4)) < 0.2 ? 0.08 : 0;
    k.add('blackiron', tube([[Math.cos(a) * R, 0.04, Math.sin(a) * R], [Math.cos(a) * (R + bend), 0.45, Math.sin(a) * (R + bend)], [Math.cos(a) * R, H, Math.sin(a) * R]], 0.009, 4, s));
  }
  const arcs = 6;
  for (let i = 0; i < arcs; i++) {
    const a = (i / arcs) * Math.PI * 2;
    const pts: Array<[number, number, number]> = [];
    for (let j = 0; j <= 4; j++) {
      const t = (j / 4) * (Math.PI / 2);
      pts.push([Math.cos(a) * R * Math.cos(t), H + 0.2 * Math.sin(t), Math.sin(a) * R * Math.cos(t)]);
    }
    k.add('blackiron', tube(pts, 0.011, 8, s));
  }
  k.add('blackiron', T(torus(0.04, 0.012, s, 12), 0, H + 0.2, 0, Math.PI / 2));
  k.add('iron', T(torus(0.03, 0.007, s, 12), 0, H + 0.24, 0));
  for (let i = 0; i < 4; i++) k.add('iron', T(torus(0.022, 0.005, 4, 10), 0, H + 0.29 + i * 0.035, 0, 0, (i % 2) * (Math.PI / 2), 0, 1, 1.4, 1));
  // padlock on the door
  k.add('iron', T(rbox(k, 0.05, 0.06, 0.02, 0.008), Math.cos(Math.PI / 2) * R, 0.45, R + 0.02));
  k.add('iron', T(torus(0.018, 0.005, 4, 10, Math.PI), 0, 0.48, R + 0.02));
  // seated skeleton slumped against the back bars
  const bz = -0.12;
  addBone(k, [-0.05, 0.07, bz + 0.02], [0.05, 0.07, bz + 0.02], 0.022); // pelvis
  k.add('bone', T(sphere(0.045, 8, 6), 0, 0.08, bz - 0.01, 0, 0, 0, 1.3, 0.7, 0.8));
  const spine: Array<[number, number, number]> = [
    [0, 0.09, bz - 0.02],
    [0, 0.18, bz - 0.06],
    [0.01, 0.27, bz - 0.08],
    [0.02, 0.34, bz - 0.07],
  ];
  k.add('bone', tube(spine, 0.012, 8, 5));
  for (let i = 0; i < (k.q === 'low' ? 4 : 7); i++) {
    const t = i / 7;
    k.add('bone', T(sphere(0.016, 6, 4), 0.003 + t * 0.017, 0.11 + t * 0.22, bz - 0.04 - t * 0.04));
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.2 + i * 0.035;
    const rr = 0.07 - Math.abs(i - 1.5) * 0.008;
    k.add('bone', T(torus(rr, 0.007, 4, 12, Math.PI * 1.6), 0.012, y, bz - 0.02, Math.PI / 2 + 0.25, 0, Math.PI * 0.7, 1, 0.75, 1));
  }
  addSkull(k, mtx(0.03, 0.36, bz - 0.04, 0.55, 0.3, 0.25, 0.95));
  const arm = v === 2 ? 1 : 0;
  // arms
  addBone(k, [-0.08, 0.32, bz - 0.06], [-0.11, 0.2, bz - 0.0], 0.011);
  addBone(k, [-0.11, 0.2, bz - 0.0], [-0.09, 0.1, bz + 0.08], 0.009);
  if (arm) {
    addBone(k, [0.09, 0.32, bz - 0.06], [0.19, 0.4, bz + 0.05], 0.011);
    addBone(k, [0.19, 0.4, bz + 0.05], [0.26, 0.48, bz + 0.18], 0.009);
  } else {
    addBone(k, [0.09, 0.32, bz - 0.06], [0.12, 0.2, bz + 0.0], 0.011);
    addBone(k, [0.12, 0.2, bz + 0.0], [0.08, 0.09, bz + 0.09], 0.009);
  }
  // legs, knees up
  for (const sx of [-1, 1]) {
    const kx = sx * (0.07 + r() * 0.02);
    addBone(k, [sx * 0.05, 0.07, bz + 0.03], [kx, 0.17, bz + 0.2], 0.014);
    addBone(k, [kx, 0.17, bz + 0.2], [sx * 0.1, 0.03, bz + 0.3], 0.011);
    k.add('bone', T(rbox(k, 0.03, 0.015, 0.06, 0.006), sx * 0.1, 0.045, bz + 0.33));
  }
  k.pop();
}

// ---------------------------------------------------------------- brazier

function buildBrazier(k: Kit, _L: number, S: number, v: number) {
  const r = rng(1500 + v * 3);
  const sc = Math.min(S, 1.6);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const s = k.seg(12, 20, 28);
  // bowl with a lip, inside and out
  k.add('blackiron', lathe([[0, 0.42], [0.08, 0.425], [0.17, 0.46], [0.24, 0.53], [0.27, 0.58], [0.3, 0.6], [0.29, 0.615], [0.255, 0.6], [0.22, 0.56], [0.15, 0.5], [0, 0.48]], s));
  // decorative rim notches
  const notches = k.seg(6, 10, 12);
  for (let i = 0; i < notches; i++) {
    const a = (i / notches) * Math.PI * 2;
    k.add('blackiron', T(rbox(k, 0.04, 0.05, 0.02, 0.006), Math.cos(a) * 0.29, 0.625, Math.sin(a) * 0.29, 0, -a + Math.PI / 2, 0));
  }
  // legs with scroll feet
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const P = (rr: number, y: number): [number, number, number] => [c * rr, y, sn * rr];
    k.add('blackiron', tube([P(0.14, 0.47), P(0.2, 0.36), P(0.2, 0.2), P(0.25, 0.06), P(0.31, 0.03), P(0.33, 0.06), P(0.3, 0.08)], 0.016, k.seg(10, 20, 28), k.seg(4, 6, 8)));
    k.add('blackiron', T(sphere(0.026, 8, 6), ...P(0.2, 0.28)));
  }
  k.add('blackiron', T(torus(0.2, 0.01, 4, k.seg(12, 20, 28)), 0, 0.24, 0, Math.PI / 2));
  // heaped coals: dark lumps with glowing ones between
  const n = k.seg(8, 14, 18);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.2;
    const y = 0.53 + (0.2 - d) * 0.35 + r() * 0.02;
    k.add(i % 3 === 0 ? 'ember' : 'coal', T(rock(i + v * 31, 0.035 + r() * 0.025, 0, 0.3), Math.cos(a) * d, y, Math.sin(a) * d));
  }
  k.add('emberDim', T(sphere(0.21, 12, 6, ), 0, 0.53, 0, 0, 0, 0, 1, 0.25, 1));
  k.pop();
  const flames: FlameSpec[] = [
    { x: 0, y: 0.58 * sc, z: 0, w: 0.26 * sc, h: 0.5 * sc },
    { x: 0.08 * sc, y: 0.57 * sc, z: 0.05 * sc, w: 0.16 * sc, h: 0.3 * sc },
    { x: -0.07 * sc, y: 0.57 * sc, z: -0.06 * sc, w: 0.15 * sc, h: 0.28 * sc },
  ];
  return { flames, light: new THREE.Vector3(0, 0.85 * sc, 0) };
}

// ---------------------------------------------------------------- pillar

function flutedShaft(k: Kit, r0: number, r1: number, h: number, seed: number): THREE.BufferGeometry {
  const radial = k.seg(16, 48, 72);
  const g = new THREE.CylinderGeometry(1, 1, h, radial, k.seg(2, 8, 10), true);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const t = (y + h / 2) / h;
    const ang = Math.atan2(z, x);
    let rad = (r0 + (r1 - r0) * t) * (1 + 0.035 * Math.sin(t * Math.PI));
    if (k.q !== 'low') rad *= 1 - 0.075 * Math.pow(0.5 + 0.5 * Math.cos(ang * 16), 0.6);
    rad *= 1 + (vnoise(Math.cos(ang) * 3 + seed, y * 5, Math.sin(ang) * 3) - 0.5) * 0.06;
    p.setXYZ(i, Math.cos(ang) * rad, y, Math.sin(ang) * rad);
  }
  g.computeVertexNormals();
  return g;
}

function buildPillar(k: Kit, _L: number, S: number, v: number) {
  const sc = Math.min(S, 2);
  const H = WALL_HEIGHT + 0.3;
  k.push(mtx(0, 0, 0, 0, 0, 0, sc, 1, sc));
  const s = k.seg(12, 24, 36);
  k.add('stoneWarm', T(chipBlock(k, 0.62, 0.1, 0.62, v + 21, 0.02), 0, 0.05, 0));
  k.add('stonePale', lathe([[0.28, 0.1], [0.285, 0.115], [0.275, 0.135], [0.235, 0.145], [0.225, 0.165], [0.24, 0.182], [0.215, 0.2], [0.2, 0.2]], s));
  k.add('stonePale', T(flutedShaft(k, 0.2, 0.18, 1.0, v * 3.7), 0, 0.7, 0), { uv: 1.8 });
  k.add('stonePale', lathe([[0.17, 1.2], [0.19, 1.205], [0.192, 1.225], [0.18, 1.235], [0.21, 1.26], [0.26, 1.3], [0.285, 1.33], [0.2, 1.35]], s));
  k.add('stoneWarm', T(chipBlock(k, 0.58, 0.1, 0.58, v + 22, 0.02), 0, H - 0.05, 0));
  if (v === 1) {
    // an iron band with a hanging ring
    k.add('blackiron', T(cyl(0.205, 0.205, 0.03, s, true), 0, 0.85, 0));
    k.add('iron', T(torus(0.05, 0.008, 5, 14), 0, 0.79, 0.21));
  }
  if (v === 2) {
    // fallen chunks at the foot
    const r = rng(41 + v);
    for (let i = 0; i < 3; i++) {
      const a = r() * Math.PI * 2;
      k.add('stonePale', T(rock(i + 5, 0.035 + r() * 0.03, 0, 0.35), Math.cos(a) * 0.38, 0.02, Math.sin(a) * 0.38));
    }
  }
  k.pop();
}

// ---------------------------------------------------------------- rubble

function buildRubble(k: Kit, L: number, S: number, v: number) {
  const r = rng(1700 + v * 59 + L * 3 + S);
  const W = L * 0.85;
  const D = S * 0.85;
  // dust mound
  k.add('stone|#7d766b', T(rock(v + 1, 0.5, k.seg(1, 2, 3), 0.25), 0, -0.02, 0, 0, 0, 0, W * 0.75, 0.16, D * 0.75));
  // masonry blocks
  const nb = Math.round((k.seg(5, 7, 8) * W * D) / 0.7);
  for (let i = 0; i < nb; i++) {
    const w = 0.16 + r() * 0.16;
    const h = 0.08 + r() * 0.08;
    const d = 0.12 + r() * 0.12;
    const x = (r() - 0.5) * W * 0.75;
    const z = (r() - 0.5) * D * 0.75;
    const centre = 1 - Math.min(1, Math.hypot(x / (W / 2), z / (D / 2)));
    const y = h * 0.4 + centre * 0.1 + r() * 0.03;
    k.add(r() < 0.5 ? 'stone' : 'stoneWarm', T(chipBlock(k, w, h, d, i * 7 + v, 0.03), x, y, z, (r() - 0.5) * 0.7, r() * Math.PI, (r() - 0.5) * 0.7));
  }
  // a broken column drum
  if (v !== 1) {
    k.add('stonePale', T(flutedShaft(k, 0.16, 0.16, 0.32, v), (r() - 0.5) * W * 0.3, 0.13, (r() - 0.5) * D * 0.3, 0, r() * Math.PI, Math.PI / 2 + 0.1), { uv: 1.8 });
  }
  // a beam
  if (v === 1) k.add('wood', T(rbox(k, W * 0.8, 0.08, 0.09, 0.01), 0, 0.12, 0, 0.1, 0.5, 0.15));
  // gravel
  const ng = k.seg(8, 18, 26);
  for (let i = 0; i < ng; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.2 + r() * 0.3;
    k.add('stoneWarm', T(rock(i + 100 + v, 0.02 + r() * 0.025, 0, 0.35), Math.cos(a) * d * W, 0.01, Math.sin(a) * d * D));
  }
}

// ---------------------------------------------------------------- well

function buildWell(k: Kit, _L: number, S: number, v: number) {
  const r = rng(1900 + v * 11);
  const sc = Math.min(S, 1.8);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const n = k.seg(8, 11, 13);
  const R = 0.36;
  for (let c = 0; c < 2; c++) {
    for (let i = 0; i < n; i++) {
      const a = ((i + c * 0.5) / n) * Math.PI * 2;
      const len = ((Math.PI * 2 * R) / n) * 0.97;
      const mat = r() < 0.3 ? 'stoneWarm' : 'stone';
      k.add(mat, T(chipBlock(k, len, 0.15, 0.13, i * 5 + c + v * 50, 0.025), Math.cos(a) * R, 0.075 + c * 0.155, Math.sin(a) * R, 0, -a + Math.PI / 2, 0));
    }
  }
  // inner liner (seen from inside) and dark water
  k.add('stoneBlack', flip(T(cyl(0.3, 0.3, 0.3, 16, true), 0, 0.17, 0)));
  k.add('water', T(new THREE.CircleGeometry(0.3, k.seg(12, 20, 28)), 0, 0.2, 0, -Math.PI / 2), { uv: 2 });
  // coping ring, faceted stones
  const cop = lathe([[0.28, 0.31], [0.28, 0.355], [0.3, 0.375], [0.43, 0.375], [0.45, 0.355], [0.45, 0.31]], n * 2).toNonIndexed();
  cop.computeVertexNormals();
  k.add('stonePale', cop);
  // winch frame and a small plank roof
  for (const sx of [-1, 1]) {
    k.add('wood', T(rbox(k, 0.07, 0.98, 0.07, 0.014), sx * 0.47, 0.49, 0), { swap: true });
    k.add('wood', T(rbox(k, 0.07, 0.28, 0.05, 0.01), sx * 0.47, 0.12, 0.08, 0.5), { swap: true });
  }
  k.add('wood', T(rbox(k, 1.04, 0.07, 0.08, 0.014), 0, 0.98, 0), { uv: 0.9 });
  for (const sz of [-1, 1]) {
    k.add('woodRed', T(rbox(k, 1.12, 0.025, 0.34, 0.008), 0, 1.07, sz * 0.14, sz * 0.55), { uv: 1.3 });
  }
  k.add('wood', T(rbox(k, 1.14, 0.05, 0.05, 0.012), 0, 1.15, 0));
  // drum with rope coils and crank
  k.add('wood', T(cyl(0.045, 0.045, 0.86, 10), 0, 0.72, 0, 0, 0, Math.PI / 2), { swap: true });
  for (let i = 0; i < 7; i++) k.add('rope', T(torus(0.05, 0.009, 4, 12), -0.12 + i * 0.022, 0.72, 0, 0, Math.PI / 2, 0));
  k.add('iron', T(cyl(0.012, 0.012, 0.12, 6), 0.55, 0.72, 0, 0, 0, Math.PI / 2));
  k.add('iron', T(box(0.02, 0.15, 0.02), 0.6, 0.66, 0));
  k.add('wood', T(cyl(0.014, 0.014, 0.1, 6), 0.65, 0.59, 0, 0, 0, Math.PI / 2));
  // rope to a hanging bucket
  k.add('rope', T(cyl(0.007, 0.007, 0.2, 5), 0, 0.6, 0.0));
  k.push(mtx(0, 0.4, 0));
  const s = k.seg(8, 12, 16);
  k.add('wood', lathe([[0, 0], [0.06, 0], [0.07, 0.1], [0.064, 0.1], [0.055, 0.012], [0, 0.012]], s), { swap: true });
  k.add('blackiron', T(torus(0.066, 0.005, 4, s), 0, 0.02, 0, Math.PI / 2));
  k.add('blackiron', T(torus(0.07, 0.005, 4, s), 0, 0.085, 0, Math.PI / 2));
  k.add('iron', T(torus(0.07, 0.004, 4, 12, Math.PI), 0, 0.1, 0));
  k.pop();
  // moss tufts at the base
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    k.add('paint|#3d4a24|0.95|0', T(rock(i + 70, 0.04, 0, 0.4), Math.cos(a) * 0.43, 0.01, Math.sin(a) * 0.43, 0, 0, 0, 1.3, 0.35, 1.3));
  }
  k.pop();
}
