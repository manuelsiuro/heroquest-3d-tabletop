// The spells' visuals: one entry per spell in SPELL_FX, so a new spell fails to compile until it has one.

import * as THREE from 'three';
import { Rate, Shape } from './particles';
import { easeInQuad, easeOutBack, easeOutCubic, pick, rand } from '../../lib/math';
import { type FxKit, type V3, UP, _d, envelope, ground, lift, randomDir } from './kit';
import { L, FIRE_HOT, FIRE, EMBER, FIRE_DEEP, FROST_CORE, FROST, FROST_DEEP, MIST, MIST_GLOW, STORM_CORE, STORM, STORM_VIOLET, BOLT_TINT, WIND, GROVE, GROVE_GOLD, GROVE_DEEP, PETAL, PETAL_GOLD, LEAF, LEAF2, DUST, DUST_END } from './palette';
import { fireTrail, explode, shards, lightning, streak, fireBloom } from './shared';
import type { SpellVisual } from '../types';

function cinderBolt(k: FxKit, from: V3, to: V3) {
  const hit = k.front(to, from);
  to = hit;
  const core = k.core(EMBER, FIRE_HOT, 0.11);
  const rates = { fire: new Rate(), smoke: new Rate(), ember: new Rate() };
  const lightPos = from.clone();
  const T = k.fly(
    from,
    to,
    8,
    0.05,
    0.25,
    (p, prev, dir, dt) => {
      core.mesh.position.copy(p);
      core.mesh.scale.setScalar(0.11 * (0.9 + 0.2 * Math.random()));
      lightPos.copy(p);
      fireTrail(k, prev, p, dir, dt, rates);
    },
    () => explode(k, hit, 1),
    core.dispose,
  );
  k.flash(from, 0xff8a3a, 5, T + 0.05, { hold: T, follow: lightPos, flicker: 0.25 });
  return T + 0.35;
}

function emberBurst(k: FxKit, from: V3, to: V3) {
  const core = k.core(EMBER, FIRE_HOT, 0.16);
  const rates = { fire: new Rate(), smoke: new Rate(), ember: new Rate() };
  const lightPos = from.clone();
  const dist = from.distanceTo(to);
  const gy = ground(to);
  const T = k.fly(
    from,
    to,
    6.5,
    0.45 + dist * 0.16,
    0.4,
    (p, prev, dir, dt) => {
      core.mesh.position.copy(p);
      core.mesh.scale.setScalar(0.16 * (0.9 + 0.2 * Math.random()));
      core.mesh.rotation.y += dt * 6;
      lightPos.copy(p);
      fireTrail(k, prev, p, dir, dt, rates, 1.35);
    },
    () => {
      explode(k, k.front(to, from, 0.2), 1.3);
      fireBloom(k, to, gy);
    },
    core.dispose,
  );
  k.flash(from, 0xff8a3a, 6, T + 0.05, { hold: T, follow: lightPos, flicker: 0.25 });
  return T + 0.6;
}

function kindle(k: FxKit, to: V3) {
  const gy = ground(to);
  const c = lift(to, gy);
  const rate = new Rate();
  const dur = 1.1;
  k.ring(c, { style: 'soft', color: EMBER, r0: 0.42, r1: 0.48, dur: 1.3, width: 0.06, fadeIn: 0.25, fadeOut: 0.5 });
  k.ring(c, { style: 'disc', color: FIRE_DEEP, r0: 0.5, r1: 0.55, dur: 1.3, alpha: 0.5, fadeIn: 0.3, fadeOut: 0.5 });
  k.run((t, dt) => {
    const kn = rate.tick(dt, 80 * k.mul);
    for (let i = 0; i < kn; i++) {
      const d = k.add.def();
      const a = (t * 7 + i * 2.4 + Math.random() * 0.4) % (Math.PI * 2);
      const r = rand(0.34, 0.46);
      d.x = c.x + Math.cos(a) * r;
      d.y = gy + rand(0.03, 0.2);
      d.z = c.z + Math.sin(a) * r;
      d.vy = rand(0.8, 1.3);
      d.ox = c.x;
      d.oz = c.z;
      d.spin = 3.6;
      d.radial = -0.08;
      d.life = rand(0.8, 1.2);
      d.size0 = rand(0.05, 0.08);
      d.size1 = 0.015;
      k.col(d, Math.random() < 0.3 ? FIRE_HOT : FIRE, FIRE_DEEP);
      d.flicker = 0.5;
      d.fadeIn = 0.1;
      d.shape = Math.random() < 0.5 ? Shape.Spark : Shape.Soft;
      d.stretch = 0.08;
      k.add.emit(d);
    }
    return t < dur;
  });
  k.flash(to, 0xffa050, 5, 1.3, { hold: 0.8, flicker: 0.3 });
  return 1.2;
}

function rimeLance(k: FxKit, from: V3, to: V3) {
  to = k.front(to, from, 0.25);
  const spear = new THREE.Mesh(k.crystal, k.iceMat);
  spear.scale.set(0.65, 0.8, 0.65);
  spear.renderOrder = 5;
  k.root.add(spear);
  const glow = k.core(L('#5f9cf0', 1.2), L('#dff2ff', 2.2), 0.085);
  const mist = new Rate();
  const snow = new Rate();
  const lightPos = from.clone();
  const T = k.fly(
    from,
    to,
    10,
    0.02,
    0.2,
    (p, prev, dir, dt) => {
      spear.quaternion.setFromUnitVectors(UP, dir);
      spear.position.copy(p).addScaledVector(dir, -0.8 * 0.5);
      spear.rotateY(dt * 9);
      glow.mesh.position.copy(p).addScaledVector(dir, -0.15);
      lightPos.copy(p);
      k.trail(k.add, mist.tick(dt, 140 * k.mul), prev, p, (d) => {
        randomDir(_d);
        d.vx = _d.x * 0.25;
        d.vy = _d.y * 0.25;
        d.vz = _d.z * 0.25;
        d.drag = 2;
        d.life = rand(0.3, 0.55);
        d.size0 = 0.2;
        d.size1 = rand(0.38, 0.5);
        k.col(d, MIST_GLOW, FROST_DEEP);
        d.alpha = 0.3;
        d.fadeOut = 0.7;
      });
      k.trail(k.add, snow.tick(dt, 40 * k.mul), prev, p, (d) => {
        randomDir(_d);
        d.vx = _d.x * 0.4;
        d.vy = _d.y * 0.4;
        d.vz = _d.z * 0.4;
        d.gravity = -0.5;
        d.drag = 1;
        d.life = rand(0.6, 1.0);
        d.size0 = rand(0.03, 0.05);
        d.size1 = 0.015;
        k.col(d, FROST_CORE, FROST);
        d.shape = Math.random() < 0.3 ? Shape.Star : Shape.Soft;
        d.rotVel = 4;
      });
    },
    () => {
      shards(k, to, 28);
      k.ring(to, { style: 'soft', color: FROST, r0: 0.1, r1: 0.6, dur: 0.3, width: 0.05, billboard: true });
      k.burstP({
        pool: 'add', count: 8, at: to, spread: 0.15, speed: [0.2, 0.6], life: [0.3, 0.5], size: [0.2, 0.3], c0: FROST_CORE,
        c1: FROST, shape: Shape.Star, rotVel: 3,
      });
      k.flash(to, 0x8cc4ff, 10, 0.4);
    },
    () => {
      spear.removeFromParent();
      glow.dispose();
    },
  );
  k.flash(from, 0x8cc4ff, 4, T + 0.05, { hold: T, follow: lightPos });
  return T + 0.3;
}

function frostbind(k: FxKit, to: V3) {
  const gy = ground(to);
  const count = k.quality === 'low' ? 6 : 9;
  const mesh = new THREE.InstancedMesh(k.crystal, k.iceMat, count);
  mesh.frustumCulled = false;
  k.root.add(mesh);
  const seeds = Array.from({ length: count }, (_, i) => ({
    a: (i / count) * Math.PI * 2 + rand(-0.25, 0.25),
    r: rand(0.26, 0.4),
    tilt: rand(0.2, 0.5),
    h: rand(0.38, 0.7),
    w: rand(0.8, 1.25),
    delay: i * 0.025 + rand(0, 0.05),
    twist: Math.random() * Math.PI,
  }));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const tangent = new THREE.Vector3();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const hold = 1.0;
  const dur = 1.25;
  let shattered = false;
  k.run(
    (t) => {
      for (let i = 0; i < count; i++) {
        const c = seeds[i];
        let g = easeOutBack((t - c.delay) / 0.28);
        if (t > hold) g *= 1 - easeInQuad((t - hold) / (dur - hold));
        g = Math.max(0.0001, g);
        // Lean outward from the centre: rotate around the tangent axis, then twist.
        tangent.set(-Math.sin(c.a), 0, Math.cos(c.a));
        q.setFromAxisAngle(tangent, -c.tilt).multiply(twist.setFromAxisAngle(UP, c.twist));
        p.set(to.x + Math.cos(c.a) * c.r, gy - 0.04, to.z + Math.sin(c.a) * c.r);
        s.set(c.w * 1.1, c.h * g, c.w * 1.1);
        m.compose(p, q, s);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (!shattered && t > hold) {
        shattered = true;
        shards(k, lift(to, gy + 0.3), 22);
      }
      return t < dur;
    },
    () => {
      mesh.removeFromParent();
      mesh.dispose();
    },
  );
  const c = lift(to, gy);
  k.ring(c, { style: 'soft', color: FROST, r0: 0.15, r1: 0.62, dur: 0.6, width: 0.06 });
  k.ring(c, { style: 'disc', color: FROST_DEEP, r0: 0.6, r1: 0.65, dur: 1.3, alpha: 0.55, fadeIn: 0.1, fadeOut: 0.4 });
  k.burstP({
    pool: 'norm', count: 16, at: lift(to, gy + 0.08), spread: 0.5, disc: true, dir: 'ring', speed: [0.2, 0.5],
    vy: 0.12, life: [0.9, 1.3], size: [0.22, 0.32], grow: 2, c0: MIST, alpha: 0.4, drag: 1.5, shape: Shape.Smoke, fadeIn: 0.2,
    rotVel: 0.8,
  });
  k.burstP({
    pool: 'add', count: 26, at: lift(to, gy + 1.0), spread: 0.55, disc: true, speed: [0, 0.1], vy: -0.35,
    life: [0.9, 1.4], size: [0.03, 0.05], c0: FROST_CORE, c1: FROST, fadeIn: 0.2, spin: 0.7,
  });
  k.burstP({
    pool: 'add', count: 6, at: lift(to, gy + 0.35), spread: 0.3, speed: [0, 0.1], life: [0.3, 0.6],
    size: [0.18, 0.26], c0: FROST_CORE, shape: Shape.Star, rotVel: 2, fadeIn: 0.3,
  });
  k.flash(to, 0x7fb8ff, 12, 0.7, { hold: 0.1 });
  return 1.1;
}

function glacialWard(k: FxKit, to: V3) {
  const gy = ground(to);
  const mat = k.domeMat.clone();
  mat.uniforms.uTime = k.uTime;
  const dome = new THREE.Mesh(k.dome, mat);
  dome.position.set(to.x, gy, to.z);
  dome.renderOrder = 9;
  dome.frustumCulled = false;
  k.root.add(dome);
  const R = 0.62;
  const dur = 1.6;
  k.run(
    (t) => {
      const g = easeOutBack(t / 0.38);
      dome.scale.set(R * g, R * 1.45 * g, R * g);
      dome.rotation.y = t * 0.3;
      mat.uniforms.uAlpha.value = envelope(t, 0, 0.08, dur, 0.4);
      mat.uniforms.uSweep.value = ((t * 0.9) % 1.2) - 0.1;
      return t < dur;
    },
    () => {
      dome.removeFromParent();
      mat.dispose();
    },
  );
  const c = lift(to, gy);
  k.ring(c, { style: 'soft', color: FROST, r0: R, r1: R + 0.02, dur, width: 0.04, alpha: 0.6, fadeIn: 0.2, fadeOut: 0.3 });
  k.ring(c, { style: 'rune', color: L('#7fb8ff', 1.4), r0: R * 0.7, r1: R * 0.95, dur, width: 0.12, alpha: 0.6, fadeIn: 0.3, fadeOut: 0.3 });
  k.burstP({
    pool: 'add', count: 36, at: lift(to, gy + 0.55), spread: 0.55, speed: [0, 0.05], vy: -0.12,
    life: [1.0, 1.6], size: [0.025, 0.05], c0: FROST_CORE, c1: FROST, fadeIn: 0.3, spin: 0.6, flicker: 0.3,
  });
  k.flash(to, 0x9cc8ff, 4.5, 1.4, { hold: 0.4 });
  return 1.4;
}

function chainLightning(k: FxKit, from: V3, to: V3) {
  const dur = 0.5;
  to = k.front(to, from, 0.15);
  lightning(k, from, to, dur, 0.26, k.quality === 'low' ? 1 : 3, BOLT_TINT);
  k.burstP({
    pool: 'add', count: 34, at: to, speed: [2, 5], life: [0.25, 0.5], size: [0.04, 0.05], c0: [STORM_CORE, STORM, STORM_VIOLET],
    c1: STORM, gravity: -4, drag: 2.5, shape: Shape.Spark, stretch: 0.04,
  });
  k.burstP({
    pool: 'add', count: 10, at: from, speed: [1, 2.5], life: [0.2, 0.35], size: [0.03, 0.04], c0: STORM_CORE, c1: STORM, drag: 3,
    shape: Shape.Spark, stretch: 0.04,
  });
  k.burstP({ pool: 'add', count: 2, at: to, speed: [0, 0], life: [0.25, 0.3], size: [0.7, 0.8], grow: 0.3, c0: STORM_CORE, shape: Shape.Star });
  k.ring(to, { style: 'soft', color: STORM, r0: 0.1, r1: 0.55, dur: 0.28, width: 0.05, alpha: 0.55, billboard: true });
  k.flash(to, 0xbcd0ff, 18, dur + 0.15, { hold: dur * 0.6, flicker: 0.7 });
  return dur;
}

function gale(k: FxKit, from: V3, to: V3) {
  const a = from.clone();
  const b = to.clone();
  const axis = new THREE.Vector3().subVectors(b, a);
  if (axis.lengthSq() < 1e-6) axis.set(0, 0, 1);
  const len = axis.length();
  axis.normalize();
  const p1 = new THREE.Vector3().crossVectors(axis, UP);
  if (p1.lengthSq() < 1e-6) p1.set(1, 0, 0);
  p1.normalize();
  const p2 = new THREE.Vector3().crossVectors(p1, axis).normalize();
  const streaks = k.quality === 'low' ? 4 : 7;
  for (let i = 0; i < streaks; i++) {
    const th0 = (i / streaks) * Math.PI * 2 + rand(-0.3, 0.3);
    const turns = rand(1.2, 2.0) * Math.PI * 2;
    const r0 = rand(0.08, 0.16);
    const r1 = rand(0.38, 0.55);
    streak(k, 
      (s, out) => {
        const th = th0 + s * turns;
        const r = r0 + (r1 - r0) * s;
        out.copy(a).addScaledVector(axis, s * len).addScaledVector(p1, Math.cos(th) * r).addScaledVector(p2, Math.sin(th) * r);
      },
      0.55,
      i * 0.05,
      0.4,
      0.06,
      WIND,
      0.55,
    );
  }
  // Dust and leaves carried along.
  const count = k.n(22);
  for (let i = 0; i < count; i++) {
    const d = k.norm.def();
    const f = Math.random() * 0.3;
    d.x = a.x + axis.x * f * len + rand(-0.2, 0.2);
    d.y = a.y + rand(-0.25, 0.2);
    d.z = a.z + axis.z * f * len + rand(-0.2, 0.2);
    const sp = rand(2.4, 3.6);
    d.vx = axis.x * sp + rand(-0.4, 0.4);
    d.vy = axis.y * sp + rand(-0.1, 0.4);
    d.vz = axis.z * sp + rand(-0.4, 0.4);
    d.drag = 1.4;
    d.gravity = -0.4;
    d.life = rand(0.6, 0.95);
    const leaf = Math.random() < 0.35;
    d.shape = leaf ? Shape.Leaf : Shape.Smoke;
    d.size0 = leaf ? rand(0.07, 0.1) : rand(0.14, 0.2);
    d.size1 = leaf ? d.size0 : d.size0 * 2.4;
    k.col(d, leaf ? pick([LEAF, LEAF2]) : DUST, leaf ? LEAF2 : DUST_END);
    d.alpha = leaf ? 1 : 0.4;
    d.rot = Math.random() * 6;
    d.rotVel = rand(-9, 9);
    d.fadeIn = 0.1;
    k.norm.emit(d);
  }
  const motes = k.n(24);
  for (let i = 0; i < motes; i++) {
    const d = k.add.def();
    randomDir(_d).multiplyScalar(0.25);
    d.x = a.x + _d.x;
    d.y = a.y + _d.y;
    d.z = a.z + _d.z;
    const sp = rand(2.6, 3.8);
    d.vx = axis.x * sp + _d.x;
    d.vy = axis.y * sp + _d.y;
    d.vz = axis.z * sp + _d.z;
    d.drag = 1.2;
    d.life = rand(0.4, 0.7);
    d.size0 = rand(0.025, 0.04);
    d.size1 = 0.01;
    k.col(d, WIND, WIND);
    d.alpha = 0.8;
    d.shape = Shape.Spark;
    d.stretch = 0.05;
    k.add.emit(d);
  }
  k.after(0.45, () =>
    k.burstP({
      pool: 'norm', count: 14, at: lift(b, ground(b) + 0.1), spread: 0.3, disc: true, dir: 'hemi',
      speed: [0.4, 1.1], life: [0.6, 0.9], size: [0.18, 0.24], grow: 2.2, c0: DUST, c1: DUST_END, alpha: 0.45, drag: 2.5,
      shape: Shape.Smoke, rotVel: 1,
    }),
  );
  return 0.8;
}

function tailwind(k: FxKit, to: V3) {
  const gy = ground(to);
  const streaks = k.quality === 'low' ? 3 : 5;
  for (let i = 0; i < streaks; i++) {
    const th0 = (i / streaks) * Math.PI * 2;
    const turns = rand(1.3, 1.7) * Math.PI * 2;
    const r0 = rand(0.44, 0.52);
    streak(k, 
      (s, out) => {
        const th = th0 + s * turns;
        const r = r0 - s * 0.14;
        out.set(to.x + Math.cos(th) * r, gy + 0.06 + s * 1.25, to.z + Math.sin(th) * r);
      },
      0.85,
      i * 0.07,
      0.45,
      0.055,
      WIND,
      0.6,
    );
  }
  k.burstP({
    pool: 'add', count: 30, at: lift(to, gy + 0.1), spread: 0.45, disc: true, speed: [0, 0.05], vy: 1.1,
    life: [0.7, 1.1], size: [0.025, 0.045], c0: WIND, alpha: 0.9, spin: 4.5, radial: -0.12, fadeIn: 0.15,
  });
  k.burstP({
    pool: 'norm', count: 10, at: lift(to, gy + 0.05), spread: 0.4, disc: true, dir: 'ring', speed: [0.3, 0.6],
    life: [0.5, 0.8], size: [0.16, 0.22], grow: 2, c0: DUST, c1: DUST_END, alpha: 0.35, drag: 2, shape: Shape.Smoke, spin: 2,
  });
  return 1.1;
}

function mendingBloom(k: FxKit, to: V3) {
  const gy = ground(to);
  const c = lift(to, gy);
  const rate = new Rate();
  const petals = new Rate();
  k.run((t, dt) => {
    const kn = rate.tick(dt, 70 * k.mul);
    for (let i = 0; i < kn; i++) {
      const d = k.add.def();
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.55, 0.75);
      d.x = c.x + Math.cos(a) * r;
      d.y = gy + rand(1.35, 1.75);
      d.z = c.z + Math.sin(a) * r;
      d.vy = -1.15;
      d.ox = c.x;
      d.oz = c.z;
      d.spin = 3.2;
      d.radial = -0.48;
      d.life = rand(1.0, 1.2);
      d.size0 = rand(0.05, 0.08);
      d.size1 = 0.03;
      k.col(d, GROVE_GOLD, GROVE);
      d.fadeIn = 0.2;
      d.fadeOut = 0.3;
      d.flicker = 0.25;
      k.add.emit(d);
    }
    const kp = petals.tick(dt, 14 * k.mul);
    for (let i = 0; i < kp; i++) {
      const d = k.norm.def();
      const a = Math.random() * Math.PI * 2;
      const r = rand(0.2, 0.6);
      d.x = c.x + Math.cos(a) * r;
      d.y = gy + rand(1.2, 1.5);
      d.z = c.z + Math.sin(a) * r;
      d.vy = -0.2;
      d.gravity = -0.5;
      d.drag = 1.6;
      d.ox = c.x;
      d.oz = c.z;
      d.spin = 1.4;
      d.life = rand(1.1, 1.5);
      d.size0 = d.size1 = rand(0.07, 0.1);
      const pc = pick([PETAL, PETAL_GOLD]);
      k.col(d, pc, pc);
      d.shape = Shape.Leaf;
      d.rot = Math.random() * 6;
      d.rotVel = rand(-4, 4);
      d.fadeIn = 0.15;
      k.norm.emit(d);
    }
    return t < 0.8;
  });
  k.ring(c, { style: 'soft', color: GROVE, r0: 0.38, r1: 0.55, dur: 1.4, width: 0.07, fadeIn: 0.3, fadeOut: 0.4 });
  k.ring(c, { style: 'disc', color: GROVE_GOLD, r0: 0.45, r1: 0.6, dur: 1.4, alpha: 0.4, fadeIn: 0.4, fadeOut: 0.4 });
  k.after(0.95, () => {
    k.burstP({
      pool: 'add', count: 26, at: lift(to, gy + 0.3), spread: 0.3, disc: true, dir: 'up', cone: 0.5,
      speed: [0.5, 1.1], life: [0.5, 0.9], size: [0.04, 0.07], c0: [GROVE_GOLD, GROVE], c1: GROVE_DEEP, drag: 1.5, spin: 2,
    });
    k.burstP({
      pool: 'add', count: 2, at: to, speed: [0, 0], life: [0.35, 0.4], size: [0.6, 0.7], grow: 0.4, c0: GROVE_GOLD, shape: Shape.Star,
      rotVel: 1,
    });
  });
  k.flash(to, 0xa8f08a, 6, 1.4, { hold: 0.9 });
  return 1.3;
}

function verdantVeil(k: FxKit, to: V3) {
  const gy = ground(to);
  const mat = k.veilMat.clone();
  mat.uniforms.uTime = k.uTime;
  const veil = new THREE.Mesh(k.veil, mat);
  veil.position.set(to.x, gy, to.z);
  veil.renderOrder = 12;
  veil.frustumCulled = false;
  k.root.add(veil);
  const dur = 1.6;
  k.run(
    (t) => {
      const g = easeOutCubic(t / 0.35);
      veil.scale.set(0.95 + 0.05 * g, Math.max(0.001, g), 0.95 + 0.05 * g);
      veil.rotation.y = t * 0.8;
      mat.uniforms.uAlpha.value = envelope(t, 0, 0.1, dur, 0.5);
      mat.uniforms.uSweep.value = (t / dur) * 1.2;
      return t < dur;
    },
    () => {
      veil.removeFromParent();
      mat.dispose();
    },
  );
  const c = lift(to, gy);
  k.ring(c, { style: 'soft', color: GROVE, r0: 0.45, r1: 0.5, dur, width: 0.05, fadeIn: 0.2, fadeOut: 0.35 });
  k.burstP({
    pool: 'add', count: 34, at: lift(to, gy + 0.1), spread: 0.48, disc: true, speed: [0, 0.05], vy: 0.7,
    life: [0.9, 1.4], size: [0.03, 0.055], c0: [GROVE, GROVE_GOLD], c1: GROVE_DEEP, spin: 1.6, fadeIn: 0.2, flicker: 0.3,
  });
  k.burstP({
    pool: 'norm', count: 8, at: lift(to, gy + 0.2), spread: 0.45, disc: true, speed: [0, 0.05], vy: 0.5,
    life: [1.1, 1.5], size: [0.08, 0.1], c0: [LEAF, LEAF2], shape: Shape.Leaf, spin: 2, rotVel: 4, drag: 0.5, fadeIn: 0.15,
  });
  k.flash(to, 0x8fe07a, 5, 1.5, { hold: 0.8 });
  return 1.4;
}

function renewal(k: FxKit, from: V3) {
  const gy = ground(from);
  const c = lift(from, gy);
  const R = 3;
  const T = 0.95;
  k.ring(c, { style: 'soft', color: GROVE_GOLD, r0: 0.2, r1: R, dur: T + 0.2, width: 0.12, alpha: 0.8, fadeOut: 0.45 });
  k.ring(c, { style: 'soft', color: GROVE, r0: 0.15, r1: R * 0.85, dur: T + 0.2, width: 0.06, delay: 0.15, fadeOut: 0.5 });
  k.ring(c, { style: 'disc', color: GROVE, r0: 0.5, r1: 1.0, dur: 1.3, alpha: 0.35, fadeOut: 0.6 });
  const leaves = new Rate();
  const motes = new Rate();
  k.run((t, dt) => {
    const r = 0.2 + (R - 0.2) * easeOutCubic(t / (T + 0.2));
    const kl = leaves.tick(dt, 44 * k.mul);
    for (let i = 0; i < kl; i++) {
      const d = k.norm.def();
      const a = Math.random() * Math.PI * 2;
      d.x = c.x + Math.cos(a) * r;
      d.y = gy + 0.05;
      d.z = c.z + Math.sin(a) * r;
      d.vy = rand(0.8, 1.4);
      d.vx = Math.cos(a) * 0.3;
      d.vz = Math.sin(a) * 0.3;
      d.gravity = -0.45;
      d.drag = 0.9;
      d.life = rand(1.0, 1.5);
      d.size0 = d.size1 = rand(0.07, 0.11);
      const lc = pick([LEAF, LEAF2, PETAL_GOLD]);
      k.col(d, lc, lc);
      d.shape = Shape.Leaf;
      d.rot = Math.random() * 6;
      d.rotVel = rand(-5, 5);
      d.fadeIn = 0.1;
      k.norm.emit(d);
    }
    const km = motes.tick(dt, 90 * k.mul);
    for (let i = 0; i < km; i++) {
      const d = k.add.def();
      const a = Math.random() * Math.PI * 2;
      d.x = c.x + Math.cos(a) * r;
      d.y = gy + 0.05;
      d.z = c.z + Math.sin(a) * r;
      d.vy = rand(0.5, 1.2);
      d.drag = 0.6;
      d.life = rand(0.6, 1.0);
      d.size0 = rand(0.04, 0.07);
      d.size1 = 0.02;
      k.col(d, pick([GROVE_GOLD, GROVE]), GROVE_DEEP);
      d.flicker = 0.3;
      k.add.emit(d);
    }
    return t < T;
  });
  k.flash(lift(from, gy + 0.3), 0xc8f09a, 8, 1.3, { hold: 0.5 });
  return 1.3;
}

/** How each spell looks (`play` returns its length in seconds) and how hard it jolts the camera as it lands. */
export const SPELL_FX: Record<SpellVisual, { play(k: FxKit, from: V3, to: V3): number; shake?: number }> = {
  cinder_bolt: { play: cinderBolt, shake: 0.08 },
  ember_burst: { play: emberBurst, shake: 0.08 },
  kindle: { play: (k, _from, to) => kindle(k, to) },
  rime_lance: { play: rimeLance },
  frostbind: { play: (k, _from, to) => frostbind(k, to) },
  glacial_ward: { play: (k, _from, to) => glacialWard(k, to) },
  chain_lightning: { play: chainLightning, shake: 0.08 },
  gale: { play: gale },
  tailwind: { play: (k, _from, to) => tailwind(k, to) },
  mending_bloom: { play: (k, _from, to) => mendingBloom(k, to) },
  verdant_veil: { play: (k, _from, to) => verdantVeil(k, to) },
  renewal: { play: (k, from) => renewal(k, from) },
};
