// The iron chandelier: hanging over its tile, or crashed on it with its candles scattered.

import * as THREE from 'three';
import type { ParticlePool } from '../fx/particles';
import type { LightAnchor, Quality } from '../types';
import { flameFlicker, type FlameSpec } from './flame';
import { addCandle, box, cached, cyl, instance, type Kit, lathe, T, torus } from './kit';
import { rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { base, budget, disposeBase, flamesOf, fxDust, fxSpark, poolOf, stepDebris, tickBase, type Base, type Debris, type SetPiece } from './pieceKit';

export interface ChandelierProp extends SetPiece {
  light: LightAnchor;
  /** ~1.8 s: the chain lets go, the ring drops and crashes, candles scatter (two keep burning on the floor); the wreck stays. Ignored once fallen. */
  fall(): Promise<void>;
  /** Hanging again (previews). */
  reset(): void;
}

/** Height the ring hangs at, and lies at once fallen. */
const HANG = 0.95;
const REST = 0.03;
/** Radius of the ring the candles stand on. */
const RING = 0.28;
const CANDLES = 6;

/** The small dish a candle stands in. */
const dish = (k: Kit) =>
  lathe(
    [
      [0, 0],
      [0.032, 0.002],
      [0.036, 0.014],
      [0.03, 0.014],
      [0, 0.007],
    ],
    k.seg(8, 10, 12),
  );

/** A chain of alternating oval links from a to b. */
function addChain(k: Kit, a: THREE.Vector3, b2: THREE.Vector3, key: string, shade?: (y: number) => [number, number, number]) {
  const dir = b2.clone().sub(a);
  const len = dir.length();
  dir.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  if (k.q === 'low') {
    const g = cyl(0.006, 0.006, len, 4);
    g.applyQuaternion(q);
    g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2);
    k.add(key, g, shade ? { shade: (_x, y) => shade(y) } : {});
    return;
  }
  const step = 0.026;
  const n = Math.max(1, Math.floor(len / step));
  const ws = k.seg(4, 5, 6);
  for (let i = 0; i < n; i++) {
    const g = new THREE.TorusGeometry(0.012, 0.0035, 3, ws);
    g.scale(0.75, 1.25, 1);
    if (i % 2) g.rotateY(Math.PI / 2);
    g.applyQuaternion(q);
    const p = a.clone().addScaledVector(dir, (i + 0.5) * (len / n));
    g.translate(p.x, p.y, p.z);
    k.add(key, g, shade ? { shade: (_x, y) => shade(y), uv: 6 } : { uv: 6 });
  }
}

/** The ring, its spokes and dishes, the finial and the three chains up to the hub. */
const ringParts = (quality: Quality) =>
  cached('sp:chandelier', quality, (k) => {
    const seg = k.seg(16, 24, 32);
    k.add('blackiron', T(torus(RING, 0.014, 5, seg), 0, 0, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(torus(0.09, 0.01, 4, seg / 2), 0, 0, 0, Math.PI / 2, 0, 0));
    for (let i = 0; i < CANDLES; i++) {
      const a = (i / CANDLES) * Math.PI * 2;
      k.add('blackiron', T(box(RING - 0.09, 0.012, 0.012), Math.cos(a) * (RING + 0.09) * 0.5, 0, Math.sin(a) * (RING + 0.09) * 0.5, 0, -a, 0));
      k.add('iron', T(dish(k), Math.cos(a) * RING, 0.008, Math.sin(a) * RING));
      k.add('blackiron', T(cyl(0.001, 0.008, 0.05, 5), Math.cos(a) * RING, -0.03, Math.sin(a) * RING, Math.PI, 0, 0));
    }
    k.add(
      'blackiron',
      lathe(
        [
          [0, -0.13],
          [0.012, -0.1],
          [0.03, -0.04],
          [0.02, 0],
          [0, 0.01],
        ],
        k.seg(8, 10, 12),
      ),
    );
    // three suspension chains to the hub
    const hub = new THREE.Vector3(0, 0.34, 0);
    for (let j = 0; j < 3; j++) {
      const a = (j / 3) * Math.PI * 2 + Math.PI / 6;
      const from = new THREE.Vector3(Math.cos(a) * RING, 0.01, Math.sin(a) * RING);
      addChain(k, from, hub, 'blackiron');
    }
    k.add(
      'blackiron',
      T(
        lathe(
          [
            [0, -0.02],
            [0.03, -0.01],
            [0.035, 0.02],
            [0.012, 0.04],
            [0, 0.05],
          ],
          10,
        ),
        0,
        0.33,
        0,
      ),
    );
  });

/** The six candles standing in the dishes (data: their flames). */
const candleParts = (quality: Quality) =>
  cached('sp:chandelier_candles', quality, (k) => {
    const specs: FlameSpec[] = [];
    for (let i = 0; i < CANDLES; i++) {
      const a = (i / CANDLES) * Math.PI * 2;
      specs.push(addCandle(k, Math.cos(a) * RING, 0.02, Math.sin(a) * RING, 0.07 + ((i * 37) % 5) * 0.008, 0.016));
    }
    return specs;
  });

/** The long chain up into the dark. */
const chainParts = (quality: Quality) =>
  cached('sp:chandelier_chain', quality, (k) => {
    addChain(k, new THREE.Vector3(0, 0.38, 0), new THREE.Vector3(0, 1.8, 0), 'tintm', (y) => {
      const v = 0.42 * (1 - THREE.MathUtils.smoothstep(y, 0.5, 1.6)) + 0.012;
      return [v, v, v * 1.05];
    });
  });

/** One candle on its dish, thrown off by the crash (data: its flame). */
const looseParts = (quality: Quality) =>
  cached('sp:loose_candle', quality, (k) => {
    k.add('iron', dish(k));
    return addCandle(k, 0, 0.008, 0, 0.08, 0.016);
  });

/** The fallen chain, coiled on the floor. */
const coilParts = (quality: Quality) =>
  cached('sp:chain_coil', quality, (k) => {
    const r = rng(5);
    const n = k.seg(10, 18, 26);
    const ws = k.seg(4, 6, 8);
    for (let i = 0; i < n; i++) {
      const a = i * 0.9;
      const d = 0.03 + i * 0.006;
      k.add('blackiron', T(torus(0.016, 0.004, 4, ws), 0.12 + Math.cos(a) * d, 0.008 + (i % 3) * 0.004, 0.1 + Math.sin(a) * d, Math.PI / 2 + (r() - 0.5) * 0.6, a, (i % 2) * 1.2), {
        uv: 6,
      });
    }
  });

/** A candle thrown off as the ring crashes; `home`: where it stood on the ring. */
type LooseCandle = Debris & { g: THREE.Group; home: THREE.Vector3 };

/** The candles lying about after the fall (hidden until then); every third keeps burning. */
function looseCandles(b: Base, stands: FlameSpec[], quality: Quality): LooseCandle[] {
  const { parts, data } = looseParts(quality);
  return stands.map((s, i) => {
    const g = new THREE.Group();
    instance(parts, g);
    g.visible = false;
    if (i % 3 === 0) flamesOf(b, [{ ...data, seed: i * 1.3 }], g);
    b.root.add(g);
    return { g, p: g.position, r: g.rotation, home: new THREE.Vector3(s.x, 0, s.z), v: new THREE.Vector3(), w: new THREE.Vector3(), rest: false };
  });
}

/** A candle leaves the ring outwards as it hits the floor. */
function throwOff(l: LooseCandle) {
  l.g.visible = true;
  l.g.position.set(l.home.x, REST + 0.02, l.home.z);
  l.g.rotation.set(0, 0, 0);
  const out = l.home.clone().normalize();
  l.v.set(out.x * rand(0.7, 1.5), rand(1, 2.2), out.z * rand(0.7, 1.5));
  l.w.set(rand(-9, 9), rand(-4, 4), rand(-9, 9));
  l.rest = false;
}

/** Dust and sparks round the ring where it lands (`q`: the particle budget). */
function crashBurst(norm: ParticlePool, add: ParticlePool, q: number) {
  for (let i = 0; i < 22 * q + 4; i++) {
    const a = rand(0, Math.PI * 2);
    fxDust(norm, Math.cos(a) * RING, 0.03, Math.sin(a) * RING, Math.cos(a) * rand(0.6, 1.4), Math.sin(a) * rand(0.6, 1.4), 1.2);
  }
  for (let i = 0; i < 26 * q + 4; i++) {
    const a = rand(0, Math.PI * 2);
    fxSpark(add, Math.cos(a) * RING, 0.03, Math.sin(a) * RING, Math.cos(a) * rand(0.5, 2), rand(0.5, 2), Math.sin(a) * rand(0.5, 2), 0.4);
  }
}

/**
 * An iron ring chandelier with six candles hanging over its tile. The ring hangs at 0.95
 * (just under the 1.15 walls, clear of the figures); its chain rises 1.4 above that and
 * darkens into the gloom, so from the board camera it reads as hanging from the dark.
 */
export function createChandelier(quality: Quality = 'medium'): ChandelierProp {
  const b = base('chandelier');
  const pivot = new THREE.Group();
  pivot.position.y = HANG + 1.8;
  b.root.add(pivot);
  const hang = new THREE.Group();
  hang.position.y = -1.8;
  pivot.add(hang);
  instance(ringParts(quality).parts, hang);
  const candles = new THREE.Group();
  const held = candleParts(quality);
  instance(held.parts, candles);
  hang.add(candles);
  flamesOf(b, held.data, candles);
  const chain = new THREE.Group();
  instance(chainParts(quality).parts, chain);
  hang.add(chain);
  const coil = new THREE.Group();
  instance(coilParts(quality).parts, coil);
  coil.visible = false;
  b.root.add(coil);
  const loose = looseCandles(b, held.data, quality);
  const norm = poolOf(b, 100, 'normal');
  const add = poolOf(b, 200, 'add');
  const light: LightAnchor = { position: new THREE.Vector3(0, HANG + 0.12, 0), color: 0xffb060, intensity: 1.6, flicker: 0.6 };
  let fallen = false;
  let lightK = 1;
  const reset = () => {
    b.tasks.cancel();
    fallen = false;
    pivot.rotation.set(0, 0, 0);
    hang.position.set(0, -1.8, 0);
    hang.rotation.set(0, 0, 0);
    candles.visible = true;
    chain.visible = true;
    coil.visible = false;
    loose.forEach((l) => (l.g.visible = false));
    lightK = 1;
    light.position.y = HANG + 0.12;
  };
  return {
    root: b.root,
    light,
    reset,
    fall() {
      if (fallen || b.tasks.busy) return Promise.resolve();
      fallen = true;
      const G = 14;
      const drop = HANG - REST;
      const tHit = Math.sqrt((2 * drop) / G);
      let hit = false;
      const D = 1.9;
      pivot.rotation.set(0, 0, 0);
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        if (t < tHit) {
          hang.position.y = -1.8 - 0.5 * G * t * t;
          hang.rotation.z = t * 0.15;
          light.position.y = HANG + 0.12 - 0.5 * G * t * t;
          return;
        }
        if (!hit) {
          hit = true;
          candles.visible = false;
          chain.visible = false;
          coil.visible = true;
          crashBurst(norm, add, budget(quality));
          loose.forEach(throwOff);
        }
        const tb = t - tHit;
        // the ring bounces once and settles tilted on its finial
        const bounce = Math.max(0, Math.sin(Math.min(1, tb / 0.28) * Math.PI)) * 0.05 * (modelsReducedMotion() ? 0.4 : 1);
        hang.position.y = -1.8 - drop + bounce + 0.06 * smooth01(span(tb, 0, 0.2));
        hang.rotation.z = 0.15 * tHit + (0.14 - 0.15 * tHit) * smooth01(span(tb, 0, 0.3));
        hang.rotation.x = -0.12 * smooth01(span(tb, 0, 0.35));
        lightK = 1 - smooth01(span(tb, 0, 0.25)) * 0.65;
        light.position.y = 0.2;
        for (const l of loose) stepDebris(l, dt, 0.016, { settle: 0.9, bounce: 0.35 });
        if (k >= 1) {
          for (const l of loose) {
            l.rest = true;
            l.g.position.y = 0.016;
            l.g.rotation.set(Math.PI / 2, l.g.rotation.y, 0);
          }
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      if (!fallen && !modelsReducedMotion()) {
        pivot.rotation.z = Math.sin(t * 0.7) * 0.012;
        pivot.rotation.x = Math.sin(t * 0.53 + 1) * 0.008;
      }
      light.intensity = 1.6 * lightK * flameFlicker(t, 5.1);
    },
    dispose() {
      disposeBase(b);
    },
  };
}
