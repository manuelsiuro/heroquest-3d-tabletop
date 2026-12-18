// The building blocks every effect is made from (see fx.ts, which implements them): two
// particle pools, procedural rings, glowing cores, ribbons, flash lights, timed runs and
// missiles flying a path. Effects themselves live in spells.ts, strikes.ts, traps.ts and
// bursts.ts as plain functions of a kit, so adding one never touches the kit.

import * as THREE from 'three';
import type { ParticleDef, ParticlePool, Shape } from './particles';
import type { Ribbon } from './ribbon';
import type { RGB } from './palette';
import type { Quality } from '../types';
import { clamp01 } from '../../lib/math';

export type V3 = THREE.Vector3;
export type { RGB };

/** A timed run: called every frame with its age and the frame's dt until it returns false. */
export type Tick = (t: number, dt: number) => boolean;

export type RingStyle = 'soft' | 'fire' | 'rune' | 'portal' | 'disc';

export interface RingOpts {
  style: RingStyle;
  color: RGB;
  r0: number;
  r1: number;
  dur: number;
  width?: number;
  alpha?: number;
  /** Seconds to fade in / fraction of dur spent fading out. */
  fadeIn?: number;
  fadeOut?: number;
  billboard?: boolean;
  /** Override the ground height for flat rings. */
  y?: number;
  delay?: number;
  ease?: (x: number) => number;
}

export interface BurstOpts {
  pool: 'add' | 'norm';
  count: number;
  at: V3;
  /** Position jitter radius (sphere) or, with `disc`, horizontal radius. */
  spread?: number;
  disc?: boolean;
  dir?: 'sphere' | 'hemi' | 'up' | 'ring' | 'screen';
  /** Half-angle (rad) of the 'up' cone. */
  cone?: number;
  speed: [number, number];
  vy?: number;
  life: [number, number];
  size: [number, number];
  /** End size multiplier. */
  grow?: number;
  c0: RGB | readonly RGB[];
  c1?: RGB;
  alpha?: number;
  gravity?: number;
  drag?: number;
  shape?: Shape;
  fadeIn?: number;
  fadeOut?: number;
  flicker?: number;
  rotVel?: number;
  stretch?: number;
  spin?: number;
  radial?: number;
}

export interface FlashOpts {
  hold?: number;
  flicker?: number;
  follow?: V3;
}

export interface FxKit {
  /** Additive particles (fire, sparks, magic) and normally blended ones (smoke, dust, leaves). */
  readonly add: ParticlePool;
  readonly norm: ParticlePool;
  /** Everything an effect adds to the scene goes under this group. */
  readonly root: THREE.Group;
  readonly quality: Quality;
  /** The quality tier's particle multiplier. */
  readonly mul: number;
  readonly reduced: boolean;
  /** The camera's position (billboards and ribbons face it). */
  readonly cam: V3;
  /** Shader time shared by every effect material. */
  readonly uTime: { value: number };
  /** Shared meshes and materials (owned by the system; clone a material to animate its uniforms). */
  readonly crystal: THREE.BufferGeometry;
  readonly dome: THREE.BufferGeometry;
  readonly veil: THREE.BufferGeometry;
  readonly iceMat: THREE.MeshStandardMaterial;
  readonly domeMat: THREE.ShaderMaterial;
  readonly veilMat: THREE.ShaderMaterial;

  /** A particle count scaled by the quality tier (at least 1). */
  n(k: number): number;
  /** Reduced motion: the newer effects (loot, crits, belt items) emit about half as many particles. */
  lite(k: number): number;
  /** Calls `tick` every frame until it returns false, then `end` (also on dispose). Runs added during a frame start on the next. */
  run(tick: Tick, end?: () => void): void;
  /** Calls `fn` once after `delay` seconds. */
  after(delay: number, fn: () => void): void;
  col(d: ParticleDef, c0: RGB, c1: RGB): void;
  /** Emits a burst of particles described by `o`. */
  burstP(o: BurstOpts): void;
  /** Emits `count` particles (scaled by the quality tier), each filled in by `fill` (the i-th of n). */
  emitN(pool: ParticlePool, count: number, fill: (d: ParticleDef, i: number, n: number) => void): void;
  /** A steady stream of `perSec` particles a second (scaled by the tier) for `dur` seconds; `t` is its age. */
  stream(pool: ParticlePool, dur: number, perSec: number, fill: (d: ParticleDef, t: number, i: number) => void): void;
  /** A ring on the floor (or facing the camera) growing from r0 to r1. */
  ring(at: V3, o: RingOpts): void;
  /** A glowing sphere (fireball, ice glow) to move around; dispose it when done. */
  core(color: RGB, hot: RGB, radius: number): { mesh: THREE.Mesh; dispose(): void };
  /** A camera-facing ribbon of `n` points under the root; dispose it when done. */
  ribbon(n: number, core: number): Ribbon;
  /** Moves along a straight or arced path; returns the travel time. `cleanup` runs after the hit or on dispose. */
  fly(
    from: V3,
    to: V3,
    speed: number,
    arc: number,
    minT: number,
    onFly: (p: V3, prev: V3, dir: V3, dt: number) => void,
    onHit: () => void,
    cleanup?: () => void,
  ): number;
  /** Emit `count` particles spread along the segment prev→p using a builder. */
  trail(pool: ParticlePool, count: number, prev: V3, p: V3, build: (d: ParticleDef) => void): void;
  /** A brief point light (none at 'low'). */
  flash(at: V3, color: number, peak: number, dur: number, opts?: FlashOpts): void;
  /** The visible surface of a figure at `to`, nudged towards `from` (or the camera). */
  front(to: V3, from?: V3, by?: number): V3;
  /** Geometries built on first use and disposed with the system. */
  geometries(key: string, build: () => THREE.BufferGeometry[]): THREE.BufferGeometry[];
}

export const UP = new THREE.Vector3(0, 1, 0);
export const AXIS_Z = new THREE.Vector3(0, 0, 1);

/** The floor under a figure's chest height. */
export function ground(at: V3) {
  return Math.max(0, at.y - 0.5);
}

/** The point at height `y` straight above or below `p`. */
export const lift = (p: V3, y: number) => new THREE.Vector3(p.x, y, p.z);

/** 0→1 in [a, a+fi], 1 until b-fo, →0 at b. */
export const envelope = (t: number, a: number, fi: number, b: number, fo: number) => clamp01((t - a) / fi) * clamp01((b - t) / fo);

/** Scratch vector for random directions. */
export const _d = new THREE.Vector3();

/** A uniformly random unit vector. */
export function randomDir(out: V3) {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return out.set(s * Math.cos(a), u, s * Math.sin(a));
}
