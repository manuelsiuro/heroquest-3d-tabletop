// Set pieces: the interactive dungeon furniture of the dynamic-board releases
// (shrines, mine carts, vents, powder barrels, chandeliers, levers, portcullises,
// sliding statues, rope bridges, bone piles, ritual circles and elite auras).
// Terrain overlays (water, rubble, chasm, embers, darkness) live in terrainTiles.ts.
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
// - Static geometry is built once per (piece, quality) through the props Kit (merged per
//   material, shared canvas materials); instances only make meshes. `quality` trims
//   segments, rivets, links and particle counts on 'low'.
// - `setSetpiecesReducedMotion(true)` calms everything that moves a lot (shakes, spins,
//   particle storms, sways); states and key moments still read.
// - Additive cards, sprites and particles are kept out of the GTAO pass (transparent or
//   `userData.noAO`), like the rest of the props.
//
// API SUMMARY (see each factory's doc comment)
//   createShrine(q)            pray(): Promise; setUsed(b); used
//   createMineCart(q)          run(path: Tile[]): Promise; reset()      (path = tile offsets from the cart's tile)
//   createRails(tiles, q)      static rail strip (grid frame)
//   createVentMark(q)          erupt(): Promise; setActive(b)
//   createBarrel(q)            explode(onBlast?): Promise; setLit(b); reset()
//   createChandelier(q)        fall(): Promise; reset()
//   createLever(q)             pull(on): Promise; setOn(b); on
//   createPortcullis(q)        raise(): Promise; lower(): Promise; setOpen(b); open
//   createStatue(q)            slide(dx, dy): Promise (root moves one tile when done)
//   createBridge(tiles, q)     cut(): Promise; reset()                  (grid frame)
//   createBonePile(q)          reassemble(): Promise; reset()
//   createRitualCircle(q)      progress(0..1); break(): Promise; reset()
//   createEliteAura(trait, q)  parent `root` to a figure's base

import * as THREE from 'three';
import { ParticlePool, Rate, Shape, type ParticleDef } from '../fx/particles';
import { normalFromHeight, rng } from '../materials';
import type { LightAnchor, Quality } from '../types';
import { WALL_HEIGHT } from '../types';
import { createFlames, excludeFromOverride, flameFlicker, type FlameSet, type FlameSpec } from './flame';
import {
  addBone,
  addCandle,
  addSkull,
  box,
  cached,
  cachedGeo,
  chipBlock,
  cyl,
  extrude,
  flatQuad,
  glowTex,
  Kit,
  lathe,
  mat,
  mtx,
  rbox,
  rock,
  sphere,
  T,
  torus,
  tube,
  type PartDef,
} from './props';

// ================================================================ shared

export type Tile = [number, number];

export interface SetPiece {
  root: THREE.Group;
  light?: LightAnchor;
  /** Call every frame: idle motion, particles and running animations. */
  update(dt: number, time: number): void;
  dispose(): void;
}

let reduced = false;
/** Calmer set pieces: no shakes or sways, fewer particles, slower spins. */
export function setSetpiecesReducedMotion(v: boolean) {
  reduced = v;
}
export function setpiecesReducedMotion(): boolean {
  return reduced;
}

export const ease = (t: number) => t * t * (3 - 2 * t);
export const easeIn = (t: number) => t * t;
export const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** 0 → 1 between a and b. */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

interface Task {
  t: number;
  d: number;
  step: (k: number, dt: number, t: number) => boolean | void;
  done: () => void;
}

/** Time-driven animations resolved as promises (advanced by `tick`). */
export class Tasks {
  private list: Task[] = [];
  /** Runs `step(k, dt, seconds)` until k = 1 (after `d` seconds) or until step returns true. */
  play(d: number, step: (k: number, dt: number, t: number) => boolean | void): Promise<void> {
    return new Promise((done) => {
      this.list.push({ t: 0, d: Math.max(1e-3, d), step, done });
    });
  }
  get busy() {
    return this.list.length > 0;
  }
  tick(dt: number) {
    for (let i = 0; i < this.list.length;) {
      const a = this.list[i];
      a.t += dt;
      const k = Math.min(1, a.t / a.d);
      const stop = a.step(k, dt, a.t) === true;
      if (k >= 1 || stop) {
        this.list.splice(i, 1);
        a.done();
      } else i++;
    }
  }
  /** Drop every running animation (their promises resolve). */
  cancel() {
    const l = this.list;
    this.list = [];
    l.forEach((a) => a.done());
  }
}

// ---------------------------------------------------------------- own materials & textures

const OWN = new Map<string, THREE.Material>();
const OWN_TEX = new Map<string, THREE.Texture>();
const OWN_GEO = new Map<string, THREE.BufferGeometry>();

export function ownMat<M extends THREE.Material>(key: string, make: () => M): M {
  let m = OWN.get(key) as M | undefined;
  if (!m) {
    m = make();
    OWN.set(key, m);
  }
  return m;
}

/** A cached canvas texture drawn once. */
export function ownTex(key: string, size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, srgb = true, wrap = false): THREE.Texture {
  let t = OWN_TEX.get(key);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    draw(cv.getContext('2d')!, size);
    const ct = new THREE.CanvasTexture(cv);
    ct.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    ct.anisotropy = 4;
    if (wrap) ct.wrapS = ct.wrapT = THREE.RepeatWrapping;
    t = ct;
    OWN_TEX.set(key, t);
  }
  return t;
}

export function ownGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = OWN_GEO.get(key);
  if (!g) {
    g = make();
    OWN_GEO.set(key, g);
  }
  return g;
}

/** Free this module's cached materials, textures and geometries (teardown only). */
export function disposeSetpieceCaches() {
  OWN.forEach((m) => m.dispose());
  OWN.clear();
  OWN_TEX.forEach((t) => t.dispose());
  OWN_TEX.clear();
  OWN_GEO.forEach((g) => g.dispose());
  OWN_GEO.clear();
}

/** Pitted, flaking rust over dark iron. */
function rustMaterial(): THREE.MeshStandardMaterial {
  return ownMat('sp:rust', () => {
    const size = 128;
    const r = rng(7771);
    const mk = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      return [c, c.getContext('2d')!] as const;
    };
    const [col, c] = mk();
    const [hgt, h] = mk();
    c.fillStyle = '#3b3330';
    c.fillRect(0, 0, size, size);
    h.fillStyle = '#808080';
    h.fillRect(0, 0, size, size);
    for (let i = 0; i < 80; i++) {
      const x = r() * size;
      const y = r() * size;
      const rad = 4 + r() * 16;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, r() > 0.5 ? 'rgba(156,74,30,0.8)' : 'rgba(112,54,26,0.75)');
      g.addColorStop(1, 'rgba(112,54,26,0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      const hg = h.createRadialGradient(x, y, 0, x, y, rad);
      hg.addColorStop(0, 'rgba(190,190,190,0.6)');
      hg.addColorStop(1, 'rgba(128,128,128,0)');
      h.fillStyle = hg;
      h.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(120,58,24,${0.15 + r() * 0.3})`;
      c.fillRect(r() * size, r() * size, 1 + r() * 2, 8 + r() * 30);
    }
    for (let i = 0; i < 700; i++) {
      const x = r() * size;
      const y = r() * size;
      const s = 1 + r() * 2;
      c.fillStyle = `rgba(20,12,8,${r() * 0.5})`;
      c.fillRect(x, y, s, s);
      h.fillStyle = `rgba(40,40,40,${r() * 0.6})`;
      h.fillRect(x, y, s, s);
    }
    const map = new THREE.CanvasTexture(col);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    const nrm = new THREE.CanvasTexture(normalFromHeight(hgt, 2.4));
    nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping;
    OWN_TEX.set('sp:rust:map', map);
    OWN_TEX.set('sp:rust:nrm', nrm);
    return new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 0.8, metalness: 0.38 });
  });
}

/** Pale carved stone for figures: the props stone with its pitting calmed so the shapes read. */
function carvedMaterial(): THREE.MeshStandardMaterial {
  return ownMat('sp:carved', () => {
    const m = (mat('stonePale') as THREE.MeshStandardMaterial).clone();
    m.normalScale = new THREE.Vector2(0.18, 0.18);
    m.color = new THREE.Color('#d8ccb4');
    m.roughness = 0.82;
    return m;
  });
}

/** Resolves a Kit material key: this module's own keys first, then the props keys. */
export function spMat(key: string): THREE.Material {
  if (key === 'sp:rust') return rustMaterial();
  if (key === 'sp:carved') return carvedMaterial();
  return mat(key);
}

const NO_SHADOW = /^(glow|ember|emberDim|emberHot|glass|water|punch|mapSheet|coins|void|tglow)/;

/** Meshes sharing cached part geometries (like props' `instance`, with this module's materials). */
export function spInstance(parts: PartDef[], into: THREE.Object3D = new THREE.Group()): THREE.Object3D {
  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, spMat(p.mat));
    m.castShadow = p.shadow;
    m.receiveShadow = !NO_SHADOW.test(p.mat);
    m.renderOrder = p.order;
    m.matrixAutoUpdate = false;
    into.add(m);
  }
  return into;
}

/** Meshes for parts built by a one-off Kit (owned by the caller: dispose the geometries). */
function partsMeshes(parts: PartDef[], into: THREE.Object3D, owned: Array<{ dispose(): void }>) {
  spInstance(parts, into);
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
function budget(q: Quality): number {
  return (q === 'low' ? 0.45 : q === 'medium' ? 0.75 : 1) * (reduced ? 0.5 : 1);
}

/** Emit `n` (fractional, stochastic) particles. */
function count(n: number): number {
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

/** A soft ring (auras, the ritual glow). */
function ringTex(): THREE.Texture {
  return ownTex('sp:ring', 128, (c, s) => {
    const img = c.createImageData(s, s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const d = Math.hypot(x - s / 2 + 0.5, y - s / 2 + 0.5) / (s / 2);
        const ring = Math.exp(-(((d - 0.8) / 0.09) ** 2));
        const fill = Math.max(0, 1 - d) * 0.35;
        const a = Math.min(1, ring + fill * (d < 0.8 ? 1 : 0));
        const i = (y * s + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(a * 255);
      }
    }
    c.putImageData(img, 0, 0);
  });
}

/** Jagged cracks radiating from the centre (white on transparent). */
function crackTex(seed: number): THREE.Texture {
  return ownTex(`sp:crack:${seed}`, 256, (c, s) => {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const branch = (r: () => number, x: number, y: number, a: number, len: number, w: number, depth: number) => {
      let px = x;
      let py = y;
      c.beginPath();
      c.moveTo(px, py);
      const pts: Array<[number, number, number]> = [];
      for (let i = 0; i < 6; i++) {
        a += (r() - 0.5) * 0.9;
        px += Math.cos(a) * (len / 6);
        py += Math.sin(a) * (len / 6);
        c.lineTo(px, py);
        pts.push([px, py, a]);
      }
      c.lineWidth = w;
      c.stroke();
      if (depth > 0) for (const [bx, by, ba] of pts) if (r() < 0.3) branch(r, bx, by, ba + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.45, w * 0.6, depth - 1);
    };
    // the same cracks twice (same seed): a wide soft glow, then a hot thin core
    const draw = (style: string, wk: number, blur: number) => {
      const r = rng(seed);
      c.strokeStyle = style;
      c.shadowColor = style;
      c.shadowBlur = blur;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + r() * 0.6;
        branch(r, s / 2 + Math.cos(a) * 6, s / 2 + Math.sin(a) * 6, a, s * (0.26 + r() * 0.16), 4.5 * wk, 2);
      }
    };
    draw('rgba(255,255,255,0.35)', 2.2, 10);
    draw('rgba(255,255,255,1)', 0.8, 2);
    c.shadowBlur = 0;
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.14);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });
}

/** Additive vertical gradient card (light columns, wind streaks). */
function beamMaterial(color: THREE.ColorRepresentation, streaks: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color(color) }, uStreaks: { value: streaks } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uAlpha; uniform vec3 uColor; uniform float uStreaks; varying vec2 vUv;
void main(){
  float y = vUv.y;
  float s = 0.5 + 0.5 * sin(vUv.x * 6.2832 * uStreaks + sin(y * 5.0 - uTime * 2.2) * 1.8);
  float a = uAlpha * pow(1.0 - y, 1.4) * smoothstep(0.0, 0.12, y) * mix(0.35, 1.0, s);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

interface Base {
  root: THREE.Group;
  tasks: Tasks;
  owned: Array<{ dispose(): void }>;
  flames: FlameSet[];
  pools: ParticlePool[];
}

function base(name: string): Base {
  const root = new THREE.Group();
  root.name = name;
  return { root, tasks: new Tasks(), owned: [], flames: [], pools: [] };
}

function flamesOf(b: Base, specs: FlameSpec[], parent: THREE.Object3D, style: 'ember' | 'blue' | 'violet' | 'green' = 'ember'): FlameSet {
  const f = createFlames(specs, style);
  parent.add(f.object);
  b.flames.push(f);
  return f;
}

function poolOf(b: Base, cap: number, blend: 'add' | 'normal', parent: THREE.Object3D = b.root): ParticlePool {
  const p = makePool(parent, cap, blend);
  b.pools.push(p);
  return p;
}

function tickBase(b: Base, dt: number, t: number) {
  b.tasks.tick(dt);
  for (const f of b.flames) f.update(t);
  for (const p of b.pools) p.update(dt);
}

function disposeBase(b: Base) {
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

// ================================================================ 6. wayside shrine

export interface ShrineProp extends SetPiece {
  light: LightAnchor;
  /** ~2 s: candles flare, the carved mark and a pale-gold column of light rise, then the candles gutter out (used). Ignored once used. */
  pray(): Promise<void>;
  /** Used: candles out, bowl dark, mark dim (for loading a saved state). */
  setUsed(used: boolean): void;
  readonly used: boolean;
}

export function createShrine(quality: Quality = 'medium'): ShrineProp {
  const TOP = 0.66;
  const c = cached('sp:shrine', quality, (k) => {
    k.add('stoneDark', T(chipBlock(k, 0.6, 0.08, 0.6, 3, 0.02), 0, 0.04, 0));
    k.add('stoneWarm', T(chipBlock(k, 0.42, 0.5, 0.42, 7, 0.025), 0, 0.33, 0));
    k.add('stoneDark', T(chipBlock(k, 0.52, 0.08, 0.52, 11, 0.02), 0, 0.62, 0));
    // the votive bowl on a short foot
    const bowl: Array<[number, number]> = [
      [0, 0],
      [0.07, 0],
      [0.075, 0.015],
      [0.04, 0.03],
      [0.05, 0.045],
      [0.12, 0.075],
      [0.15, 0.11],
      [0.14, 0.115],
      [0.115, 0.085],
      [0, 0.075],
    ];
    k.add('bronze', lathe(bowl, k.seg(10, 16, 20)).translate(0, TOP, 0));
    // candle stubs at the corners, on wax puddles
    const specs: FlameSpec[] = [];
    const corners: Array<[number, number, number]> = [
      [-0.19, -0.18, 0.12],
      [0.19, -0.19, 0.09],
      [0.18, 0.19, 0.065],
      [-0.19, 0.18, 0.1],
    ];
    for (const [x, z, h] of corners) {
      k.add('wax', T(cyl(0.036, 0.042, 0.008, 10), x, TOP + 0.004, z, 0, 0, 0, 1, 1, 1.2));
      specs.push(addCandle(k, x, TOP, z, h, 0.021));
    }
    if (k.q !== 'low') {
      specs.push(addCandle(k, -0.1, TOP, -0.2, 0.05, 0.014));
      // offerings: a few coins and a string of beads
      const r = rng(31);
      for (let i = 0; i < 4; i++) k.add('coins', T(cyl(0.016, 0.016, 0.004, 8), 0.1 + r() * 0.08, TOP + 0.003, 0.08 + r() * 0.1, r() * 0.3, 0, r() * 0.3));
      for (let i = 0; i < 9; i++) {
        const a = -0.4 + i * 0.22;
        k.add('paint|#5a1a14|0.4', T(sphere(0.009, 6, 4), -0.17 + Math.cos(a) * 0.05, TOP + 0.008, 0.05 + Math.sin(a) * 0.07));
      }
    }
    return specs;
  });
  // the carved mark (the "waymark": a ring sun over a rising stem and two chevrons), own lit material
  const sym = cached('sp:shrine_sym', quality, (k) => {
    const z = 0.212;
    const ws = k.seg(12, 20, 28);
    k.add('glow|#ffffff|1', T(torus(0.055, 0.0075, 4, ws), 0, 0.44, z));
    k.add('glow|#ffffff|1', T(sphere(0.012, 6, 4), 0, 0.44, z, 0, 0, 0, 1, 1, 0.4));
    k.add('glow|#ffffff|1', T(box(0.014, 0.2, 0.006), 0, 0.285, z));
    for (const [y, w] of [
      [0.25, 0.07],
      [0.19, 0.095],
    ]) {
      for (const sx of [-1, 1]) k.add('glow|#ffffff|1', T(box(w, 0.012, 0.006), (sx * w) / 2.3, y - 0.012, z, 0, 0, sx * 0.55));
    }
    for (const a of [-0.55, 0, 0.55]) {
      k.add('glow|#ffffff|1', T(box(0.01, 0.04, 0.006), Math.sin(a) * 0.09, 0.44 + Math.cos(a) * 0.09, z, 0, 0, -a));
    }
  });
  const b = base('shrine');
  spInstance(c.parts, b.root);
  const symMat = new THREE.MeshStandardMaterial({ color: '#5e5040', emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 0.3, roughness: 0.7 });
  b.owned.push(symMat);
  for (const p of sym.parts) {
    const m = new THREE.Mesh(p.geo, symMat);
    m.matrixAutoUpdate = false;
    b.root.add(m);
  }
  const oilMat = new THREE.MeshStandardMaterial({ color: '#140d06', emissive: new THREE.Color('#ff7a1a'), emissiveIntensity: 0.7, roughness: 0.15 });
  b.owned.push(oilMat);
  const oil = new THREE.Mesh(
    ownGeo('sp:oil', () => new THREE.CircleGeometry(0.126, 20).rotateX(-Math.PI / 2)),
    oilMat,
  );
  oil.position.y = TOP + 0.098;
  b.root.add(oil);
  const specs = c.data;
  const flames = flamesOf(b, specs, b.root);
  const flare = flamesOf(
    b,
    specs.map((s) => ({ ...s, w: s.w * 1.4, h: s.h * 1.9 })),
    b.root,
  );
  flare.object.visible = false;
  const halos = specs.map((s) => {
    const h = glowSprite('#ffd27a', 0.3, 0);
    h.position.set(s.x, s.y + 0.05, s.z);
    b.root.add(h);
    return h;
  });
  const colMat = beamMaterial(new THREE.Color('#ffe0a0').multiplyScalar(0.8), 5);
  b.owned.push(colMat);
  const column = new THREE.Mesh(
    ownGeo('sp:shrine_col', () => new THREE.CylinderGeometry(0.2, 0.3, 1.5, 16, 1, true).translate(0, 0.75, 0)),
    colMat,
  );
  column.position.y = TOP + 0.08;
  column.renderOrder = 10;
  column.visible = false;
  excludeFromOverride(column);
  b.root.add(column);
  const add = poolOf(b, 160, 'add');
  const norm = poolOf(b, 40, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, TOP + 0.25, 0), color: 0xffb070, intensity: 1.1, flicker: 0.5 };
  let used = false;
  let boost = 0;
  const gold = new THREE.Color(0xffe2a0);
  const warm = new THREE.Color(0xffb070);
  const tmp = new THREE.Color();
  const setUsed = (u: boolean) => {
    used = u;
    flames.object.visible = !u;
    flare.object.visible = false;
    halos.forEach((h) => (h.material.opacity = 0));
    column.visible = false;
    boost = 0;
  };
  return {
    root: b.root,
    light,
    get used() {
      return used;
    },
    setUsed,
    pray() {
      if (used || b.tasks.busy) return Promise.resolve();
      let snuffed = false;
      const D = 2.2;
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        const fl = t < 0.2 ? t / 0.2 : t < 1.25 ? 1 : 1 - span(t, 1.25, 1.45);
        const col = span(t, 0.2, 0.6) * (1 - span(t, 1.4, 2.1));
        boost = Math.max(fl, col);
        flare.object.visible = !snuffed && fl > 0.3;
        flames.object.visible = !snuffed && !flare.object.visible;
        halos.forEach((h) => (h.material.opacity = fl * 0.4));
        column.visible = col > 0.01;
        colMat.uniforms.uAlpha.value = col * 0.38;
        if (t > 0.25 && t < 1.4) {
          for (let i = count(dt * 40 * budget(quality)); i > 0; i--) {
            const a = rand(0, Math.PI * 2);
            const r = rand(0.05, 0.25);
            emit(add, {
              x: Math.cos(a) * r,
              y: TOP + 0.1,
              z: Math.sin(a) * r,
              vy: rand(0.5, 1.1),
              vx: -Math.cos(a) * 0.05,
              vz: -Math.sin(a) * 0.05,
              life: rand(1, 1.6),
              size0: 0.05,
              size1: 0.02,
              r0: 2.6,
              g0: 2.1,
              b0: 1.2,
              r1: 1.2,
              g1: 0.9,
              b1: 0.5,
              fadeIn: 0.2,
              fadeOut: 0.5,
              flicker: 0.3,
            });
          }
        }
        if (!snuffed && t >= 1.35) {
          snuffed = true;
          used = true;
          flames.object.visible = flare.object.visible = false;
          for (const s of specs) for (let i = 0; i < 3; i++) fxSmoke(norm, s.x, s.y + 0.02 + i * 0.03, s.z, 0.25, 0.16, 0.35);
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      const f = flameFlicker(t, 3.3);
      tmp.copy(warm).lerp(gold, boost);
      light.color = tmp.getHex();
      light.intensity = used && boost < 0.01 ? 0 : (used ? 0 : 1.1 * f) + boost * 1.0;
      oilMat.emissiveIntensity = used ? 0.01 + boost * 0.6 : 0.16 * f + boost * 0.6;
      symMat.emissiveIntensity = (used ? 0.05 : 0.3) + boost * 1.6;
      colMat.uniforms.uTime.value = t;
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ 7. mine cart & rails

/** Rail geometry for an ordered list of adjacent tiles (grid frame), into kit `k`. */
function buildRails(k: Kit, tiles: Tile[]) {
  const n = tiles.length;
  const has = (i: number) => i >= 0 && i < n;
  const dirsAt = (i: number): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (const j of [i - 1, i + 1]) {
      if (!has(j)) continue;
      const dx = tiles[j][0] - tiles[i][0];
      const dy = tiles[j][1] - tiles[i][1];
      if (Math.abs(dx) + Math.abs(dy) === 1) out.push([dx, dy]);
    }
    return out;
  };
  // sleepers: bevelled on high only (dozens per strip)
  const sleeper = () => (k.q === 'high' ? rbox(k, 0.075, 0.026, 0.46, 0.008) : box(0.075, 0.026, 0.46));
  const r = rng(n * 31 + (tiles[0]?.[0] ?? 0) * 7);
  const straight = (ry: number) => {
    k.push(mtx(0, 0, 0, 0, ry, 0));
    for (let i = 0; i < 5; i++) {
      const x = -0.4 + i * 0.2 + (r() - 0.5) * 0.02;
      k.add('wood', T(sleeper(), x, 0.013, 0, 0, (r() - 0.5) * 0.08, 0));
      if (k.q !== 'low') for (const z of [-0.16, 0.16]) k.add('blackiron', T(box(0.05, 0.006, 0.05), x, 0.028, z));
    }
    for (const z of [-0.16, 0.16]) k.add('iron', T(box(1.0, 0.03, 0.028), 0, 0.041, z));
    k.pop();
  };
  // quarter arc joining the -X edge and the +Z edge (centre of curvature at the shared corner)
  const arc = (ry: number) => {
    k.push(mtx(0, 0, 0, 0, ry, 0));
    const cx = -0.5;
    const cz = 0.5;
    const segs = k.seg(6, 10, 14);
    for (const R of [0.34, 0.66]) {
      const sh = new THREE.Shape();
      sh.absarc(cx, cz, R + 0.014, -Math.PI / 2, 0, false);
      sh.absarc(cx, cz, R - 0.014, 0, -Math.PI / 2, true);
      sh.closePath();
      // shape (u, v, depth) → (x = u, y = -depth, z = v)
      const g = extrude(sh, 0.03, 0.004, segs, 1);
      g.rotateX(Math.PI / 2);
      g.translate(0, 0.041, 0);
      k.add('iron', g);
    }
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / 5) * (Math.PI / 2);
      const x = cx + Math.cos(a) * 0.5;
      const z = cz + Math.sin(a) * 0.5;
      k.add('wood', T(sleeper(), x, 0.013, z, 0, Math.PI / 2 - a, 0));
    }
    k.pop();
  };
  // which rotation maps the base arc's ends {(-1,0), (0,1)} onto the needed pair
  const rot = (v: [number, number], q: number): [number, number] => {
    let [x, z] = v;
    for (let i = 0; i < q; i++) [x, z] = [z, -x];
    return [Math.round(x), Math.round(z)];
  };
  tiles.forEach(([tx, ty], i) => {
    const d = dirsAt(i);
    k.push(mtx(tx, 0, ty));
    if (d.length === 2 && d[0][0] + d[1][0] === 0 && d[0][1] + d[1][1] === 0) straight(d[0][0] !== 0 ? 0 : Math.PI / 2);
    else if (d.length === 2) {
      for (let q = 0; q < 4; q++) {
        const a = rot([-1, 0], q);
        const c = rot([0, 1], q);
        const match = (p: [number, number]) => d.some((e) => e[0] === p[0] && e[1] === p[1]);
        if (match(a) && match(c)) {
          // rotating a vector (x, z) by q quarter turns as above equals rotation.y = q·90°
          arc((q * Math.PI) / 2);
          break;
        }
      }
    } else if (d.length === 1) straight(d[0][0] !== 0 ? 0 : Math.PI / 2);
    else straight(0);
    k.pop();
  });
}

export type RailsProp = SetPiece;

/** A rail strip along an ordered list of adjacent tiles (grid frame): straight runs and quarter bends. 3 draw calls. */
export function createRails(tiles: Tile[], quality: Quality = 'medium'): RailsProp {
  const b = base('rails');
  const k = new Kit(quality);
  buildRails(k, tiles);
  partsMeshes(k.build(), b.root, b.owned);
  b.root.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  return {
    root: b.root,
    update() {},
    dispose() {
      disposeBase(b);
    },
  };
}

export interface MineCartProp extends SetPiece {
  /**
   * Rushes along `path` (tile offsets from the cart's own tile: x → local +X, y → local +Z;
   * consecutive tiles adjacent, may start with [0, 0]), sparks streaming from the wheels; past
   * the last tile it runs on into the dark and is gone. Resolves when it has left (~0.25 s per tile).
   */
  run(path: Tile[]): Promise<void>;
  /** Back on its own tile, at rest. */
  reset(): void;
}

/** A rusty iron mine cart, facing +X; lay its track with `createRails` (including the cart's own tile). */
export function createMineCart(quality: Quality = 'medium'): MineCartProp {
  const L = 0.56;
  const W = 0.36;
  const H = 0.27;
  const Y0 = 0.17;
  const LEAN = 0.12;
  const body = cached('sp:cart', quality, (k) => {
    k.add('sp:rust', T(rbox(k, L - 0.03, 0.03, W - 0.03, 0.008), 0, Y0 + 0.015, 0));
    for (const s of [-1, 1]) {
      k.add('sp:rust', T(rbox(k, L + 0.02, H, 0.024, 0.008), 0, Y0 + H / 2, s * (W / 2), s * LEAN, 0, 0));
      k.add('sp:rust', T(rbox(k, 0.024, H, W + 0.02, 0.008), s * (L / 2), Y0 + H / 2, 0, 0, 0, -s * LEAN));
    }
    const out = (H / 2) * Math.sin(LEAN);
    // rolled rim, straps and rivets
    for (const s of [-1, 1]) {
      k.add('blackiron', T(rbox(k, L + 0.1, 0.034, 0.04, 0.012), 0, Y0 + H, s * (W / 2 + out * 2)));
      k.add('blackiron', T(rbox(k, 0.04, 0.034, W + 0.1, 0.012), s * (L / 2 + out * 2), Y0 + H, 0));
      for (const x of [-0.17, 0.17]) {
        k.add('blackiron', T(rbox(k, 0.045, H + 0.01, 0.012, 0.004), x, Y0 + H / 2, s * (W / 2 + out + 0.014), s * LEAN, 0, 0));
        if (k.q !== 'low') for (const y of [0.06, 0.14, 0.22]) k.add('iron', T(sphere(0.009, 6, 4), x, Y0 + y, s * (W / 2 + 0.016 + (y / H) * out * 2), 0, 0, 0, 1, 1, 0.6));
      }
      // end handles
      k.add('blackiron', T(torus(0.05, 0.008, 5, 12, Math.PI), s * (L / 2 + 0.05), Y0 + H - 0.04, 0, 0, Math.PI / 2, 0));
      // buffers
      k.add('wood', T(rbox(k, 0.045, 0.06, 0.24, 0.01), s * (L / 2 + 0.02), Y0 + 0.02, 0));
    }
    // chassis and axles
    for (const z of [-0.1, 0.1]) k.add('blackiron', T(rbox(k, L + 0.02, 0.04, 0.04, 0.008), 0, Y0 - 0.01, z));
    for (const x of [-0.17, 0.17]) k.add('iron', T(cyl(0.014, 0.014, W + 0.06, 8), x, 0.14, 0, Math.PI / 2, 0, 0));
    // the load: a heap of ore with a few bright veins
    const r = rng(12);
    const n = k.seg(7, 12, 16);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      const x = Math.cos(a) * d * 0.2;
      const z = Math.sin(a) * d * 0.12;
      const s = 0.05 + r() * 0.035;
      k.add(i % 5 === 0 ? 'stoneWarm' : 'stoneBlack', T(rock(i * 3 + 1, s, 0, 0.3), x, Y0 + H - 0.03 + (1 - d) * 0.06, z, r(), r(), r(), 1, 0.75, 1));
    }
    for (let i = 0; i < 4; i++) k.add('gold', T(new THREE.OctahedronGeometry(0.012, 0), (r() - 0.5) * 0.3, Y0 + H + 0.02 + r() * 0.02, (r() - 0.5) * 0.18, r(), r(), 0));
  });
  const wheel = cached('sp:cart_wheel', quality, (k) => {
    const s = k.seg(10, 14, 18);
    k.add('sp:rust', T(cyl(0.085, 0.085, 0.03, s), 0, 0, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(cyl(0.097, 0.097, 0.008, s), 0, 0, -0.018, Math.PI / 2, 0, 0));
    k.add('blackiron', T(cyl(0.03, 0.03, 0.044, 8), 0, 0, 0, Math.PI / 2, 0, 0));
    if (k.q !== 'low') for (let i = 0; i < 4; i++) k.add('void', T(cyl(0.014, 0.014, 0.032, 6), Math.cos(i * 1.571) * 0.055, Math.sin(i * 1.571) * 0.055, 0, Math.PI / 2, 0, 0));
  });
  const b = base('mine_cart');
  const cart = new THREE.Group();
  b.root.add(cart);
  spInstance(body.parts, cart);
  // four wheels as one instanced mesh per wheel part; spun by rewriting the instance matrices
  const wheels: Array<{ at: THREE.Vector3; ry: number; sign: number }> = [];
  for (const x of [-0.17, 0.17]) for (const z of [-0.16, 0.16]) wheels.push({ at: new THREE.Vector3(x, 0.14, z), ry: z < 0 ? Math.PI : 0, sign: z < 0 ? -1 : 1 });
  const wheelMeshes = wheel.parts.map((p) => {
    const m = new THREE.InstancedMesh(p.geo, spMat(p.mat), wheels.length);
    m.castShadow = p.shadow;
    m.receiveShadow = !NO_SHADOW.test(p.mat);
    m.renderOrder = p.order;
    cart.add(m);
    return m;
  });
  const wq = new THREE.Quaternion();
  const we = new THREE.Euler();
  const wm = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const spinWheels = (s: number) => {
    wheels.forEach((w, i) => {
      // flange on the inner side of the rail; rolling distance s → angle s / radius
      wq.setFromEuler(we.set(0, w.ry, (-w.sign * s) / 0.085, 'YXZ'));
      wm.compose(w.at, wq, one);
      wheelMeshes.forEach((m) => m.setMatrixAt(i, wm));
    });
    wheelMeshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  };
  spinWheels(0);
  wheelMeshes.forEach((m) => m.computeBoundingSphere());
  const add = poolOf(b, 400, 'add');
  const norm = poolOf(b, 80, 'normal');
  const sparks = new Rate();
  const v3 = new THREE.Vector3();
  const reset = () => {
    b.tasks.cancel();
    cart.position.set(0, 0, 0);
    cart.rotation.set(0, 0, 0);
    cart.scale.setScalar(1);
    cart.visible = true;
    spinWheels(0);
  };
  return {
    root: b.root,
    reset,
    run(path: Tile[]) {
      if (b.tasks.busy || !cart.visible) return Promise.resolve();
      const pts = path.map(([x, y]) => new THREE.Vector2(x, y));
      const start = new THREE.Vector2(cart.position.x, cart.position.z);
      if (!pts.length || pts[0].distanceTo(start) > 1e-3) pts.unshift(start);
      if (pts.length < 2) pts.push(start.clone().add(new THREE.Vector2(1, 0)));
      const last = pts[pts.length - 1];
      const dir = last
        .clone()
        .sub(pts[pts.length - 2])
        .normalize();
      const runOut = 1.3;
      pts.push(last.clone().addScaledVector(dir, runOut));
      const seg: number[] = [0];
      for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + pts[i].distanceTo(pts[i - 1]));
      const total = seg[seg.length - 1];
      const leave = total - runOut;
      let s = 0;
      let v = 0;
      let heading = Math.atan2(-(pts[1].y - pts[0].y), pts[1].x - pts[0].x);
      let after = 0;
      for (let i = 0; i < 6 * budget(quality); i++) fxDust(norm, rand(-0.3, 0.3), 0.05, rand(-0.2, 0.2), rand(-0.3, 0.3), rand(-0.3, 0.3), 0.8);
      return b.tasks.play(30, (_k, dt) => {
        if (s >= total) {
          cart.visible = false;
          after += dt;
          return after > 0.5;
        }
        v = Math.min(5.5, v + dt * 16);
        s = Math.min(total, s + v * dt);
        let i = 1;
        while (i < seg.length - 1 && seg[i] < s) i++;
        const a = pts[i - 1];
        const c2 = pts[i];
        const f = (s - seg[i - 1]) / Math.max(1e-6, seg[i] - seg[i - 1]);
        cart.position.set(a.x + (c2.x - a.x) * f, 0, a.y + (c2.y - a.y) * f);
        const want = Math.atan2(-(c2.y - a.y), c2.x - a.x);
        let dh = want - heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        heading += dh * Math.min(1, dt * 14);
        cart.rotation.y = heading;
        cart.position.y = reduced ? 0 : Math.abs(Math.sin(s * 23)) * 0.008;
        cart.rotation.x = reduced ? 0 : Math.sin(s * 17) * 0.012;
        spinWheels(s);
        const gone = clamp01((s - leave) / runOut);
        cart.scale.setScalar(1 - ease(gone) * 0.999);
        if (gone < 0.6) {
          cart.updateMatrix();
          const fx = Math.cos(heading);
          const fz = -Math.sin(heading);
          for (let n = sparks.tick(dt, 70 * budget(quality)); n > 0; n--) {
            v3.set(Math.random() < 0.5 ? -0.17 : 0.17, 0.06, Math.random() < 0.5 ? -0.16 : 0.16).applyMatrix4(cart.matrix);
            fxSpark(add, v3.x, v3.y, v3.z, -fx * rand(0.6, 2.2) + rand(-0.4, 0.4), rand(0.4, 1.6), -fz * rand(0.6, 2.2) + rand(-0.4, 0.4), 0.35);
          }
          if (Math.random() < dt * 8 * budget(quality)) fxDust(norm, cart.position.x - fx * 0.3, 0.04, cart.position.z - fz * 0.3, -fx * 0.3, -fz * 0.3, 0.7);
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

// ================================================================ 8. vent mark

export interface VentProp extends SetPiece {
  light: LightAnchor;
  /** ~2.2 s: a rumble, a column of fire and embers, smoke, then the cracks settle back to their warning pulse. */
  erupt(): Promise<void>;
  /** Inactive: the cracks go cold (a spent vent). */
  setActive(active: boolean): void;
}

export function createVentMark(quality: Quality = 'medium'): VentProp {
  const c = cached('sp:vent', quality, (k) => {
    const r = rng(77);
    const n = k.seg(5, 8, 11);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4;
      const d = 0.12 + r() * 0.22;
      k.add(i % 3 ? 'stoneBlack' : 'stoneDark', T(rock(i * 5 + 2, 0.035 + r() * 0.03, 0, 0.35), Math.cos(a) * d, 0.01, Math.sin(a) * d, r(), r(), r(), 1, 0.45, 1));
    }
    k.add('emberDim', T(rock(91, 0.05, 0, 0.3), 0, 0.0, 0, 0, 0, 0, 1, 0.3, 1));
  });
  const b = base('vent');
  const chips = new THREE.Group();
  spInstance(c.parts, chips);
  b.root.add(chips);
  const scorchMat = decalMaterial(scorchTex(), '#ffffff', false, 0.8);
  const crackMat = decalMaterial(crackTex(5), '#ff6a24', true, 1);
  b.owned.push(scorchMat, crackMat);
  b.root.add(decal(0.98, scorchMat, 0.003, 1));
  b.root.add(decal(0.9, crackMat, 0.006, 2));
  const glow = glowSprite('#ff6a24', 0.55, 0.3);
  glow.position.y = 0.06;
  b.root.add(glow);
  const flash = glowSprite('#ffa050', 1.3, 0);
  flash.position.y = 0.35;
  b.root.add(flash);
  const jets = flamesOf(
    b,
    [
      { x: 0, y: 0, z: 0, w: 0.4, h: 1.15, seed: 1.1 },
      { x: 0.14, y: 0, z: -0.08, w: 0.26, h: 0.7, seed: 2.7 },
      { x: -0.13, y: 0, z: 0.09, w: 0.26, h: 0.8, seed: 4.2 },
    ],
    b.root,
  );
  jets.object.visible = false;
  const add = poolOf(b, 500, 'add');
  const norm = poolOf(b, 120, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.25, 0), color: 0xff6a2a, intensity: 0.5, flicker: 0.3 };
  const cold = new THREE.Color('#ff4a14');
  const hot = new THREE.Color('#ffb347');
  let active = true;
  let level = 1;
  let burst = 0;
  const fire = new Rate();
  const spark = new Rate();
  const smoke = new Rate();
  return {
    root: b.root,
    light,
    setActive(v) {
      active = v;
    },
    erupt() {
      if (b.tasks.busy) return Promise.resolve();
      const D = 2.3;
      return b.tasks
        .play(D, (k, dt) => {
          const t = k * D;
          const q = budget(quality);
          const on = t >= 0.28 && t < 1.05;
          jets.object.visible = on;
          if (t < 0.28) {
            level = 1 + t * 9;
            if (!reduced) chips.position.set(rand(-1, 1) * 0.008, Math.abs(rand(-1, 1)) * 0.01, rand(-1, 1) * 0.008);
            if (Math.random() < dt * 20 * q) fxDust(norm, rand(-0.3, 0.3), 0.02, rand(-0.3, 0.3), 0, 0, 0.6);
          } else chips.position.set(0, 0, 0);
          flash.material.opacity = t >= 0.28 ? 0.6 * Math.max(0, 1 - (t - 0.28) / 0.35) : 0;
          if (on) {
            level = 3.5;
            burst = 1 - span(t, 0.8, 1.05) * 0.6;
            for (let n = fire.tick(dt, 50 * q); n > 0; n--) {
              const a = rand(0, Math.PI * 2);
              const d = Math.sqrt(Math.random()) * 0.22;
              fxFire(add, Math.cos(a) * d, 0.05, Math.sin(a) * d, rand(0.9, 1.3), rand(2.4, 3.6));
            }
            for (let n = spark.tick(dt, 70 * q); n > 0; n--) fxSpark(add, rand(-0.1, 0.1), 0.1, rand(-0.1, 0.1), rand(-1.2, 1.2), rand(2.5, 4.5), rand(-1.2, 1.2), 0.9);
          } else if (t >= 1.05) {
            burst = Math.max(0, 1 - span(t, 1.05, 1.6)) * 0.4;
            level = 0.2 + span(t, 1.3, 2.3) * 0.8;
            if (t < 1.8) for (let n = smoke.tick(dt, 26 * q); n > 0; n--) fxSmoke(norm, rand(-0.15, 0.15), 0.25, rand(-0.15, 0.15), 1, 0.07, 0.8);
            if (Math.random() < dt * 10 * q) fxEmber(add, rand(-0.2, 0.2), 0.4, rand(-0.2, 0.2), 0.3);
          }
        })
        .then(() => {
          level = 1;
          burst = 0;
        });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      const p = reduced ? 0.55 : 0.5 + 0.5 * Math.sin(t * 2.6) * (0.75 + 0.25 * Math.sin(t * 7.1));
      const a = active ? 1 : 0.06;
      crackMat.color
        .copy(cold)
        .lerp(hot, Math.min(1, p * 0.6 + (level - 1) * 0.2))
        .multiplyScalar((0.7 + 1.5 * p) * level * a);
      glow.material.opacity = (0.15 + 0.25 * p) * Math.min(level, 2) * a;
      light.intensity = (0.35 + 0.35 * p) * a * Math.min(level, 1.5) + burst * 3 * flameFlicker(t, 1.7);
      light.color = burst > 0.1 ? 0xff9a3a : 0xff6a2a;
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ 9. powder barrel

export interface BarrelProp extends SetPiece {
  light: LightAnchor;
  /**
   * ~2.8 s: the fuse burns down (0.5 s), then the blast (`onBlast` fires at that moment): flash,
   * fire ball, flying staves and hoops, smoke. Afterwards only a scorch mark remains (dispose when
   * convenient). Ignored once exploded.
   */
  explode(onBlast?: () => void): Promise<void>;
  /** A sputtering lit fuse (the "about to blow" warning). */
  setLit(lit: boolean): void;
  /** Whole again (previews). */
  reset(): void;
}

/** Barrel radius at height y (0..0.5). */
const barrelR = (y: number) => 0.168 + 0.046 * Math.sin((Math.PI * y) / 0.5);

function warningTex(): THREE.Texture {
  // an original hazard mark: a ring round a three-tongued blast, two bars beneath
  return ownTex('sp:warning', 128, (c, s) => {
    const r = rng(9);
    c.fillStyle = 'rgba(0,0,0,0)';
    c.fillRect(0, 0, s, s);
    c.strokeStyle = '#c0391b';
    c.fillStyle = '#c0391b';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(s / 2, s * 0.44, s * 0.3, 0, Math.PI * 2);
    c.stroke();
    const tongue = (x: number, h: number, lean: number) => {
      c.beginPath();
      c.moveTo(x - 9, s * 0.62);
      c.quadraticCurveTo(x - 10 + lean, s * 0.62 - h * 0.6, x + lean * 1.6, s * 0.62 - h);
      c.quadraticCurveTo(x + 9 + lean, s * 0.62 - h * 0.5, x + 9, s * 0.62);
      c.closePath();
      c.fill();
    };
    tongue(s / 2 - 16, 34, -6);
    tongue(s / 2 + 16, 34, 6);
    tongue(s / 2, 52, 0);
    c.fillRect(s * 0.26, s * 0.82, s * 0.48, 7);
    c.fillRect(s * 0.34, s * 0.91, s * 0.32, 6);
    // weathering
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`;
      const z = 1 + r() * 4;
      c.fillRect(r() * s, r() * s, z, z);
    }
    c.globalCompositeOperation = 'source-over';
  });
}

export function createBarrel(quality: Quality = 'medium'): BarrelProp {
  const HB = 0.5;
  const fusePts: Array<[number, number, number]> = [
    [0.07, HB + 0.01, 0.03],
    [0.08, HB + 0.07, 0.05],
    [0.12, HB + 0.11, 0.03],
    [0.165, HB + 0.09, -0.02],
    [0.18, HB + 0.05, -0.04],
  ];
  const c = cached('sp:barrel', quality, (k) => {
    const seg = k.seg(14, 20, 26);
    const prof: Array<[number, number]> = [[0, 0.005]];
    for (let i = 0; i <= 10; i++) {
      const y = (i / 10) * HB;
      prof.push([barrelR(y), y]);
    }
    prof.push([0.15, HB], [0.15, HB - 0.015], [0, HB - 0.015]);
    // staves: lathe UVs (u around, v up), twelve seams round, the grain stretched along the height
    const body = lathe(prof, seg);
    const uv = body.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 0.3);
    k.add('wood', body, { uv: false });
    k.add('wood', T(cyl(0.152, 0.152, 0.006, seg), 0, HB - 0.012, 0), { uv: 3 });
    for (const y of [0.04, 0.14, 0.36, 0.46]) k.add('blackiron', T(torus(barrelR(y) + 0.002, 0.009, 4, seg), 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 1.9));
    k.add('wood', T(cyl(0.025, 0.025, 0.022, 8), 0.07, HB, 0.03));
    k.add('rope', tube(fusePts, 0.0065, 12, 5));
    k.add('soot', T(sphere(0.009, 6, 4), ...fusePts[fusePts.length - 1]));
    // spilled black powder at the foot
    if (k.q !== 'low') {
      const r = rng(3);
      for (let i = 0; i < 10; i++) {
        const a = 0.3 + r() * 1.4;
        const d = 0.22 + r() * 0.12;
        k.add('coal', T(sphere(0.012 + r() * 0.01, 5, 3), Math.cos(a) * d, 0.0, Math.sin(a) * d, 0, 0, 0, 1, 0.4, 1));
      }
    }
  });
  const markGeo = ownGeo('sp:barrel_mark', () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 6; i++) {
      const y = 0.15 + (i / 6) * 0.22;
      pts.push(new THREE.Vector2(barrelR(y) + 0.0035, y));
    }
    return new THREE.LatheGeometry(pts, 10, -0.62, 1.24);
  });
  const staveGeo = ownGeo('sp:stave', () => {
    const g = new THREE.BoxGeometry(0.075, 0.46, 0.022, 1, 4, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 0.23;
      p.setZ(i, p.getZ(i) + 0.035 * (1 - y * y));
    }
    g.computeVertexNormals();
    return g;
  });
  const hoopGeo = ownGeo('sp:hoop', () => new THREE.TorusGeometry(0.2, 0.009, 4, 20).rotateX(Math.PI / 2).scale(1, 1.9, 1));
  const b = base('powder_barrel');
  const whole = new THREE.Group();
  b.root.add(whole);
  spInstance(c.parts, whole);
  const markMat = new THREE.MeshStandardMaterial({
    map: warningTex(),
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  b.owned.push(markMat);
  const mark = new THREE.Mesh(markGeo, markMat);
  whole.add(mark);
  const back = new THREE.Mesh(markGeo, markMat);
  back.rotation.y = Math.PI;
  whole.add(back);
  // debris (hidden until the blast)
  const NS = 10;
  const staves = new THREE.InstancedMesh(staveGeo, mat('wood'), NS);
  staves.castShadow = true;
  staves.visible = false;
  staves.frustumCulled = false;
  b.root.add(staves);
  b.owned.push({ dispose: () => staves.dispose() });
  const hoops = [0, 1].map(() => {
    const h = new THREE.Mesh(hoopGeo, mat('blackiron'));
    h.castShadow = true;
    h.visible = false;
    b.root.add(h);
    return h;
  });
  const scorchMat = decalMaterial(scorchTex(), '#ffffff', false, 0);
  b.owned.push(scorchMat);
  const scorch = decal(1.1, scorchMat, 0.004, 1);
  scorch.visible = false;
  b.root.add(scorch);
  const flash = glowSprite('#ffb070', 2, 0);
  flash.position.y = 0.35;
  b.root.add(flash);
  const fuseGlow = glowSprite('#ffb347', 0.16, 0);
  b.root.add(fuseGlow);
  const add = poolOf(b, 500, 'add');
  const norm = poolOf(b, 120, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.5, 0), color: 0xffa040, intensity: 0, flicker: 0.6 };
  const fuseCurve = new THREE.CatmullRomCurve3(fusePts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  let lit = false;
  let exploded = false;
  const dummy = new THREE.Object3D();
  interface Bit {
    p: THREE.Vector3;
    v: THREE.Vector3;
    r: THREE.Euler;
    w: THREE.Vector3;
    rest: boolean;
  }
  let bits: Bit[] = [];
  const sputter = new Rate();
  const fusePos = new THREE.Vector3();
  const reset = () => {
    b.tasks.cancel();
    exploded = false;
    whole.visible = true;
    staves.visible = false;
    hoops.forEach((h) => (h.visible = false));
    scorch.visible = false;
    flash.material.opacity = 0;
    light.intensity = 0;
    add.clear();
    norm.clear();
  };
  const blast = () => {
    whole.visible = false;
    scorch.visible = true;
    staves.visible = true;
    const q = budget(quality);
    for (let i = 0; i < 40 * q + 8; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.4, 3.4));
      emit(add, {
        x: v.x * 0.05,
        y: 0.3 + v.y * 0.05,
        z: v.z * 0.05,
        vx: v.x,
        vy: v.y + 0.6,
        vz: v.z,
        drag: 4,
        gravity: 1.2,
        life: rand(0.45, 0.9),
        size0: 0.3,
        size1: 0.7,
        r0: 2.6,
        g0: 1.2,
        b0: 0.3,
        r1: 0.45,
        g1: 0.05,
        b1: 0.03,
        alpha: 0.55,
        fadeIn: 0.03,
        fadeOut: 0.65,
        flicker: 0.2,
      });
    }
    for (let i = 0; i < 60 * q + 10; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(0, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(2.5, 6));
      fxSpark(add, 0, 0.3, 0, v.x, v.y, v.z, 0.8);
    }
    bits = [];
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2 + rand(-0.2, 0.2);
      const sp = rand(0.6, 1.3);
      bits.push({
        p: new THREE.Vector3(Math.sin(a) * 0.19, 0.25, Math.cos(a) * 0.19),
        v: new THREE.Vector3(Math.sin(a) * sp, rand(1.6, 2.8), Math.cos(a) * sp),
        r: new THREE.Euler(0, a, 0),
        w: new THREE.Vector3(rand(-12, 12), rand(-6, 6), rand(-12, 12)),
        rest: false,
      });
    }
    hoops.forEach((h, i) => {
      h.visible = true;
      const a = rand(0, Math.PI * 2);
      bits.push({
        p: new THREE.Vector3(0, i ? 0.4 : 0.1, 0),
        v: new THREE.Vector3(Math.cos(a) * 0.5, rand(2, 2.8), Math.sin(a) * 0.5),
        r: new THREE.Euler(0, 0, 0),
        w: new THREE.Vector3(rand(-8, 8), 0, rand(-8, 8)),
        rest: false,
      });
    });
  };
  const stepBits = (dt: number, sink: number) => {
    bits.forEach((bt, i) => {
      if (!bt.rest) {
        bt.v.y -= 9.8 * dt;
        bt.p.addScaledVector(bt.v, dt);
        bt.r.x += bt.w.x * dt;
        bt.r.y += bt.w.y * dt;
        bt.r.z += bt.w.z * dt;
        const floor = i < NS ? 0.012 : 0.01;
        if (bt.p.y < floor) {
          bt.p.y = floor;
          if (Math.abs(bt.v.y) < 1) {
            bt.rest = true;
            // settle flat on the floor
            bt.r.x = Math.PI / 2;
            bt.r.z = 0;
          } else {
            bt.v.y *= -0.3;
            bt.v.x *= 0.5;
            bt.v.z *= 0.5;
            bt.w.multiplyScalar(0.4);
          }
        }
      }
      const y = bt.p.y - sink * 0.06;
      if (i < NS) {
        dummy.position.set(bt.p.x, y, bt.p.z);
        dummy.rotation.copy(bt.r);
        dummy.scale.setScalar(sink >= 1 ? 0 : 1);
        dummy.updateMatrix();
        staves.setMatrixAt(i, dummy.matrix);
      } else {
        const h = hoops[i - NS];
        h.position.set(bt.p.x, y, bt.p.z);
        h.rotation.copy(bt.r);
        if (bt.rest) h.rotation.set(0, bt.r.y, 0);
        h.visible = sink < 1;
      }
    });
    staves.instanceMatrix.needsUpdate = true;
    if (sink >= 1) staves.visible = false;
  };
  return {
    root: b.root,
    light,
    setLit(v) {
      lit = v;
    },
    reset,
    explode(onBlast) {
      if (exploded || b.tasks.busy) return Promise.resolve();
      const D = 2.9;
      let boom = false;
      const FUSE = 0.5;
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        const q = budget(quality);
        if (t < FUSE) {
          fuseCurve.getPoint(1 - t / FUSE, fusePos);
          fuseGlow.position.copy(fusePos);
          fuseGlow.material.opacity = 0.9;
          for (let n = sputter.tick(dt, 60 * q); n > 0; n--) fxSpark(add, fusePos.x, fusePos.y, fusePos.z, rand(-0.8, 0.8), rand(0.3, 1.4), rand(-0.8, 0.8), 0.3);
          if (!reduced) whole.position.set(rand(-1, 1) * 0.004 * (t / FUSE), 0, rand(-1, 1) * 0.004 * (t / FUSE));
          light.intensity = 0.6;
          return;
        }
        if (!boom) {
          boom = true;
          exploded = true;
          lit = false;
          fuseGlow.material.opacity = 0;
          whole.position.set(0, 0, 0);
          blast();
          onBlast?.();
        }
        const tb = t - FUSE;
        flash.material.opacity = 0.75 * Math.max(0, 1 - tb / 0.25);
        flash.scale.setScalar(1.4 + tb * 3);
        light.intensity = 6 * Math.max(0, 1 - tb / 0.7) ** 2;
        scorchMat.opacity = Math.min(0.85, tb * 4);
        if (tb > 0.08 && tb < 0.7) for (let n = count(dt * 40 * q); n > 0; n--) fxSmoke(norm, rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3), 1.6, 0.06, 0.7);
        if (tb > 0.2 && tb < 1.4 && Math.random() < dt * 14 * q) fxEmber(add, rand(-0.5, 0.5), rand(0.05, 0.4), rand(-0.5, 0.5), 0.4);
        stepBits(dt, span(tb, 1.7, 2.35));
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      if (lit && !b.tasks.busy && !exploded) {
        fusePos.set(...fusePts[fusePts.length - 1]);
        fuseGlow.position.copy(fusePos);
        fuseGlow.material.opacity = 0.6 + 0.4 * Math.random();
        for (let n = sputter.tick(dt, 22 * budget(quality)); n > 0; n--) fxSpark(add, fusePos.x, fusePos.y, fusePos.z, rand(-0.6, 0.6), rand(0.3, 1.2), rand(-0.6, 0.6), 0.25);
        light.intensity = 0.4 * flameFlicker(t, 2);
        light.position.copy(fusePos);
      } else if (!b.tasks.busy) {
        fuseGlow.material.opacity = 0;
        if (!exploded) light.intensity = 0;
        light.position.set(0, 0.5, 0);
      }
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ 10. chandelier

export interface ChandelierProp extends SetPiece {
  light: LightAnchor;
  /** ~1.8 s: the chain lets go, the ring drops and crashes, candles scatter (two keep burning on the floor); the wreck stays. Ignored once fallen. */
  fall(): Promise<void>;
  /** Hanging again (previews). */
  reset(): void;
}

/**
 * An iron ring chandelier with six candles hanging over its tile. The ring hangs at 0.95
 * (just under the 1.15 walls, clear of the figures); its chain rises 1.4 above that and
 * darkens into the gloom, so from the board camera it reads as hanging from the dark.
 */
export function createChandelier(quality: Quality = 'medium'): ChandelierProp {
  const HANG = 0.95;
  const RING = 0.28;
  const N = 6;
  const ringParts = cached('sp:chandelier', quality, (k) => {
    const seg = k.seg(16, 24, 32);
    k.add('blackiron', T(torus(RING, 0.014, 5, seg), 0, 0, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(torus(0.09, 0.01, 4, seg / 2), 0, 0, 0, Math.PI / 2, 0, 0));
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      k.add('blackiron', T(box(RING - 0.09, 0.012, 0.012), Math.cos(a) * (RING + 0.09) * 0.5, 0, Math.sin(a) * (RING + 0.09) * 0.5, 0, -a, 0));
      k.add(
        'iron',
        T(
          lathe(
            [
              [0, 0],
              [0.032, 0.002],
              [0.036, 0.014],
              [0.03, 0.014],
              [0, 0.007],
            ],
            k.seg(8, 10, 12),
          ),
          Math.cos(a) * RING,
          0.008,
          Math.sin(a) * RING,
        ),
      );
      k.add('blackiron', T(cyl(0.001, 0.008, 0.05, 5), Math.cos(a) * RING, -0.03, Math.sin(a) * RING, Math.PI, 0, 0));
    }
    k.add(
      'blackiron',
      lathe(
        [
          [0, -0.13],
          [0.012, -0.1],
          [0.03, -0.04],
          [0.02, 0],
          [0, 0.01],
        ],
        k.seg(8, 10, 12),
      ),
    );
    // three suspension chains to the hub
    const hub = new THREE.Vector3(0, 0.34, 0);
    for (let j = 0; j < 3; j++) {
      const a = (j / 3) * Math.PI * 2 + Math.PI / 6;
      const from = new THREE.Vector3(Math.cos(a) * RING, 0.01, Math.sin(a) * RING);
      addChain(k, from, hub, 'blackiron');
    }
    k.add(
      'blackiron',
      T(
        lathe(
          [
            [0, -0.02],
            [0.03, -0.01],
            [0.035, 0.02],
            [0.012, 0.04],
            [0, 0.05],
          ],
          10,
        ),
        0,
        0.33,
        0,
      ),
    );
  });
  const candleParts = cached('sp:chandelier_candles', quality, (k) => {
    const specs: FlameSpec[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      specs.push(addCandle(k, Math.cos(a) * RING, 0.02, Math.sin(a) * RING, 0.07 + ((i * 37) % 5) * 0.008, 0.016));
    }
    return specs;
  });
  const chainParts = cached('sp:chandelier_chain', quality, (k) => {
    addChain(k, new THREE.Vector3(0, 0.38, 0), new THREE.Vector3(0, 1.8, 0), 'tintm', (y) => {
      const v = 0.42 * (1 - THREE.MathUtils.smoothstep(y, 0.5, 1.6)) + 0.012;
      return [v, v, v * 1.05];
    });
  });
  const looseParts = cached('sp:loose_candle', quality, (k) => {
    k.add(
      'iron',
      lathe(
        [
          [0, 0],
          [0.032, 0.002],
          [0.036, 0.014],
          [0.03, 0.014],
          [0, 0.007],
        ],
        k.seg(8, 10, 12),
      ),
    );
    return addCandle(k, 0, 0.008, 0, 0.08, 0.016);
  });
  const coilParts = cached('sp:chain_coil', quality, (k) => {
    const r = rng(5);
    const n = k.seg(10, 18, 26);
    const ws = k.seg(4, 6, 8);
    for (let i = 0; i < n; i++) {
      const a = i * 0.9;
      const d = 0.03 + i * 0.006;
      k.add('blackiron', T(torus(0.016, 0.004, 4, ws), 0.12 + Math.cos(a) * d, 0.008 + (i % 3) * 0.004, 0.1 + Math.sin(a) * d, Math.PI / 2 + (r() - 0.5) * 0.6, a, (i % 2) * 1.2), {
        uv: 6,
      });
    }
  });
  const b = base('chandelier');
  const pivot = new THREE.Group();
  pivot.position.y = HANG + 1.8;
  b.root.add(pivot);
  const hang = new THREE.Group();
  hang.position.y = -1.8;
  pivot.add(hang);
  spInstance(ringParts.parts, hang);
  const candles = new THREE.Group();
  spInstance(candleParts.parts, candles);
  hang.add(candles);
  flamesOf(b, candleParts.data, candles);
  const chain = new THREE.Group();
  spInstance(chainParts.parts, chain);
  hang.add(chain);
  const coil = new THREE.Group();
  spInstance(coilParts.parts, coil);
  coil.visible = false;
  b.root.add(coil);
  const loose = candleParts.data.map((s, i) => {
    const g = new THREE.Group();
    spInstance(looseParts.parts, g);
    g.visible = false;
    if (i % 3 === 0) {
      const sp = looseParts.data;
      flamesOf(b, [{ ...sp, seed: i * 1.3 }], g);
    }
    b.root.add(g);
    return { g, home: new THREE.Vector3(s.x, 0, s.z), v: new THREE.Vector3(), w: new THREE.Vector3(), rest: false };
  });
  const norm = poolOf(b, 100, 'normal');
  const add = poolOf(b, 200, 'add');
  const light: LightAnchor = { position: new THREE.Vector3(0, HANG + 0.12, 0), color: 0xffb060, intensity: 1.6, flicker: 0.6 };
  let fallen = false;
  let lightK = 1;
  const reset = () => {
    b.tasks.cancel();
    fallen = false;
    pivot.rotation.set(0, 0, 0);
    hang.position.set(0, -1.8, 0);
    hang.rotation.set(0, 0, 0);
    candles.visible = true;
    chain.visible = true;
    coil.visible = false;
    loose.forEach((l) => (l.g.visible = false));
    lightK = 1;
    light.position.y = HANG + 0.12;
  };
  return {
    root: b.root,
    light,
    reset,
    fall() {
      if (fallen || b.tasks.busy) return Promise.resolve();
      fallen = true;
      const REST = 0.03;
      const G = 14;
      const drop = HANG - REST;
      const tHit = Math.sqrt((2 * drop) / G);
      let hit = false;
      const D = 1.9;
      pivot.rotation.set(0, 0, 0);
      return b.tasks.play(D, (k, dt) => {
        const t = k * D;
        if (t < tHit) {
          hang.position.y = -1.8 - 0.5 * G * t * t;
          hang.rotation.z = t * 0.15;
          light.position.y = HANG + 0.12 - 0.5 * G * t * t;
          return;
        }
        if (!hit) {
          hit = true;
          candles.visible = false;
          chain.visible = false;
          coil.visible = true;
          const q = budget(quality);
          for (let i = 0; i < 22 * q + 4; i++) {
            const a = rand(0, Math.PI * 2);
            fxDust(norm, Math.cos(a) * RING, 0.03, Math.sin(a) * RING, Math.cos(a) * rand(0.6, 1.4), Math.sin(a) * rand(0.6, 1.4), 1.2);
          }
          for (let i = 0; i < 26 * q + 4; i++) {
            const a = rand(0, Math.PI * 2);
            fxSpark(add, Math.cos(a) * RING, 0.03, Math.sin(a) * RING, Math.cos(a) * rand(0.5, 2), rand(0.5, 2), Math.sin(a) * rand(0.5, 2), 0.4);
          }
          loose.forEach((l) => {
            l.g.visible = true;
            l.g.position.set(l.home.x, REST + 0.02, l.home.z);
            l.g.rotation.set(0, 0, 0);
            const out = l.home.clone().normalize();
            l.v.set(out.x * rand(0.7, 1.5), rand(1, 2.2), out.z * rand(0.7, 1.5));
            l.w.set(rand(-9, 9), rand(-4, 4), rand(-9, 9));
            l.rest = false;
          });
        }
        const tb = t - tHit;
        // the ring bounces once and settles tilted on its finial
        const bounce = Math.max(0, Math.sin(Math.min(1, tb / 0.28) * Math.PI)) * 0.05 * (reduced ? 0.4 : 1);
        hang.position.y = -1.8 - drop + bounce + 0.06 * ease(span(tb, 0, 0.2));
        hang.rotation.z = 0.15 * tHit + (0.14 - 0.15 * tHit) * ease(span(tb, 0, 0.3));
        hang.rotation.x = -0.12 * ease(span(tb, 0, 0.35));
        lightK = 1 - ease(span(tb, 0, 0.25)) * 0.65;
        light.position.y = 0.2;
        for (const l of loose) {
          if (l.rest) continue;
          l.v.y -= 9.8 * dt;
          l.g.position.addScaledVector(l.v, dt);
          l.g.rotation.x += l.w.x * dt;
          l.g.rotation.y += l.w.y * dt;
          l.g.rotation.z += l.w.z * dt;
          if (l.g.position.y < 0.016) {
            l.g.position.y = 0.016;
            if (Math.abs(l.v.y) < 0.9) {
              l.rest = true;
              l.g.rotation.set(Math.PI / 2, l.g.rotation.y, 0);
            } else {
              l.v.y *= -0.35;
              l.v.x *= 0.5;
              l.v.z *= 0.5;
            }
          }
        }
        if (k >= 1) {
          for (const l of loose) {
            l.rest = true;
            l.g.position.y = 0.016;
            l.g.rotation.set(Math.PI / 2, l.g.rotation.y, 0);
          }
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      if (!fallen && !reduced) {
        pivot.rotation.z = Math.sin(t * 0.7) * 0.012;
        pivot.rotation.x = Math.sin(t * 0.53 + 1) * 0.008;
      }
      light.intensity = 1.6 * lightK * flameFlicker(t, 5.1);
    },
    dispose() {
      disposeBase(b);
    },
  };
}

/** A chain of alternating oval links from a to b. */
function addChain(k: Kit, a: THREE.Vector3, b2: THREE.Vector3, key: string, shade?: (y: number) => [number, number, number]) {
  const dir = b2.clone().sub(a);
  const len = dir.length();
  dir.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  if (k.q === 'low') {
    const g = cyl(0.006, 0.006, len, 4);
    g.applyQuaternion(q);
    g.translate((a.x + b2.x) / 2, (a.y + b2.y) / 2, (a.z + b2.z) / 2);
    k.add(key, g, shade ? { shade: (_x, y) => shade(y) } : {});
    return;
  }
  const step = 0.026;
  const n = Math.max(1, Math.floor(len / step));
  const ws = k.seg(4, 5, 6);
  for (let i = 0; i < n; i++) {
    const g = new THREE.TorusGeometry(0.012, 0.0035, 3, ws);
    g.scale(0.75, 1.25, 1);
    if (i % 2) g.rotateY(Math.PI / 2);
    g.applyQuaternion(q);
    const p = a.clone().addScaledVector(dir, (i + 0.5) * (len / n));
    g.translate(p.x, p.y, p.z);
    k.add(key, g, shade ? { shade: (_x, y) => shade(y), uv: 6 } : { uv: 6 });
  }
}

// ================================================================ 11. lever

export interface LeverProp extends SetPiece {
  /** ~0.5 s throw with a clunk; resolves when it has locked. */
  pull(on: boolean): Promise<void>;
  /** Snap to a state without animation. */
  setOn(on: boolean): void;
  readonly on: boolean;
}

export function createLever(quality: Quality = 'medium'): LeverProp {
  const PY = 0.17;
  const baseParts = cached('sp:lever_base', quality, (k) => {
    k.add('stoneDark', T(chipBlock(k, 0.36, 0.12, 0.28, 4, 0.02), 0, 0.06, 0));
    k.add('stone', T(chipBlock(k, 0.3, 0.03, 0.22, 9, 0.01), 0, 0.135, 0));
    k.add('blackiron', T(rbox(k, 0.22, 0.012, 0.12, 0.004), 0, 0.155, 0));
    k.add('void', T(box(0.17, 0.004, 0.03), 0, 0.162, 0));
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-0.06, 0);
      sh.lineTo(0.06, 0);
      sh.lineTo(0.03, 0.06);
      sh.lineTo(-0.03, 0.06);
      sh.closePath();
      const g = extrude(sh, 0.014, 0.003, 1, 1);
      k.add('blackiron', T(g, 0, 0.15, s * 0.032));
      if (k.q !== 'low') k.add('iron', T(sphere(0.012, 8, 6), 0, PY, s * 0.042, 0, 0, 0, 1, 1, 0.6));
    }
    if (k.q !== 'low')
      for (const [x, z] of [
        [-0.12, -0.08],
        [0.12, -0.08],
        [-0.12, 0.08],
        [0.12, 0.08],
      ])
        k.add('iron', T(sphere(0.009, 6, 4), x, 0.156, z, 0, 0, 0, 1, 0.5, 1));
  });
  const armParts = cached('sp:lever_arm', quality, (k) => {
    k.add('iron', T(cyl(0.014, 0.017, 0.4, k.seg(6, 8, 10)), 0, 0.2, 0));
    k.add('leather|#3a2618', T(cyl(0.022, 0.022, 0.11, k.seg(6, 8, 10)), 0, 0.33, 0));
    if (k.q !== 'low') for (const y of [0.285, 0.375]) k.add('blackiron', T(torus(0.022, 0.004, 4, 10), 0, y, 0, Math.PI / 2, 0, 0));
    k.add('blackiron', T(sphere(0.03, k.seg(8, 10, 12), 8), 0, 0.41, 0));
    k.add('blackiron', T(cyl(0.016, 0.016, 0.08, 8), 0, 0, 0, Math.PI / 2, 0, 0));
  });
  const b = base('lever');
  // built at miniature scale, shown a size up so it reads from the board camera
  const inner = new THREE.Group();
  inner.scale.setScalar(1.45);
  b.root.add(inner);
  spInstance(baseParts.parts, inner);
  const arm = new THREE.Group();
  arm.position.y = PY;
  spInstance(armParts.parts, arm);
  inner.add(arm);
  // state runes on the front face: dim when off, ember when on
  const runeMat = new THREE.MeshStandardMaterial({ color: '#2a1a12', emissive: new THREE.Color('#ff7a2a'), emissiveIntensity: 0.05, roughness: 0.6 });
  b.owned.push(runeMat);
  const runeGeo = ownGeo('sp:lever_rune', () => {
    const k = new Kit('medium');
    k.add('tint', T(box(0.012, 0.06, 0.004), 0, 0, 0));
    k.add('tint', T(box(0.04, 0.01, 0.004), 0, 0.018, 0, 0, 0, 0.6));
    k.add('tint', T(box(0.04, 0.01, 0.004), 0, -0.012, 0, 0, 0, -0.6));
    return k.build()[0].geo;
  });
  const rune = new THREE.Mesh(runeGeo, runeMat);
  rune.position.set(0, 0.065, 0.142);
  inner.add(rune);
  const norm = poolOf(b, 30, 'normal', inner);
  const add = poolOf(b, 40, 'add', inner);
  const ANG = 0.6;
  let on = false;
  let glow = 0;
  const setOn = (v: boolean) => {
    b.tasks.cancel();
    on = v;
    arm.rotation.z = v ? -ANG : ANG;
    glow = v ? 1 : 0;
  };
  setOn(false);
  return {
    root: b.root,
    get on() {
      return on;
    },
    setOn,
    pull(v: boolean) {
      if (v === on && !b.tasks.busy) return Promise.resolve();
      b.tasks.cancel();
      const from = arm.rotation.z;
      const to = v ? -ANG : ANG;
      on = v;
      let clunk = false;
      return b.tasks.play(0.55, (k) => {
        // back-eased throw with a small overshoot, then a settle
        const s = 1.6;
        const e =
          k < 0.75
            ? (() => {
                const x = k / 0.75;
                return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
              })()
            : 1 + Math.sin((k - 0.75) * 40) * 0.03 * (1 - k) * 4 * (reduced ? 0 : 1);
        arm.rotation.z = from + (to - from) * e;
        glow = v ? ease(span(k, 0.6, 1)) : 1 - ease(span(k, 0, 0.3));
        if (!clunk && k >= 0.75) {
          clunk = true;
          for (let i = 0; i < 6; i++) fxDust(norm, rand(-0.15, 0.15), 0.12, rand(-0.12, 0.12), rand(-0.2, 0.2), rand(-0.2, 0.2), 0.45);
          for (let i = 0; i < 8; i++) fxSpark(add, 0, PY, 0, rand(-0.8, 0.8), rand(0.4, 1.2), rand(-0.8, 0.8), 0.25);
        }
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      runeMat.emissiveIntensity = 0.05 + glow * (1.6 + (reduced ? 0 : 0.3 * Math.sin(t * 3)));
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ 12. portcullis

export interface PortcullisProp extends SetPiece {
  /** ~1.3 s: the grille ratchets up into the arch. Resolves when up. */
  raise(): Promise<void>;
  /** ~0.5 s: it drops and slams, dust from the threshold. Resolves after the slam. */
  lower(): Promise<void>;
  /** Snap open/closed without animation. */
  setOpen(open: boolean): void;
  readonly open: boolean;
}

/** Same opening as createDoor (0.9 wide, arched to 0.92) with its own stone frame; place it like a door (on the edge, rotated for N/S edges). */
export function createPortcullis(quality: Quality = 'medium'): PortcullisProp {
  const D = 0.22;
  const frame = cached('sp:portcullis_frame', quality, (k) => {
    const heights = [0.27, 0.25, 0.26];
    for (const sx of [-1, 1]) {
      let y = 0;
      heights.forEach((h, i) => {
        const wide = (i + (sx > 0 ? 0 : 1)) % 2 === 0;
        const w = wide ? 0.2 : 0.16;
        k.add('stoneDark', T(chipBlock(k, w, h - 0.008, D, i * 5 + sx * 3, 0.018), sx * (0.45 + w / 2), y + h / 2, 0));
        y += h;
      });
      // the groove the grille runs in
      k.add('void', T(box(0.004, 0.8, 0.05), sx * 0.449, 0.4, 0));
    }
    const head = new THREE.Shape();
    head.moveTo(-0.62, 0.78);
    head.lineTo(-0.45, 0.78);
    archPath(head, 0.45, 0.78, 0.14, false);
    head.lineTo(0.62, 0.78);
    head.lineTo(0.62, WALL_HEIGHT);
    head.lineTo(-0.62, WALL_HEIGHT);
    head.closePath();
    k.add('stoneDark', extrude(head, D, 0.015, k.seg(8, 16, 24), k.seg(1, 2, 3)));
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      const a = Math.PI / 2 - i * 0.22;
      for (const sz of [-1, 1]) k.add('soot', T(box(0.006, 0.17, 0.004), Math.cos(a) * 0.88, 0.127 + Math.sin(a) * 0.88, sz * (D / 2 + 0.001), 0, 0, a - Math.PI / 2));
    }
    k.add('stoneWarm', T(chipBlock(k, 0.15, 0.22, D + 0.05, 98, 0.012), 0, 1.0, 0));
    k.add('stoneDark', T(rbox(k, 1.0, 0.03, D + 0.02, 0.01), 0, 0.012, 0));
    // iron keystone band and slot lip under the arch
    for (const sz of [-1, 1]) k.add('blackiron', T(rbox(k, 0.12, 0.03, 0.012, 0.004), 0, 0.95, sz * ((D + 0.05) / 2 + 0.004)));
  });
  const grille = cached('sp:portcullis_grille', quality, (k) => {
    const n = 7;
    const s = k.seg(5, 6, 8);
    for (let i = 0; i < n; i++) {
      const x = -0.39 + (i * 0.78) / (n - 1);
      k.add('blackiron', T(cyl(0.017, 0.017, 0.94, s), x, 0.07 + 0.47, 0));
      k.add('blackiron', T(cyl(0.0, 0.02, 0.075, s), x, 0.0375, 0, Math.PI, 0, 0));
    }
    for (const y of [0.24, 0.52, 0.8]) {
      for (const z of [-1, 1]) k.add('blackiron', T(rbox(k, 0.86, 0.045, 0.012, 0.004), 0, y, z * 0.021));
      if (k.q !== 'low') for (let i = 0; i < n; i++) for (const z of [-1, 1]) k.add('iron', T(sphere(0.009, 6, 4), -0.39 + (i * 0.78) / (n - 1), y, z * 0.029, 0, 0, 0, 1, 1, 0.5));
    }
  });
  const b = base('portcullis');
  spInstance(frame.parts, b.root);
  const u = { uLift: { value: 0 }, uClip: { value: WALL_HEIGHT - 0.02 } };
  const patch = <M extends THREE.Material>(m: M): M => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLift = u.uLift;
      sh.uniforms.uClip = u.uClip;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uLift;\nvarying float vClipY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += uLift;\nvClipY = transformed.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uClip;\nvarying float vClipY;')
        .replace('#include <clipping_planes_fragment>', 'if (vClipY > uClip) discard;\n#include <clipping_planes_fragment>');
    };
    m.customProgramCacheKey = () => 'sp-portcullis-clip';
    b.owned.push(m);
    return m;
  };
  const depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  const dist = patch(new THREE.MeshDistanceMaterial());
  for (const p of grille.parts) {
    const m = new THREE.Mesh(p.geo, patch(spMat(p.mat).clone()));
    m.castShadow = true;
    m.receiveShadow = true;
    m.customDepthMaterial = depth;
    m.customDistanceMaterial = dist;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    b.root.add(m);
  }
  const norm = poolOf(b, 60, 'normal');
  const UP = 0.84;
  let open = false;
  const setOpen = (v: boolean) => {
    b.tasks.cancel();
    open = v;
    u.uLift.value = v ? UP : 0;
  };
  return {
    root: b.root,
    get open() {
      return open;
    },
    setOpen,
    raise() {
      if (open && !b.tasks.busy) return Promise.resolve();
      b.tasks.cancel();
      open = true;
      const from = u.uLift.value;
      for (let i = 0; i < 5 * budget(quality); i++) fxDust(norm, rand(-0.35, 0.35), 0.85, rand(-0.08, 0.08), 0, 0, 0.5);
      return b.tasks.play(1.3 * (1 - from / UP) + 0.05, (k) => {
        // ratchet: eased rise with a tooth every few cm
        const e = ease(k);
        const tooth = reduced ? 0 : Math.max(0, Math.sin(k * 40)) * 0.008 * (1 - k);
        u.uLift.value = from + (UP - from) * e - tooth;
      });
    },
    lower() {
      if (!open && !b.tasks.busy) return Promise.resolve();
      b.tasks.cancel();
      open = false;
      const from = u.uLift.value;
      let slam = false;
      const tFall = Math.sqrt((2 * from) / 12) || 0.01;
      return b.tasks.play(tFall + 0.35, (_k, _dt, t) => {
        if (t < tFall) {
          u.uLift.value = Math.max(0, from - 6 * t * t);
          return;
        }
        if (!slam) {
          slam = true;
          const q = budget(quality);
          for (let i = 0; i < 16 * q + 3; i++) fxDust(norm, rand(-0.42, 0.42), 0.03, rand(-0.06, 0.06), rand(-0.2, 0.2), rand(-1, 1) * 0.6, 0.7);
        }
        const tb = t - tFall;
        u.uLift.value = reduced ? 0 : Math.abs(Math.sin(tb * 30)) * 0.02 * Math.max(0, 1 - tb / 0.3);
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

function archPath(sh: THREE.Path | THREE.Shape, hw: number, spring: number, rise: number, ccw: boolean) {
  const R = (hw * hw + rise * rise) / (2 * rise);
  const cy = spring + rise - R;
  const a0 = Math.atan2(spring - cy, hw);
  sh.absarc(0, cy, R, ccw ? a0 : Math.PI - a0, ccw ? Math.PI - a0 : a0, !ccw);
}

// ================================================================ 13. warden statue

export interface StatueProp extends SetPiece {
  /**
   * ~1.2 s of grinding, juddering motion one tile along (dx, dy) (local x, z; |dx| + |dy| = 1),
   * dust boiling from the base and scrape marks behind; resolves once the dust has settled
   * (~1.9 s), and at that moment `root.position` has moved by (dx, 0, dy).
   */
  slide(dx: number, dy: number): Promise<void>;
}

export function createStatue(quality: Quality = 'medium'): StatueProp {
  const c = cached('sp:statue', quality, (k) => {
    k.add('stoneDark', T(chipBlock(k, 0.82, 0.16, 0.82, 21, 0.025), 0, 0.08, 0));
    k.add('stone', T(chipBlock(k, 0.66, 0.06, 0.66, 22, 0.015), 0, 0.19, 0));
    k.add('paint|#3d4a2a|0.95', T(chipBlock(k, 0.6, 0.012, 0.05, 23, 0.01), 0.02, 0.163, 0.38));
    const Y = 0.22;
    const seg = k.seg(10, 14, 18);
    // robe: a lathe with deep folds that fade towards the shoulders
    const prof: Array<[number, number]> = [
      [0, 0],
      [0.25, 0],
      [0.245, 0.03],
      [0.21, 0.2],
      [0.18, 0.38],
      [0.17, 0.5],
      [0.14, 0.56],
      [0.07, 0.6],
      [0, 0.61],
    ];
    const robe = lathe(prof, seg * 2).toNonIndexed();
    const p = robe.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const fold = 1 + 0.07 * Math.sin(a * 7) * Math.max(0, 1 - y / 0.5);
      p.setXYZ(i, x * fold, y, z * fold * 0.85);
    }
    robe.computeVertexNormals();
    k.add('sp:carved', T(robe, 0, Y, 0));
    // mantle over the shoulders
    k.add('sp:carved', T(sphere(0.2, seg, 8), 0, Y + 0.52, -0.005, 0, 0, 0, 1.05, 0.42, 0.8));
    // hood with a dark, empty face
    k.add('sp:carved', T(sphere(0.12, seg, 10), 0, Y + 0.66, -0.01, -0.15, 0, 0, 1, 1.12, 1.08));
    k.add('sp:carved', T(cyl(0.0, 0.06, 0.12, 8), 0, Y + 0.78, -0.06, -0.7, 0, 0));
    k.add('stoneBlack', T(sphere(0.08, 10, 8), 0, Y + 0.64, 0.095, -0.15, 0, 0, 0.8, 0.95, 0.5));
    // arms to the hands resting on the sword's pommel
    for (const s of [-1, 1]) {
      k.between('sp:carved', { x: s * 0.16, y: Y + 0.5, z: 0.02 }, { x: s * 0.06, y: Y + 0.36, z: 0.17 }, (len) => cyl(0.045, 0.06, len, 8));
      k.add('sp:carved', T(sphere(0.042, 8, 6), s * 0.035, Y + 0.36, 0.19));
    }
    // greatsword planted point-down in front
    k.add('stoneDark', T(box(0.05, 0.36, 0.014), 0, Y + 0.12, 0.215));
    k.add('stoneDark', T(box(0.18, 0.024, 0.032), 0, Y + 0.31, 0.205));
    k.add('stone', T(cyl(0.013, 0.013, 0.07, 6), 0, Y + 0.35, 0.2));
    k.add('stone', T(sphere(0.022, 8, 6), 0, Y + 0.395, 0.2));
    // a carved band of marks on the plinth front
    for (let i = 0; i < 5; i++) k.add('soot', T(box(0.012, 0.06, 0.004), -0.16 + i * 0.08, 0.08, 0.412, 0, 0, (i % 2 ? 1 : -1) * 0.3));
  });
  const b = base('statue');
  const body = new THREE.Group();
  spInstance(c.parts, body);
  b.root.add(body);
  const scrapeMat = decalMaterial(
    ownTex('sp:scrape', 64, (cx, s) => {
      const r = rng(8);
      for (let i = 0; i < 9; i++) {
        const x = 4 + r() * (s - 8);
        cx.fillStyle = `rgba(200,190,170,${0.25 + r() * 0.35})`;
        cx.fillRect(x, 0, 1 + r() * 2, s);
      }
    }),
    '#ffffff',
    false,
    0,
  );
  b.owned.push(scrapeMat);
  const scrape = new THREE.Mesh(
    ownGeo('sp:scrape_geo', () => new THREE.PlaneGeometry(0.76, 1).rotateX(-Math.PI / 2)),
    scrapeMat,
  );
  scrape.position.y = 0.005;
  scrape.visible = false;
  scrape.renderOrder = 1;
  b.root.add(scrape);
  const norm = poolOf(b, 160, 'normal');
  const dust = new Rate();
  return {
    root: b.root,
    slide(dx: number, dy: number) {
      if (b.tasks.busy) return Promise.resolve();
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uz = dy / len;
      const MOVE = 1.2;
      scrape.visible = true;
      scrape.rotation.y = Math.atan2(ux, uz);
      return b.tasks
        .play(1.9, (k, dt) => {
          const t = k * 1.9;
          const m = span(t, 0, MOVE);
          // grinding: progress in uneven shoves
          const jerk = reduced ? ease(m) : ease(m) * 0.85 + 0.15 * (m - Math.sin(m * Math.PI * 6) / (Math.PI * 6));
          body.position.set(dx * jerk, 0, dy * jerk);
          const shake = reduced || m >= 1 ? 0 : 0.012 * Math.sin(t * 47);
          body.rotation.set(uz * shake, 0, -ux * shake);
          scrape.position.set((dx * jerk) / 2, 0.005, (dy * jerk) / 2);
          scrape.scale.set(1, 1, Math.max(0.001, jerk * len));
          scrapeMat.opacity = 0.5 * Math.min(1, m * 3) * (1 - span(t, 1.5, 1.9));
          if (m > 0 && m < 1) {
            for (let n = dust.tick(dt, 45 * budget(quality)); n > 0; n--) {
              const side = rand(-0.4, 0.4);
              const front = Math.random() < 0.65 ? 0.42 : -0.42;
              fxDust(
                norm,
                body.position.x + ux * front + uz * side,
                0.03,
                body.position.z + uz * front + ux * side,
                ux * rand(0.1, 0.5) + uz * rand(-0.3, 0.3),
                uz * rand(0.1, 0.5) + ux * rand(-0.3, 0.3),
                1,
              );
            }
          }
        })
        .then(() => {
          // re-root: the statue now stands on its new tile
          const off = new THREE.Vector3(dx, 0, dy).multiply(b.root.scale).applyQuaternion(b.root.quaternion);
          b.root.position.add(off);
          body.position.set(0, 0, 0);
          body.rotation.set(0, 0, 0);
          scrape.visible = false;
          norm.clear();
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

// ================================================================ 14. rope bridge

export interface BridgeProp extends SetPiece {
  /** ~1.6 s: the ropes snap at the posts, the planks fall away into the pit (middle first); the posts and rope ends remain. */
  cut(): Promise<void>;
  reset(): void;
  readonly intact: boolean;
}

/**
 * A rope-and-plank bridge over a straight line of chasm tiles (grid frame), anchored to two
 * posts on the rim beyond each end. The deck sags slightly below the floor at mid-span.
 */
export function createBridge(tiles: Tile[], quality: Quality = 'medium'): BridgeProp {
  const sorted = [...tiles].sort((a, c) => a[0] - c[0] || a[1] - c[1]);
  const first = sorted[0] ?? [0, 0];
  const last = sorted[sorted.length - 1] ?? first;
  const alongX = sorted.length < 2 || first[1] === last[1];
  const n = Math.max(1, sorted.length);
  const L = n + 0.3; // between the posts
  const HW = 0.28;
  const dip = Math.min(0.13, 0.04 * n);
  const sag = (s: number) => 0.02 - dip * (1 - (2 * s - 1) ** 2);
  const handY = (s: number) => 0.36 - 0.1 * (1 - (2 * s - 1) ** 2) * Math.min(1, n * 0.4);
  const ropes = cached(`sp:bridge_ropes:${n}`, quality, (k) => {
    const N = k.seg(8, 14, 20) + n * 4;
    for (const z of [-HW, HW]) {
      const foot: Array<[number, number, number]> = [];
      const hand: Array<[number, number, number]> = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        foot.push([s * L, sag(s) - 0.012, z]);
        hand.push([s * L, handY(s), z * 1.05]);
      }
      // end runs up to the post heads
      k.add('rope', tube(foot, 0.012, N, 5));
      k.add('rope', tube(hand, 0.012, N, 5));
      const ties = Math.round(L / 0.3);
      for (let i = 1; i < ties; i++) {
        const s = i / ties;
        k.between('rope', { x: s * L, y: sag(s), z }, { x: s * L, y: handY(s), z: z * 1.05 }, (len) => cyl(0.005, 0.005, len, 4));
      }
    }
  });
  // one end's pair of posts at x = 0 (the stakes on the outer side, -X)
  const posts = cached('sp:bridge_posts', quality, (k) => {
    for (const z of [-HW, HW]) {
      const zz = z * 1.05;
      k.add('wood', T(cyl(0.034, 0.04, 0.46, k.seg(6, 8, 10)), 0, 0.23, zz), { swap: true });
      k.add('wood', T(cyl(0.0, 0.036, 0.05, k.seg(6, 8, 10)), 0, 0.485, zz));
      for (const y of [0.04, 0.36]) k.add('rope', T(torus(0.042, 0.01, 4, 10), 0, y, zz, Math.PI / 2, 0, 0));
      k.add('stoneDark', T(rock(z > 0 ? 3 : 1, 0.06, 0, 0.3), -0.08, 0.02, zz + 0.04, 0, 0, 0, 1, 0.5, 1));
    }
  });
  const plankGeo = ownGeo('sp:plank', () => {
    const k = new Kit('medium');
    k.add('wood', rbox(k, 0.11, 0.024, 0.6, 0.006), { uv: 1.4, swap: true });
    return k.build()[0].geo;
  });
  const b = base('rope_bridge');
  // local frame: span along +X from the start post (x = 0) to the end post (x = L)
  const frame = new THREE.Group();
  const startPos = alongX ? new THREE.Vector3(first[0] - 0.65, 0, first[1]) : new THREE.Vector3(first[0], 0, first[1] - 0.65);
  frame.position.copy(startPos);
  frame.rotation.y = alongX ? 0 : -Math.PI / 2;
  b.root.add(frame);
  const ropeMesh = new THREE.Group();
  spInstance(ropes.parts, ropeMesh);
  frame.add(ropeMesh);
  for (const end of [0, 1]) {
    const g = new THREE.Group();
    g.position.x = end ? L : 0;
    g.rotation.y = end ? Math.PI : 0;
    spInstance(posts.parts, g);
    frame.add(g);
  }
  const NP = Math.round((L - 0.12) / 0.15);
  const planks = new THREE.InstancedMesh(plankGeo, mat('wood'), NP);
  planks.castShadow = true;
  planks.receiveShadow = true;
  planks.frustumCulled = false;
  frame.add(planks);
  b.owned.push({ dispose: () => planks.dispose() });
  const r = rng(n * 13 + first[0] * 3 + first[1]);
  interface Pl {
    p: THREE.Vector3;
    r: THREE.Euler;
    v: THREE.Vector3;
    w: THREE.Vector3;
    delay: number;
    show: boolean;
  }
  const pl: Pl[] = [];
  for (let i = 0; i < NP; i++) {
    const s = (i + 0.5) / NP;
    const x = 0.06 + s * (L - 0.12);
    const missing = n > 1 && r() < 0.06;
    pl.push({
      p: new THREE.Vector3(x, sag(x / L) + 0.012, (r() - 0.5) * 0.04),
      r: new THREE.Euler((r() - 0.5) * 0.05, (r() - 0.5) * 0.12, (r() - 0.5) * 0.06),
      v: new THREE.Vector3(),
      w: new THREE.Vector3(),
      delay: Math.abs(s - 0.5) * 0.5 + r() * 0.1,
      show: !missing,
    });
  }
  const home = pl.map((q) => ({ p: q.p.clone(), r: q.r.clone() }));
  const dummy = new THREE.Object3D();
  const writePlanks = () => {
    pl.forEach((q, i) => {
      dummy.position.copy(q.p);
      dummy.rotation.copy(q.r);
      dummy.scale.setScalar(q.show && q.p.y > -1.6 ? 1 : 0);
      dummy.updateMatrix();
      planks.setMatrixAt(i, dummy.matrix);
    });
    planks.instanceMatrix.needsUpdate = true;
  };
  writePlanks();
  // dangling rope ends (after the cut): pivots at the post heads/feet, hanging into the pit
  // from the post to the rim edge, then down the pit wall
  const tailGeo = (hand: boolean) =>
    ownGeo(`sp:rope_tail:${hand}`, () =>
      tube(
        hand
          ? [
              [0, 0, 0],
              [0.08, -0.12, 0],
              [0.17, -0.34, 0.01],
              [0.2, -0.6, 0],
              [0.19, -0.95, 0.01],
            ]
          : [
              [0, 0, 0],
              [0.1, 0.0, 0],
              [0.17, -0.05, 0.01],
              [0.2, -0.3, 0],
              [0.19, -0.6, 0.01],
            ],
        0.011,
        12,
        5,
      ),
    );
  const tails: Array<{ g: THREE.Mesh }> = [];
  for (const end of [0, 1]) {
    for (const z of [-HW, HW]) {
      for (const hand of [false, true]) {
        const m = new THREE.Mesh(tailGeo(hand), mat('rope'));
        m.castShadow = true;
        m.position.set(end ? L : 0, hand ? handY(0) : 0.02, hand ? z * 1.05 : z);
        m.rotation.y = end ? Math.PI : 0;
        m.visible = false;
        frame.add(m);
        tails.push({ g: m });
      }
    }
  }
  const norm = poolOf(b, 80, 'normal', frame);
  let intact = true;
  const reset = () => {
    b.tasks.cancel();
    intact = true;
    ropeMesh.visible = true;
    tails.forEach((t) => (t.g.visible = false));
    pl.forEach((q, i) => {
      q.p.copy(home[i].p);
      q.r.copy(home[i].r);
    });
    writePlanks();
  };
  return {
    root: b.root,
    get intact() {
      return intact;
    },
    reset,
    cut() {
      if (!intact || b.tasks.busy) return Promise.resolve();
      intact = false;
      ropeMesh.visible = false;
      tails.forEach((t) => {
        t.g.visible = true;
        t.g.rotation.z = 1.35;
      });
      for (const x of [0.1, L - 0.1]) for (let i = 0; i < 6 * budget(quality); i++) fxDust(norm, x, 0.1, rand(-0.3, 0.3), 0, 0, 0.5);
      pl.forEach((q) => {
        q.v.set(rand(-0.2, 0.2), rand(0, 0.4), rand(-0.3, 0.3));
        q.w.set(rand(-4, 4), rand(-2, 2), rand(-5, 5));
      });
      return b.tasks.play(1.7, (k, dt) => {
        const t = k * 1.7;
        // rope ends whip down and swing against the rim
        tails.forEach((tl, i) => {
          const a = ease(span(t, 0, 0.45));
          const swing = reduced ? 0 : Math.sin(t * 9 + i) * 0.15 * (1 - span(t, 0.4, 1.6));
          // starts stretched along the span, falls back against the rim
          tl.g.rotation.z = (1 - a) * 1.35 + swing * a;
        });
        pl.forEach((q) => {
          if (t < q.delay) {
            q.p.y = q.p.y + (reduced ? 0 : Math.sin(t * 50) * 0.0008);
            return;
          }
          q.v.y -= 9.8 * dt;
          q.p.addScaledVector(q.v, dt);
          q.r.x += q.w.x * dt;
          q.r.y += q.w.y * dt;
          q.r.z += q.w.z * dt;
        });
        writePlanks();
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

// ================================================================ 15. bone pile

export interface BonePileProp extends SetPiece {
  /** ~1.1 s: the bones lift, swirl and gather upward into a standing frame, then vanish in a pale flash (show the skeleton figure when it resolves). */
  reassemble(): Promise<void>;
  /** Scattered again (previews). */
  reset(): void;
}

export function createBonePile(quality: Quality = 'medium'): BonePileProp {
  const boneGeo = cached('sp:bone_unit', quality, (k) => addBone(k, [0, -0.5, 0], [0, 0.5, 0], 0.16)).parts[0].geo;
  const ribGeo = ownGeo('sp:rib', () => new THREE.TorusGeometry(0.07, 0.008, 4, 10, Math.PI * 0.9));
  const skull = cached('sp:skull', quality, (k) => addSkull(k, mtx(0, 0, 0, 0, 0, 0, 1.15)));
  const pelvis = cached('sp:pelvis', quality, (k) => {
    k.add('bone', T(sphere(0.05, 10, 6), 0, 0, 0, 0, 0, 0, 1.4, 0.6, 0.8));
    for (const s of [-1, 1]) k.add('bone', T(sphere(0.035, 8, 6), s * 0.05, 0.01, -0.01, 0, 0, s * 0.4, 1.2, 0.5, 0.9));
  });
  const b = base('bone_pile');
  // long bones: length via scale y (unit geometry spans y -0.5..0.5, thickness 0.16·s)
  const longs: Array<{ len: number; th: number; to: THREE.Vector3; toR: THREE.Euler }> = [
    { len: 0.2, th: 0.11, to: new THREE.Vector3(-0.05, 0.3, 0), toR: new THREE.Euler(0, 0, 0.05) }, // femurs
    { len: 0.2, th: 0.11, to: new THREE.Vector3(0.05, 0.3, 0), toR: new THREE.Euler(0, 0, -0.05) },
    { len: 0.18, th: 0.09, to: new THREE.Vector3(-0.055, 0.1, 0), toR: new THREE.Euler(0, 0, 0) }, // shins
    { len: 0.18, th: 0.09, to: new THREE.Vector3(0.055, 0.1, 0), toR: new THREE.Euler(0, 0, 0) },
    { len: 0.15, th: 0.08, to: new THREE.Vector3(-0.12, 0.5, 0), toR: new THREE.Euler(0, 0, 0.2) }, // arms
    { len: 0.15, th: 0.08, to: new THREE.Vector3(0.12, 0.5, 0), toR: new THREE.Euler(0, 0, -0.2) },
    { len: 0.2, th: 0.09, to: new THREE.Vector3(0, 0.52, -0.02), toR: new THREE.Euler(0, 0, 0) }, // spine
  ];
  if (quality !== 'low') {
    longs.push({ len: 0.13, th: 0.07, to: new THREE.Vector3(-0.15, 0.36, 0.02), toR: new THREE.Euler(0.2, 0, 0.1) });
    longs.push({ len: 0.13, th: 0.07, to: new THREE.Vector3(0.15, 0.36, 0.02), toR: new THREE.Euler(0.2, 0, -0.1) });
  }
  const bones = new THREE.InstancedMesh(boneGeo, mat('bone'), longs.length);
  const ribs = new THREE.InstancedMesh(ribGeo, mat('bone'), 4);
  for (const m of [bones, ribs]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    b.root.add(m);
    b.owned.push({ dispose: () => m.dispose() });
  }
  const skullG = new THREE.Group();
  spInstance(skull.parts, skullG);
  b.root.add(skullG);
  const pelvisG = new THREE.Group();
  spInstance(pelvis.parts, pelvisG);
  b.root.add(pelvisG);
  interface Piece {
    from: THREE.Vector3;
    fromQ: THREE.Quaternion;
    to: THREE.Vector3;
    toQ: THREE.Quaternion;
    scale: THREE.Vector3;
    delay: number;
    spin: number;
  }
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
  for (let i = 0; i < 4; i++) {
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
  const NL = longs.length;
  const dummy = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const place = (k: number, t: number) => {
    pieces.forEach((pc, i) => {
      const e = ease(span(k, pc.delay / 1.0, Math.min(1, pc.delay + 0.65)));
      dummy.position.lerpVectors(pc.from, pc.to, e);
      // rise in an arc and swirl about the centre
      const lift = Math.sin(e * Math.PI) * 0.12;
      dummy.position.y += lift;
      if (!reduced && e > 0 && e < 1) {
        const ang = (1 - e) * pc.spin * 1.4;
        const x = dummy.position.x;
        const z = dummy.position.z;
        dummy.position.x = x * Math.cos(ang) - z * Math.sin(ang);
        dummy.position.z = x * Math.sin(ang) + z * Math.cos(ang);
      }
      q.slerpQuaternions(pc.fromQ, pc.toQ, e);
      dummy.quaternion.copy(q);
      const jitter = e > 0 && e < 1 && !reduced ? 1 + 0.03 * Math.sin(t * 30 + i) : 1;
      dummy.scale.copy(pc.scale).multiplyScalar(jitter);
      dummy.updateMatrix();
      if (i < NL) bones.setMatrixAt(i, dummy.matrix);
      else if (i < NL + 4) ribs.setMatrixAt(i - NL, dummy.matrix);
      else {
        const g = i === NL + 4 ? skullG : pelvisG;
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
    bones.visible = ribs.visible = skullG.visible = pelvisG.visible = v;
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
        const kk = Math.min(1, k / 0.92);
        place(kk, time);
        for (let n = swirl.tick(dt, 50 * budget(quality)); n > 0; n--) {
          const a = rand(0, Math.PI * 2);
          const rr = rand(0.15, 0.35);
          emit(add, {
            x: Math.cos(a) * rr,
            y: rand(0.02, 0.5),
            z: Math.sin(a) * rr,
            vy: rand(0.2, 0.6),
            ox: 0,
            oz: 0,
            spin: reduced ? 0.5 : 3,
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

// ================================================================ 16. ritual circle

export interface RitualCircleProp extends SetPiece {
  light: LightAnchor;
  /** 0 (faint, dormant) … 1 (blazing, about to complete): brightness, cinder rate and light ease towards it. */
  progress(p: number): void;
  /** ~1.2 s: the circle cracks, flares, sputters and fades to a scorched ring. */
  break(): Promise<void>;
  /** Whole again at progress 0 (previews). */
  reset(): void;
}

function runeCircleTex(): THREE.Texture {
  // an original rune circle: double ring, seven angular marks, a seven-point star {7/3}, a core ring
  return ownTex('sp:runes', 512, (c, s) => {
    const r = rng(1337);
    const C = s / 2;
    c.translate(C, C);
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.shadowColor = '#fff';
    c.shadowBlur = 8;
    const ring = (rad: number, w: number) => {
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, rad, 0, Math.PI * 2);
      c.stroke();
    };
    ring(C * 0.95, 6);
    ring(C * 0.78, 4);
    ring(C * 0.3, 4);
    // seven-point star polygon
    c.lineWidth = 4;
    c.beginPath();
    for (let i = 0; i <= 7; i++) {
      const a = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * C * 0.76;
      const y = Math.sin(a) * C * 0.76;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    // angular glyphs in the band between the rings
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2 + Math.PI / 7;
      c.save();
      c.rotate(a + Math.PI / 2);
      c.translate(0, -C * 0.865);
      c.lineWidth = 3.5;
      c.beginPath();
      const strokes = 3 + Math.floor(r() * 3);
      c.moveTo(-10, 12);
      for (let k = 0; k < strokes; k++) c.lineTo((r() - 0.5) * 22, (r() - 0.5) * 22);
      c.stroke();
      c.beginPath();
      c.arc((r() - 0.5) * 10, (r() - 0.5) * 10, 3, 0, Math.PI * 2);
      c.fill();
      c.restore();
      // tick marks on the outer ring
      for (let j = 0; j < 4; j++) {
        const b = a + (j - 1.5) * 0.09;
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(Math.cos(b) * C * 0.95, Math.sin(b) * C * 0.95);
        c.lineTo(Math.cos(b) * C * 0.99, Math.sin(b) * C * 0.99);
        c.stroke();
      }
    }
    // dots at the star's points and a core mark
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
      c.beginPath();
      c.arc(Math.cos(a) * C * 0.76, Math.sin(a) * C * 0.76, 7, 0, Math.PI * 2);
      c.fill();
    }
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, -C * 0.18);
    c.lineTo(C * 0.12, C * 0.1);
    c.lineTo(-C * 0.12, C * 0.1);
    c.closePath();
    c.stroke();
  });
}

export function createRitualCircle(quality: Quality = 'medium'): RitualCircleProp {
  const b = base('ritual_circle');
  const ashMat = decalMaterial(scorchTex(), '#ffffff', false, 0.55);
  const runeMat = decalMaterial(runeCircleTex(), '#c8361e', true, 1);
  const crackMat = decalMaterial(crackTex(23), '#ffb347', true, 0);
  const glowMat = decalMaterial(ringTex(), '#ff4a1a', true, 0.3);
  b.owned.push(ashMat, runeMat, crackMat, glowMat);
  b.root.add(decal(1.0, ashMat, 0.003, 1));
  const glow = decal(1.05, glowMat, 0.005, 2);
  b.root.add(glow);
  const runes = decal(0.9, runeMat, 0.007, 3);
  b.root.add(runes);
  const cracks = decal(0.95, crackMat, 0.009, 4);
  b.root.add(cracks);
  const add = poolOf(b, 220, 'add');
  const norm = poolOf(b, 60, 'normal');
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.25, 0), color: 0xff4a2a, intensity: 0.2, flicker: 0.3 };
  const base0 = new THREE.Color('#c8361e');
  const hot = new THREE.Color('#ff8a3a');
  let target = 0;
  let p = 0;
  let fade = 1;
  let broken = false;
  let flick = 0;
  const cinders = new Rate();
  return {
    root: b.root,
    light,
    progress(v) {
      target = clamp01(v);
    },
    reset() {
      b.tasks.cancel();
      broken = false;
      fade = 1;
      target = p = 0;
      flick = 0;
      crackMat.opacity = 0;
      ashMat.opacity = 0.55;
    },
    break() {
      if (broken || b.tasks.busy) return Promise.resolve();
      broken = true;
      const q = budget(quality);
      for (let i = 0; i < 30 * q + 5; i++) {
        const a = rand(0, Math.PI * 2);
        fxSpark(add, Math.cos(a) * 0.4, 0.02, Math.sin(a) * 0.4, Math.cos(a) * rand(0.5, 2), rand(0.4, 1.6), Math.sin(a) * rand(0.5, 2), 0.5);
      }
      for (let i = 0; i < 14 * q + 3; i++) fxSmoke(norm, rand(-0.35, 0.35), 0.05, rand(-0.35, 0.35), 0.8, 0.06, 0.6);
      return b.tasks.play(1.25, (k) => {
        crackMat.opacity = k < 0.15 ? k / 0.15 : 1 - span(k, 0.4, 1);
        flick = reduced ? 0 : (1 - k) * (Math.random() < 0.5 ? 1 : 0);
        fade = 1 - ease(span(k, 0.15, 0.9));
        ashMat.opacity = 0.55 + 0.25 * span(k, 0, 0.3);
      });
    },
    update(dt, t) {
      tickBase(b, dt, t);
      p += (target - p) * Math.min(1, dt * 3);
      const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(t * (2 + p * 4));
      const f = fade * (1 - flick * 0.7);
      runeMat.color
        .copy(base0)
        .lerp(hot, p * 0.6)
        .multiplyScalar((0.45 + 2.4 * p) * pulse * f);
      glowMat.opacity = (0.15 + 0.5 * p) * pulse * f;
      if (!reduced) runes.rotation.y = t * 0.05 * (0.3 + p);
      glow.scale.setScalar(1 + p * 0.1);
      light.intensity = (0.2 + 1.6 * p) * pulse * f;
      if (fade > 0.05) {
        for (let n = cinders.tick(dt, (2 + p * 16) * budget(quality) * fade); n > 0; n--) {
          const a = rand(0, Math.PI * 2);
          const rr = rand(0.25, 0.44);
          fxEmber(add, Math.cos(a) * rr, 0.02, Math.sin(a) * rr, 0.35 + p * 0.5, 0.6 + p * 0.6);
        }
      }
    },
    dispose() {
      disposeBase(b);
    },
  };
}

// ================================================================ 17. elite auras

export type EliteTrait = 'burning' | 'armoured' | 'swift' | 'vampiric';

export interface AuraProp extends SetPiece {
  readonly trait: EliteTrait;
  /** 0..1 overall strength (fade in/out, hide on death). */
  setStrength(k: number): void;
}

/**
 * A subtle aura to parent to a figure's base (origin at the base centre, `radius` ≈ the
 * base's radius). burning: flame licks round the base; armoured: a slow steel-blue
 * shimmer band; swift: wind streaks circling; vampiric: dark red mist with drifting drops.
 */
export function createEliteAura(trait: EliteTrait, quality: Quality = 'medium', radius = 0.34): AuraProp {
  const b = base(`aura:${trait}`);
  const R = radius;
  const colors: Record<EliteTrait, string> = { burning: '#ff6a24', armoured: '#8fb6ff', swift: '#c8fff0', vampiric: '#c4142a' };
  const ringMat = decalMaterial(ringTex(), colors[trait], true, 0.5);
  b.owned.push(ringMat);
  const ring = decal(R * 2.6, ringMat, 0.008, 2);
  b.root.add(ring);
  let strength = 1;
  let tick: (dt: number, t: number) => void = () => {};
  let light: LightAnchor | undefined;
  const q = budget(quality);
  if (trait === 'burning') {
    const n = quality === 'low' ? 5 : 8;
    const specs: FlameSpec[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      specs.push({ x: Math.cos(a) * R, y: 0.0, z: Math.sin(a) * R, w: 0.09, h: 0.15 + (i % 3) * 0.035, seed: i * 1.7 });
    }
    const f = flamesOf(b, specs, b.root);
    const add = poolOf(b, 80, 'add');
    const rate = new Rate();
    light = { position: new THREE.Vector3(0, 0.2, 0), color: 0xff7a2a, intensity: 0.5, flicker: 0.6 };
    const L = light;
    tick = (dt, t) => {
      f.object.visible = strength > 0.05;
      f.object.scale.setScalar(Math.max(0.001, strength));
      ringMat.opacity = 0.45 * strength * (reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 9));
      L.intensity = 0.5 * strength * flameFlicker(t, 0.7);
      for (let k = rate.tick(dt, 7 * q * strength); k > 0; k--) {
        const a = rand(0, Math.PI * 2);
        fxEmber(add, Math.cos(a) * R, 0.1, Math.sin(a) * R, 0.6, 0.9);
      }
    };
  } else if (trait === 'armoured') {
    const mat2 = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uColor: { value: new THREE.Color(colors.armoured).multiplyScalar(1.2) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uAlpha; uniform vec3 uColor; varying vec2 vUv;
void main(){
  float y = vUv.y;
  float band = fract(vUv.x - uTime * 0.08);
  float sweep = pow(smoothstep(0.0, 0.5, band) * smoothstep(1.0, 0.5, band), 3.0);
  float cells = step(0.82, fract(vUv.x * 36.0)) + step(0.86, fract(y * 5.0 + floor(vUv.x * 36.0) * 0.5));
  float a = uAlpha * pow(1.0 - y, 2.0) * smoothstep(0.0, 0.05, y) * (0.18 + 0.82 * sweep) * (0.7 + 0.3 * min(cells, 1.0));
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    b.owned.push(mat2);
    const band = new THREE.Mesh(
      ownGeo(`sp:aura_band:${R}`, () => new THREE.CylinderGeometry(R * 1.05, R * 1.12, 0.36, 40, 1, true).translate(0, 0.18, 0)),
      mat2,
    );
    band.renderOrder = 10;
    excludeFromOverride(band);
    b.root.add(band);
    tick = (_dt, t) => {
      mat2.uniforms.uTime.value = reduced ? t * 0.3 : t;
      mat2.uniforms.uAlpha.value = 0.9 * strength;
      ringMat.opacity = (0.35 + (reduced ? 0 : 0.1 * Math.sin(t * 1.3))) * strength;
    };
  } else if (trait === 'swift') {
    const mat2 = new THREE.ShaderMaterial({
      uniforms: { uAlpha: { value: 1 }, uColor: { value: new THREE.Color(colors.swift).multiplyScalar(1.1) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uAlpha; uniform vec3 uColor; varying vec2 vUv;
void main(){
  float head = pow(vUv.x, 2.2);
  float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
  float a = uAlpha * head * smoothstep(0.0, 0.6, across) * smoothstep(1.0, 0.92, vUv.x);
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    b.owned.push(mat2);
    // a ribbon arc (1.7 rad) around the figure, u along the arc
    const arcGeo = (rr: number) =>
      ownGeo(`sp:aura_arc:${rr.toFixed(3)}`, () => {
        const seg = 24;
        const pos: number[] = [];
        const uv: number[] = [];
        const idx: number[] = [];
        for (let i = 0; i <= seg; i++) {
          const u = i / seg;
          const a = u * 1.7;
          const w = 0.012 + 0.03 * u;
          for (const s of [-1, 1]) {
            pos.push(Math.cos(a) * rr, s * w, Math.sin(a) * rr);
            uv.push(u, s > 0 ? 1 : 0);
          }
          if (i < seg) {
            const k = i * 2;
            idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeBoundingSphere();
        return g;
      });
    const streaks = [
      { r: R * 1.05, y: 0.1, tilt: 0.1, speed: 5.2, ph: 0 },
      { r: R * 1.18, y: 0.26, tilt: -0.14, speed: 4.1, ph: 2.1 },
      { r: R * 0.98, y: 0.4, tilt: 0.08, speed: 6, ph: 4.2 },
    ].slice(0, quality === 'low' ? 2 : 3);
    const meshes = streaks.map((s) => {
      const holder = new THREE.Group();
      holder.position.y = s.y;
      holder.rotation.x = s.tilt;
      const m = new THREE.Mesh(arcGeo(s.r), mat2);
      m.renderOrder = 10;
      excludeFromOverride(m);
      holder.add(m);
      b.root.add(holder);
      return m;
    });
    const norm = poolOf(b, 30, 'normal');
    tick = (dt, t) => {
      mat2.uniforms.uAlpha.value = 0.85 * strength;
      ringMat.opacity = 0.18 * strength;
      meshes.forEach((m, i) => {
        const s = streaks[i];
        // spin counter-clockwise seen from above (the head of each arc leads)
        m.rotation.y = -(t * s.speed * (reduced ? 0.25 : 1) + s.ph);
      });
      if (!reduced && Math.random() < dt * 3 * q * strength) {
        const a = rand(0, Math.PI * 2);
        fxDust(norm, Math.cos(a) * R, 0.02, Math.sin(a) * R, -Math.sin(a) * 0.6, Math.cos(a) * 0.6, 0.5);
      }
    };
  } else {
    // vampiric
    const norm = poolOf(b, 90, 'normal');
    const add = poolOf(b, 60, 'add');
    const mist = new Rate();
    const drops = new Rate();
    const under = decalMaterial(ringTex(), '#3a0208', false, 0.6);
    b.owned.push(under);
    const shade = decal(R * 2.8, under, 0.006, 1);
    b.root.add(shade);
    tick = (dt, t) => {
      under.opacity = 0.55 * strength;
      // a slow double heartbeat on the rim
      const beat = reduced ? 0.5 : Math.max(0, Math.sin(t * 5.2)) ** 6 + 0.6 * Math.max(0, Math.sin(t * 5.2 - 0.9)) ** 6;
      ringMat.opacity = strength * (0.28 + 0.35 * beat);
      for (let k = mist.tick(dt, 8 * q * strength); k > 0; k--) {
        const a = rand(0, Math.PI * 2);
        const rr = R * rand(0.7, 1.15);
        emit(norm, {
          x: Math.cos(a) * rr,
          y: rand(0.02, 0.1),
          z: Math.sin(a) * rr,
          vx: -Math.sin(a) * 0.08,
          vy: rand(0.04, 0.12),
          vz: Math.cos(a) * 0.08,
          drag: 0.6,
          life: rand(1.4, 2.2),
          size0: 0.16,
          size1: 0.34,
          r0: 0.3,
          g0: 0.015,
          b0: 0.03,
          r1: 0.08,
          g1: 0.0,
          b1: 0.01,
          alpha: 0.55,
          fadeIn: 0.3,
          fadeOut: 0.6,
          rot: rand(0, 6),
          rotVel: rand(-0.5, 0.5),
          shape: Shape.Smoke,
        });
      }
      for (let k = drops.tick(dt, 7 * q * strength); k > 0; k--) {
        const a = rand(0, Math.PI * 2);
        const rr = R * rand(0.5, 1.1);
        emit(add, {
          x: Math.cos(a) * rr,
          y: rand(0.05, 0.25),
          z: Math.sin(a) * rr,
          vy: rand(0.12, 0.3),
          ox: 0,
          oz: 0,
          spin: reduced ? 0.3 : 1.2,
          life: rand(1.2, 1.8),
          size0: 0.035,
          size1: 0.02,
          r0: 1.6,
          g0: 0.04,
          b0: 0.08,
          r1: 0.5,
          g1: 0.0,
          b1: 0.02,
          alpha: 0.9,
          fadeIn: 0.2,
          fadeOut: 0.5,
          shape: Shape.Soft,
        });
      }
    };
  }
  return {
    root: b.root,
    light,
    trait,
    setStrength(k) {
      strength = clamp01(k);
    },
    update(dt, t) {
      tickBase(b, dt, t);
      tick(dt, t);
    },
    dispose() {
      disposeBase(b);
    },
  };
}
