// The floor lever and its state runes.

import * as THREE from 'three';
import type { Quality } from '../types';
import { box, cached, chipBlock, cyl, extrude, instance, Kit, rbox, sphere, T, torus } from './kit';
import { rand, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo } from './kitCache';
import { base, disposeBase, fxDust, fxSpark, poolOf, tickBase, type SetPiece } from './pieceKit';

export interface LeverProp extends SetPiece {
  /** ~0.5 s throw with a clunk; resolves when it has locked. */
  pull(on: boolean): Promise<void>;
  /** Snap to a state without animation. */
  setOn(on: boolean): void;
  readonly on: boolean;
}

/** Height of the arm's axle. */
const PIVOT = 0.17;
/** How far the arm leans either way (radians). */
const THROW = 0.6;

/** The stone block and the iron slot the arm swings in. */
const baseParts = (quality: Quality) =>
  cached('sp:lever_base', quality, (k) => {
    k.add('stoneDark', T(chipBlock(k, 0.36, 0.12, 0.28, 4, 0.02), 0, 0.06, 0));
    k.add('stone', T(chipBlock(k, 0.3, 0.03, 0.22, 9, 0.01), 0, 0.135, 0));
    k.add('blackiron', T(rbox(k, 0.22, 0.012, 0.12, 0.004), 0, 0.155, 0));
    k.add('void', T(box(0.17, 0.004, 0.03), 0, 0.162, 0));
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-0.06, 0);
      sh.lineTo(0.06, 0);
      sh.lineTo(0.03, 0.06);
      sh.lineTo(-0.03, 0.06);
      sh.closePath();
      const g = extrude(sh, 0.014, 0.003, 1, 1);
      k.add('blackiron', T(g, 0, 0.15, s * 0.032));
      if (k.q !== 'low') k.add('iron', T(sphere(0.012, 8, 6), 0, PIVOT, s * 0.042, 0, 0, 0, 1, 1, 0.6));
    }
    if (k.q !== 'low')
      for (const [x, z] of [
        [-0.12, -0.08],
        [0.12, -0.08],
        [-0.12, 0.08],
        [0.12, 0.08],
      ])
        k.add('iron', T(sphere(0.009, 6, 4), x, 0.156, z, 0, 0, 0, 1, 0.5, 1));
  });

/** The arm, from its axle up. */
const armParts = (quality: Quality) =>
  cached('sp:lever_arm', quality, (k) => {
    k.add('iron', T(cyl(0.014, 0.017, 0.4, k.seg(6, 8, 10)), 0, 0.2, 0));
    k.add('leather|#3a2618', T(cyl(0.022, 0.022, 0.11, k.seg(6, 8, 10)), 0, 0.33, 0));
    if (k.q !== 'low') for (const y of [0.285, 0.375]) k.add('blackiron', T(torus(0.022, 0.004, 4, 10), 0, y, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(sphere(0.03, k.seg(8, 10, 12), 8), 0, 0.41, 0));
    k.add('blackiron', T(cyl(0.016, 0.016, 0.08, 8), 0, 0, 0, Math.PI / 2, 0, 0));
  });

/** The rune on the front face. */
const runeGeo = () =>
  cachedGeo('sp:lever_rune', () => {
    const k = new Kit('medium');
    k.add('tint', T(box(0.012, 0.06, 0.004), 0, 0, 0));
    k.add('tint', T(box(0.04, 0.01, 0.004), 0, 0.018, 0, 0, 0, 0.6));
    k.add('tint', T(box(0.04, 0.01, 0.004), 0, -0.012, 0, 0, 0, -0.6));
    return k.build()[0].geo;
  });

/** The throw's easing: past the end by a little, then a rattle as it locks (from k = 0.75). */
function throwEase(k: number): number {
  if (k >= 0.75) return 1 + Math.sin((k - 0.75) * 40) * 0.03 * (1 - k) * 4 * (modelsReducedMotion() ? 0 : 1);
  const s = 1.6;
  const x = k / 0.75;
  return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
}

export function createLever(quality: Quality = 'medium'): LeverProp {
  const b = base('lever');
  // built at miniature scale, shown a size up so it reads from the board camera
  const inner = new THREE.Group();
  inner.scale.setScalar(1.45);
  b.root.add(inner);
  instance(baseParts(quality).parts, inner);
  const arm = new THREE.Group();
  arm.position.y = PIVOT;
  instance(armParts(quality).parts, arm);
  inner.add(arm);
  // state runes on the front face: dim when off, ember when on
  const runeMat = new THREE.MeshStandardMaterial({ color: '#2a1a12', emissive: new THREE.Color('#ff7a2a'), emissiveIntensity: 0.05, roughness: 0.6 });
  b.owned.push(runeMat);
  const rune = new THREE.Mesh(runeGeo(), runeMat);
  rune.position.set(0, 0.065, 0.142);
  inner.add(rune);
  const norm = poolOf(b, 30, 'normal', inner);
  const add = poolOf(b, 40, 'add', inner);
  let on = false;
  let glow = 0;
  const setOn = (v: boolean) => {
    b.tasks.cancel();
    on = v;
    arm.rotation.z = v ? -THROW : THROW;
    glow = v ? 1 : 0;
  };
  setOn(false);
  return {
    root: b.root,
    get on() {
      return on;
    },
    setOn,
    pull(v: boolean) {
      if (v === on && !b.tasks.busy) return Promise.resolve();
      b.tasks.cancel();
      const from = arm.rotation.z;
      const to = v ? -THROW : THROW;
      on = v;
      let clunk = false;
      return b.tasks.play(0.55, (k) => {
        const e = throwEase(k);
        arm.rotation.z = from + (to - from) * e;
        glow = v ? smooth01(span(k, 0.6, 1)) : 1 - smooth01(span(k, 0, 0.3));
        if (!clunk && k >= 0.75) {
          clunk = true;
          for (let i = 0; i < 6; i++) fxDust(norm, rand(-0.15, 0.15), 0.12, rand(-0.12, 0.12), rand(-0.2, 0.2), rand(-0.2, 0.2), 0.45);
          for (let i = 0; i < 8; i++) fxSpark(add, 0, PIVOT, 0, rand(-0.8, 0.8), rand(0.4, 1.2), rand(-0.8, 0.8), 0.25);
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      runeMat.emissiveIntensity = 0.05 + glow * (1.6 + (modelsReducedMotion() ? 0 : 0.3 * Math.sin(t * 3)));
    },
    dispose() {
      disposeBase(b);
    },
  };
}
