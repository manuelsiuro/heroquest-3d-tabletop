// The bone pile a skeleton leaves and rises from.

import * as THREE from 'three';
import { type ParticlePool, Rate } from '../fx/particles';
import type { Quality } from '../types';
import { addBone, addSkull, cached, instance, mtx, sphere, T } from './kit';
import { mat } from './kitMaterials';
import { rand, rng, smooth01, span } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo } from './kitCache';
import { base, budget, disposeBase, emit, fxDust, glowSprite, poolOf, tickBase, type SetPiece } from './pieceKit';

export interface BonePileProp extends SetPiece {
  /** ~1.1 s: the bones lift, swirl and gather upward into a standing frame, then vanish in a pale flash (show the skeleton figure when it resolves). */
  reassemble(): Promise<void>;
  /** Scattered again (previews). */
  reset(): void;
}

/** A long bone, by length (the unit bone stands 1 high, scaled `th` thick) and its place in the standing frame. */
interface LongBone {
  len: number;
  th: number;
  to: THREE.Vector3;
  toR: THREE.Euler;
}

const LONGS: LongBone[] = [
  { len: 0.2, th: 0.11, to: new THREE.Vector3(-0.05, 0.3, 0), toR: new THREE.Euler(0, 0, 0.05) }, // femurs
  { len: 0.2, th: 0.11, to: new THREE.Vector3(0.05, 0.3, 0), toR: new THREE.Euler(0, 0, -0.05) },
  { len: 0.18, th: 0.09, to: new THREE.Vector3(-0.055, 0.1, 0), toR: new THREE.Euler(0, 0, 0) }, // shins
  { len: 0.18, th: 0.09, to: new THREE.Vector3(0.055, 0.1, 0), toR: new THREE.Euler(0, 0, 0) },
  { len: 0.15, th: 0.08, to: new THREE.Vector3(-0.12, 0.5, 0), toR: new THREE.Euler(0, 0, 0.2) }, // arms
  { len: 0.15, th: 0.08, to: new THREE.Vector3(0.12, 0.5, 0), toR: new THREE.Euler(0, 0, -0.2) },
  { len: 0.2, th: 0.09, to: new THREE.Vector3(0, 0.52, -0.02), toR: new THREE.Euler(0, 0, 0) }, // spine
];
/** Left out on low quality. */
const FOREARMS: LongBone[] = [
  { len: 0.13, th: 0.07, to: new THREE.Vector3(-0.15, 0.36, 0.02), toR: new THREE.Euler(0.2, 0, 0.1) },
  { len: 0.13, th: 0.07, to: new THREE.Vector3(0.15, 0.36, 0.02), toR: new THREE.Euler(0.2, 0, -0.1) },
];
const RIBS = 4;

/** The unit long bone. */
const boneGeo = (quality: Quality) => cached('sp:bone_unit', quality, (k) => addBone(k, [0, -0.5, 0], [0, 0.5, 0], 0.16)).parts[0].geo;
const ribGeo = () => cachedGeo('sp:rib', () => new THREE.TorusGeometry(0.07, 0.008, 4, 10, Math.PI * 0.9));
const skullParts = (quality: Quality) => cached('sp:skull', quality, (k) => addSkull(k, mtx(0, 0, 0, 0, 0, 0, 1.15)));
const pelvisParts = (quality: Quality) =>
  cached('sp:pelvis', quality, (k) => {
    k.add('bone', T(sphere(0.05, 10, 6), 0, 0, 0, 0, 0, 0, 1.4, 0.6, 0.8));
    for (const s of [-1, 1]) k.add('bone', T(sphere(0.035, 8, 6), s * 0.05, 0.01, -0.01, 0, 0, s * 0.4, 1.2, 0.5, 0.9));
  });

/** A bone lying in the pile (`from`) and its place in the standing frame (`to`). */
interface Piece {
  from: THREE.Vector3;
  fromQ: THREE.Quaternion;
  to: THREE.Vector3;
  toQ: THREE.Quaternion;
  scale: THREE.Vector3;
  delay: number;
  spin: number;
}

/** Every bone of the pile, scattered from one seed: the long bones, the ribs, the skull, the pelvis. */
function pilePieces(longs: LongBone[]): Piece[] {
  const r = rng(61);
  const lie = (x: number, z: number, h: number, yaw: number) => ({
    p: new THREE.Vector3(x, h, z),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, yaw, 0, 'YXZ')),
  });
  const pieces: Piece[] = [];
  longs.forEach((l, i) => {
    const a = r() * Math.PI * 2;
    const d = 0.08 + r() * 0.26;
    const f = lie(Math.cos(a) * d, Math.sin(a) * d, l.th * 0.08 + 0.008 + (i % 3) * 0.006, r() * Math.PI * 2);
    pieces.push({
      from: f.p,
      fromQ: f.q,
      to: l.to,
      toQ: new THREE.Quaternion().setFromEuler(l.toR),
      scale: new THREE.Vector3(l.th, l.len, l.th),
      delay: r() * 0.25,
      spin: r() * 4 - 2,
    });
  });
  for (let i = 0; i < RIBS; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.1 + r() * 0.2;
    pieces.push({
      from: new THREE.Vector3(Math.cos(a) * d, 0.012, Math.sin(a) * d),
      fromQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, r() * 6, 0, 'YXZ')),
      to: new THREE.Vector3(0, 0.44 + i * 0.035, 0.0),
      toQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.05, 'YXZ')),
      scale: new THREE.Vector3(1, 1, 1).multiplyScalar(1 - i * 0.08),
      delay: 0.1 + r() * 0.2,
      spin: r() * 4 - 2,
    });
  }
  // skull and pelvis
  pieces.push({
    from: new THREE.Vector3(0.12, 0.0, -0.08),
    fromQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.9, 0.5)),
    to: new THREE.Vector3(0, 0.62, 0.0),
    toQ: new THREE.Quaternion(),
    scale: new THREE.Vector3(1, 1, 1),
    delay: 0.3,
    spin: 1,
  });
  pieces.push({
    from: new THREE.Vector3(-0.1, 0.02, 0.1),
    fromQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.2, 0)),
    to: new THREE.Vector3(0, 0.4, 0),
    toQ: new THREE.Quaternion(),
    scale: new THREE.Vector3(1, 1, 1),
    delay: 0.15,
    spin: -1,
  });
  return pieces;
}

/** A pale mote drawn into the swirl. */
function swirlMote(add: ParticlePool) {
  const a = rand(0, Math.PI * 2);
  const rr = rand(0.15, 0.35);
  emit(add, {
    x: Math.cos(a) * rr,
    y: rand(0.02, 0.5),
    z: Math.sin(a) * rr,
    vy: rand(0.2, 0.6),
    ox: 0,
    oz: 0,
    spin: modelsReducedMotion() ? 0.5 : 3,
    radial: -0.2,
    life: rand(0.5, 0.9),
    size0: 0.03,
    size1: 0.01,
    r0: 0.9,
    g0: 1.0,
    b0: 1.5,
    r1: 0.4,
    g1: 0.4,
    b1: 0.7,
    fadeIn: 0.2,
    fadeOut: 0.5,
    flicker: 0.4,
  });
}

export function createBonePile(quality: Quality = 'medium'): BonePileProp {
  const b = base('bone_pile');
  const longs = quality === 'low' ? LONGS : [...LONGS, ...FOREARMS];
  const bones = new THREE.InstancedMesh(boneGeo(quality), mat('bone'), longs.length);
  const ribs = new THREE.InstancedMesh(ribGeo(), mat('bone'), RIBS);
  for (const m of [bones, ribs]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    b.root.add(m);
    b.owned.push({ dispose: () => m.dispose() });
  }
  const skull = new THREE.Group();
  instance(skullParts(quality).parts, skull);
  b.root.add(skull);
  const pelvis = new THREE.Group();
  instance(pelvisParts(quality).parts, pelvis);
  b.root.add(pelvis);
  const pieces = pilePieces(longs);
  const NL = longs.length;
  const dummy = new THREE.Object3D();
  /** The bones at k (0 the pile, 1 the standing frame); `t` drives their jitter. */
  const place = (k: number, t: number) => {
    pieces.forEach((pc, i) => {
      const e = smooth01(span(k, pc.delay, Math.min(1, pc.delay + 0.65)));
      dummy.position.lerpVectors(pc.from, pc.to, e);
      // rise in an arc and swirl about the centre
      const lift = Math.sin(e * Math.PI) * 0.12;
      dummy.position.y += lift;
      if (!modelsReducedMotion() && e > 0 && e < 1) {
        const ang = (1 - e) * pc.spin * 1.4;
        const x = dummy.position.x;
        const z = dummy.position.z;
        dummy.position.x = x * Math.cos(ang) - z * Math.sin(ang);
        dummy.position.z = x * Math.sin(ang) + z * Math.cos(ang);
      }
      dummy.quaternion.slerpQuaternions(pc.fromQ, pc.toQ, e);
      const jitter = e > 0 && e < 1 && !modelsReducedMotion() ? 1 + 0.03 * Math.sin(t * 30 + i) : 1;
      dummy.scale.copy(pc.scale).multiplyScalar(jitter);
      dummy.updateMatrix();
      if (i < NL) bones.setMatrixAt(i, dummy.matrix);
      else if (i < NL + RIBS) ribs.setMatrixAt(i - NL, dummy.matrix);
      else {
        const g = i === NL + RIBS ? skull : pelvis;
        g.position.copy(dummy.position);
        g.quaternion.copy(dummy.quaternion);
      }
    });
    bones.instanceMatrix.needsUpdate = true;
    ribs.instanceMatrix.needsUpdate = true;
  };
  place(0, 0);
  const flash = glowSprite('#cfd8ff', 1.1, 0);
  flash.position.y = 0.4;
  b.root.add(flash);
  const add = poolOf(b, 160, 'add');
  const norm = poolOf(b, 60, 'normal');
  const swirl = new Rate();
  let gone = false;
  const show = (v: boolean) => {
    bones.visible = ribs.visible = skull.visible = pelvis.visible = v;
  };
  return {
    root: b.root,
    reset() {
      b.tasks.cancel();
      gone = false;
      show(true);
      flash.material.opacity = 0;
      place(0, 0);
    },
    reassemble() {
      if (gone || b.tasks.busy) return Promise.resolve();
      for (let i = 0; i < 10 * budget(quality); i++) fxDust(norm, rand(-0.3, 0.3), 0.02, rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3), 0.7);
      let time = 0;
      return b.tasks.play(1.15, (k, dt) => {
        time += dt;
        place(Math.min(1, k / 0.92), time);
        for (let n = swirl.tick(dt, 50 * budget(quality)); n > 0; n--) swirlMote(add);
        flash.material.opacity = k > 0.85 ? Math.sin(span(k, 0.85, 1) * Math.PI) * 0.8 : 0;
        if (k >= 0.97 && !gone) {
          gone = true;
          show(false);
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
