// Generic bursts: loot, belt items, the dungeon changing, rites, deaths and arrivals.

import * as THREE from 'three';
import { GRADE_COLOR } from '../../content/finds/grades';
import { Shape } from './particles';
import { easeOutCubic, rand } from '../../lib/math';
import { type FxKit, type V3, lift } from './kit';
import { L, FIRE_HOT, FIRE, EMBER, FIRE_DEEP, FLAME_HOT, FLAME, FLAME_DEEP, SMOKE, SMOKE_END, ASH, ASH_DARK, FROST_DEEP, GROVE, GROVE_GOLD, GROVE_DEEP, GOLD, GOLD_DEEP, DUST, DUST_END, STONE, VIOLET, VIOLET_DEEP, VOID_ASH, SEAL, SEAL_CORE, CONF_GOLD, CONF_EMBER, CRIT, CRIT_HOT, CRIT_RED, GLINT, GLASS, SMOKE_DARK, SMOKE_GREY } from './palette';
import { explode, fireBloom } from './shared';
import type { BurstKind } from '../types';

/** A great find: a column of light in its grade's colour, a star at its heart, a ring over the floor and motes rising. `k1`: its strength. */
function greatFind(k: FxKit, at: V3, gy: number, c: V3, color: string, k1: number): number {
  const main = L(color, 1.7);
  const deep = L(color, 0.8);
  const dur = 1.1 + 0.4 * k1;
  // (a few wide, soft sprites one above the other: cheaper than a mesh, and it holds on the low tier)
  for (let i = 0; i < 5; i++)
    k.burstP({
      pool: 'add', count: 1, at: lift(at, gy + 0.2 + i * 0.42 * k1), speed: [0, 0], life: [dur, dur], size: [0.62 - i * 0.07, 0.62 - i * 0.07], grow: 1.15,
      c0: L(color, 0.42 - i * 0.04), fadeIn: 0.12 + i * 0.05, fadeOut: 0.55,
    });
  k.burstP({ pool: 'add', count: 1, at: k.front(at, undefined, 0.3), speed: [0, 0], life: [0.7, 0.75], size: [0.5 * k1, 0.5 * k1], grow: 0.3, c0: main, c1: main, shape: Shape.Star, rotVel: k.reduced ? 0 : 1.6, fadeIn: 0.2 });
  k.ring(c, { style: 'soft', color: main, r0: 0.15, r1: 0.85 * k1, dur: 0.8, width: 0.06, fadeOut: 0.6 });
  k.burstP({
    pool: 'add', count: Math.round(20 * k1), at: lift(at, gy + 0.1), spread: 0.3, disc: true, speed: [0, 0.05], vy: 1.3 * k1, life: [0.8, 1.5], size: [0.03, 0.06],
    c0: [main, GLINT], c1: deep, drag: 0.3, fadeIn: 0.15, fadeOut: 0.5, flicker: 0.3,
  });
  k.flash(lift(at, gy + 0.9), Number.parseInt(color.slice(1), 16), 4 * k1, dur, { hold: 0.4 });
  return dur;
}

/**
 * One visual per burst kind (a new kind fails to compile until it has one): `at` is the figure's chest
 * or the effect's centre, `gy` the floor under it and `c` the floor point.
 */
export const BURSTS: Record<BurstKind, (k: FxKit, at: V3, gy: number, c: V3) => number> = {
  sparkle: (k, at) => {
    // one coin catching the light: a four-pointed glint that swells and fades
    k.burstP({
      pool: 'add', count: 1, at, speed: [0, 0], life: [0.5, 0.65], size: [0.2, 0.26], grow: 0.15, c0: GLINT, c1: GOLD, shape: Shape.Star,
      rotVel: 1.5, fadeIn: 0.4, fadeOut: 0.55,
    });
    return 0.6;
  },
  coins: (k, at, gy) => {
    // coins hitting the floor: a spray of gold sparks and a puff of dust
    k.burstP({
      pool: 'add', count: 14, at: lift(at, gy + 0.06), spread: 0.18, disc: true, dir: 'up', cone: 0.9,
      speed: [0.8, 1.8], life: [0.3, 0.55], size: [0.03, 0.04], c0: [GOLD, GLINT], c1: GOLD_DEEP, gravity: -5, drag: 1, shape: Shape.Spark,
      stretch: 0.03, flicker: 0.3,
    });
    k.burstP({
      pool: 'norm', count: 6, at: lift(at, gy + 0.05), spread: 0.2, disc: true, dir: 'ring', speed: [0.2, 0.5],
      life: [0.5, 0.8], size: [0.1, 0.14], grow: 2, c0: DUST, c1: DUST_END, alpha: 0.35, drag: 2.5, shape: Shape.Smoke, rotVel: 1,
    });
    return 0.5;
  },
  crit: (k, at, _gy, c) => {
    // a critical blow: a white-gold star, two shock rings and a fan of sparks
    const p = k.front(at, undefined, 0.34);
    k.burstP({ pool: 'add', count: 1, at: p, speed: [0, 0], life: [0.2, 0.24], size: [1.1, 1.1], grow: 0.2, c0: CRIT_HOT, shape: Shape.Star });
    k.ring(p, { style: 'soft', color: CRIT, r0: 0.1, r1: 1.05, dur: 0.34, width: 0.1, billboard: true });
    k.ring(p, { style: 'soft', color: CRIT_HOT, r0: 0.05, r1: 0.65, dur: 0.22, width: 0.05, billboard: true, delay: 0.05 });
    k.ring(c, { style: 'fire', color: CRIT_RED, r0: 0.15, r1: 0.95, dur: 0.45, width: 0.1, fadeOut: 0.6 });
    k.burstP({
      pool: 'add', count: 46, at: p, dir: 'screen', speed: [3.8, 6.5], life: [0.22, 0.42], size: [0.045, 0.065],
      c0: [CRIT_HOT, GOLD, CRIT], c1: CRIT_RED, drag: 4, shape: Shape.Spark, stretch: 0.05,
    });
    k.flash(p, 0xffc070, 12, 0.3);
    return 0.45;
  },
  flask: (k, at, gy) => {
    // a fire flask shatters: glass shards, a burst of flame, then fire over the 3×3 square
    const p = lift(at, gy + 0.12);
    k.burstP({
      pool: 'add', count: 26, at: p, spread: 0.05, dir: 'hemi', speed: [1.4, 3.2], vy: 0.8, life: [0.35, 0.6], size: [0.05, 0.09],
      grow: 0.6, c0: GLASS, c1: EMBER, gravity: -7, drag: 1.2, shape: Shape.Shard, rotVel: 12, fadeOut: 0.4,
    });
    explode(k, p, k.reduced ? 0.8 : 1.15);
    fireBloom(k, at, gy);
    // a few tongues of flame linger on the burning square
    const left = k.n(10);
    for (let i = 0; i < left; i++) {
      const fx = at.x + rand(-1.2, 1.2);
      const fz = at.z + rand(-1.2, 1.2);
      const delay = rand(0.1, 0.5);
      k.after(delay, () =>
        k.burstP({
          pool: 'add', count: 6, at: new THREE.Vector3(fx, gy + 0.05, fz), spread: 0.08, dir: 'up', cone: 0.25, speed: [0.5, 1.1],
          life: [0.35, 0.6], size: [0.14, 0.22], grow: 0.3, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, drag: 1.5, fadeOut: 0.6, flicker: 0.3,
        }),
      );
    }
    return 0.9;
  },
  scroll: (k, at) => {
    // an ember scroll flares and burns away: a hot glow, curling flames, then ash drifting up
    k.burstP({ pool: 'add', count: 1, at, speed: [0, 0], life: [0.5, 0.55], size: [0.9, 0.9], grow: 0.4, c0: FIRE, c1: FIRE_DEEP, fadeIn: 0.15 });
    k.ring(at, { style: 'soft', color: EMBER, r0: 0.05, r1: 0.55, dur: 0.4, width: 0.06, billboard: true, delay: 0.1 });
    k.burstP({
      pool: 'add', count: 40, at, spread: 0.14, dir: 'up', cone: 0.5, speed: [0.4, 1.2], life: [0.3, 0.6], size: [0.1, 0.18],
      grow: 0.3, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, drag: 1.4, fadeOut: 0.6, flicker: 0.3,
    });
    k.burstP({
      pool: 'add', count: 18, at, spread: 0.12, dir: 'up', cone: 0.9, speed: [0.6, 1.6], life: [0.6, 1.1], size: [0.03, 0.045],
      c0: FIRE, c1: FIRE_DEEP, gravity: -1.2, drag: 0.8, shape: Shape.Spark, stretch: 0.04, flicker: 0.6,
    });
    k.after(0.25, () =>
      k.burstP({
        pool: 'norm', count: 30, at, spread: 0.16, speed: [0.05, 0.3], vy: 0.45, life: [1.1, 1.7], size: [0.035, 0.06],
        c0: [ASH, ASH_DARK], drag: 0.8, shape: Shape.Leaf, rotVel: 5, spin: 0.6, fadeIn: 0.1,
      }),
    );
    k.flash(at, 0xff8a3a, 7, 0.7, { hold: 0.3, flicker: 0.3 });
    return 0.75;
  },
  glint: (k, at) => {
    // a find: a bright star on the hero and a few motes of gold rising
    k.burstP({
      pool: 'add', count: 1, at: k.front(at, undefined, 0.3), speed: [0, 0], life: [0.55, 0.6], size: [0.55, 0.55], grow: 0.2, c0: GLINT,
      c1: GOLD, shape: Shape.Star, rotVel: 2, fadeIn: 0.3,
    });
    k.burstP({
      pool: 'add', count: 16, at, spread: 0.3, speed: [0, 0.15], vy: 0.7, life: [0.7, 1.1], size: [0.05, 0.09], grow: 0.3,
      c0: [GOLD, GLINT], c1: GOLD_DEEP, drag: 1.2, shape: Shape.Star, rotVel: 3, fadeIn: 0.15,
    });
    k.flash(at, 0xffe0a0, 4, 0.5);
    return 0.6;
  },
  ember: (k, at, gy, c) => {
    // a kill streak: embers swirl up around the hero over a ring of fire
    k.ring(c, { style: 'fire', color: EMBER, r0: 0.2, r1: 0.75, dur: 0.6, width: 0.08, fadeOut: 0.6 });
    k.burstP({
      pool: 'add', count: 40, at: lift(at, gy + 0.1), spread: 0.4, disc: true, speed: [0, 0.1], vy: 1.4,
      life: [0.6, 1.0], size: [0.04, 0.07], c0: [FIRE_HOT, FIRE, EMBER], c1: FIRE_DEEP, spin: 4, radial: -0.15, drag: 0.6, flicker: 0.5,
      fadeIn: 0.1,
    });
    k.burstP({
      pool: 'add', count: 18, at, dir: 'up', cone: 0.7, speed: [1.5, 3], life: [0.5, 0.9], size: [0.03, 0.05], c0: FIRE,
      c1: FIRE_DEEP, gravity: -3, drag: 0.6, shape: Shape.Spark, stretch: 0.04, flicker: 0.5,
    });
    k.flash(at, 0xff8a3a, 6, 0.6);
    return 0.8;
  },
  smoke: (k, at, gy) => {
    // a smoke bomb bursting at the feet: a low dark puff rolling outward
    k.burstP({
      pool: 'norm', count: 22, at: lift(at, gy + 0.12), spread: 0.15, dir: 'hemi', speed: [0.6, 1.6],
      life: [0.8, 1.3], size: [0.25, 0.4], grow: 2.6, c0: [SMOKE_GREY, SMOKE_DARK], c1: SMOKE_DARK, alpha: 0.6, drag: 2.2, shape: Shape.Smoke,
      rotVel: 1, fadeIn: 0.05,
    });
    return 0.6;
  },
  flare: (k, at) => {
    // a brazier roused: a tall tongue of flame, sparks thrown high, a warm flash
    k.burstP({
      pool: 'add', count: 34, at, spread: 0.08, dir: 'up', cone: 0.25, speed: [1.2, 2.4], life: [0.35, 0.65], size: [0.16, 0.26],
      grow: 0.35, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, drag: 1.2, fadeOut: 0.6, flicker: 0.3,
    });
    k.burstP({
      pool: 'add', count: 30, at, spread: 0.1, dir: 'up', cone: 0.6, speed: [1.8, 3.6], life: [0.6, 1.1], size: [0.025, 0.04],
      c0: [FIRE_HOT, FIRE], c1: FIRE_DEEP, gravity: -1.5, drag: 0.5, shape: Shape.Spark, stretch: 0.04, flicker: 0.5,
    });
    k.ring(lift(at, at.y), { style: 'soft', color: FIRE, r0: 0.05, r1: 0.7, dur: 0.45, width: 0.06, billboard: true });
    k.flash(at, 0xff9a40, 10, 1.1, { hold: 0.35, flicker: 0.3 });
    return 1.1;
  },
  splash: (k, at, gy, c) => {
    // water welling up: a slow ring spreading over the tile and a few droplets
    k.ring(c, { style: 'disc', color: L('#6fa6b8', 0.6), r0: 0.1, r1: 0.5, dur: 1.0, alpha: 0.25, fadeIn: 0.1, fadeOut: 0.6, y: gy + 0.03 });
    k.ring(c, { style: 'soft', color: L('#bfe4ee', 0.5), r0: 0.05, r1: 0.42, dur: 0.8, width: 0.025, alpha: 0.6, y: gy + 0.04, delay: 0.15 });
    k.burstP({
      pool: 'norm', count: 8, at: lift(at, gy + 0.05), spread: 0.35, disc: true, dir: 'up', cone: 0.5,
      speed: [0.5, 1.1], life: [0.35, 0.6], size: [0.025, 0.04], c0: L('#a8d0dc', 1), alpha: 0.7, gravity: -6, drag: 0.4, fadeIn: 0.05,
    });
    return 1.0;
  },
  embers: (k, at, gy, c) => {
    // coals catching: a ring of fire running out over the tile, sparks and a low glow
    k.ring(c, { style: 'fire', color: EMBER, r0: 0.08, r1: 0.6, dur: 0.7, width: 0.09, fadeOut: 0.6 });
    k.burstP({
      pool: 'add', count: 22, at: lift(at, gy + 0.05), spread: 0.4, disc: true, dir: 'up', cone: 0.5,
      speed: [0.6, 1.6], life: [0.5, 0.9], size: [0.025, 0.04], c0: [FIRE_HOT, FIRE, EMBER], c1: FIRE_DEEP, gravity: -1.2, drag: 0.6,
      shape: Shape.Spark, stretch: 0.03, flicker: 0.6,
    });
    k.flash(lift(at, gy), 0xff6a2a, 4, 0.8);
    return 0.8;
  },
  mist: (k, at, gy) => {
    // darkness creeping in: black wisps curling low over the tile
    k.burstP({
      pool: 'norm', count: 12, at: lift(at, gy + 0.12), spread: 0.45, disc: true, dir: 'ring', speed: [0.05, 0.25],
      vy: 0.08, life: [1.0, 1.6], size: [0.22, 0.34], grow: 1.8, c0: [VOID_ASH, SMOKE_DARK], alpha: 0.55, drag: 0.8, shape: Shape.Smoke,
      rotVel: 0.6, spin: 0.6, radial: -0.08, fadeIn: 0.35, fadeOut: 0.5,
    });
    return 1.2;
  },
  dispel: (k, at, gy) => {
    // darkness lifting: pale-gold motes rising where it stood
    k.burstP({
      pool: 'add', count: 12, at: lift(at, gy + 0.1), spread: 0.4, disc: true, speed: [0, 0.08], vy: 0.6,
      life: [0.8, 1.3], size: [0.03, 0.05], c0: [GROVE_GOLD, GLINT], c1: GOLD_DEEP, drag: 0.6, fadeIn: 0.2, flicker: 0.3,
    });
    k.burstP({
      pool: 'norm', count: 6, at: lift(at, gy + 0.3), spread: 0.35, disc: true, speed: [0, 0.05], vy: 0.4,
      life: [0.7, 1.0], size: [0.2, 0.3], grow: 2, c0: VOID_ASH, alpha: 0.4, drag: 0.6, shape: Shape.Smoke, rotVel: 0.8, fadeIn: 0.05,
    });
    return 1.0;
  },
  mend: (k, at, gy, c) => {
    // a dungeon's grace: a soft green-gold glow wrapping the figure
    k.burstP({ pool: 'add', count: 1, at, speed: [0, 0], life: [0.9, 1.0], size: [0.9, 0.9], grow: 1.25, c0: L('#d8f0a0', 0.6), fadeIn: 0.35, fadeOut: 0.6 });
    k.burstP({
      pool: 'add', count: 22, at: lift(at, gy + 0.1), spread: 0.32, disc: true, speed: [0, 0.05], vy: 0.55,
      life: [0.9, 1.4], size: [0.035, 0.06], c0: [GROVE_GOLD, GROVE], c1: GROVE_DEEP, spin: 1.2, fadeIn: 0.25, flicker: 0.2,
    });
    k.ring(c, { style: 'disc', color: GROVE_GOLD, r0: 0.35, r1: 0.48, dur: 1.1, alpha: 0.35, fadeIn: 0.3, fadeOut: 0.5 });
    k.flash(at, 0xd8e890, 2.5, 1.0, { hold: 0.4 });
    return 1.1;
  },
  omen: (k, at, gy, c) => {
    // an ill omen: a cold breath curling round the figure
    k.ring(c, { style: 'soft', color: L('#8fb0ff', 1.4), r0: 0.7, r1: 0.25, dur: 0.9, width: 0.05, fadeIn: 0.2, fadeOut: 0.5 });
    k.burstP({
      pool: 'norm', count: 14, at: lift(at, gy + 0.2), spread: 0.6, disc: true, speed: [0, 0.05], vy: 0.25,
      life: [0.9, 1.4], size: [0.16, 0.26], grow: 1.8, c0: L('#6a7a96', 0.9), alpha: 0.35, spin: -1.5, radial: -0.25, drag: 0.5,
      shape: Shape.Smoke, rotVel: 0.6, fadeIn: 0.3,
    });
    return 1.0;
  },
  blast: (k, at, gy, c) => {
    // a powder barrel: a white-hot core, a rolling fire ball, a shock ring over the floor, sparks and black smoke
    const p = lift(at, gy + 0.35);
    k.burstP({ pool: 'add', count: 1, at: p, speed: [0, 0], life: [0.22, 0.26], size: [2.2, 2.2], grow: 0.4, c0: CRIT_HOT, fadeIn: 0.01 });
    explode(k, p, k.reduced ? 1.1 : 1.8);
    k.burstP({
      pool: 'add', count: 40, at: p, spread: 0.25, dir: 'sphere', speed: [0.8, 2.4], vy: 0.6, life: [0.45, 0.8], size: [0.3, 0.45],
      grow: 2.2, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, alpha: 0.85, drag: 3, fadeOut: 0.7, flicker: 0.2,
    });
    k.ring(c, { style: 'fire', color: EMBER, r0: 0.2, r1: 1.7, dur: 0.55, width: 0.16, fadeOut: 0.6 });
    k.ring(c, { style: 'soft', color: FIRE_HOT, r0: 0.1, r1: 2.1, dur: 0.35, width: 0.06, fadeOut: 0.7 });
    k.burstP({
      pool: 'norm', count: 26, at: lift(at, gy + 0.1), spread: 0.4, disc: true, dir: 'ring', speed: [1.2, 2.6],
      vy: 0.15, life: [0.9, 1.5], size: [0.3, 0.45], grow: 2.4, c0: [SMOKE, SMOKE_DARK], c1: SMOKE_END, alpha: 0.6, drag: 2.2, shape: Shape.Smoke,
      rotVel: 1, fadeIn: 0.05,
    });
    k.after(0.2, () =>
      k.burstP({
        pool: 'norm', count: 18, at: lift(at, gy + 0.6), spread: 0.35, speed: [0.1, 0.4], vy: 0.7, life: [1.4, 2.2],
        size: [0.4, 0.55], grow: 2.2, c0: [SMOKE_DARK, SMOKE], c1: SMOKE_END, alpha: 0.5, drag: 0.8, shape: Shape.Smoke, rotVel: 0.6, fadeIn: 0.2,
      }),
    );
    k.flash(p, 0xff8a3a, 26, 0.9, { flicker: 0.3 });
    return 1.2;
  },
  crash: (k, at, gy) => {
    // a heavy fall: dust rolling out low over the floor, grit thrown up, a dull flash of sparks
    k.burstP({
      pool: 'norm', count: 30, at: lift(at, gy + 0.06), spread: 0.35, disc: true, dir: 'ring', speed: [0.9, 2.0],
      vy: 0.12, life: [0.8, 1.3], size: [0.2, 0.3], grow: 2.6, c0: DUST, c1: DUST_END, alpha: 0.55, drag: 2.6, shape: Shape.Smoke, rotVel: 1,
      fadeIn: 0.05,
    });
    k.burstP({
      pool: 'norm', count: 16, at: lift(at, gy + 0.05), spread: 0.3, disc: true, dir: 'up', cone: 0.8,
      speed: [1.2, 2.4], life: [0.4, 0.7], size: [0.03, 0.05], c0: STONE, gravity: -9, drag: 0.4, shape: Shape.Shard, rotVel: 10,
    });
    k.burstP({
      pool: 'add', count: 14, at: lift(at, gy + 0.08), spread: 0.3, disc: true, dir: 'up', cone: 1,
      speed: [1, 2.2], life: [0.25, 0.45], size: [0.03, 0.04], c0: [FIRE_HOT, FIRE], c1: FIRE_DEEP, gravity: -6, drag: 1, shape: Shape.Spark,
      stretch: 0.03,
    });
    return 1.1;
  },
  ward: (k, at, gy, c) => {
    // the sigil turns the blow: a blazing rune ring at the feet, a pale dome flashing round the figure
    k.ring(c, { style: 'rune', color: SEAL_CORE, r0: 0.25, r1: 0.85, dur: 1.0, width: 0.2, fadeOut: 0.5 });
    k.ring(c, { style: 'soft', color: GLINT, r0: 0.1, r1: 1.3, dur: 0.5, width: 0.06, fadeOut: 0.7 });
    const p = k.front(at, undefined, 0.2);
    k.burstP({ pool: 'add', count: 1, at: p, speed: [0, 0], life: [0.4, 0.45], size: [1.6, 1.6], grow: 0.6, c0: SEAL_CORE, fadeIn: 0.02 });
    k.ring(at, { style: 'soft', color: SEAL, r0: 0.2, r1: 0.75, dur: 0.45, width: 0.08, billboard: true });
    k.burstP({
      pool: 'add', count: 36, at: lift(at, gy + 0.05), spread: 0.5, disc: true, dir: 'up', cone: 0.15,
      speed: [0.8, 1.6], life: [0.6, 1.0], size: [0.04, 0.07], c0: [SEAL_CORE, GLINT, SEAL], c1: FROST_DEEP, drag: 0.8, spin: 2, fadeIn: 0.1,
      flicker: 0.25,
    });
    k.flash(at, 0xcfe4ff, 14, 0.9, { hold: 0.2 });
    return 1.0;
  },
  shaft: (k, at, gy, c) => {
    // a trinket offered: warm motes drifting down a soft column of light onto the figure
    k.burstP({
      pool: 'add', count: 1, at: lift(at, gy + 0.9), speed: [0, 0], life: [1.5, 1.6], size: [1.4, 1.4], grow: 1.1,
      c0: L('#ffd98a', 0.5), fadeIn: 0.4, fadeOut: 0.5,
    });
    k.burstP({
      pool: 'add', count: 30, at: lift(at, gy + 2.2), spread: 0.32, disc: true, speed: [0, 0.04], vy: -0.9,
      life: [1.3, 2.0], size: [0.03, 0.06], c0: [GOLD, GLINT, GROVE_GOLD], c1: GOLD_DEEP, drag: 0.2, fadeIn: 0.3, fadeOut: 0.5, flicker: 0.3,
    });
    k.ring(c, { style: 'disc', color: GROVE_GOLD, r0: 0.3, r1: 0.5, dur: 1.6, alpha: 0.4, fadeIn: 0.5, fadeOut: 0.5 });
    k.flash(lift(at, gy + 1.4), 0xffd98a, 6, 1.6, { hold: 0.8 });
    return 1.6;
  },
  renowned: (k, at, gy, c) => greatFind(k, at, gy, c, GRADE_COLOR[4], 1),
  peerless: (k, at, gy, c) => {
    k.after(0.18, () => k.ring(c, { style: 'rune', color: GOLD, r0: 0.3, r1: 0.95, dur: 1.1, width: 0.18, fadeOut: 0.5 }));
    return greatFind(k, at, gy, c, GRADE_COLOR[5], 1.4);
  },
  bloodglint: (k, at, gy) => {
    // the bloodstone drinks: a small red star and a few drops rising into the hero
    k.burstP({
      pool: 'add', count: 1, at: k.front(at, undefined, 0.3), speed: [0, 0], life: [0.5, 0.55], size: [0.45, 0.45], grow: 0.2,
      c0: L('#ff2a3a', 5), c1: L('#7a0010', 2), shape: Shape.Star, rotVel: 2, fadeIn: 0.3,
    });
    k.burstP({
      pool: 'add', count: 12, at: lift(at, gy + 0.1), spread: 0.3, disc: true, speed: [0, 0.05], vy: 0.7,
      life: [0.6, 0.9], size: [0.035, 0.05], c0: L('#ff3040', 3), c1: L('#5a0008', 1), spin: 1.5, radial: -0.2, fadeIn: 0.2,
    });
    k.flash(at, 0xff3040, 3, 0.5);
    return 0.6;
  },
  bonebreak: (k, at, gy) => {
    // bones crushed underfoot: pale splinters and bone dust
    k.burstP({
      pool: 'norm', count: 22, at: lift(at, gy + 0.08), spread: 0.2, disc: true, dir: 'up', cone: 1.1,
      speed: [1.2, 2.6], life: [0.45, 0.8], size: [0.035, 0.06], c0: L('#d8cdb4', 1), c1: L('#8a8070', 0.8), gravity: -9, drag: 0.5,
      shape: Shape.Shard, rotVel: 12,
    });
    k.burstP({
      pool: 'norm', count: 12, at: lift(at, gy + 0.06), spread: 0.25, disc: true, dir: 'ring', speed: [0.4, 0.9],
      life: [0.7, 1.1], size: [0.16, 0.24], grow: 2.2, c0: L('#b8ae9a', 0.8), alpha: 0.45, drag: 2.5, shape: Shape.Smoke, rotVel: 1,
    });
    return 0.8;
  },
  lidburst: (k, at, gy) => {
    // a lid thrown aside from within: stone chips, grave dust and a breath of rot
    k.burstP({
      pool: 'norm', count: 24, at: lift(at, gy + 0.45), spread: 0.35, dir: 'hemi', speed: [1.4, 3],
      life: [0.5, 0.9], size: [0.04, 0.08], c0: STONE, c1: L('#2e2a26', 1), gravity: -9, drag: 0.6, shape: Shape.Shard, rotVel: 10,
    });
    k.burstP({
      pool: 'norm', count: 22, at: lift(at, gy + 0.4), spread: 0.4, dir: 'hemi', speed: [0.5, 1.4], life: [0.9, 1.4],
      size: [0.2, 0.3], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.55, drag: 2.2, shape: Shape.Smoke, rotVel: 1, fadeIn: 0.05,
    });
    k.burstP({
      pool: 'norm', count: 8, at: lift(at, gy + 0.3), spread: 0.3, speed: [0.1, 0.3], vy: 0.3, life: [1.2, 1.8],
      size: [0.25, 0.35], grow: 2, c0: L('#3e4a2e', 0.9), alpha: 0.35, drag: 0.8, shape: Shape.Smoke, rotVel: 0.5, fadeIn: 0.2,
    });
    return 1.0;
  },
  ritual: (k, at, gy, c) => {
    // a rite completes: a column of red fire out of the circle, cinders thrown high
    k.ring(c, { style: 'rune', color: CRIT_RED, r0: 0.3, r1: 0.6, dur: 0.9, width: 0.2, fadeOut: 0.5 });
    k.ring(c, { style: 'fire', color: EMBER, r0: 0.1, r1: 1.1, dur: 0.6, width: 0.1, fadeOut: 0.6 });
    k.burstP({
      pool: 'add', count: 40, at: lift(at, gy + 0.05), spread: 0.35, disc: true, dir: 'up', cone: 0.12,
      speed: [1.6, 3.2], life: [0.4, 0.7], size: [0.14, 0.24], grow: 0.4, c0: [L('#ff5a2a', 3), L('#ff2a1a', 2.5)], c1: L('#4a0606', 1), drag: 1,
      fadeOut: 0.6, flicker: 0.3,
    });
    k.burstP({
      pool: 'add', count: 24, at: lift(at, gy + 0.1), spread: 0.4, disc: true, dir: 'up', cone: 0.5,
      speed: [2, 4], life: [0.7, 1.2], size: [0.03, 0.045], c0: [FIRE, EMBER], c1: FIRE_DEEP, gravity: -2, drag: 0.5, shape: Shape.Spark,
      stretch: 0.04, flicker: 0.5,
    });
    k.flash(lift(at, gy + 0.6), 0xff3a1a, 12, 1.0, { hold: 0.3, flicker: 0.3 });
    return 1.0;
  },
  rise: (k, at, gy, c) => {
    // bones knitting into a figure: pale cold motes spiralling up and a dull flash
    k.burstP({
      pool: 'add', count: 30, at: lift(at, gy + 0.05), spread: 0.4, disc: true, speed: [0, 0.05], vy: 0.9,
      life: [0.6, 1.0], size: [0.03, 0.05], c0: [L('#dfe6ff', 3), L('#a8b4ff', 2)], c1: L('#3a3a6a', 1), spin: 4, radial: -0.25, fadeIn: 0.15,
      flicker: 0.3,
    });
    k.ring(c, { style: 'soft', color: L('#b8c4ff', 2), r0: 0.55, r1: 0.15, dur: 0.7, width: 0.05, fadeIn: 0.1, fadeOut: 0.4 });
    k.flash(at, 0xc8d4ff, 5, 0.7);
    return 0.8;
  },
  gold: (k, at) => {
    k.burstP({
      pool: 'add', count: 24, at: lift(at, at.y - 0.2), spread: 0.3, speed: [0, 0.2], vy: 0.9, life: [0.7, 1.1],
      size: [0.14, 0.22], grow: 0.3, c0: GOLD, c1: GOLD_DEEP, drag: 1.5, shape: Shape.Star, rotVel: 3, fadeIn: 0.1,
    });
    k.burstP({
      pool: 'add', count: 18, at: lift(at, at.y - 0.2), dir: 'up', cone: 0.6, speed: [1.6, 2.6],
      life: [0.6, 0.9], size: [0.035, 0.045], c0: GOLD, c1: GOLD_DEEP, gravity: -5, drag: 0.5, shape: Shape.Spark, flicker: 0.4,
    });
    k.flash(at, 0xffd36b, 4, 0.5);
    return 0.9;
  },
  heal: (k, at, gy, c) => {
    k.burstP({
      pool: 'add', count: 32, at: lift(at, gy + 0.15), spread: 0.35, disc: true, speed: [0, 0.05],
      vy: 0.8, life: [0.8, 1.2], size: [0.04, 0.07], c0: [GROVE, GROVE_GOLD], c1: GROVE_DEEP, spin: 2, fadeIn: 0.2, flicker: 0.25,
    });
    k.ring(c, { style: 'disc', color: GROVE, r0: 0.4, r1: 0.5, dur: 0.9, alpha: 0.5, fadeIn: 0.15, fadeOut: 0.5 });
    k.flash(at, 0x9be36b, 3, 0.8, { hold: 0.3 });
    return 0.9;
  },
  dust: (k, at, gy) => {
    k.burstP({
      pool: 'norm', count: 16, at: lift(at, gy + 0.08), spread: 0.3, disc: true, dir: 'hemi',
      speed: [0.4, 1.0], life: [0.6, 0.9], size: [0.15, 0.2], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.5, drag: 2.5,
      shape: Shape.Smoke, rotVel: 1, fadeIn: 0.1,
    });
    return 0.6;
  },
  scuff: (k, at, gy) => {
    k.burstP({
      pool: 'norm', count: 9, at: lift(at, gy + 0.06), spread: 0.24, disc: true, dir: 'hemi',
      speed: [0.5, 1.2], life: [0.4, 0.7], size: [0.1, 0.15], grow: 2.2, c0: DUST, c1: DUST_END, alpha: 0.42, drag: 3,
      shape: Shape.Smoke, rotVel: 1, fadeIn: 0.08,
    });
    k.burstP({
      pool: 'norm', count: 8, at: lift(at, gy + 0.08), spread: 0.2, disc: true, dir: 'up', cone: 0.8, speed: [1, 2.1],
      life: [0.35, 0.55], size: [0.025, 0.045], c0: DUST_END, gravity: -8, drag: 0.6, shape: Shape.Leaf, rotVel: 9,
    });
    return 0.5;
  },
  ash: (k, at) => {
    k.burstP({
      pool: 'norm', count: 40, at: lift(at, at.y + 0.8), spread: 0.6, speed: [0, 0.1], vy: -0.3,
      life: [1.4, 2], size: [0.04, 0.07], c0: [ASH, ASH_DARK], drag: 0.5, shape: Shape.Leaf, rotVel: 5, spin: 0.5, fadeIn: 0.15,
    });
    k.burstP({
      pool: 'add', count: 10, at, spread: 0.4, speed: [0, 0.2], vy: 0.2, life: [0.6, 1.1], size: [0.03, 0.04], c0: EMBER,
      c1: FIRE_DEEP, flicker: 0.7,
    });
    return 1.5;
  },
  spawn: (k, at, gy, c) => {
    k.ring(c, {
      style: 'portal', color: VIOLET, r0: 0.02, r1: 0.58, dur: 1.25, width: 0.1, fadeIn: 0.05, fadeOut: 0.3, ease: (x) => easeOutCubic(x * 4),
    });
    k.ring(c, { style: 'soft', color: VIOLET, r0: 0.55, r1: 0.62, dur: 1.25, width: 0.05, fadeOut: 0.3 });
    k.burstP({
      pool: 'add', count: 46, at: lift(at, gy + 0.05), spread: 0.55, disc: true, speed: [0, 0.05],
      vy: 0.55, life: [0.7, 1.1], size: [0.04, 0.07], c0: [VIOLET, L('#e0c8ff', 4)], c1: VIOLET_DEEP, spin: 5, radial: -0.25,
      fadeIn: 0.15, flicker: 0.3,
    });
    k.burstP({
      pool: 'norm', count: 26, at: lift(at, gy + 0.05), spread: 0.45, disc: true, speed: [0, 0.05],
      vy: 0.7, life: [0.9, 1.3], size: [0.14, 0.2], grow: 2.2, c0: VOID_ASH, alpha: 0.65, spin: 3.5, drag: 0.6, shape: Shape.Smoke,
      fadeIn: 0.2, rotVel: 1,
    });
    k.flash(lift(at, gy + 0.4), 0xb48cff, 8, 1.1, { hold: 0.4, flicker: 0.2 });
    return 1.2;
  },
  seal: (k, at, gy, c) => {
    k.ring(c, { style: 'rune', color: SEAL, r0: 0.3, r1: 1.4, dur: 1.1, width: 0.26, fadeOut: 0.5 });
    k.ring(c, { style: 'soft', color: SEAL_CORE, r0: 0.1, r1: 1.7, dur: 0.7, width: 0.06, fadeOut: 0.6 });
    k.ring(c, { style: 'disc', color: SEAL, r0: 0.6, r1: 0.9, dur: 1.0, alpha: 0.5, fadeOut: 0.6 });
    k.burstP({
      pool: 'add', count: 44, at: lift(at, gy + 0.05), spread: 1.1, disc: true, dir: 'up', cone: 0.2,
      speed: [0.6, 1.4], life: [0.8, 1.3], size: [0.04, 0.07], c0: [SEAL, SEAL_CORE], c1: FROST_DEEP, drag: 0.8, spin: 1,
      fadeIn: 0.15, flicker: 0.25,
    });
    k.flash(lift(at, gy + 0.6), 0x7fb8ff, 10, 1.1, { hold: 0.3 });
    return 1.1;
  },
  door: (k, at, gy) => {
    k.emitN(k.norm, 26, (d) => {
      d.x = at.x + rand(-0.45, 0.45);
      d.y = gy + rand(0.1, 1.1);
      d.z = at.z + rand(-0.45, 0.45);
      d.vx = rand(-0.15, 0.15);
      d.vy = rand(-0.2, 0);
      d.vz = rand(-0.15, 0.15);
      d.gravity = -0.5;
      d.drag = 1.5;
      d.life = rand(0.7, 1.1);
      d.size0 = rand(0.06, 0.12);
      d.size1 = d.size0 * 2.5;
      k.col(d, DUST, DUST_END);
      d.alpha = 0.45;
      d.shape = Shape.Smoke;
      d.rot = Math.random() * 6;
      d.fadeIn = 0.2;
    });
    k.burstP({
      pool: 'norm', count: 10, at: lift(at, gy + 0.05), spread: 0.4, disc: true, dir: 'ring',
      speed: [0.4, 0.8], life: [0.6, 0.9], size: [0.16, 0.22], grow: 2, c0: DUST, c1: DUST_END, alpha: 0.45, drag: 2.5,
      shape: Shape.Smoke, rotVel: 1,
    });
    return 0.8;
  },
  confetti: (k, at, gy) => {
    const wave = () => {
      k.burstP({
        pool: 'add', count: 70, at: lift(at, gy + 0.2), dir: 'up', cone: 0.45, speed: [4, 6.5],
        life: [1.2, 1.8], size: [0.04, 0.055], c0: [GOLD, EMBER, FIRE], c1: FIRE_DEEP, gravity: -5.5, drag: 0.7,
        shape: Shape.Spark, stretch: 0.04, flicker: 0.3,
      });
      k.burstP({
        pool: 'add', count: 26, at: lift(at, gy + 1.4), spread: 0.7, speed: [0.2, 0.8], life: [0.6, 1.2],
        size: [0.12, 0.2], grow: 0.3, c0: GOLD, c1: GOLD_DEEP, gravity: -0.6, drag: 1, shape: Shape.Star, rotVel: 3, fadeIn: 0.15,
      });
      k.burstP({
        pool: 'norm', count: 34, at: lift(at, gy + 0.3), dir: 'up', cone: 0.6, speed: [3.5, 5.5],
        life: [1.6, 2.2], size: [0.07, 0.1], c0: [CONF_GOLD, CONF_EMBER], gravity: -3, drag: 1.6, shape: Shape.Leaf, rotVel: 12,
      });
    };
    wave();
    k.after(0.35, wave);
    k.flash(lift(at, gy + 1), 0xffc860, 10, 1.2, { hold: 0.3 });
    return 1.6;
  },
};
