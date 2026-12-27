// Spell, combat, trap and ambient effects for the board: the FxSystem the scene owns.
//
// This file is the kit (see kit.ts) the effects are built from:
//  - two particle pools (additive for fire/sparks/magic, normal for smoke/dust/leaves),
//  - flat or camera-facing "ring" quads with a procedural shader (shock rings, fire
//    rings, rune circles, a portal, soft glow discs),
//  - camera-facing ribbons (lightning, wind streaks),
//  - a few small owned meshes (fireball core, ice crystals, ice dome, veil, arrows, spears),
// plus a pool of at most three point lights for flashes (none at 'low').
// The effects themselves are tables of functions: SPELL_FX (spellTable.ts), BOLTS and the
// blows (strikes.ts), TRAP_FX (traps.ts), BURSTS (bursts.ts) and ITEM_FX (items.ts).
//
// Every public call returns the length of its main moment in seconds (for projectiles:
// travel time plus a short impact beat); smoke and embers may linger a little longer.

import * as THREE from 'three';
import type { BurstKind, FxSystem, ItemFx, ItemFxOptions, Quality, SpellVisual } from '../types';
import type { TrapType } from '../../engine/types';
import { ParticlePool, Rate, Shape, type ParticleDef } from './particles';
import { clamp01, easeOutCubic, pickRandom, rand } from '../../lib/math';
import { FlashLights } from './flashLights';
import { coreMaterial, domeMaterial, iceMaterial, ribbonMaterial, ringMaterial, veilMaterial } from './materials';
import { crystalGeometry, domeGeometry } from './shapes';
import { Ribbon } from './ribbon';
import { AXIS_Z, UP, _d, envelope, ground, lift, randomDir, type BurstOpts, type FlashOpts, type FxKit, type RGB, type RingOpts, type RingStyle, type Tick, type V3 } from './kit';
import { SPELL_FX } from './spellTable';
import { BOLTS, drain, eliteFlare, impact } from './strikes';
import { TRAP_FX } from './traps';
import { BURSTS } from './bursts';
import { ITEM_FX } from './items';
import { TINTS, type TintId } from './tints';

/** Per quality tier: the particle multiplier, and whether flashes light the scene. */
const TIER: Record<Quality, { particles: number; flashes: boolean }> = {
  low: { particles: 0.4, flashes: false },
  medium: { particles: 0.7, flashes: true },
  high: { particles: 1, flashes: true },
};

const LIGHT_SCALE = 0.36;
/** Rings cover many pixels: keep their energy well below the sparks'. */
const RING_GAIN = 0.5;
const _flashPos = new THREE.Vector3();

interface Running {
  t: number;
  tick: Tick;
  end?: () => void;
}

const RING_STYLE: Record<RingStyle, number> = { soft: 0, fire: 1, rune: 2, portal: 3, disc: 4 };

class Fx implements FxSystem, FxKit {
  readonly root = new THREE.Group();
  readonly add = new ParticlePool(5000, 'add');
  readonly norm = new ParticlePool(2500, 'normal');
  private lights = new FlashLights(3);
  private running: Running[] = [];
  quality: Quality;
  /** The quality tier's share of particles (density adds reduced motion). */
  private mul = 1;
  reduced = false;
  readonly cam = new THREE.Vector3(0, 14, 12);
  readonly uTime = { value: 0 };

  // owned resources
  private ringFlat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private ringBill = new THREE.PlaneGeometry(2, 2);
  private sphere = new THREE.SphereGeometry(1, 18, 14);
  readonly crystal = crystalGeometry();
  readonly dome = domeGeometry();
  readonly veil = new THREE.CylinderGeometry(0.5, 0.42, 1.25, 40, 1, true).translate(0, 0.625, 0);
  private ringAdd = ringMaterial(this.uTime, THREE.AdditiveBlending);
  private ringNorm = ringMaterial(this.uTime, THREE.NormalBlending);
  private coreMat = coreMaterial(this.uTime);
  readonly domeMat = domeMaterial(this.uTime);
  readonly veilMat = veilMaterial(this.uTime);
  private ribbonMat = ribbonMaterial();
  readonly iceMat = iceMaterial();
  /** Missile and spear meshes, built on first use. */
  private cache = new Map<string, THREE.BufferGeometry[]>();

  constructor(scene: THREE.Scene, quality: Quality) {
    this.root.name = 'fx';
    this.root.userData.noAO = true; // see post.ts: excluded from the GTAO depth/normal pass
    scene.add(this.root);
    this.root.add(this.norm.points, this.add.points);
    this.add.onCamera = (c) => this.cam.setFromMatrixPosition(c.matrixWorld);
    this.quality = quality;
    this.setQuality(quality);
  }

  // ---------------------------------------------------------------- plumbing

  /** Particles per particle asked for: the tier's share, halved with reduced motion. */
  get density() {
    return this.mul * (this.reduced ? 0.5 : 1);
  }

  n(k: number) {
    return Math.max(1, Math.round(k * this.density));
  }

  run(tick: Tick, end?: () => void) {
    this.running.push({ t: 0, tick, end });
  }

  after(delay: number, fn: () => void) {
    this.run((t) => {
      if (t < delay) return true;
      fn();
      return false;
    });
  }

  col(d: ParticleDef, c0: RGB, c1: RGB) {
    d.r0 = c0[0];
    d.g0 = c0[1];
    d.b0 = c0[2];
    d.r1 = c1[0];
    d.g1 = c1[1];
    d.b1 = c1[2];
  }

  emitN(pool: ParticlePool, count: number, fill: (d: ParticleDef, i: number, n: number) => void) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const d = pool.def();
      fill(d, i, n);
      pool.emit(d);
    }
  }

  stream(pool: ParticlePool, dur: number, perSec: number, fill: (d: ParticleDef, t: number, i: number) => void) {
    const rate = new Rate();
    this.run((t, dt) => {
      const n = rate.tick(dt, perSec * this.density);
      for (let i = 0; i < n; i++) {
        const d = pool.def();
        fill(d, t, i);
        pool.emit(d);
      }
      return t < dur;
    });
  }

  burstP(o: BurstOpts) {
    const pool = o.pool === 'add' ? this.add : this.norm;
    const count = this.n(o.count);
    const dir = new THREE.Vector3();
    const camDir = new THREE.Vector3().subVectors(this.cam, o.at).normalize();
    const bx = new THREE.Vector3().crossVectors(camDir, UP).normalize();
    const by = new THREE.Vector3().crossVectors(bx, camDir).normalize();
    for (let i = 0; i < count; i++) {
      const d = pool.def();
      const sp = o.spread ?? 0;
      if (o.disc) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * sp;
        d.x = o.at.x + Math.cos(a) * r;
        d.y = o.at.y;
        d.z = o.at.z + Math.sin(a) * r;
      } else {
        randomDir(_d).multiplyScalar(sp * Math.cbrt(Math.random()));
        d.x = o.at.x + _d.x;
        d.y = o.at.y + _d.y;
        d.z = o.at.z + _d.z;
      }
      switch (o.dir ?? 'sphere') {
        case 'sphere':
          randomDir(dir);
          break;
        case 'hemi':
          randomDir(dir);
          dir.y = Math.abs(dir.y);
          break;
        case 'up': {
          const cone = o.cone ?? 0.4;
          const a = Math.random() * Math.PI * 2;
          const t = Math.random() * cone;
          dir.set(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
          break;
        }
        case 'ring': {
          const a = Math.random() * Math.PI * 2;
          dir.set(Math.cos(a), 0, Math.sin(a));
          break;
        }
        case 'screen': {
          const a = Math.random() * Math.PI * 2;
          dir.copy(bx).multiplyScalar(Math.cos(a)).addScaledVector(by, Math.sin(a));
          break;
        }
      }
      const s = rand(o.speed[0], o.speed[1]);
      d.vx = dir.x * s;
      d.vy = dir.y * s + (o.vy ?? 0);
      d.vz = dir.z * s;
      d.life = rand(o.life[0], o.life[1]);
      d.size0 = rand(o.size[0], o.size[1]);
      d.size1 = d.size0 * (o.grow ?? 1);
      const c0 = (Array.isArray(o.c0[0]) ? pickRandom(o.c0 as readonly RGB[]) : o.c0) as RGB;
      this.col(d, c0, o.c1 ?? c0);
      d.alpha = o.alpha ?? 1;
      d.gravity = o.gravity ?? 0;
      d.drag = o.drag ?? 0;
      d.shape = o.shape ?? Shape.Soft;
      d.fadeIn = o.fadeIn ?? 0.05;
      d.fadeOut = o.fadeOut ?? 0.5;
      d.flicker = o.flicker ?? 0;
      d.rot = Math.random() * Math.PI * 2;
      d.rotVel = o.rotVel ? rand(-o.rotVel, o.rotVel) : 0;
      d.stretch = o.stretch ?? 0.06;
      if (o.spin || o.radial) {
        d.ox = o.at.x;
        d.oz = o.at.z;
        d.spin = o.spin ?? 0;
        d.radial = o.radial ?? 0;
      }
      pool.emit(d);
    }
  }

  ring(at: V3, o: RingOpts) {
    const base = o.style === 'portal' ? this.ringNorm : this.ringAdd;
    const mat = base.clone();
    mat.uniforms.uTime = this.uTime;
    const u = mat.uniforms;
    u.uStyle.value = RING_STYLE[o.style];
    u.uSeed.value = Math.random() * 100;
    (u.uColor.value as THREE.Vector3).set(o.color[0], o.color[1], o.color[2]).multiplyScalar(RING_GAIN);
    const width = o.width ?? 0.1;
    const S = Math.max(o.r0, o.r1) + width * 2.5 + 0.05;
    const mesh = new THREE.Mesh(o.billboard ? this.ringBill : this.ringFlat, mat);
    mesh.scale.setScalar(S);
    mesh.position.copy(at);
    if (!o.billboard) mesh.position.y = (o.y ?? ground(at)) + 0.015;
    mesh.renderOrder = o.style === 'portal' ? 10 : 12;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.root.add(mesh);
    const delay = o.delay ?? 0;
    const ease = o.ease ?? easeOutCubic;
    const fi = o.fadeIn ?? 0.04;
    const fo = (o.fadeOut ?? 0.6) * o.dur;
    const alpha = o.alpha ?? 1;
    this.run(
      (t) => {
        const lt = t - delay;
        if (lt < 0) return true;
        mesh.visible = true;
        const k = clamp01(lt / o.dur);
        u.uR.value = (o.r0 + (o.r1 - o.r0) * ease(k)) / S;
        u.uW.value = width / S;
        u.uAlpha.value = alpha * envelope(lt, 0, fi, o.dur, fo);
        if (o.billboard) mesh.lookAt(this.cam);
        return lt < o.dur;
      },
      () => {
        mesh.removeFromParent();
        mat.dispose();
      },
    );
  }

  core(color: RGB, hot: RGB, radius: number) {
    const mat = this.coreMat.clone();
    mat.uniforms.uTime = this.uTime;
    (mat.uniforms.uColor.value as THREE.Vector3).set(...color);
    (mat.uniforms.uCore.value as THREE.Vector3).set(...hot);
    const m = new THREE.Mesh(this.sphere, mat);
    m.scale.setScalar(radius);
    m.renderOrder = 12;
    this.root.add(m);
    return {
      mesh: m,
      dispose: () => {
        m.removeFromParent();
        mat.dispose();
      },
    };
  }

  /** Moves along a straight or arced path; returns the travel time. */
  fly(
    from: V3,
    to: V3,
    speed: number,
    arc: number,
    minT: number,
    onFly: (p: V3, prev: V3, dir: V3, dt: number) => void,
    onHit: () => void,
    /** Releases the missile: after the hit, or when the system is disposed mid-flight. */
    cleanup?: () => void,
  ): number {
    const a = from.clone();
    const b = to.clone();
    const T = Math.max(minT, a.distanceTo(b) / speed);
    const p = a.clone();
    const prev = a.clone();
    const dir = new THREE.Vector3();
    this.run((t, dt) => {
      const u = Math.min(1, t / T);
      prev.copy(p);
      p.lerpVectors(a, b, u);
      p.y += arc * 4 * u * (1 - u);
      dir.subVectors(b, a);
      dir.y += arc * 4 * (1 - 2 * u);
      if (dir.lengthSq() < 1e-8) dir.copy(AXIS_Z);
      dir.normalize();
      onFly(p, prev, dir, dt);
      if (u >= 1) {
        onHit();
        return false;
      }
      return true;
    }, cleanup);
    return T;
  }

  /** Emit `count` particles spread along the segment prev→p using a builder. */
  trail(pool: ParticlePool, count: number, prev: V3, p: V3, build: (d: ParticleDef) => void) {
    for (let i = 0; i < count; i++) {
      const f = (i + Math.random()) / count;
      const d = pool.def();
      d.x = prev.x + (p.x - prev.x) * f;
      d.y = prev.y + (p.y - prev.y) * f;
      d.z = prev.z + (p.z - prev.z) * f;
      build(d);
      pool.emit(d);
    }
  }

  flash(at: V3, color: number, peak: number, dur: number, opts?: FlashOpts) {
    if (!TIER[this.quality].flashes) return;
    // Lift the light a little so a figure standing at `at` is lit, not blown out.
    const p = _flashPos.copy(at);
    p.y += 0.35;
    this.lights.flash(p, color, peak * LIGHT_SCALE, dur, opts);
  }

  /** The visible surface of a figure at `to`, nudged towards `from` (or the camera). */
  front(to: V3, from?: V3, by = 0.28): V3 {
    const dir = new THREE.Vector3();
    if (from) dir.subVectors(from, to);
    if (!from || dir.lengthSq() < 1e-4) dir.subVectors(this.cam, to);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) return to.clone();
    return dir.normalize().multiplyScalar(by).add(to);
  }

  ribbon(n: number, core: number): Ribbon {
    const r = new Ribbon(n, this.ribbonMat, core);
    this.root.add(r.mesh);
    return r;
  }

  geometries(key: string, build: () => THREE.BufferGeometry[]): THREE.BufferGeometry[] {
    let g = this.cache.get(key);
    if (!g) this.cache.set(key, (g = build()));
    return g;
  }

  // ---------------------------------------------------------------- the effects

  spell(id: SpellVisual, from: V3, to: V3): number {
    return SPELL_FX[id].play(this, from, to);
  }

  bolt(kind: keyof typeof BOLTS, from: V3, to: V3): number {
    return BOLTS[kind](this, from, to);
  }

  item(kind: ItemFx, from: V3, to: V3, tint: TintId, o: ItemFxOptions = {}): number {
    return ITEM_FX[kind].play({ k: this, from, to, tint: TINTS[tint], reach: o.reach ?? 1, size: o.size ?? 1, arc: o.arc ?? 0, time: o.time ?? 0.3 });
  }

  impact(at: V3, damaged: boolean): number {
    return impact(this, at, damaged);
  }

  drain(from: V3, to: V3): number {
    return drain(this, from, to);
  }

  eliteFlare(at: V3, color: THREE.ColorRepresentation): number {
    return eliteFlare(this, at, color);
  }

  trap(kind: TrapType, at: V3): number {
    const gy = ground(at);
    return TRAP_FX[kind](this, gy, lift(at, gy));
  }

  burst(kind: BurstKind, at: V3): number {
    const gy = ground(at);
    return BURSTS[kind](this, at, gy, lift(at, gy));
  }

  // ---------------------------------------------------------------- lifecycle

  update(dt: number, time: number): void {
    dt = Math.min(Math.max(dt, 0), 0.1);
    this.uTime.value = time;
    const list = this.running;
    this.running = [];
    const keep: Running[] = [];
    for (const r of list) {
      r.t += dt;
      let alive = false;
      try {
        alive = r.tick(r.t, dt);
      } catch (err) {
        console.error('[fx]', err);
      }
      if (alive) keep.push(r);
      else r.end?.();
    }
    this.running = keep.concat(this.running);
    this.add.update(dt);
    this.norm.update(dt);
    this.lights.update(dt);
  }

  setReducedMotion(v: boolean): void {
    this.lights.steady = v;
    this.reduced = v;
  }

  /**
   * `keepLights` (the FPS governor's steps): the flash lights stay as they are, so the scene's light
   * count and its shaders don't change mid-quest; at 'low' they simply stay dark.
   */
  setQuality(q: Quality, keepLights = false): void {
    this.quality = q;
    this.mul = TIER[q].particles;
    if (keepLights) return;
    for (const l of this.lights.lights) {
      if (!TIER[q].flashes) l.removeFromParent();
      else if (!l.parent) this.root.add(l);
    }
  }

  dispose(): void {
    for (const r of this.running) r.end?.();
    this.running = [];
    this.add.dispose();
    this.norm.dispose();
    this.lights.dispose();
    for (const g of [this.ringFlat, this.ringBill, this.sphere, this.crystal, this.dome, this.veil]) g.dispose();
    for (const list of this.cache.values()) for (const g of list) g.dispose();
    for (const m of [this.ringAdd, this.ringNorm, this.coreMat, this.domeMat, this.veilMat, this.ribbonMat, this.iceMat]) m.dispose();
    this.root.removeFromParent();
  }
}

export function createFx(scene: THREE.Scene, quality: Quality): FxSystem {
  return new Fx(scene, quality);
}
