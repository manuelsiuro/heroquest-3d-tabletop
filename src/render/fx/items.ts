// What a used item shows, one effect an ItemFx (findLooks.ts says which item shows which, in what tint).
// `from` is its user's chest, `to` the foe's, the tile's or the hero's it works on; `reach` the radius, in
// tiles, of an effect that spreads.

import * as THREE from 'three';
import { easeInQuad, easeOutBack, easeOutCubic, rand } from '../../lib/math';
import { BURSTS } from './bursts';
import { type FxKit, type V3, UP, _d, envelope, ground, lift, randomDir } from './kit';
import { ASH, DUST, DUST_END, LEAF, LEAF2, MIST, SMOKE_DARK, SMOKE_GREY, STONE } from './palette';
import { Rate, Shape } from './particles';
import { explode, fireBloom, lightning, streak } from './shared';
import { OWN_SPELLS } from './spells';
import { drain } from './strikes';
import { byTier } from './tiers';
import type { Tint } from './tints';
import type { ItemFx } from '../types';

export interface ItemShot {
  k: FxKit;
  from: V3;
  to: V3;
  tint: Tint;
  reach: number;
  /** 1, or more for the rarest items. */
  size: number;
  /** How high a thrown item's path rises, and how long it flies. */
  arc: number;
  time: number;
}
interface ItemEffect {
  /** Returns the seconds until it lands (a bolt) or its main moment is over. */
  play(s: ItemShot): number;
  shake?: number;
}

// ---------------------------------------------------------------- shared pieces

const floorOf = (at: V3) => lift(at, ground(at));

/** Sparks thrown off a point. */
const spray = ({ k, tint, size }: ItemShot, at: V3, count: number, speed = 1) =>
  k.burstP({
    pool: 'add', count: count * size, at, speed: [1.2 * speed, 3.2 * speed], life: [0.25, 0.55], size: [0.035, 0.05], grow: 0.4,
    c0: [tint.hot, tint.main], c1: tint.deep, gravity: -4, drag: 2, shape: Shape.Spark, stretch: 0.045,
  });

/** Motes rising round a figure's feet. */
const motes = ({ k, tint, size }: ItemShot, at: V3, count: number, spin = 2.5) =>
  k.burstP({
    pool: 'add', count: count * size, at: lift(at, ground(at) + 0.1), spread: 0.45, disc: true, speed: [0, 0.08], vy: 0.95,
    life: [0.7, 1.2], size: [0.035, 0.065], grow: 0.4, c0: [tint.hot, tint.main], c1: tint.deep, spin, radial: -0.12, fadeIn: 0.2, flicker: 0.25,
  });

/** A soft puff. */
const puff = (k: FxKit, at: V3, c0: Tint['main'], c1: Tint['main'], count = 12, alpha = 0.45) =>
  k.burstP({
    pool: 'norm', count, at, spread: 0.2, speed: [0.2, 0.7], life: [0.6, 1.1], size: [0.2, 0.3], grow: 2.2, c0, c1, alpha, drag: 2.2,
    shape: Shape.Smoke, rotVel: 1, fadeIn: 0.12,
  });

/** A star that swells and fades. */
const star = ({ k, tint, size }: ItemShot, at: V3, big = 0.6) =>
  k.burstP({ pool: 'add', count: 1, at: k.front(at, undefined, 0.3), speed: [0, 0], life: [0.35, 0.45], size: [big * size, big * size], grow: 0.3, c0: tint.hot, c1: tint.main, shape: Shape.Star, rotVel: 1.5 });

/** A ring of colour racing out over the floor to `reach` tiles, `lead` filling it with what it carries. */
function wave(s: ItemShot, dur: number, lead: (x: number, z: number, a: number) => void, perSec: number) {
  const { k, from, tint, reach } = s;
  const c = floorOf(from);
  const R = reach + 0.4;
  k.ring(c, { style: 'soft', color: tint.main, r0: 0.2, r1: R, dur, width: 0.13, alpha: 0.55, fadeOut: 0.5 });
  k.ring(c, { style: 'soft', color: tint.hot, r0: 0.1, r1: R * 0.8, dur, width: 0.04, alpha: 0.2, delay: 0.1, fadeOut: 0.5 });
  const rate = new Rate();
  k.run((t, dt) => {
    const r = 0.2 + (R - 0.2) * easeOutCubic(t / dur);
    for (let i = rate.tick(dt, perSec * k.density); i > 0; i--) {
      const a = Math.random() * Math.PI * 2;
      lead(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, a);
    }
    return t < dur * 0.8;
  });
  k.flash(from, tint.light, 6, dur, { hold: dur * 0.3 });
  return c.y;
}

/** A glowing missile, its trail and its landing. */
function missile(s: ItemShot, o: { speed: number; arc: number; r: number; drip?: number; shape?: Shape }, hit: (at: V3) => void) {
  const { k, from, tint, size } = s;
  const at = k.front(s.to, from, 0.22);
  const core = k.core(tint.main, tint.hot, o.r * size);
  const rates = [new Rate(), new Rate()];
  const light = from.clone();
  const T = k.fly(
    from, at, o.speed, o.arc, 0.18,
    (p, prev, dir, dt) => {
      core.mesh.position.copy(p);
      light.copy(p);
      k.trail(k.add, rates[0].tick(dt, 90 * k.density), prev, p, (d) => {
        d.life = rand(0.18, 0.34);
        d.size0 = o.r * 2.2 * size;
        d.size1 = 0.02;
        k.col(d, tint.main, tint.deep);
        d.alpha = 0.55;
      });
      k.trail(k.add, rates[1].tick(dt, 45 * k.density), prev, p, (d) => {
        randomDir(_d);
        d.vx = _d.x * 0.5 - dir.x * 0.4;
        d.vy = _d.y * 0.5;
        d.vz = _d.z * 0.5 - dir.z * 0.4;
        d.gravity = o.drip ?? -0.4;
        d.life = rand(0.35, 0.7);
        d.size0 = 0.05;
        d.size1 = 0.015;
        k.col(d, tint.hot, tint.deep);
        d.shape = o.shape ?? Shape.Spark;
        d.rotVel = 5;
      });
    },
    () => {
      hit(at);
      k.flash(at, tint.light, 9, 0.35);
    },
    core.dispose,
  );
  k.flash(from, tint.light, 3.5, T, { hold: T, follow: light });
  return T;
}

/** Spikes pushed up round a figure's feet, held, then drawn back or broken. */
function spikes({ k, to }: ItemShot, mat: THREE.Material, o: { n: number; r: number; h: number; w: number; lean: number; hold: number }, end?: () => void, own = false) {
  const gy = ground(to);
  const mesh = new THREE.InstancedMesh(k.crystal, mat, o.n);
  mesh.frustumCulled = false;
  k.root.add(mesh);
  const seeds = Array.from({ length: o.n }, (_, i) => ({ a: (i / o.n) * Math.PI * 2 + rand(-0.2, 0.2), h: o.h * rand(0.75, 1.2), lean: o.lean * rand(0.7, 1.3), delay: i * 0.02 }));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const dur = o.hold + 0.25;
  let ended = false;
  k.run(
    (t) => {
      seeds.forEach((c, i) => {
        const g = Math.max(1e-3, easeOutBack((t - c.delay) / 0.22) * (t > o.hold ? 1 - easeInQuad((t - o.hold) / 0.25) : 1));
        axis.set(-Math.sin(c.a), 0, Math.cos(c.a));
        q.setFromAxisAngle(axis, c.lean);
        p.set(to.x + Math.cos(c.a) * o.r, gy - 0.03, to.z + Math.sin(c.a) * o.r);
        mesh.setMatrixAt(i, m.compose(p, q, sc.set(o.w, c.h * g, o.w)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (!ended && t > o.hold) {
        ended = true;
        end?.();
      }
      return t < dur;
    },
    () => {
      mesh.removeFromParent();
      mesh.dispose();
      if (own) mat.dispose();
    },
  );
}

const plain = (color: string) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.85, flatShading: true });

/** Threads thrown from one point to another. */
function threads(s: ItemShot, a: V3, b: V3, n: number, dur: number) {
  const mid = a.clone().lerp(b, 0.5);
  for (let i = 0; i < n; i++) {
    const side = new THREE.Vector3(rand(-0.4, 0.4), rand(0.1, 0.6), rand(-0.4, 0.4));
    streak(s.k, (u, out) => {
      const w = 1 - u;
      out.set(0, 0, 0).addScaledVector(a, w * w).addScaledVector(mid, 2 * w * u).addScaledVector(b, u * u).addScaledVector(side, 2 * w * u);
    }, dur, i * 0.04, 0.6, 0.05, s.tint.main, 0.9);
  }
}

/** Marks circling a head, falling or rising. */
const halo = (s: ItemShot, at: V3, count: number, shape: Shape, vy: number) =>
  s.k.emitN(s.k.add, count, (d, i, n) => {
    const a = (i / n) * Math.PI * 2;
    d.x = at.x + Math.cos(a) * 0.32;
    d.y = at.y + 0.38;
    d.z = at.z + Math.sin(a) * 0.32;
    d.ox = at.x;
    d.oz = at.z;
    d.spin = 4;
    d.vy = vy;
    d.life = rand(0.7, 0.9);
    d.size0 = d.size1 = 0.12;
    s.k.col(d, s.tint.hot, s.tint.main);
    d.shape = shape;
    d.fadeIn = 0.15;
  });

/** Figures' own spells and bursts, for the steps that do the same. */
const spell = (id: keyof typeof OWN_SPELLS): ItemEffect => {
  const own: { play(k: FxKit, from: V3, to: V3): number; shake?: number } = OWN_SPELLS[id];
  return { play: ({ k, from, to }) => own.play(k, from, to), shake: own.shake };
};
const burst = (id: keyof typeof BURSTS): ItemEffect => ({ play: ({ k, to }) => BURSTS[id](k, to, ground(to), floorOf(to)) });

// ---------------------------------------------------------------- the table

/** One effect a kind (a new kind fails to compile until it has one). */
export const ITEM_FX: Record<ItemFx, ItemEffect> = {
  // ---- missiles
  ember: spell('cinder_bolt'),
  fireball: spell('ember_burst'),
  rime: spell('rime_lance'),
  bolt: spell('chain_lightning'),
  acid: {
    // a heavy glob that drips, bursts and smokes
    play: (s) => {
      const { k, tint } = s;
      return missile(s, { speed: 7, arc: 0.35, r: 0.085, drip: -4, shape: Shape.Soft }, (at) => {
        k.burstP({ pool: 'add', count: 34, at, dir: 'hemi', speed: [0.8, 2.4], life: [0.4, 0.8], size: [0.05, 0.1], grow: 0.4, c0: [tint.hot, tint.main], c1: tint.deep, gravity: -6, drag: 1 });
        k.ring(at, { style: 'disc', color: tint.deep, r0: 0.2, r1: 0.6, dur: 0.9, alpha: 0.7, fadeOut: 0.6 });
        k.after(0.1, () => puff(k, at, tint.main, tint.deep, 12, 0.3));
      });
    },
  },
  thorns: {
    // a flight of thorns with leaves torn along
    play: (s) => {
      const { k, from, to } = s;
      const at = k.front(to, from, 0.2);
      const mat = plain('#86b04a');
      const n = byTier(k.quality, { low: 3, medium: 5, high: 6 });
      const mesh = new THREE.InstancedMesh(k.crystal, mat, n);
      mesh.frustumCulled = false;
      k.root.add(mesh);
      const off = Array.from({ length: n }, () => new THREE.Vector3(rand(-0.16, 0.16), rand(-0.14, 0.18), rand(-0.16, 0.16)));
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const scale = new THREE.Vector3(0.42, 0.42, 0.42);
      const rate = new Rate();
      const glow = new Rate();
      return k.fly(
        from, at, 9.5, 0.08, 0.18,
        (pos, prev, dir, dt) => {
          q.setFromUnitVectors(UP, dir);
          off.forEach((o, i) => mesh.setMatrixAt(i, m.compose(p.copy(pos).add(o), q, scale)));
          mesh.instanceMatrix.needsUpdate = true;
          k.trail(k.norm, rate.tick(dt, 40 * k.density), prev, pos, (d) => {
            d.vx = rand(-0.5, 0.5);
            d.vy = rand(-0.1, 0.5);
            d.vz = rand(-0.5, 0.5);
            d.gravity = -1;
            d.life = rand(0.4, 0.8);
            d.size0 = d.size1 = rand(0.06, 0.09);
            k.col(d, LEAF, LEAF2);
            d.shape = Shape.Leaf;
            d.rotVel = rand(-8, 8);
          });
          k.trail(k.add, glow.tick(dt, 60 * k.density), prev, pos, (d) => {
            d.life = rand(0.2, 0.35);
            d.size0 = 0.16;
            d.size1 = 0.03;
            k.col(d, s.tint.main, s.tint.deep);
            d.alpha = 0.35;
          });
        },
        () => {
          spray(s, at, 22);
          k.flash(at, s.tint.light, 5, 0.3);
        },
        () => {
          mesh.removeFromParent();
          mesh.dispose();
          mat.dispose();
        },
      );
    },
  },
  force: {
    // a hard bolt of nothing much: a tight core, a cone of rings where it strikes
    play: (s) => missile(s, { speed: 13, arc: 0.02, r: 0.06 }, (at) => {
      spray(s, at, 26, 1.2);
      for (let i = 0; i < 2; i++) s.k.ring(at, { style: 'soft', color: s.tint.main, r0: 0.08, r1: 0.45 + i * 0.25, dur: 0.3, width: 0.06, delay: i * 0.07, billboard: true });
    }),
  },
  thrown: {
    // the item itself flies (scene/finds.ts): only what it breaks loose as it lands
    play: (s) => {
      const at = s.k.front(s.to, s.from, 0.22);
      spray(s, at, 18);
      star(s, at, 0.4);
      return 0.15;
    },
  },
  wake: {
    // a faint streak behind the item in flight, so the eye can follow it in the dark
    play: ({ k, from, to, tint, arc, time }) => {
      const rate = new Rate();
      return k.fly(from, to, from.distanceTo(to) / time, arc, 0.05, (p, prev, _dir, dt) =>
        k.trail(k.add, rate.tick(dt, 130 * k.density), prev, p, (d) => {
          d.life = rand(0.15, 0.3);
          d.size0 = 0.13;
          d.size1 = 0.02;
          k.col(d, tint.main, tint.deep);
          d.alpha = 0.45;
        }), () => {});
    },
  },

  // ---- on a foe
  jab: {
    play: (s) => {
      const at = s.k.front(s.to, s.from, 0.25);
      spray(s, at, 20);
      s.k.ring(at, { style: 'soft', color: s.tint.main, r0: 0.05, r1: 0.45, dur: 0.25, width: 0.05, billboard: true });
      return 0.2;
    },
  },
  pull: {
    // bright threads catch the foe and draw it in
    play: (s) => {
      const { k, from, to, tint } = s;
      threads(s, to, from, byTier(k.quality, { low: 3, medium: 5, high: 6 }), 0.45);
      k.ring(to, { style: 'soft', color: tint.main, r0: 0.6, r1: 0.1, dur: 0.45, width: 0.07, billboard: true });
      k.burstP({ pool: 'add', count: 24, at: to, spread: 0.55, speed: [0, 0.1], life: [0.35, 0.5], size: [0.04, 0.06], c0: [tint.hot, tint.main], c1: tint.deep, radial: -0.9, spin: 3, fadeIn: 0.2 });
      k.flash(to, tint.light, 6, 0.5);
      return 0.45;
    },
  },
  push: spell('gale'),
  curse: {
    // a dark crown closes on the head and the strength runs out below
    play: (s) => {
      const { k, to, tint } = s;
      k.ring(lift(to, to.y + 0.4), { style: 'rune', color: tint.main, r0: 0.6, r1: 0.28, dur: 0.75, width: 0.12, y: to.y + 0.35, fadeIn: 0.15 });
      halo(s, to, 10, Shape.Soft, -0.75);
      puff(k, to, tint.deep, SMOKE_DARK, 10, 0.5);
      k.flash(to, tint.light, 5, 0.6);
      return 0.5;
    },
  },
  sunder: {
    // plates cracked off and falling
    play: (s) => {
      const { k, to, from, tint } = s;
      const at = k.front(to, from, 0.25);
      star(s, to, 0.55);
      k.burstP({ pool: 'add', count: 16, at, spread: 0.15, dir: 'hemi', speed: [0.9, 2.2], life: [0.5, 0.8], size: [0.09, 0.15], grow: 0.8, c0: [tint.main, tint.hot], c1: tint.deep, gravity: -7, drag: 0.6, shape: Shape.Shard, rotVel: 11 });
      k.burstP({ pool: 'norm', count: 8, at, spread: 0.12, dir: 'hemi', speed: [0.6, 1.6], life: [0.5, 0.8], size: [0.07, 0.11], c0: STONE, gravity: -7, shape: Shape.Shard, rotVel: 9 });
      return 0.3;
    },
  },
  charm: {
    // a coil of colour winds round the mind; threads run to it from its user
    play: (s) => {
      const { k, from, to, tint } = s;
      threads(s, from, to, 2, 0.4);
      const gy = ground(to);
      for (let i = 0; i < byTier(k.quality, { low: 2, medium: 3, high: 3 }); i++) {
        const a0 = (i / 3) * Math.PI * 2;
        streak(k, (u, out) => {
          const a = a0 + u * 9;
          const r = 0.42 - u * 0.22;
          out.set(to.x + Math.cos(a) * r, gy + 0.1 + u * 0.95, to.z + Math.sin(a) * r);
        }, 0.75, 0.15 + i * 0.05, 0.5, 0.055, tint.main, 0.9);
      }
      k.after(0.2, () => halo(s, to, 8, Shape.Star, 0.15));
      k.flash(to, tint.light, 6, 0.8, { hold: 0.3 });
      return 0.7;
    },
  },
  drain: { play: ({ k, from, to }) => drain(k, to, from) },
  roots: {
    // roots break the floor and close over the legs
    play: (s) => {
      const { k, to } = s;
      const c = floorOf(to);
      k.ring(c, { style: 'soft', color: s.tint.main, r0: 0.2, r1: 0.62, dur: 0.8, width: 0.06 });
      spikes(s, plain('#8a6a3c'), { n: byTier(k.quality, { low: 6, medium: 9, high: 11 }), r: 0.42, h: 0.62, w: 0.6, lean: 0.55, hold: 0.9 }, undefined, true);
      puff(k, c, DUST, DUST_END);
      k.burstP({ pool: 'norm', count: 12, at: lift(to, c.y + 0.3), spread: 0.4, speed: [0.1, 0.4], vy: 0.3, life: [0.7, 1.1], size: [0.07, 0.1], c0: [LEAF, LEAF2], gravity: -0.8, shape: Shape.Leaf, rotVel: 5 });
      return 0.6;
    },
  },
  net: {
    // cords drop over the figure and draw tight
    play: (s) => {
      const { k, to, tint } = s;
      const gy = ground(to);
      const n = byTier(k.quality, { low: 4, medium: 6, high: 8 });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const twist = i % 2 ? 1.6 : -1.6;
        const r = k.ribbon(10, 0.1);
        k.run(
          (t) => {
            const drop = easeOutCubic(t / 0.2);
            for (let j = 0; j < r.n; j++) {
              const u = j / (r.n - 1);
              const R = 0.46 * Math.sin((u * Math.PI) / 2) * (1.15 - 0.15 * drop);
              const b = a + u * twist;
              r.pts[j * 3] = to.x + Math.cos(b) * R;
              r.pts[j * 3 + 1] = gy + 0.95 * (1 - u * u * drop) + 0.03;
              r.pts[j * 3 + 2] = to.z + Math.sin(b) * R;
              r.width[j] = 0.022;
              r.alpha[j] = envelope(t, 0, 0.05, 1, 0.3);
            }
            r.build(k.cam, tint.deep);
            return t < 1;
          },
          () => r.dispose(),
        );
      }
      puff(k, floorOf(to), DUST, DUST_END, 8, 0.35);
      return 0.45;
    },
  },
  ice: spell('frostbind'),
  stasis: {
    // hoops of light slam shut round the figure and lock
    play: (s) => {
      const { k, to, tint } = s;
      const gy = ground(to);
      [0.12, 0.45, 0.78].forEach((h, i) => {
        k.ring(to, { style: 'soft', color: tint.main, r0: 0.95, r1: 0.4, dur: 0.9, width: 0.05, y: gy + h, delay: i * 0.09, fadeOut: 0.25, ease: (x) => easeOutCubic(Math.min(1, x * 3)) });
        k.after(0.28 + i * 0.09, () => spray(s, lift(to, gy + h), 8, 0.6));
      });
      k.flash(to, tint.light, 7, 0.8, { hold: 0.3 });
      return 0.55;
    },
  },

  // ---- on every foe around
  frostWave: {
    play: (s) => {
      const { k, tint } = s;
      const gy = ground(s.from);
      wave(s, 0.75, (x, z) => {
        const at = new THREE.Vector3(x, gy + 0.05, z);
        k.burstP({ pool: 'add', count: 2, at, dir: 'up', cone: 0.6, speed: [0.5, 1.4], life: [0.4, 0.7], size: [0.07, 0.11], c0: tint.main, c1: tint.deep, gravity: -3, shape: Shape.Shard, rotVel: 6 });
        k.burstP({ pool: 'norm', count: 1, at, speed: [0, 0.2], vy: 0.2, life: [0.7, 1.1], size: [0.25, 0.35], grow: 2, c0: MIST, alpha: 0.35, shape: Shape.Smoke, fadeIn: 0.2 });
      }, 110);
      return 0.7;
    },
  },
  tempest: {
    // a whirl of wind with bolts jumping in it
    play: (s) => {
      const { k, from, tint, reach } = s;
      const gy = ground(from);
      for (let i = 0; i < byTier(k.quality, { low: 3, medium: 5, high: 7 }); i++) {
        const a0 = rand(0, Math.PI * 2);
        const r = rand(0.5, reach);
        const h = rand(0.6, 1);
        streak(k, (u, out) => out.set(from.x + Math.cos(a0 + u * 7) * r, gy + 0.15 + u * h, from.z + Math.sin(a0 + u * 7) * r), 0.8, i * 0.05, 0.4, 0.06, tint.main, 0.6);
      }
      for (let i = 0; i < byTier(k.quality, { low: 2, medium: 3, high: 4 }); i++)
        k.after(0.1 + i * 0.16, () => {
          const a = rand(0, Math.PI * 2);
          const to = new THREE.Vector3(from.x + Math.cos(a) * reach * 0.8, gy + 0.05, from.z + Math.sin(a) * reach * 0.8);
          lightning(k, lift(from, gy + 1.1), to, 0.28, 0.24, 2, tint.main);
          k.flash(to, tint.light, 7, 0.25);
          spray(s, to, 8);
        });
      wave(s, 0.8, (x, z) => puff(k, new THREE.Vector3(x, gy + 0.1, z), SMOKE_GREY, SMOKE_DARK, 1, 0.3), 45);
      return 0.85;
    },
    shake: 0.08,
  },
  fear: {
    // a cold breath of dark: faces of smoke roll out
    play: (s) => {
      const { k, from, tint } = s;
      const gy = ground(from);
      k.ring(floorOf(from), { style: 'rune', color: tint.main, r0: 0.3, r1: 0.9, dur: 0.9, width: 0.14 });
      wave(s, 0.9, (x, z, a) => {
        const at = new THREE.Vector3(x, gy + rand(0.1, 0.5), z);
        k.burstP({ pool: 'norm', count: 1, at, speed: [0, 0.2], vy: 0.35, life: [0.7, 1.2], size: [0.3, 0.45], grow: 1.8, c0: tint.deep, c1: SMOKE_DARK, alpha: 0.7, shape: Shape.Smoke, fadeIn: 0.15 });
        if (a < 2) k.burstP({ pool: 'add', count: 1, at, speed: [0, 0.2], vy: 0.5, life: [0.5, 0.8], size: [0.05, 0.08], c0: tint.main, c1: tint.deep, flicker: 0.5 });
      }, 80);
      return 0.75;
    },
  },
  holy: {
    // daylight: a tall beam on its user, then the wave
    play: (s) => {
      const { k, from, tint, reach } = s;
      const gy = ground(from);
      star(s, from, 0.85);
      k.stream(k.add, 0.5, 90, (d) => {
        const a = Math.random() * Math.PI * 2;
        d.x = from.x + Math.cos(a) * 0.25;
        d.z = from.z + Math.sin(a) * 0.25;
        d.y = gy + rand(0, 1.8);
        d.vy = 1.4;
        d.life = rand(0.3, 0.6);
        d.size0 = 0.07;
        d.size1 = 0.02;
        k.col(d, tint.hot, tint.main);
        d.shape = Shape.Spark;
        d.stretch = 0.12;
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        streak(k, (u, out) => out.set(from.x + Math.cos(a) * u * reach, gy + 0.5, from.z + Math.sin(a) * u * reach), 0.5, 0.1, 0.5, 0.09, tint.main, 0.8);
      }
      wave(s, 0.8, (x, z) => k.burstP({ pool: 'add', count: 1, at: new THREE.Vector3(x, gy + 0.1, z), speed: [0, 0.1], vy: 0.8, life: [0.5, 0.8], size: [0.06, 0.12], c0: tint.hot, c1: tint.main, shape: Shape.Star, rotVel: 3 }), 70);
      return 0.75;
    },
  },
  lightwave: {
    // a soft light washing the floor clean
    play: (s) => {
      const { k, tint } = s;
      const gy = ground(s.from);
      wave(s, 0.9, (x, z) => k.burstP({ pool: 'add', count: 1, at: new THREE.Vector3(x, gy + 0.06, z), speed: [0, 0.1], vy: 0.5, life: [0.6, 1], size: [0.04, 0.08], c0: tint.hot, c1: tint.main, flicker: 0.3 }), 70);
      return 0.6;
    },
  },

  // ---- on a hero
  swirl: {
    // a draught going down: colour winds up from the feet
    play: (s) => {
      const { k, to, tint } = s;
      const gy = ground(to);
      for (let i = 0; i < 2; i++)
        streak(k, (u, out) => {
          const a = i * Math.PI + u * 7;
          const r = 0.45 - u * 0.15;
          out.set(to.x + Math.cos(a) * r, gy + 0.05 + u * 1.05, to.z + Math.sin(a) * r);
        }, 0.6, i * 0.05, 0.5, 0.06, tint.main, 0.8);
      motes(s, to, 24, 3.5);
      k.ring(floorOf(to), { style: 'soft', color: tint.main, r0: 0.25, r1: 0.55, dur: 0.7, width: 0.06 });
      k.flash(to, tint.light, 5, 0.7);
      return 0.45;
    },
  },
  cleanse: {
    // what ails the hero is lifted off as dark flakes; clean light falls
    play: (s) => {
      const { k, to, tint } = s;
      k.burstP({ pool: 'norm', count: 16, at: to, spread: 0.3, speed: [0.1, 0.4], vy: 0.8, life: [0.5, 0.9], size: [0.06, 0.1], c0: SMOKE_DARK, c1: ASH, alpha: 0.8, shape: Shape.Leaf, rotVel: 6 });
      k.burstP({ pool: 'add', count: 26, at: lift(to, ground(to) + 1.2), spread: 0.35, disc: true, speed: [0, 0.08], vy: -0.9, life: [0.6, 1], size: [0.04, 0.07], c0: [tint.hot, tint.main], c1: tint.deep, fadeIn: 0.2 });
      const gy = ground(to);
      k.ring(to, { style: 'soft', color: tint.hot, r0: 0.42, r1: 0.48, dur: 0.7, width: 0.05, y: gy + 0.5, fadeIn: 0.2 });
      return 0.5;
    },
  },
  shield: {
    // a dome in the item's colour closes over the hero
    play: ({ k, to, tint, size }) => {
      const gy = ground(to);
      const mat = k.domeMat.clone();
      mat.uniforms.uTime = k.uTime;
      (mat.uniforms.uColor.value as THREE.Vector3).set(...tint.deep).multiplyScalar(0.5);
      (mat.uniforms.uRim.value as THREE.Vector3).set(...tint.main).multiplyScalar(0.4);
      const dome = new THREE.Mesh(k.dome, mat);
      dome.position.set(to.x, gy, to.z);
      dome.renderOrder = 9;
      dome.frustumCulled = false;
      k.root.add(dome);
      const dur = 1;
      k.run(
        (t) => {
          const g = 0.56 * size * easeOutBack(t / 0.3);
          dome.scale.set(g, g * 1.55, g);
          mat.uniforms.uAlpha.value = envelope(t, 0, 0.06, dur, 0.4);
          mat.uniforms.uSweep.value = t * 1.2;
          return t < dur;
        },
        () => {
          dome.removeFromParent();
          mat.dispose();
        },
      );
      k.ring(lift(to, gy), { style: 'rune', color: tint.main, r0: 0.35, r1: 0.62 * size, dur, width: 0.12, alpha: 0.7 });
      k.flash(to, tint.light, 5, 0.8);
      return 0.45;
    },
  },
  strength: {
    // heat off the shoulders, a hard ring at the feet
    play: (s) => {
      const { k, to, tint } = s;
      k.ring(floorOf(to), { style: 'fire', color: tint.main, r0: 0.6, r1: 0.4, dur: 0.7, width: 0.09, fadeOut: 0.5 });
      k.burstP({ pool: 'add', count: 26, at: lift(to, ground(to) + 0.15), spread: 0.35, disc: true, dir: 'up', cone: 0.15, speed: [1.2, 2.4], life: [0.35, 0.65], size: [0.05, 0.08], grow: 0.3, c0: [tint.hot, tint.main], c1: tint.deep, shape: Shape.Spark, stretch: 0.1 });
      star(s, lift(to, to.y + 0.25), 0.5);
      k.flash(to, tint.light, 7, 0.5);
      return 0.4;
    },
  },
  haste: spell('tailwind'),
  insight: {
    // signs drawn to the head, and a flash behind the eyes
    play: (s) => {
      const { k, to, tint } = s;
      const head = lift(to, to.y + 0.35);
      k.ring(head, { style: 'rune', color: tint.main, r0: 0.55, r1: 0.3, dur: 0.85, width: 0.12, billboard: true, fadeIn: 0.15 });
      k.burstP({ pool: 'add', count: 20, at: head, spread: 0.6, speed: [0, 0.05], life: [0.45, 0.7], size: [0.05, 0.08], c0: [tint.hot, tint.main], c1: tint.main, radial: -0.8, spin: 2.5, shape: Shape.Star, rotVel: 3, fadeIn: 0.25 });
      k.after(0.4, () => star(s, head, 0.6));
      k.flash(head, tint.light, 5, 0.8, { hold: 0.3 });
      return 0.5;
    },
  },
  vanish: {
    // folded into a point
    play: (s) => {
      const { k, to, tint } = s;
      k.ring(floorOf(to), { style: 'portal', color: tint.main, r0: 0.55, r1: 0.05, dur: 0.45, width: 0.12 });
      k.burstP({ pool: 'add', count: 34, at: to, spread: 0.45, speed: [0, 0.1], life: [0.25, 0.45], size: [0.05, 0.08], c0: [tint.hot, tint.main], c1: tint.deep, radial: -1.1, spin: 6 });
      star(s, to, 0.7);
      return 0.3;
    },
  },
  appear: {
    play: (s) => {
      const { k, to, tint } = s;
      k.ring(floorOf(to), { style: 'portal', color: tint.main, r0: 0.1, r1: 0.6, dur: 0.55, width: 0.12 });
      k.ring(to, { style: 'soft', color: tint.hot, r0: 0.05, r1: 0.7, dur: 0.35, width: 0.05, billboard: true });
      motes(s, to, 24, 5);
      k.flash(to, tint.light, 8, 0.45);
      return 0.35;
    },
  },
  coins: burst('gold'),
  smoke: burst('smoke'),

  // ---- on the ground
  blast: {
    play: ({ k, to }) => {
      const gy = ground(to);
      explode(k, lift(to, gy + 0.2), 1.1);
      fireBloom(k, to, gy);
      return 0.5;
    },
    shake: 0.12,
  },
  quake: {
    // the floor jumps: slabs of rock, dust, a dull ring
    play: (s) => {
      const { k, to, tint, reach } = s;
      const c = floorOf(to);
      k.ring(c, { style: 'soft', color: tint.main, r0: 0.1, r1: reach + 0.4, dur: 0.6, width: 0.2, alpha: 0.7 });
      spikes(s, plain('#6a5c4c'), { n: byTier(k.quality, { low: 6, medium: 10, high: 14 }), r: reach * 0.55, h: 0.38, w: 1.1, lean: -0.4, hold: 0.5 }, undefined, true);
      k.burstP({ pool: 'norm', count: 30, at: c, spread: reach, disc: true, dir: 'up', cone: 0.5, speed: [1.2, 3], life: [0.5, 0.9], size: [0.07, 0.13], c0: [STONE, DUST], gravity: -8, shape: Shape.Shard, rotVel: 9 });
      k.burstP({ pool: 'norm', count: 20, at: c, spread: reach, disc: true, dir: 'ring', speed: [0.2, 0.8], vy: 0.3, life: [0.9, 1.5], size: [0.3, 0.45], grow: 2, c0: DUST, c1: DUST_END, alpha: 0.5, drag: 2, shape: Shape.Smoke });
      return 0.5;
    },
    shake: 0.3,
  },

  // ---- what worn finds do in a fight: quick, for they come often
  sear: {
    play: (s) => {
      const { k, to, tint } = s;
      k.burstP({ pool: 'add', count: 18, at: k.front(to, undefined, 0.2), spread: 0.15, dir: 'up', cone: 0.4, speed: [0.5, 1.3], life: [0.25, 0.5], size: [0.13, 0.2], grow: 0.3, c0: tint.main, c1: tint.deep, alpha: 0.5, drag: 1.4 });
      spray(s, to, 8, 0.7);
      return 0.12;
    },
  },
  prick: {
    play: (s) => {
      const { k, from, to, tint } = s;
      const dir = new THREE.Vector3().subVectors(to, from).setY(0).normalize();
      k.emitN(k.add, 9, (d) => {
        d.x = from.x + dir.x * 0.25 + rand(-0.2, 0.2);
        d.y = from.y + rand(-0.3, 0.3);
        d.z = from.z + dir.z * 0.25 + rand(-0.2, 0.2);
        const v = rand(3.5, 5);
        d.vx = dir.x * v + rand(-0.6, 0.6);
        d.vy = rand(-0.3, 0.6);
        d.vz = dir.z * v + rand(-0.6, 0.6);
        d.drag = 2;
        d.life = rand(0.18, 0.3);
        d.size0 = 0.035;
        d.size1 = 0.015;
        k.col(d, tint.main, tint.deep);
        d.shape = Shape.Spark;
        d.stretch = 0.07;
      });
      return 0.15;
    },
  },
  stars: {
    play: (s) => {
      halo(s, s.to, 5, Shape.Star, 0.02);
      return 0.12;
    },
  },
  sip: {
    // a quick red thread from the foe to the wearer
    play: (s) => {
      threads(s, s.to, s.from, 2, 0.28);
      return 0.2;
    },
  },
  dodge: {
    play: ({ k, to }) => {
      puff(k, to, MIST, ASH, 8, 0.4);
      const gy = ground(to);
      streak(k, (u, out) => out.set(to.x + Math.cos(u * 4) * 0.4, gy + 0.5, to.z + Math.sin(u * 4) * 0.4), 0.3, 0, 0.6, 0.08, MIST, 0.6);
      return 0.2;
    },
  },
};
