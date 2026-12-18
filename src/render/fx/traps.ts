// Trap visuals, sprung under a hero.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { metalMaterial } from '../materials';
import { Rate, Shape } from './particles';
import { easeInQuad, easeOutBack, rand } from '../../lib/math';
import { type FxKit, type V3, lift } from './kit';
import { FIRE, EMBER, FIRE_DEEP, FLAME_HOT, FLAME, FLAME_DEEP, SMOKE, SMOKE_END, DUST, DUST_END, STONE, PARRY } from './palette';
import type { TrapType } from '../../engine/types';

/** A pit opening: dust sucked down into it, stones falling in, then a puff rising. */
function pit(k: FxKit, gy: number, c: V3): number {
  const count = k.n(30);
  for (let i = 0; i < count; i++) {
    const d = k.norm.def();
    const a = Math.random() * Math.PI * 2;
    const r = rand(0.42, 0.6);
    d.x = c.x + Math.cos(a) * r;
    d.y = gy + rand(0.02, 0.12);
    d.z = c.z + Math.sin(a) * r;
    d.vy = rand(-0.15, 0.05);
    d.ox = c.x;
    d.oz = c.z;
    d.radial = rand(-0.9, -0.6);
    d.spin = rand(0.6, 1.2);
    d.life = rand(0.6, 0.9);
    d.size0 = rand(0.18, 0.24);
    d.size1 = d.size0 * 1.8;
    k.col(d, DUST, DUST_END);
    d.alpha = 0.6;
    d.shape = Shape.Smoke;
    d.rot = Math.random() * 6;
    d.rotVel = rand(-1, 1);
    d.fadeIn = 0.15;
    k.norm.emit(d);
  }
  k.burstP({
    pool: 'norm', count: 20, at: lift(c, gy + 0.08), spread: 0.4, disc: true, dir: 'up', cone: 0.6,
    speed: [0.2, 0.9], life: [0.6, 0.9], size: [0.05, 0.09], c0: STONE, gravity: -9, shape: Shape.Shard, rotVel: 8, fadeOut: 0.15,
  });
  k.after(0.3, () =>
    k.burstP({
      pool: 'norm', count: 12, at: lift(c, gy + 0.05), spread: 0.3, disc: true, dir: 'up', cone: 0.5,
      speed: [0.4, 0.9], life: [0.8, 1.2], size: [0.2, 0.26], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.5, drag: 1.8,
      shape: Shape.Smoke, rotVel: 1, fadeIn: 0.2,
    }),
  );
  return 0.9;
}

/** Spears stabbing up out of the floor and sinking back, with dust and sparks. */
function spear(k: FxKit, gy: number, c: V3): number {
  const [geo] = k.geometries('spear', () => [
    mergeGeometries([
      new THREE.CylinderGeometry(0.02, 0.024, 0.8, 6).translate(0, -0.4, 0),
      new THREE.ConeGeometry(0.045, 0.2, 4).translate(0, 0.1, 0),
      new THREE.CylinderGeometry(0.04, 0.04, 0.03, 6).translate(0, -0.01, 0),
    ]),
  ]);
  const g = new THREE.Group();
  const mat = metalMaterial('steel');
  const offs = [
    [0, 0],
    [0.22, 0.18],
    [-0.22, 0.16],
    [0.17, -0.22],
    [-0.18, -0.2],
    [0.02, 0.3],
    [0.3, -0.02],
  ];
  const spears = offs.slice(0, k.quality === 'low' ? 5 : 7).map(([x, z]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(c.x + x + rand(-0.03, 0.03), gy - 0.4, c.z + z + rand(-0.03, 0.03));
    m.rotation.set(rand(-0.12, 0.12), Math.random() * 6, rand(-0.12, 0.12));
    m.castShadow = true;
    g.add(m);
    return { m, h: rand(0.38, 0.5), d: rand(0, 0.04) };
  });
  k.root.add(g);
  k.run(
    (t) => {
      for (const s of spears) {
        const lt = t - s.d;
        const up = easeOutBack(lt / 0.09);
        const down = easeInQuad((lt - 0.5) / 0.28);
        s.m.position.y = gy - 0.4 + (s.h + 0.4) * Math.max(0, up * (1 - down));
      }
      return t < 0.85;
    },
    () => g.removeFromParent(),
  );
  k.burstP({
    pool: 'norm', count: 18, at: lift(c, gy + 0.05), spread: 0.35, disc: true, dir: 'hemi', speed: [0.4, 1.2],
    life: [0.5, 0.9], size: [0.14, 0.2], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.5, drag: 2.5, shape: Shape.Smoke, rotVel: 1,
  });
  k.burstP({
    pool: 'add', count: 10, at: lift(c, gy + 0.3), spread: 0.3, speed: [0.8, 2], life: [0.15, 0.3],
    size: [0.03, 0.04], c0: PARRY, c1: FIRE, drag: 3, gravity: -4, shape: Shape.Spark,
  });
  return 0.8;
}

/** A fire glyph: the rune flares, then a column of fire. */
function glyph(k: FxKit, gy: number, c: V3): number {
  k.ring(lift(c, gy), {
    style: 'rune', color: EMBER, r0: 0.5, r1: 0.5, dur: 1.2, width: 0.16, fadeIn: 0.2, fadeOut: 0.3, ease: (x) => x,
  });
  k.ring(c, { style: 'disc', color: FIRE_DEEP, r0: 0.45, r1: 0.55, dur: 1.2, alpha: 0.8, fadeIn: 0.25, fadeOut: 0.4 });
  k.flash(lift(c, gy + 0.3), 0xff7a2a, 3, 0.3, { hold: 0.25 });
  const fire = new Rate();
  const sparks = new Rate();
  const smoke = new Rate();
  k.after(0.25, () => {
    k.flash(lift(c, gy + 0.8), 0xff8a3a, 18, 0.85, { hold: 0.45, flicker: 0.3 });
    k.run((t, dt) => {
      const kn = fire.tick(dt, 170 * k.mul);
      for (let i = 0; i < kn; i++) {
        const d = k.add.def();
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * 0.24;
        d.x = c.x + Math.cos(a) * r;
        d.y = gy + 0.05;
        d.z = c.z + Math.sin(a) * r;
        d.vx = Math.cos(a) * 0.2;
        d.vy = rand(2.8, 4.2);
        d.vz = Math.sin(a) * 0.2;
        d.drag = 0.6;
        d.life = rand(0.45, 0.75);
        d.size0 = rand(0.28, 0.38);
        d.size1 = 0.06;
        k.col(d, Math.random() < 0.4 ? FLAME_HOT : FLAME, FLAME_DEEP);
        d.fadeOut = 0.6;
        k.add.emit(d);
      }
      const ks = sparks.tick(dt, 50 * k.mul);
      for (let i = 0; i < ks; i++) {
        const d = k.add.def();
        d.x = c.x + rand(-0.2, 0.2);
        d.y = gy + rand(0.1, 0.6);
        d.z = c.z + rand(-0.2, 0.2);
        d.vx = rand(-1, 1);
        d.vy = rand(2.5, 4.5);
        d.vz = rand(-1, 1);
        d.gravity = -4;
        d.drag = 0.6;
        d.life = rand(0.6, 1);
        d.size0 = 0.04;
        d.size1 = 0.015;
        k.col(d, FIRE, FIRE_DEEP);
        d.shape = Shape.Spark;
        d.flicker = 0.5;
        k.add.emit(d);
      }
      const km = smoke.tick(dt, 18 * k.mul);
      for (let i = 0; i < km; i++) {
        const d = k.norm.def();
        d.x = c.x + rand(-0.15, 0.15);
        d.y = gy + rand(1.1, 1.4);
        d.z = c.z + rand(-0.15, 0.15);
        d.vx = rand(-0.2, 0.2);
        d.vy = rand(0.5, 0.9);
        d.vz = rand(-0.2, 0.2);
        d.drag = 1;
        d.life = rand(0.8, 1.2);
        d.size0 = 0.3;
        d.size1 = 0.8;
        k.col(d, SMOKE, SMOKE_END);
        d.alpha = 0.45;
        d.shape = Shape.Smoke;
        d.rot = Math.random() * 6;
        d.rotVel = rand(-1, 1);
        d.fadeIn = 0.25;
        k.norm.emit(d);
      }
      return t < 0.6;
    });
  });
  return 1.1;
}

/** One visual per trap type (a new type fails to compile until it has one), at floor point `c` (height `gy`) under the victim. */
export const TRAPS: Record<TrapType, (k: FxKit, gy: number, c: V3) => number> = { pit, spear, glyph };
