// The set-piece kit: what set pieces, elite auras (eliteAura.ts), terrain layers
// (terrainTiles.ts), hazards and the scene's pieces share: the SetPiece shape and its lifecycle
// container (Base: root, animation queue, flames, particle pools, owned resources), the particle
// presets and their quality budget, glow sprites, floor decals and thrown debris.
//
// The set pieces are the room pieces worked by scene/pieces.ts (barrel.ts, chandelier.ts, lever.ts,
// statue.ts, bridge.ts, bonePile.ts, ritualCircle.ts), shrines and portcullises (furnishPieces.ts,
// for scene/furnish.ts), and the mine cart, rails and vents (terrainPieces.ts, for scene/terrain.ts).
// The textures more than one of them draws are in setpieceKit.ts.
//
// CONVENTIONS
// - Units: one tile = 1×1, floor at y = 0, a piece's origin is its tile centre on the floor.
//   Multi-tile builders (createRails, createBridge, terrain layers) work in the GRID FRAME:
//   tile [x, y] sits at local (x, 0, y); put their root where tile [0, 0]'s centre is
//   (e.g. `tileToWorld(board, 0, 0)`), with no rotation.
// - Every factory returns a `SetPiece`: `root`, optional `light` (a LightAnchor the scene may
//   give one of its pooled point lights; its position is in root space and may move), an
//   `update(dt, time)` that MUST be called every frame (it drives idle motion, particles
//   and the animations), and `dispose()`.
// - Animations are methods that return a Promise resolved when the animation has finished
//   (they advance inside `update`, so they never resolve while update is not called).
//   Calling one again while it runs restarts or is ignored, as documented per method.
//   `reset()` serves the preview pages: the game builds a piece again instead.
// - Static geometry is built once per (piece, quality) through the geometry kit (kit.ts:
//   merged per material, shared canvas materials); instances only make meshes. `quality` trims
//   segments, rivets, links and particle counts on 'low'.
// - `setModelsReducedMotion(true)` (models/index.ts) calms everything that moves a lot
//   (shakes, spins, particle storms, sways); states and key moments still read.
// - Additive cards, sprites and particles are kept out of the GTAO pass (transparent or
//   `userData.noAO`), like the rest of the props.

import * as THREE from 'three';
import { ParticlePool, Shape, type ParticleDef } from '../fx/particles';
import type { LightAnchor, Prop, Quality } from '../types';
import { createFlames, excludeFromOverride, type FlameSet, type FlameSpec, type FlameStyle } from './flame';
import { cachedGeo, ownTex } from './kitCache';
import { byQuality, flatQuad, instance, type PartDef } from './kit';
import { glowTex } from './kitMaterials';
import { modelsReducedMotion } from './motion';
import { rand, rng } from '../../lib/math';
import { Tasks } from '../tasks';

export type Tile = [number, number];

/** A prop that always moves: `update` is required, and it may give off a light. */
export interface SetPiece extends Prop {
  light?: LightAnchor;
  /** Call every frame: idle motion, particles and running animations. */
  update(dt: number, time: number): void;
}

/** Meshes for parts built by a one-off Kit (owned by the caller: dispose the geometries). */
export function partsMeshes(parts: PartDef[], into: THREE.Object3D, owned: Array<{ dispose(): void }>) {
  instance(parts, into);
  parts.forEach((p) => owned.push(p.geo));
}

// ---------------------------------------------------------------- fx helpers

/** A particle pool living in `parent`'s space (emit in parent-local coordinates). */
export function makePool(parent: THREE.Object3D, cap: number, blend: 'add' | 'normal'): ParticlePool {
  const p = new ParticlePool(cap, blend);
  p.points.userData.noAO = true;
  parent.add(p.points);
  return p;
}

export function emit(pool: ParticlePool, o: Partial<ParticleDef>) {
  pool.emit(Object.assign(pool.def(), o));
}

/** Particle budget factor for the quality tier and reduced motion. */
export function budget(q: Quality): number {
  return byQuality(q, 0.45, 0.75, 1) * (modelsReducedMotion() ? 0.5 : 1);
}

/** Emit `n` (fractional, stochastic) particles. */
export function count(n: number): number {
  const f = Math.floor(n);
  return f + (Math.random() < n - f ? 1 : 0);
}

export const fxFire = (p: ParticlePool, x: number, y: number, z: number, s = 1, vy = 1.4) =>
  emit(p, {
    x,
    y,
    z,
    vx: rand(-0.3, 0.3) * s,
    vy: vy * rand(0.7, 1.2),
    vz: rand(-0.3, 0.3) * s,
    drag: 1.6,
    gravity: 0.6,
    life: rand(0.45, 0.8),
    size0: 0.16 * s,
    size1: 0.36 * s,
    r0: 2.0,
    g0: 0.75,
    b0: 0.15,
    r1: 0.5,
    g1: 0.06,
    b1: 0.01,
    alpha: 0.35,
    fadeIn: 0.06,
    fadeOut: 0.6,
    flicker: 0.25,
    shape: Shape.Soft,
  });

export const fxSpark = (p: ParticlePool, x: number, y: number, z: number, vx: number, vy: number, vz: number, life = 0.45) =>
  emit(p, {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    gravity: -6,
    drag: 0.6,
    life: life * rand(0.6, 1.2),
    size0: 0.035,
    size1: 0.015,
    r0: 6,
    g0: 3.2,
    b0: 0.9,
    r1: 2,
    g1: 0.4,
    b1: 0.05,
    alpha: 1,
    fadeIn: 0.02,
    fadeOut: 0.5,
    shape: Shape.Spark,
    stretch: 0.05,
  });

export const fxSmoke = (p: ParticlePool, x: number, y: number, z: number, s = 1, grey = 0.09, vy = 0.5) =>
  emit(p, {
    x,
    y,
    z,
    vx: rand(-0.2, 0.2),
    vy: vy * rand(0.6, 1.3),
    vz: rand(-0.2, 0.2),
    drag: 1.2,
    life: rand(1.2, 2),
    size0: 0.25 * s,
    size1: 0.7 * s,
    r0: grey,
    g0: grey * 0.95,
    b0: grey * 0.9,
    r1: grey * 0.6,
    g1: grey * 0.58,
    b1: grey * 0.56,
    alpha: 0.6,
    fadeIn: 0.15,
    fadeOut: 0.6,
    rot: rand(0, 6),
    rotVel: rand(-0.6, 0.6),
    shape: Shape.Smoke,
  });

export const fxDust = (p: ParticlePool, x: number, y: number, z: number, vx: number, vz: number, s = 1) =>
  emit(p, {
    x,
    y,
    z,
    vx,
    vy: rand(0.15, 0.45),
    vz,
    drag: 2.6,
    life: rand(0.8, 1.4),
    size0: 0.12 * s,
    size1: 0.38 * s,
    r0: 0.13,
    g0: 0.115,
    b0: 0.095,
    r1: 0.08,
    g1: 0.072,
    b1: 0.06,
    alpha: 0.5,
    fadeIn: 0.1,
    fadeOut: 0.7,
    rot: rand(0, 6),
    rotVel: rand(-1, 1),
    shape: Shape.Smoke,
  });

export const fxEmber = (p: ParticlePool, x: number, y: number, z: number, vy = 0.5, hot = 1) =>
  emit(p, {
    x,
    y,
    z,
    vx: rand(-0.08, 0.08),
    vy: vy * rand(0.6, 1.4),
    vz: rand(-0.08, 0.08),
    drag: 0.4,
    life: rand(0.9, 1.6),
    size0: 0.03,
    size1: 0.012,
    r0: 4 * hot,
    g0: 1.4 * hot,
    b0: 0.3 * hot,
    r1: 1.4,
    g1: 0.2,
    b1: 0.04,
    alpha: 1,
    fadeIn: 0.1,
    fadeOut: 0.5,
    flicker: 0.5,
    shape: Shape.Soft,
  });

/** An additive soft glow sprite (own material, caller disposes `material`). */
export function glowSprite(color: THREE.ColorRepresentation, size: number, opacity = 1): THREE.Sprite {
  const m = new THREE.SpriteMaterial({
    map: glowTex('rgba(255,255,255,1)'),
    color,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  s.renderOrder = 10;
  excludeFromOverride(s);
  return s;
}

/** A flat decal on the floor. */
export function decal(size: number, material: THREE.Material, y = 0.004, order = 1): THREE.Mesh {
  const m = new THREE.Mesh(
    cachedGeo(`decal:${size}`, () => flatQuad(size)),
    material,
  );
  m.position.y = y;
  m.renderOrder = order;
  m.userData.noAO = true;
  if (material.transparent) excludeFromOverride(m);
  return m;
}

export function decalMaterial(map: THREE.Texture, color: THREE.ColorRepresentation, additive: boolean, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    polygonOffset: true,
    polygonOffsetFactor: additive ? -3 : -2,
    polygonOffsetUnits: additive ? -3 : -2,
  });
}

/** Dark soft scorch blotch. */
export function scorchTex(): THREE.Texture {
  return ownTex('sp:scorch', 128, (c, s) => {
    const r = rng(404);
    const g = c.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(8,5,3,0.92)');
    g.addColorStop(0.55, 'rgba(12,8,5,0.6)');
    g.addColorStop(1, 'rgba(12,8,5,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * s * 0.46;
      c.fillStyle = `rgba(0,0,0,${r() * 0.3})`;
      c.fillRect(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1 + r() * 3, 1 + r() * 3);
    }
  });
}

export interface Base {
  root: THREE.Group;
  tasks: Tasks;
  owned: Array<{ dispose(): void }>;
  flames: FlameSet[];
  pools: ParticlePool[];
}

export function base(name: string): Base {
  const root = new THREE.Group();
  root.name = name;
  return { root, tasks: new Tasks(), owned: [], flames: [], pools: [] };
}

export function flamesOf(b: Base, specs: FlameSpec[], parent: THREE.Object3D, style: FlameStyle = 'ember'): FlameSet {
  const f = createFlames(specs, style);
  parent.add(f.object);
  b.flames.push(f);
  return f;
}

export function poolOf(b: Base, cap: number, blend: 'add' | 'normal', parent: THREE.Object3D = b.root): ParticlePool {
  const p = makePool(parent, cap, blend);
  b.pools.push(p);
  return p;
}

export function tickBase(b: Base, dt: number, t: number) {
  b.tasks.tick(dt);
  for (const f of b.flames) f.update(t);
  for (const p of b.pools) p.update(dt);
}

export function disposeBase(b: Base) {
  b.tasks.cancel();
  b.flames.forEach((f) => f.dispose());
  b.pools.forEach((p) => p.dispose());
  b.owned.forEach((o) => o.dispose());
  b.root.traverse((o) => {
    const s = o as THREE.Sprite;
    if (s.isSprite) s.material.dispose();
  });
  b.root.removeFromParent();
}

/** A loose piece thrown by a blast or a fall: position, velocity, rotation, spin, at rest. */
export interface Debris {
  p: THREE.Vector3;
  v: THREE.Vector3;
  r: THREE.Euler;
  w: THREE.Vector3;
  rest: boolean;
}

/**
 * One step of a falling, spinning piece of debris over a floor at height `floor`: on landing it
 * bounces (vertical speed × -bounce, horizontal halved, spin × spinKeep), or lies flat once it
 * lands slower than `settle`.
 */
export function stepDebris(d: Debris, dt: number, floor: number, o: { settle: number; bounce: number; spinKeep?: number }) {
  if (d.rest) return;
  d.v.y -= 9.8 * dt;
  d.p.addScaledVector(d.v, dt);
  d.r.x += d.w.x * dt;
  d.r.y += d.w.y * dt;
  d.r.z += d.w.z * dt;
  if (d.p.y >= floor) return;
  d.p.y = floor;
  if (Math.abs(d.v.y) < o.settle) {
    d.rest = true;
    // settle flat on the floor
    d.r.x = Math.PI / 2;
    d.r.z = 0;
  } else {
    d.v.y *= -o.bounce;
    d.v.x *= 0.5;
    d.v.z *= 0.5;
    if (o.spinKeep !== undefined) d.w.multiplyScalar(o.spinKeep);
  }
}
