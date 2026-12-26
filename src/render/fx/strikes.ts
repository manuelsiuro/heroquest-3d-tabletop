// Blows and missiles: ranged shots, ash darts and chain lightning's hop, impacts on a figure,
// a vampire's drain and an elite's flare.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clothMaterial, leatherMaterial, metalMaterial, woodMaterial } from '../materials';
import { Rate, Shape } from './particles';
import { rand } from '../../lib/math';
import { type FxKit, type RGB, type V3, AXIS_Z, _d, ground, lift, randomDir } from './kit';
import { L, FIRE_HOT, FIRE, EMBER, FIRE_DEEP, ASH, ASH_DARK, STORM_CORE, STORM, STORM_VIOLET, BOLT_TINT, WIND, BLOOD, BLOOD_END, PARRY, PARRY_BLUE, HIT_RING } from './palette';
import { lightning } from './shared';
import type { FxSystem } from '../types';

/** The two wooden missiles: their meshes (built once) and materials. */
const MISSILES: Record<'arrow' | 'bolt', { parts: () => THREE.BufferGeometry[]; materials: () => THREE.Material[] }> = {
  arrow: {
    parts: () => [
      new THREE.CylinderGeometry(0.011, 0.011, 0.46, 6).rotateX(Math.PI / 2),
      new THREE.ConeGeometry(0.026, 0.08, 4).rotateX(Math.PI / 2).translate(0, 0, 0.27),
      mergeGeometries([0, 1, 2].map((i) => new THREE.BoxGeometry(0.003, 0.045, 0.1).translate(0, 0.024, -0.17).rotateZ((i * Math.PI * 2) / 3))),
    ],
    materials: () => [woodMaterial('light'), metalMaterial('steel'), clothMaterial('#e6dcc4')],
  },
  bolt: {
    parts: () => [
      new THREE.CylinderGeometry(0.016, 0.014, 0.3, 6).rotateX(Math.PI / 2),
      new THREE.ConeGeometry(0.032, 0.08, 4).rotateX(Math.PI / 2).translate(0, 0, 0.19),
      mergeGeometries([0, 1].map((i) => new THREE.BoxGeometry(0.004, 0.04, 0.07).translate(0, 0.022, -0.11).rotateZ(i * Math.PI))),
    ],
    materials: () => [woodMaterial('dark'), metalMaterial('blackiron'), leatherMaterial('#3a2a1c')],
  },
};

/** An arrow or a crossbow bolt in flight, trailing a faint wake. */
function shot(k: FxKit, kind: 'arrow' | 'bolt', from: V3, to: V3): number {
  const geos = k.geometries(kind, MISSILES[kind].parts);
  const mats = MISSILES[kind].materials();
  const group = new THREE.Group();
  for (let i = 0; i < 3; i++) group.add(new THREE.Mesh(geos[i], mats[i]));
  group.scale.setScalar(1.25);
  k.root.add(group);
  const trail = new Rate();
  const dist = from.distanceTo(to);
  const fast = kind === 'bolt';
  return k.fly(
    from,
    to,
    fast ? 17 : 12,
    fast ? 0.02 * dist : 0.06 + 0.1 * dist,
    0.12,
    (p, prev, dir, dt) => {
      group.position.copy(p);
      group.quaternion.setFromUnitVectors(AXIS_Z, dir);
      k.trail(k.add, trail.tick(dt, 70 * k.density), prev, p, (d) => {
        d.life = rand(0.12, 0.2);
        d.size0 = 0.05;
        d.size1 = 0.01;
        k.col(d, WIND, WIND);
        d.alpha = 0.35;
      });
    },
    () => {},
    () => group.removeFromParent(),
  );
}

function ashDart(k: FxKit, from: V3, to: V3) {
  const core = k.core(L('#ff5a1a', 2.2), L('#ffd0a0', 4), 0.065);
  const smoke = new Rate();
  const embers = new Rate();
  const lightPos = from.clone();
  const T = k.fly(
    from,
    to,
    7.5,
    0.1 + 0.05 * from.distanceTo(to),
    0.2,
    (p, prev, dir, dt) => {
      core.mesh.position.copy(p);
      lightPos.copy(p);
      k.trail(k.norm, smoke.tick(dt, 45 * k.density), prev, p, (d) => {
        d.vx = rand(-0.1, 0.1);
        d.vy = rand(0.05, 0.25);
        d.vz = rand(-0.1, 0.1);
        d.drag = 1.5;
        d.life = rand(0.5, 0.8);
        d.size0 = 0.08;
        d.size1 = rand(0.25, 0.32);
        k.col(d, ASH, ASH_DARK);
        d.alpha = 0.55;
        d.shape = Shape.Smoke;
        d.rot = Math.random() * 6;
        d.rotVel = rand(-1, 1);
        d.fadeIn = 0.15;
      });
      k.trail(k.add, embers.tick(dt, 40 * k.density), prev, p, (d) => {
        randomDir(_d);
        d.vx = _d.x * 0.5 - dir.x * 0.3;
        d.vy = _d.y * 0.5;
        d.vz = _d.z * 0.5 - dir.z * 0.3;
        d.gravity = -1.2;
        d.life = rand(0.3, 0.6);
        d.size0 = 0.035;
        d.size1 = 0.01;
        k.col(d, EMBER, FIRE_DEEP);
        d.shape = Shape.Spark;
        d.flicker = 0.6;
      });
    },
    () => {
      k.burstP({
        pool: 'norm', count: 12, at: to, spread: 0.08, speed: [0.3, 0.9], life: [0.6, 1.0], size: [0.16, 0.22], grow: 2.2, c0: ASH,
        c1: ASH_DARK, alpha: 0.55, drag: 2.5, shape: Shape.Smoke, rotVel: 1, fadeIn: 0.1,
      });
      k.burstP({
        pool: 'add', count: 14, at: to, speed: [1, 2.6], life: [0.3, 0.6], size: [0.035, 0.045], c0: [EMBER, FIRE], c1: FIRE_DEEP,
        gravity: -4, drag: 1.5, shape: Shape.Spark, flicker: 0.5,
      });
      k.flash(to, 0xff6a2a, 4, 0.3);
    },
    core.dispose,
  );
  k.flash(from, 0xff6a2a, 2.5, T + 0.05, { hold: T, follow: lightPos, flicker: 0.4 });
  return T;
}

// a gloom weaver's web, a hexer's curse and a drain: made once, not per particle
const WEB_CORE = L('#cfcac0', 1.1);
const WEB_CORE_HOT = L('#ffffff', 1.5);
const WEB_THREAD = L('#ebe6dc', 1);
const WEB_THREAD_END = L('#9c978c', 1);
const WEB_STRAND_END = L('#8a857c', 1);
const WEB_RING = L('#e8e4dc', 1.4);
const HEX_CORE = L('#8a4dff', 2.2);
const HEX_CORE_HOT = L('#e0c8ff', 3.5);
const HEX_MOTE = L('#b07aff', 2.5);
const HEX_BURST = L('#c89aff', 3);
const HEX_END = L('#3a1060', 1);
const DRAIN_MIST = L('#8a0a1c', 1);
const DRAIN_MIST_END = L('#2a0008', 1);
const DRAIN_DROP = L('#ff2a3a', 3);
const DRAIN_DROP_END = L('#5a0008', 1);

/** A gloom weaver's web: a pale glob trailing threads, bursting into a cloud of strands on the hero. */
function webShot(k: FxKit, from: V3, to: V3) {
  const core = k.core(WEB_CORE, WEB_CORE_HOT, 0.05);
  const threads = new Rate();
  const T = k.fly(
    from,
    to,
    6.5,
    0.15 + 0.06 * from.distanceTo(to),
    0.2,
    (p, prev, _dir, dt) => {
      core.mesh.position.copy(p);
      k.trail(k.norm, threads.tick(dt, 70 * k.density), prev, p, (d) => {
        d.vy = rand(-0.15, 0);
        d.life = rand(0.45, 0.8);
        d.size0 = 0.035;
        d.size1 = 0.012;
        k.col(d, WEB_THREAD, WEB_THREAD_END);
        d.alpha = 0.75;
        d.shape = Shape.Spark;
        d.stretch = 0.05;
      });
    },
    () => {
      k.burstP({
        pool: 'norm', count: 18, at: to, spread: 0.12, speed: [0.4, 1.4], life: [0.6, 1.0], size: [0.04, 0.06], c0: WEB_THREAD,
        c1: WEB_STRAND_END, alpha: 0.8, drag: 3, gravity: -1, shape: Shape.Spark, stretch: 0.06,
      });
      k.ring(lift(to, ground(to)), { style: 'soft', color: WEB_RING, r0: 0.15, r1: 0.55, dur: 0.4, width: 0.04, fadeOut: 0.6 });
    },
    core.dispose,
  );
  return T;
}

/** A goblin hexer's curse: a violet spark that bursts in a puff of dark motes. */
function hexBolt(k: FxKit, from: V3, to: V3) {
  const core = k.core(HEX_CORE, HEX_CORE_HOT, 0.055);
  const motes = new Rate();
  const lightPos = from.clone();
  const T = k.fly(
    from,
    to,
    8,
    0.1 + 0.05 * from.distanceTo(to),
    0.2,
    (p, prev, dir, dt) => {
      core.mesh.position.copy(p);
      lightPos.copy(p);
      k.trail(k.add, motes.tick(dt, 50 * k.density), prev, p, (d) => {
        randomDir(_d);
        d.vx = _d.x * 0.4 - dir.x * 0.3;
        d.vy = _d.y * 0.4;
        d.vz = _d.z * 0.4 - dir.z * 0.3;
        d.life = rand(0.3, 0.55);
        d.size0 = 0.04;
        d.size1 = 0.01;
        k.col(d, HEX_MOTE, HEX_END);
        d.flicker = 0.5;
      });
    },
    () => {
      k.burstP({
        pool: 'add', count: 16, at: to, speed: [0.8, 2.2], life: [0.3, 0.6], size: [0.035, 0.05], c0: HEX_BURST, c1: HEX_END,
        drag: 2, shape: Shape.Spark, flicker: 0.4,
      });
      k.flash(to, 0x9a5aff, 4, 0.3);
    },
    core.dispose,
  );
  k.flash(from, 0x9a5aff, 2.5, T + 0.05, { hold: T, follow: lightPos, flicker: 0.4 });
  return T;
}

/** A thin red mist drawn out of the wounded figure and into the drinker, ending in a pulse on it. */
export function drain(k: FxKit, from: V3, to: V3): number {
  const a = from.clone();
  const b = to.clone();
  const T = k.reduced ? 0.45 : 0.75;
  const mist = new Rate();
  const drops = new Rate();
  const p = new THREE.Vector3();
  const prev = a.clone();
  const ctrl = a.clone().lerp(b, 0.5);
  ctrl.y += 0.35 + 0.1 * a.distanceTo(b);
  const at = (u: number, out: V3) => {
    const w = 1 - u;
    return out.set(w * w * a.x + 2 * w * u * ctrl.x + u * u * b.x, w * w * a.y + 2 * w * u * ctrl.y + u * u * b.y, w * w * a.z + 2 * w * u * ctrl.z + u * u * b.z);
  };
  k.run((t, dt) => {
    const u = Math.min(1, t / T);
    prev.copy(p.lengthSq() ? p : a);
    at(u, p);
    k.trail(k.norm, mist.tick(dt, 90 * k.density), prev, p, (d) => {
      d.vx = rand(-0.08, 0.08);
      d.vy = rand(0, 0.12);
      d.vz = rand(-0.08, 0.08);
      d.drag = 1.2;
      d.life = rand(0.45, 0.75);
      d.size0 = 0.1;
      d.size1 = rand(0.2, 0.28);
      k.col(d, DRAIN_MIST, DRAIN_MIST_END);
      d.alpha = 0.7;
      d.shape = Shape.Smoke;
      d.rot = Math.random() * 6;
      d.rotVel = rand(-1, 1);
      d.fadeIn = 0.15;
    });
    k.trail(k.add, drops.tick(dt, 120 * k.density), prev, p, (d) => {
      randomDir(_d);
      d.vx = _d.x * 0.2;
      d.vy = _d.y * 0.2;
      d.vz = _d.z * 0.2;
      d.life = rand(0.35, 0.6);
      d.size0 = rand(0.05, 0.08);
      d.size1 = 0.015;
      k.col(d, DRAIN_DROP, DRAIN_DROP_END);
      d.flicker = 0.3;
    });
    if (u >= 1) {
      k.burstP({
        pool: 'add', count: 14, at: b, spread: 0.2, speed: [0.2, 0.6], life: [0.4, 0.7], size: [0.04, 0.06], c0: DRAIN_DROP,
        c1: DRAIN_DROP_END, spin: 2, radial: -0.3, fadeIn: 0.1,
      });
      k.flash(b, 0xff2030, 4, 0.5);
      return false;
    }
    return true;
  });
  return T;
}

export function eliteFlare(k: FxKit, at: V3, color: THREE.ColorRepresentation): number {
  const col = new THREE.Color(color);
  const rgb: RGB = [col.r * 3, col.g * 3, col.b * 3];
  const c = lift(at, ground(at));
  k.ring(c, { style: 'soft', color: rgb, r0: 0.25, r1: 0.7, dur: 0.45, width: 0.06, fadeOut: 0.7 });
  k.burstP({
    pool: 'add', count: 10, at: lift(at, c.y + 0.05), spread: 0.35, disc: true, speed: [0, 0.05], vy: 0.8,
    life: [0.35, 0.6], size: [0.03, 0.05], c0: rgb, spin: 2, fadeIn: 0.1,
  });
  return 0.5;
}

export function impact(k: FxKit, at: V3, damaged: boolean): number {
  at = k.front(at, undefined, 0.3);
  if (damaged) {
    k.burstP({
      pool: 'add', count: 16, at, speed: [2, 4.5], life: [0.22, 0.45], size: [0.035, 0.05], c0: [FIRE_HOT, FIRE], c1: EMBER,
      gravity: -7, drag: 2, shape: Shape.Spark, stretch: 0.04,
    });
    k.burstP({
      pool: 'norm', count: 12, at, spread: 0.08, speed: [0.4, 1.3], life: [0.5, 0.8], size: [0.12, 0.16], grow: 2.6, c0: BLOOD,
      c1: BLOOD_END, alpha: 0.7, drag: 3, gravity: -0.6, shape: Shape.Smoke, rotVel: 1.5, fadeIn: 0.05,
    });
    k.ring(at, { style: 'soft', color: HIT_RING, r0: 0.06, r1: 0.38, dur: 0.2, width: 0.035, alpha: 0.6, billboard: true });
    k.flash(at, 0xffb080, 2.6, 0.18);
    return 0.35;
  }
  k.burstP({
    pool: 'add', count: 26, at, dir: 'screen', speed: [2.6, 3.6], life: [0.2, 0.35], size: [0.035, 0.045], c0: [PARRY, PARRY_BLUE],
    c1: PARRY_BLUE, drag: 5, shape: Shape.Spark, stretch: 0.035,
  });
  k.burstP({ pool: 'add', count: 1, at, speed: [0, 0], life: [0.18, 0.2], size: [0.65, 0.65], grow: 0.3, c0: PARRY, shape: Shape.Star });
  k.ring(at, { style: 'soft', color: PARRY_BLUE, r0: 0.1, r1: 0.45, dur: 0.22, width: 0.03, billboard: true });
  k.flash(at, 0xcfe4ff, 5, 0.2);
  return 0.3;
}

/** The second hop of chain lightning: a thinner bolt and a spray of sparks. */
function lightningHop(k: FxKit, from: V3, to: V3): number {
  lightning(k, from, to, 0.3, 0.18, 1, BOLT_TINT);
  k.burstP({
    pool: 'add', count: 16, at: to, speed: [1.5, 3.5], life: [0.2, 0.4], size: [0.035, 0.045], c0: [STORM_CORE, STORM],
    c1: STORM_VIOLET, gravity: -4, drag: 2.5, shape: Shape.Spark, stretch: 0.04,
  });
  k.flash(to, 0xbcd0ff, 9, 0.4, { hold: 0.2, flicker: 0.7 });
  return 0.3;
}

/** Missiles from `from` to the figure at `to`: the second hop of chain lightning, ranged shots, monster ash darts. */
export const BOLTS: Record<Parameters<FxSystem['bolt']>[0], (k: FxKit, from: V3, to: V3) => number> = {
  lightning: lightningHop,
  ash: (k, from, to) => ashDart(k, from, k.front(to, from, 0.22)),
  arrow: (k, from, to) => shot(k, 'arrow', from, k.front(to, from, 0.22)),
  bolt: (k, from, to) => shot(k, 'bolt', from, k.front(to, from, 0.22)),
  // the later monsters': a weaver's web, a hexer's curse
  web: (k, from, to) => webShot(k, from, k.front(to, from, 0.22)),
  hex: (k, from, to) => hexBolt(k, from, k.front(to, from, 0.22)),
};
