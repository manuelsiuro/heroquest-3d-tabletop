// The set pieces the terrain (scene/terrain.ts) builds: the mine cart, its rails and the vent
// mark. Conventions as in pieceKit.ts; what they share with the other pieces is in
// pieceKit.ts and setpieceKit.ts.

import * as THREE from 'three';
import { Rate } from '../fx/particles';
import type { LightAnchor, Quality } from '../types';
import { flameFlicker } from './flame';
import { box, cached, cyl, extrude, instance, Kit, mtx, rbox, rock, sphere, T, torus } from './kit';
import { mat, NO_SHADOW } from './kitMaterials';
import { clamp01, rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { base, budget, decal, decalMaterial, disposeBase, flamesOf, fxDust, fxEmber, fxFire, fxSmoke, fxSpark, glowSprite, partsMeshes, poolOf, scorchTex, type SetPiece, tickBase, type Tile } from './pieceKit';
import { crackTex } from './setpieceKit';

// ================================================================ mine cart & rails

/** Rail geometry for an ordered list of adjacent tiles (grid frame), into kit `k`. */
function buildRails(k: Kit, tiles: Tile[]) {
  const n = tiles.length;
  const has = (i: number) => i >= 0 && i < n;
  const dirsAt = (i: number): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (const j of [i - 1, i + 1]) {
      if (!has(j)) continue;
      const dx = tiles[j][0] - tiles[i][0];
      const dy = tiles[j][1] - tiles[i][1];
      if (Math.abs(dx) + Math.abs(dy) === 1) out.push([dx, dy]);
    }
    return out;
  };
  // sleepers: bevelled on high only (dozens per strip)
  const sleeper = () => (k.q === 'high' ? rbox(k, 0.075, 0.026, 0.46, 0.008) : box(0.075, 0.026, 0.46));
  const r = rng(n * 31 + (tiles[0]?.[0] ?? 0) * 7);
  const straight = (ry: number) => {
    k.push(mtx(0, 0, 0, 0, ry, 0));
    for (let i = 0; i < 5; i++) {
      const x = -0.4 + i * 0.2 + (r() - 0.5) * 0.02;
      k.add('wood', T(sleeper(), x, 0.013, 0, 0, (r() - 0.5) * 0.08, 0));
      if (k.q !== 'low') for (const z of [-0.16, 0.16]) k.add('blackiron', T(box(0.05, 0.006, 0.05), x, 0.028, z));
    }
    for (const z of [-0.16, 0.16]) k.add('iron', T(box(1.0, 0.03, 0.028), 0, 0.041, z));
    k.pop();
  };
  // quarter arc joining the -X edge and the +Z edge (centre of curvature at the shared corner)
  const arc = (ry: number) => {
    k.push(mtx(0, 0, 0, 0, ry, 0));
    const cx = -0.5;
    const cz = 0.5;
    const segs = k.seg(6, 10, 14);
    for (const R of [0.34, 0.66]) {
      const sh = new THREE.Shape();
      sh.absarc(cx, cz, R + 0.014, -Math.PI / 2, 0, false);
      sh.absarc(cx, cz, R - 0.014, 0, -Math.PI / 2, true);
      sh.closePath();
      // shape (u, v, depth) → (x = u, y = -depth, z = v)
      const g = extrude(sh, 0.03, 0.004, segs, 1);
      g.rotateX(Math.PI / 2);
      g.translate(0, 0.041, 0);
      k.add('iron', g);
    }
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / 5) * (Math.PI / 2);
      const x = cx + Math.cos(a) * 0.5;
      const z = cz + Math.sin(a) * 0.5;
      k.add('wood', T(sleeper(), x, 0.013, z, 0, Math.PI / 2 - a, 0));
    }
    k.pop();
  };
  // which rotation maps the base arc's ends {(-1,0), (0,1)} onto the needed pair
  const rot = (v: [number, number], q: number): [number, number] => {
    let [x, z] = v;
    for (let i = 0; i < q; i++) [x, z] = [z, -x];
    return [Math.round(x), Math.round(z)];
  };
  tiles.forEach(([tx, ty], i) => {
    const d = dirsAt(i);
    k.push(mtx(tx, 0, ty));
    if (d.length === 2 && d[0][0] + d[1][0] === 0 && d[0][1] + d[1][1] === 0) straight(d[0][0] !== 0 ? 0 : Math.PI / 2);
    else if (d.length === 2) {
      for (let q = 0; q < 4; q++) {
        const a = rot([-1, 0], q);
        const c = rot([0, 1], q);
        const match = (p: [number, number]) => d.some((e) => e[0] === p[0] && e[1] === p[1]);
        if (match(a) && match(c)) {
          // rotating a vector (x, z) by q quarter turns as above equals rotation.y = q·90°
          arc((q * Math.PI) / 2);
          break;
        }
      }
    } else if (d.length === 1) straight(d[0][0] !== 0 ? 0 : Math.PI / 2);
    else straight(0);
    k.pop();
  });
}

export type RailsProp = SetPiece;

/** A rail strip along an ordered list of adjacent tiles (grid frame): straight runs and quarter bends. 3 draw calls. */
export function createRails(tiles: Tile[], quality: Quality = 'medium'): RailsProp {
  const b = base('rails');
  const k = new Kit(quality);
  buildRails(k, tiles);
  partsMeshes(k.build(), b.root, b.owned);
  b.root.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  return {
    root: b.root,
    update() {},
    dispose() {
      disposeBase(b);
    },
  };
}

export interface MineCartProp extends SetPiece {
  /**
   * Rushes along `path` (tile offsets from the cart's own tile: x → local +X, y → local +Z;
   * consecutive tiles adjacent, may start with [0, 0]), sparks streaming from the wheels; past
   * the last tile it runs on into the dark and is gone. Resolves when it has left (~0.25 s per tile).
   */
  run(path: Tile[]): Promise<void>;
  /** Back on its own tile, at rest (previews). */
  reset(): void;
}

/** The cart's box: length, width, height, the height of its floor, and how far its sides lean out (radians). */
const L = 0.56;
const W = 0.36;
const H = 0.27;
const Y0 = 0.17;
const LEAN = 0.12;

/** The box with its rim, straps and rivets, the chassis under it and the load of ore. */
const cartParts = (quality: Quality) =>
  cached('sp:cart', quality, (k) => {
    k.add('sp:rust', T(rbox(k, L - 0.03, 0.03, W - 0.03, 0.008), 0, Y0 + 0.015, 0));
    for (const s of [-1, 1]) {
      k.add('sp:rust', T(rbox(k, L + 0.02, H, 0.024, 0.008), 0, Y0 + H / 2, s * (W / 2), s * LEAN, 0, 0));
      k.add('sp:rust', T(rbox(k, 0.024, H, W + 0.02, 0.008), s * (L / 2), Y0 + H / 2, 0, 0, 0, -s * LEAN));
    }
    const out = (H / 2) * Math.sin(LEAN);
    // rolled rim, straps and rivets
    for (const s of [-1, 1]) {
      k.add('blackiron', T(rbox(k, L + 0.1, 0.034, 0.04, 0.012), 0, Y0 + H, s * (W / 2 + out * 2)));
      k.add('blackiron', T(rbox(k, 0.04, 0.034, W + 0.1, 0.012), s * (L / 2 + out * 2), Y0 + H, 0));
      for (const x of [-0.17, 0.17]) {
        k.add('blackiron', T(rbox(k, 0.045, H + 0.01, 0.012, 0.004), x, Y0 + H / 2, s * (W / 2 + out + 0.014), s * LEAN, 0, 0));
        if (k.q !== 'low') for (const y of [0.06, 0.14, 0.22]) k.add('iron', T(sphere(0.009, 6, 4), x, Y0 + y, s * (W / 2 + 0.016 + (y / H) * out * 2), 0, 0, 0, 1, 1, 0.6));
      }
      // end handles
      k.add('blackiron', T(torus(0.05, 0.008, 5, 12, Math.PI), s * (L / 2 + 0.05), Y0 + H - 0.04, 0, 0, Math.PI / 2, 0));
      // buffers
      k.add('wood', T(rbox(k, 0.045, 0.06, 0.24, 0.01), s * (L / 2 + 0.02), Y0 + 0.02, 0));
    }
    // chassis and axles
    for (const z of [-0.1, 0.1]) k.add('blackiron', T(rbox(k, L + 0.02, 0.04, 0.04, 0.008), 0, Y0 - 0.01, z));
    for (const x of [-0.17, 0.17]) k.add('iron', T(cyl(0.014, 0.014, W + 0.06, 8), x, 0.14, 0, Math.PI / 2, 0, 0));
    // the load: a heap of ore with a few bright veins
    const r = rng(12);
    const n = k.seg(7, 12, 16);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      const x = Math.cos(a) * d * 0.2;
      const z = Math.sin(a) * d * 0.12;
      const s = 0.05 + r() * 0.035;
      k.add(i % 5 === 0 ? 'stoneWarm' : 'stoneBlack', T(rock(i * 3 + 1, s, 0, 0.3), x, Y0 + H - 0.03 + (1 - d) * 0.06, z, r(), r(), r(), 1, 0.75, 1));
    }
    for (let i = 0; i < 4; i++) k.add('gold', T(new THREE.OctahedronGeometry(0.012, 0), (r() - 0.5) * 0.3, Y0 + H + 0.02 + r() * 0.02, (r() - 0.5) * 0.18, r(), r(), 0));
  });

/** One wheel, its axle along z. */
const wheelParts = (quality: Quality) =>
  cached('sp:cart_wheel', quality, (k) => {
    const s = k.seg(10, 14, 18);
    k.add('sp:rust', T(cyl(0.085, 0.085, 0.03, s), 0, 0, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(cyl(0.097, 0.097, 0.008, s), 0, 0, -0.018, Math.PI / 2, 0, 0));
    k.add('blackiron', T(cyl(0.03, 0.03, 0.044, 8), 0, 0, 0, Math.PI / 2, 0, 0));
    if (k.q !== 'low') for (let i = 0; i < 4; i++) k.add('void', T(cyl(0.014, 0.014, 0.032, 6), Math.cos(i * 1.571) * 0.055, Math.sin(i * 1.571) * 0.055, 0, Math.PI / 2, 0, 0));
  });

/** The four wheels, one instanced mesh per wheel part; returns what spins them for a distance rolled (it rewrites the instance matrices). */
function cartWheels(cart: THREE.Object3D, quality: Quality): (rolled: number) => void {
  const wheels: Array<{ at: THREE.Vector3; ry: number; sign: number }> = [];
  for (const x of [-0.17, 0.17]) for (const z of [-0.16, 0.16]) wheels.push({ at: new THREE.Vector3(x, 0.14, z), ry: z < 0 ? Math.PI : 0, sign: z < 0 ? -1 : 1 });
  const wheelMeshes = wheelParts(quality).parts.map((p) => {
    const m = new THREE.InstancedMesh(p.geo, mat(p.mat), wheels.length);
    m.castShadow = p.shadow;
    m.receiveShadow = !NO_SHADOW.test(p.mat);
    m.renderOrder = p.order;
    cart.add(m);
    return m;
  });
  const wq = new THREE.Quaternion();
  const we = new THREE.Euler();
  const wm = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const spinWheels = (s: number) => {
    wheels.forEach((w, i) => {
      // flange on the inner side of the rail; rolling distance s → angle s / radius
      wq.setFromEuler(we.set(0, w.ry, (-w.sign * s) / 0.085, 'YXZ'));
      wm.compose(w.at, wq, one);
      wheelMeshes.forEach((m) => m.setMatrixAt(i, wm));
    });
    wheelMeshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  };
  spinWheels(0);
  wheelMeshes.forEach((m) => m.computeBoundingSphere());
  return spinWheels;
}

/** How far the cart runs on past its last tile. */
const RUN_OUT = 1.3;

/** The cart's run from `from` along `path`: its points, the distance to each, the whole length, and where it starts to vanish. */
function cartTrack(path: Tile[], from: THREE.Vector3) {
  const pts = path.map(([x, y]) => new THREE.Vector2(x, y));
  const start = new THREE.Vector2(from.x, from.z);
  if (!pts.length || pts[0].distanceTo(start) > 1e-3) pts.unshift(start);
  if (pts.length < 2) pts.push(start.clone().add(new THREE.Vector2(1, 0)));
  const last = pts[pts.length - 1];
  const dir = last
    .clone()
    .sub(pts[pts.length - 2])
    .normalize();
  pts.push(last.clone().addScaledVector(dir, RUN_OUT));
  const seg: number[] = [0];
  for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = seg[seg.length - 1];
  return { pts, seg, total, leave: total - RUN_OUT };
}

/** A rusty iron mine cart, facing +X; lay its track with `createRails` (including the cart's own tile). */
export function createMineCart(quality: Quality = 'medium'): MineCartProp {
  const b = base('mine_cart');
  const cart = new THREE.Group();
  b.root.add(cart);
  instance(cartParts(quality).parts, cart);
  const spinWheels = cartWheels(cart, quality);
  const add = poolOf(b, 400, 'add');
  const norm = poolOf(b, 80, 'normal');
  const sparks = new Rate();
  const v3 = new THREE.Vector3();
  const reset = () => {
    b.tasks.cancel();
    cart.position.set(0, 0, 0);
    cart.rotation.set(0, 0, 0);
    cart.scale.setScalar(1);
    cart.visible = true;
    spinWheels(0);
  };
  return {
    root: b.root,
    reset,
    run(path: Tile[]) {
      if (b.tasks.busy || !cart.visible) return Promise.resolve();
      const { pts, seg, total, leave } = cartTrack(path, cart.position);
      let s = 0;
      let v = 0;
      let heading = Math.atan2(-(pts[1].y - pts[0].y), pts[1].x - pts[0].x);
      let after = 0;
      for (let i = 0; i < 6 * budget(quality); i++) fxDust(norm, rand(-0.3, 0.3), 0.05, rand(-0.2, 0.2), rand(-0.3, 0.3), rand(-0.3, 0.3), 0.8);
      return b.tasks.play(30, (_k, dt) => {
        if (s >= total) {
          cart.visible = false;
          after += dt;
          return after > 0.5;
        }
        v = Math.min(5.5, v + dt * 16);
        s = Math.min(total, s + v * dt);
        let i = 1;
        while (i < seg.length - 1 && seg[i] < s) i++;
        const a = pts[i - 1];
        const c2 = pts[i];
        const f = (s - seg[i - 1]) / Math.max(1e-6, seg[i] - seg[i - 1]);
        cart.position.set(a.x + (c2.x - a.x) * f, 0, a.y + (c2.y - a.y) * f);
        const want = Math.atan2(-(c2.y - a.y), c2.x - a.x);
        let dh = want - heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        heading += dh * Math.min(1, dt * 14);
        cart.rotation.y = heading;
        cart.position.y = modelsReducedMotion() ? 0 : Math.abs(Math.sin(s * 23)) * 0.008;
        cart.rotation.x = modelsReducedMotion() ? 0 : Math.sin(s * 17) * 0.012;
        spinWheels(s);
        const gone = clamp01((s - leave) / RUN_OUT);
        cart.scale.setScalar(1 - smooth01(gone) * 0.999);
        if (gone < 0.6) {
          cart.updateMatrix();
          const fx = Math.cos(heading);
          const fz = -Math.sin(heading);
          for (let n = sparks.tick(dt, 70 * budget(quality)); n > 0; n--) {
            v3.set(Math.random() < 0.5 ? -0.17 : 0.17, 0.06, Math.random() < 0.5 ? -0.16 : 0.16).applyMatrix4(cart.matrix);
            fxSpark(add, v3.x, v3.y, v3.z, -fx * rand(0.6, 2.2) + rand(-0.4, 0.4), rand(0.4, 1.6), -fz * rand(0.6, 2.2) + rand(-0.4, 0.4), 0.35);
          }
          if (Math.random() < dt * 8 * budget(quality)) fxDust(norm, cart.position.x - fx * 0.3, 0.04, cart.position.z - fz * 0.3, -fx * 0.3, -fz * 0.3, 0.7);
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ vent mark

export interface VentProp extends SetPiece {
  light: LightAnchor;
  /** ~2.2 s: a rumble, a column of fire and embers, smoke, then the cracks settle back to their warning pulse. */
  erupt(): Promise<void>;
  /** Inactive: the cracks go cold (a spent vent). */
  setActive(active: boolean): void;
}

export function createVentMark(quality: Quality = 'medium'): VentProp {
  const c = cached('sp:vent', quality, (k) => {
    const r = rng(77);
    const n = k.seg(5, 8, 11);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4;
      const d = 0.12 + r() * 0.22;
      k.add(i % 3 ? 'stoneBlack' : 'stoneDark', T(rock(i * 5 + 2, 0.035 + r() * 0.03, 0, 0.35), Math.cos(a) * d, 0.01, Math.sin(a) * d, r(), r(), r(), 1, 0.45, 1));
    }
    k.add('emberDim', T(rock(91, 0.05, 0, 0.3), 0, 0.0, 0, 0, 0, 0, 1, 0.3, 1));
  });
  const b = base('vent');
  const chips = new THREE.Group();
  instance(c.parts, chips);
  b.root.add(chips);
  const scorchMat = decalMaterial(scorchTex(), '#ffffff', false, 0.8);
  const crackMat = decalMaterial(crackTex(5), '#ff6a24', true, 1);
  b.owned.push(scorchMat, crackMat);
  b.root.add(decal(0.98, scorchMat, 0.003, 1));
  b.root.add(decal(0.9, crackMat, 0.006, 2));
  const glow = glowSprite('#ff6a24', 0.55, 0.3);
  glow.position.y = 0.06;
  b.root.add(glow);
  const flash = glowSprite('#ffa050', 1.3, 0);
  flash.position.y = 0.35;
  b.root.add(flash);
  const jets = flamesOf(
    b,
    [
      { x: 0, y: 0, z: 0, w: 0.4, h: 1.15, seed: 1.1 },
      { x: 0.14, y: 0, z: -0.08, w: 0.26, h: 0.7, seed: 2.7 },
      { x: -0.13, y: 0, z: 0.09, w: 0.26, h: 0.8, seed: 4.2 },
    ],
    b.root,
  );
  jets.object.visible = false;
  const add = poolOf(b, 500, 'add');
  const norm = poolOf(b, 120, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.25, 0), color: 0xff6a2a, intensity: 0.5, flicker: 0.3 };
  const cold = new THREE.Color('#ff4a14');
  const hot = new THREE.Color('#ffb347');
  let active = true;
  let level = 1;
  let burst = 0;
  const fire = new Rate();
  const spark = new Rate();
  const smoke = new Rate();
  return {
    root: b.root,
    light,
    setActive(v) {
      active = v;
    },
    erupt() {
      if (b.tasks.busy) return Promise.resolve();
      const D = 2.3;
      return b.tasks
        .play(D, (k, dt) => {
          const t = k * D;
          const q = budget(quality);
          const on = t >= 0.28 && t < 1.05;
          jets.object.visible = on;
          if (t < 0.28) {
            level = 1 + t * 9;
            if (!modelsReducedMotion()) chips.position.set(rand(-1, 1) * 0.008, Math.abs(rand(-1, 1)) * 0.01, rand(-1, 1) * 0.008);
            if (Math.random() < dt * 20 * q) fxDust(norm, rand(-0.3, 0.3), 0.02, rand(-0.3, 0.3), 0, 0, 0.6);
          } else chips.position.set(0, 0, 0);
          flash.material.opacity = t >= 0.28 ? 0.6 * Math.max(0, 1 - (t - 0.28) / 0.35) : 0;
          if (on) {
            level = 3.5;
            burst = 1 - span(t, 0.8, 1.05) * 0.6;
            for (let n = fire.tick(dt, 50 * q); n > 0; n--) {
              const a = rand(0, Math.PI * 2);
              const d = Math.sqrt(Math.random()) * 0.22;
              fxFire(add, Math.cos(a) * d, 0.05, Math.sin(a) * d, rand(0.9, 1.3), rand(2.4, 3.6));
            }
            for (let n = spark.tick(dt, 70 * q); n > 0; n--) fxSpark(add, rand(-0.1, 0.1), 0.1, rand(-0.1, 0.1), rand(-1.2, 1.2), rand(2.5, 4.5), rand(-1.2, 1.2), 0.9);
          } else if (t >= 1.05) {
            burst = Math.max(0, 1 - span(t, 1.05, 1.6)) * 0.4;
            level = 0.2 + span(t, 1.3, 2.3) * 0.8;
            if (t < 1.8) for (let n = smoke.tick(dt, 26 * q); n > 0; n--) fxSmoke(norm, rand(-0.15, 0.15), 0.25, rand(-0.15, 0.15), 1, 0.07, 0.8);
            if (Math.random() < dt * 10 * q) fxEmber(add, rand(-0.2, 0.2), 0.4, rand(-0.2, 0.2), 0.3);
          }
        })
        .then(() => {
          level = 1;
          burst = 0;
        });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      const p = modelsReducedMotion() ? 0.55 : 0.5 + 0.5 * Math.sin(t * 2.6) * (0.75 + 0.25 * Math.sin(t * 7.1));
      const a = active ? 1 : 0.06;
      crackMat.color
        .copy(cold)
        .lerp(hot, Math.min(1, p * 0.6 + (level - 1) * 0.2))
        .multiplyScalar((0.7 + 1.5 * p) * level * a);
      glow.material.opacity = (0.15 + 0.25 * p) * Math.min(level, 2) * a;
      light.intensity = (0.35 + 0.35 * p) * a * Math.min(level, 1.5) + burst * 3 * flameFlicker(t, 1.7);
      light.color = burst > 0.1 ? 0xff9a3a : 0xff6a2a;
    },
    dispose() {
      disposeBase(b);
    },
  };
}
