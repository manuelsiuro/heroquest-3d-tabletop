// Effects built from the kit that several others share: fire trails, explosions, ice shards,
// lightning, wind streaks, the fire bloom of a landing blast and the warding dome.

import * as THREE from 'three';
import { Rate, Shape } from './particles';
import { clamp01, rand } from '../../lib/math';
import { type FxKit, type RGB, type V3, _d, envelope, ground, lift, randomDir } from './kit';
import { L, FIRE_HOT, FIRE, EMBER, FIRE_DEEP, FLAME_HOT, FLAME, FLAME_DEEP, SMOKE, SMOKE_END, FROST_CORE, FROST, FROST_DEEP, MIST } from './palette';
import { jagged, type Ribbon } from './ribbon';

export function fireTrail(k: FxKit, prev: V3, p: V3, dir: V3, dt: number, rates: { fire: Rate; smoke: Rate; ember: Rate }, scale = 1) {
  k.trail(k.add, rates.fire.tick(dt, 110 * k.density * scale), prev, p, (d) => {
    randomDir(_d);
    d.x += _d.x * 0.05 * scale;
    d.y += _d.y * 0.05 * scale;
    d.z += _d.z * 0.05 * scale;
    d.vx = -dir.x * 0.6 + _d.x * 0.35;
    d.vy = -dir.y * 0.6 + _d.y * 0.35 + 0.3;
    d.vz = -dir.z * 0.6 + _d.z * 0.35;
    d.drag = 2;
    d.life = rand(0.16, 0.32);
    d.size0 = rand(0.2, 0.28) * scale;
    d.size1 = 0.04;
    k.col(d, Math.random() < 0.4 ? FLAME_HOT : FLAME, FLAME_DEEP);
    d.fadeOut = 0.6;
  });
  k.trail(k.norm, rates.smoke.tick(dt, 34 * k.density * scale), prev, p, (d) => {
    d.vx = rand(-0.1, 0.1);
    d.vy = rand(0.2, 0.45);
    d.vz = rand(-0.1, 0.1);
    d.drag = 1.2;
    d.life = rand(0.6, 1.0);
    d.size0 = 0.12 * scale;
    d.size1 = rand(0.4, 0.55) * scale;
    k.col(d, SMOKE, SMOKE_END);
    d.alpha = 0.45;
    d.fadeIn = 0.2;
    d.fadeOut = 0.6;
    d.shape = Shape.Smoke;
    d.rot = Math.random() * 6.28;
    d.rotVel = rand(-1, 1);
  });
  k.trail(k.add, rates.ember.tick(dt, 30 * k.density * scale), prev, p, (d) => {
    randomDir(_d);
    d.vx = _d.x * 0.7 - dir.x * 0.4;
    d.vy = _d.y * 0.7 + 0.3;
    d.vz = _d.z * 0.7 - dir.z * 0.4;
    d.gravity = -1.6;
    d.drag = 0.8;
    d.life = rand(0.4, 0.8);
    d.size0 = 0.04;
    d.size1 = 0.015;
    k.col(d, FIRE, FIRE_DEEP);
    d.shape = Shape.Spark;
    d.stretch = 0.05;
    d.flicker = 0.6;
  });
}

export function explode(k: FxKit, at: V3, scale: number) {
  k.burstP({
    pool: 'add', count: 40 * scale, at, speed: [2, 5], life: [0.35, 0.7], size: [0.045, 0.06], grow: 0.4,
    c0: FIRE_HOT, c1: EMBER, gravity: -6, drag: 2, shape: Shape.Spark, stretch: 0.05,
  });
  k.burstP({
    pool: 'add', count: 26 * scale, at, spread: 0.08 * scale, speed: [0.4, 1.6 * scale], life: [0.28, 0.55], size: [0.26, 0.34],
    grow: 1.8 * scale, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, alpha: 0.8, drag: 4, vy: 0.3, fadeOut: 0.7,
  });
  k.burstP({
    pool: 'norm', count: 14 * scale, at, spread: 0.1, dir: 'hemi', speed: [0.3, 0.9], vy: 0.35, life: [0.9, 1.5], size: [0.3, 0.4],
    grow: 2.6, c0: SMOKE, c1: SMOKE_END, alpha: 0.55, drag: 2, shape: Shape.Smoke, fadeIn: 0.15, rotVel: 1,
  });
  k.burstP({
    pool: 'add', count: 14 * scale, at, dir: 'up', cone: 0.9, speed: [1, 2.6], life: [0.8, 1.3], size: [0.035, 0.05], grow: 0.5,
    c0: FIRE, c1: FIRE_DEEP, gravity: -3, drag: 0.6, shape: Shape.Spark, stretch: 0.04, flicker: 0.6,
  });
  k.ring(at, { style: 'soft', color: EMBER, r0: 0.1, r1: 0.55 * scale, dur: 0.32, width: 0.07, alpha: 0.55, billboard: true });
  k.flash(at, 0xff8a3a, 14 * scale, 0.5);
}

export function shards(k: FxKit, at: V3, count: number) {
  k.burstP({
    pool: 'add', count, at, spread: 0.06, speed: [1.5, 3.6], vy: 0.6, life: [0.5, 0.85], size: [0.08, 0.14], grow: 0.6,
    c0: [FROST_CORE, FROST], c1: FROST_DEEP, gravity: -6, drag: 1.2, shape: Shape.Shard, rotVel: 10, fadeOut: 0.4,
  });
  k.burstP({
    pool: 'norm', count: count * 0.55, at, spread: 0.12, speed: [0.3, 1], life: [0.8, 1.25], size: [0.22, 0.3], grow: 2.6,
    c0: MIST, alpha: 0.42, drag: 3, shape: Shape.Smoke, fadeIn: 0.1, rotVel: 1,
  });
}

export function lightning(k: FxKit, from: V3, to: V3, dur: number, width: number, branches: number, color: RGB) {
  const main = k.ribbon(33, 1);
  const subs: { r: Ribbon; at: number; dir: V3; len: number }[] = [];
  const dist = from.distanceTo(to);
  for (let i = 0; i < branches; i++) {
    const r = k.ribbon(9, 1);
    subs.push({ r, at: 0, dir: new THREE.Vector3(), len: 0 });
  }
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const axis = new THREE.Vector3().subVectors(to, from).normalize();
  let next = 0;
  let flick = 1;
  const regen = () => {
    jagged(main.pts, main.n, from, to, 0.16);
    for (let i = 0; i < main.n; i++) {
      const u = i / (main.n - 1);
      main.width[i] = width * (0.75 + 0.25 * Math.sin(u * Math.PI));
      main.alpha[i] = 1;
    }
    for (const s of subs) {
      const at = 6 + Math.floor(Math.random() * (main.n - 12));
      a.fromArray(main.pts, at * 3);
      randomDir(s.dir).multiplyScalar(0.8).add(axis).normalize();
      b.copy(a).addScaledVector(s.dir, dist * rand(0.18, 0.4));
      jagged(s.r.pts, s.r.n, a, b, 0.25);
      for (let i = 0; i < s.r.n; i++) {
        const u = i / (s.r.n - 1);
        s.r.width[i] = width * 0.6 * (1 - u * 0.7);
        s.r.alpha[i] = 1 - u;
      }
    }
    flick = rand(0.55, 1);
  };
  k.run(
    (t) => {
      if (t >= next) {
        regen();
        next = t + 0.05;
      }
      const fade = envelope(t, 0, 0.03, dur, dur * 0.35) * flick;
      main.build(k.cam, color, fade);
      for (const s of subs) s.r.build(k.cam, color, fade * 0.8);
      return t < dur;
    },
    () => {
      main.dispose();
      for (const s of subs) s.r.dispose();
    },
  );
}

/** A streak travelling along a parametric path; path(s, out) for s in 0..1. */
export function streak(k: FxKit, path: (s: number, out: V3) => void, dur: number, delay: number, len: number, width: number, color: RGB, alpha: number) {
  const r = k.ribbon(22, 0.25);
  r.mesh.visible = false;
  const p = new THREE.Vector3();
  k.run(
    (t) => {
      const lt = t - delay;
      if (lt < 0) return true;
      r.mesh.visible = true;
      const head = (lt / dur) * (1 + len);
      for (let i = 0; i < r.n; i++) {
        const f = i / (r.n - 1);
        const s = head - len * (1 - f);
        path(clamp01(s), p);
        r.pts[i * 3] = p.x;
        r.pts[i * 3 + 1] = p.y;
        r.pts[i * 3 + 2] = p.z;
        r.width[i] = width * Math.sin(f * Math.PI) + 0.002;
        const inside = s >= 0 && s <= 1 ? 1 : 0;
        r.alpha[i] = alpha * Math.pow(f, 1.4) * inside;
      }
      r.build(k.cam, color);
      return lt < dur;
    },
    () => r.dispose(),
  );
}

/** The landing of a fire blast: a ring of flame racing out over a 3×3 square, sparks and smoke. */
export function fireBloom(k: FxKit, to: V3, gy: number) {
  const c = lift(to, gy + 0.05);
  k.ring(c, { style: 'fire', color: L('#ff8a30', 2.4), r0: 0.15, r1: 1.45, dur: 0.85, width: 0.16, fadeOut: 0.5 });
  k.ring(c, { style: 'disc', color: FIRE_DEEP, r0: 1.2, r1: 1.5, dur: 1.0, alpha: 0.35, fadeOut: 0.7 });
  // Flames racing outward with the ring.
  k.emitN(k.add, 70, (d, i, n) => {
    const a = (i / n) * Math.PI * 2 + rand(-0.05, 0.05);
    const sp = rand(1.6, 2.1);
    d.x = c.x + Math.cos(a) * 0.15;
    d.y = c.y + 0.05;
    d.z = c.z + Math.sin(a) * 0.15;
    d.vx = Math.cos(a) * sp;
    d.vy = rand(0.3, 0.9);
    d.vz = Math.sin(a) * sp;
    d.drag = 1.6;
    d.life = rand(0.45, 0.75);
    d.size0 = rand(0.22, 0.32);
    d.size1 = 0.08;
    k.col(d, Math.random() < 0.3 ? FLAME_HOT : FLAME, FLAME_DEEP);
    d.fadeOut = 0.6;
  });
  k.burstP({
    pool: 'add', count: 40, at: c, dir: 'up', cone: 1.2, speed: [2.5, 5], life: [0.6, 1.1], size: [0.04, 0.06], grow: 0.4,
    c0: [FIRE_HOT, FIRE], c1: EMBER, gravity: -6, drag: 0.8, shape: Shape.Spark, stretch: 0.045, flicker: 0.4,
  });
  k.burstP({
    pool: 'norm', count: 16, at: c, spread: 1.0, disc: true, dir: 'up', speed: [0.3, 0.7], life: [1, 1.6], size: [0.35, 0.45],
    grow: 2.2, c0: SMOKE, c1: SMOKE_END, alpha: 0.45, drag: 1.5, shape: Shape.Smoke, fadeIn: 0.2, rotVel: 0.8,
  });
  k.flash(to, 0xff7a2a, 20, 0.8, { flicker: 0.2 });
}

/**
 * The crystalline dome closing over a figure for `dur` seconds: `tick` sizes it and drives its shine
 * (`uAlpha`, `uSweep`). Returns its own material, to colour it.
 */
export function domeOver(k: FxKit, to: V3, dur: number, tick: (t: number, dome: THREE.Mesh, u: THREE.ShaderMaterial['uniforms']) => void): THREE.ShaderMaterial {
  const mat = k.domeMat.clone();
  mat.uniforms.uTime = k.uTime;
  const dome = new THREE.Mesh(k.dome, mat);
  dome.position.set(to.x, ground(to), to.z);
  dome.renderOrder = 9;
  dome.frustumCulled = false;
  k.root.add(dome);
  k.run(
    (t) => {
      tick(t, dome, mat.uniforms);
      return t < dur;
    },
    () => {
      dome.removeFromParent();
      mat.dispose();
    },
  );
  return mat;
}
