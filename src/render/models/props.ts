// Procedural props, furniture, doors, chests, traps, the ward altar, the exit
// stairs and wall torches.
//
// Every static part is built once per (kind, size, variant, quality) into a few
// merged geometries (one per material) and cached at module level; instances
// only create Meshes that share them. UVs are box-projected in prop space so the
// shared canvas materials keep a constant texel density on every part.
//
// Holes (pit trap, stairs) use a depth "punch": a colour-less quad that resets
// the depth buffer to far over the opening (depthFunc Always), drawn right after
// the board (PUNCH_ORDER), then the interior (INTERIOR_ORDER) is drawn below
// y = 0 with a normal depth test. REQUIREMENT for the scene: the board must be
// opaque and drawn first, with renderOrder = BOARD_RENDER_ORDER (-10); every
// other object keeps renderOrder >= 0 so it is drawn after the hole and is
// depth-tested against the interior. (If the board stays at 0 the hole simply
// reads as a flat floor inside the lip.)

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FurnitureType, TrapType } from '../../engine/types';
import {
  boneMaterial,
  clothMaterial,
  glowMaterial,
  leatherMaterial,
  metalMaterial,
  paintMaterial,
  radialTexture,
  rng,
  stoneMaterial,
  wallMaterial,
  woodMaterial,
} from '../materials';
import type { AltarProp, ChestProp, DoorProp, LightAnchor, Prop, Quality, TorchProp } from '../types';
import { WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { createFlames, excludeFromOverride, flameFlicker, type FlameSpec, type FlameStyle, type FlameSet } from './flame';

/** renderOrder the scene must give the board mesh(es) so holes can be punched after it. */
export const BOARD_RENDER_ORDER = -10;
const PUNCH_ORDER = -6;
const INTERIOR_ORDER = -5;

// ================================================================ noise

function hash3(x: number, y: number, z: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Smooth 3D value noise in 0..1. */
export function vnoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
    w
  );
}

// ================================================================ materials

const OWN = new Map<string, THREE.Material>();
const OWN_TEX: THREE.Texture[] = [];

function own<M extends THREE.Material>(key: string, make: () => M): M {
  const hit = OWN.get(key);
  if (hit) return hit as M;
  const m = make();
  OWN.set(key, m);
  return m;
}

function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, srgb = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  OWN_TEX.push(t);
  return t;
}

const texCache = new Map<string, THREE.Texture>();
export function cachedTex(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = texCache.get(key);
  if (!t) {
    t = make();
    texCache.set(key, t);
  }
  return t;
}

/** Soft radial glow sprite texture (cached per colour). */
export function glowTex(inner: string): THREE.Texture {
  return cachedTex(`glow:${inner}`, () => {
    const t = radialTexture(inner, 'rgba(0,0,0,0)', 64);
    return t;
  });
}

const NAMED: Record<string, () => THREE.Material> = {
  stone: () => stoneMaterial('#77736c'),
  stoneDark: () => stoneMaterial('#45414a'),
  stoneBlack: () => stoneMaterial('#2d2a30'),
  stoneWarm: () => stoneMaterial('#86796a'),
  stonePale: () => stoneMaterial('#9b958a'),
  wall: () => wallMaterial(),
  wood: () => woodMaterial('dark'),
  woodLight: () => woodMaterial('light'),
  woodRed: () => woodMaterial('red'),
  iron: () => metalMaterial('iron'),
  blackiron: () => metalMaterial('blackiron'),
  steel: () => metalMaterial('steel'),
  blade: () => paintMaterial('#b4bac2', 0.3, 0.75),
  bronze: () => metalMaterial('bronze'),
  gold: () => metalMaterial('gold'),
  bone: () => boneMaterial(),
  wax: () => paintMaterial('#e6d8b8', 0.42),
  waxRed: () => paintMaterial('#7a1c1c', 0.4),
  parchment: () => paintMaterial('#cdb98e', 0.88),
  pages: () => paintMaterial('#d8c9a2', 0.9),
  rope: () => clothMaterial('#7a5e3c'),
  coal: () => paintMaterial('#17110e', 0.95),
  soot: () => paintMaterial('#0c0a09', 1),
  void: () => paintMaterial('#030303', 1),
  ale: () => paintMaterial('#3b230e', 0.15, 0),
  blood: () => paintMaterial('#3e0707', 0.2, 0),
  ember: () => glowMaterial('#ff7a2a', 2.4),
  emberDim: () => glowMaterial('#ff5a1a', 1.2),
  emberHot: () => glowMaterial('#ffb347', 3),
  glass: () =>
    own(
      'glass',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#cfe6ff',
          roughness: 0.06,
          metalness: 0.1,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        })
    ),
  water: () =>
    own(
      'water',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#16252b',
          roughness: 0.04,
          metalness: 0.15,
          transparent: true,
          opacity: 0.92,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
    ),
  coins: () =>
    own(
      'coins',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#e2b04a',
          metalness: 1,
          roughness: 0.28,
          emissive: new THREE.Color('#ff9d2e'),
          emissiveIntensity: 0.45,
        })
    ),
  mapSheet: () =>
    own('mapSheet', () => new THREE.MeshStandardMaterial({ map: mapTexture(), roughness: 0.9, side: THREE.DoubleSide })),
  pitStone: () => {
    const base = stoneMaterial('#6a645c');
    return own(
      'pitStone',
      () =>
        new THREE.MeshStandardMaterial({
          map: base.map,
          normalMap: base.normalMap,
          vertexColors: true,
          roughness: 0.95,
          metalness: 0,
        })
    );
  },
  tint: () => own('tint', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 })),
  tintm: () => own('tintm', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.85 })),
  tglow: () => own('tglow', () => new THREE.MeshBasicMaterial({ vertexColors: true })),
  punch: () =>
    own(
      'punch',
      () =>
        new THREE.ShaderMaterial({
          vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `void main(){
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_FragDepth = 0.0;
  #else
  gl_FragDepth = 1.0;
  #endif
  gl_FragColor = vec4(0.0);
}`,
          colorWrite: false,
          depthWrite: true,
          depthTest: true,
          depthFunc: THREE.AlwaysDepth,
        })
    ),
};

/** Resolve a material key: a NAMED key or `leather|#hex`, `cloth|#hex`, `stone|#hex`, `glow|#hex|intensity`, `paint|#hex|rough|metal`. */
export function mat(key: string): THREE.Material {
  const f = NAMED[key];
  if (f) return f();
  const [kind, a, b, c] = key.split('|');
  switch (kind) {
    case 'leather':
      return leatherMaterial(a);
    case 'cloth':
      return clothMaterial(a);
    case 'stone':
      return stoneMaterial(a);
    case 'glow':
      return glowMaterial(a, b ? Number(b) : 2.5);
    case 'paint':
      return paintMaterial(a, b ? Number(b) : 0.6, c ? Number(c) : 0);
    default:
      throw new Error(`unknown prop material ${key}`);
  }
}

function defaultUV(key: string): number {
  if (key.startsWith('wood')) return 1.1;
  if (key.startsWith('stone') || key === 'pitStone') return 1.5;
  if (key === 'wall') return 0.5;
  if (key.startsWith('leather')) return 3;
  if (key.startsWith('cloth') || key === 'rope') return 3;
  return 2;
}

const NO_SHADOW = /^(glow|ember|emberDim|emberHot|glass|water|punch|mapSheet|coins|void|tglow)/;

const TINTS: Record<string, string> = {
  wax: '#e6d8b8',
  waxRed: '#7a1c1c',
  parchment: '#cdb98e',
  pages: '#d8c9a2',
  soot: '#0c0a09',
  void: '#030303',
  ale: '#3b230e',
  blood: '#3e0707',
  coal: '#17110e',
};
const TINTS_METAL: Record<string, string> = { gold: '#e2b04a', blade: '#b4bac2' };
const GLOWS: Record<string, [string, number]> = {
  ember: ['#ff7a2a', 2.4],
  emberDim: ['#ff5a1a', 1.2],
  emberHot: ['#ffb347', 3],
};

function lin(hex: string, k = 1): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}

/** Map a detail material key onto one of the shared vertex-coloured families. */
function retint(key: string): ['tint' | 'tintm' | 'tglow', [number, number, number]] | null {
  if (TINTS[key]) return ['tint', lin(TINTS[key])];
  if (TINTS_METAL[key]) return ['tintm', lin(TINTS_METAL[key])];
  if (GLOWS[key]) return ['tglow', lin(GLOWS[key][0], GLOWS[key][1])];
  const [kind, a, b, c] = key.split('|');
  if (kind === 'paint') return [c && Number(c) > 0.5 ? 'tintm' : 'tint', lin(a)];
  if (kind === 'leather') return ['tint', lin(a, 0.9)];
  if (kind === 'glow') return ['tglow', lin(a, (b ? Number(b) : 2.5) * 0.9)];
  return null;
}

// ================================================================ geometry kit

type Shade = (x: number, y: number, z: number) => [number, number, number];

export interface AddOpts {
  /** Box-projection scale (texture repeats per unit); false keeps the geometry's own UVs. */
  uv?: number | false;
  /** Swap u/v of the projection (wood grain along Y on vertical faces). */
  swap?: boolean;
  shadow?: boolean;
  /** Vertex colours (only for vertex-coloured materials). */
  shade?: Shade;
  order?: number;
}

export interface PartDef {
  geo: THREE.BufferGeometry;
  mat: string;
  shadow: boolean;
  order: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function mtx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.clone(), new THREE.Vector3(sx, sy, sz));
}

/** Transform a geometry in place (translate, Euler XYZ rotate, scale) and return it. */
export function T<G extends THREE.BufferGeometry>(g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): G {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  g.applyMatrix4(_m);
  return g;
}

function boxUV(g: THREE.BufferGeometry, s: number, swap: boolean) {
  const pos = g.getAttribute('position');
  const n = pos.count;
  const uv = new Float32Array(n * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  for (let i = 0; i + 2 < n; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    e1.cross(e2);
    const ax = Math.abs(e1.x);
    const ay = Math.abs(e1.y);
    const az = Math.abs(e1.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      let u: number;
      let w: number;
      if (ay >= ax && ay >= az) {
        u = v.x;
        w = v.z;
      } else if (ax >= az) {
        u = v.z;
        w = v.y;
      } else {
        u = v.x;
        w = v.y;
      }
      if (swap) [u, w] = [w, u];
      uv[(i + k) * 2] = u * s;
      uv[(i + k) * 2 + 1] = w * s;
    }
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
}

function prep(src: THREE.BufferGeometry, key: string, o: AddOpts): THREE.BufferGeometry {
  let g = src;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (g.index) {
    g = src.toNonIndexed();
    src.dispose();
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  g.morphAttributes = {};
  g.clearGroups();
  if (o.uv !== false) boxUV(g, o.uv ?? defaultUV(key), !!o.swap);
  else if (!g.getAttribute('uv')) boxUV(g, 1, false);
  if (o.shade) {
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const [r, gg, b] = o.shade(pos.getX(i), pos.getY(i), pos.getZ(i));
      col[i * 3] = r;
      col[i * 3 + 1] = gg;
      col[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  return g;
}

/** Collects parts per material, then merges them into one geometry per material. */
export class Kit {
  private groups = new Map<string, { mat: string; geos: THREE.BufferGeometry[]; shadow: boolean; order: number }>();
  private stack: THREE.Matrix4[] = [];
  constructor(readonly q: Quality) {}

  /** Pick a segment count by quality. */
  seg(low: number, med: number, high: number): number {
    return this.q === 'low' ? low : this.q === 'medium' ? med : high;
  }

  /** Push a parent transform for the next adds (nest with pop). */
  push(m: THREE.Matrix4): this {
    const top = this.stack[this.stack.length - 1];
    this.stack.push(top ? top.clone().multiply(m) : m.clone());
    return this;
  }

  pop(): this {
    this.stack.pop();
    return this;
  }

  add(key: string, g: THREE.BufferGeometry, o: AddOpts = {}): this {
    const top = this.stack[this.stack.length - 1];
    if (top) g.applyMatrix4(top);
    if (!o.shade) {
      // small painted details share one vertex-coloured material per family
      const t = retint(key);
      if (t) {
        const [group, rgb] = t;
        o = { ...o, shade: () => rgb, uv: o.uv ?? 3, shadow: o.shadow ?? group !== 'tglow' };
        key = group;
      }
    }
    const p = prep(g, key, o);
    const order = o.order ?? 0;
    const shadow = o.shadow ?? !NO_SHADOW.test(key);
    const id = `${key}#${order}#${shadow ? 1 : 0}`;
    let grp = this.groups.get(id);
    if (!grp) {
      grp = { mat: key, geos: [], shadow, order };
      this.groups.set(id, grp);
    }
    grp.geos.push(p);
    return this;
  }

  /** Add a cylinder-like part (from `make(len)` along +Y, centred) between two points. */
  between(key: string, a: THREE.Vector3Like, b: THREE.Vector3Like, make: (len: number) => THREE.BufferGeometry, o?: AddOpts): this {
    const va = new THREE.Vector3(a.x, a.y, a.z);
    const vb = new THREE.Vector3(b.x, b.y, b.z);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const g = make(len);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    return this.add(key, g, o);
  }

  build(): PartDef[] {
    const out: PartDef[] = [];
    this.groups.forEach((grp) => {
      const geo = grp.geos.length === 1 ? grp.geos[0] : mergeGeometries(grp.geos, false);
      if (!geo) throw new Error(`merge failed for ${grp.mat}`);
      if (grp.geos.length > 1) grp.geos.forEach((x) => x.dispose());
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      out.push({ geo, mat: grp.mat, shadow: grp.shadow, order: grp.order });
    });
    return out;
  }
}

const GEO = new Map<string, { parts: PartDef[]; data: unknown }>();

/** Build (once) and cache the merged parts for `key` at quality `q`. */
export function cached<D = undefined>(key: string, q: Quality, build: (k: Kit) => D): { parts: PartDef[]; data: D } {
  const full = `${key}@${q}`;
  let hit = GEO.get(full);
  if (!hit) {
    const k = new Kit(q);
    const data = build(k);
    hit = { parts: k.build(), data };
    GEO.set(full, hit);
  }
  return hit as { parts: PartDef[]; data: D };
}

/** Create meshes sharing the cached geometries. */
export function instance(parts: PartDef[], into: THREE.Object3D = new THREE.Group()): THREE.Object3D {
  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, mat(p.mat));
    m.castShadow = p.shadow;
    m.receiveShadow = !NO_SHADOW.test(p.mat);
    m.renderOrder = p.order;
    m.matrixAutoUpdate = false;
    into.add(m);
  }
  return into;
}

/** Free every cached prop geometry, texture and module-owned material (teardown only). */
export function disposePropCaches() {
  GEO.forEach((v) => v.parts.forEach((p) => p.geo.dispose()));
  GEO.clear();
  GEO_SINGLE.forEach((g) => g.dispose());
  GEO_SINGLE.clear();
  OWN.forEach((m) => m.dispose());
  OWN.clear();
  texCache.forEach((t) => t.dispose());
  texCache.clear();
  OWN_TEX.forEach((t) => t.dispose());
  OWN_TEX.length = 0;
}

// ---------------------------------------------------------------- primitives

export function rbox(k: Kit, w: number, h: number, d: number, r = 0.02): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, k.q === 'low' ? 1 : 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 12, open = false) =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sphere = (r: number, ws = 12, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
export const torus = (R: number, r: number, rs = 6, ts = 16, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rs, ts, arc);
export function lathe(pts: Array<[number, number]>, seg = 16, phiStart = 0, phiLen = Math.PI * 2) {
  return new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)),
    seg,
    phiStart,
    phiLen
  );
}
export function tube(pts: Array<[number, number, number]>, r: number, segs = 16, radial = 6, closed = false) {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    closed
  );
  return new THREE.TubeGeometry(curve, segs, r, radial, closed);
}

/** Faceted, noise-displaced rock (non-indexed, flat normals). */
export function rock(seed: number, r: number, detail: number, amp = 0.35): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = vnoise(v.x * 2.3 + seed * 1.7, v.y * 2.3 + seed * 0.3, v.z * 2.3 - seed);
    const n2 = vnoise(v.x * 5 + seed, v.y * 5, v.z * 5 + seed * 2.1);
    v.multiplyScalar(r * (1 + amp * (n - 0.5) * 2 + amp * 0.4 * (n2 - 0.5)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A cut stone block with chipped corners and edges (non-indexed, faceted). */
export function chipBlock(k: Kit, w: number, h: number, d: number, seed: number, amp = 0.03): THREE.BufferGeometry {
  const s = k.q === 'low' ? 1 : 3;
  const src = new THREE.BoxGeometry(w, h, d, s, s, s);
  const g = src.toNonIndexed();
  src.dispose();
  const p = g.getAttribute('position');
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ax = Math.abs(x) / hw;
    const ay = Math.abs(y) / hh;
    const az = Math.abs(z) / hd;
    const cf = ax * ay + ay * az + ax * az; // 3 at corners, >=1 on edges
    const n = vnoise(x * 9 + seed, y * 9 - seed * 0.7, z * 9 + seed * 1.3);
    const n2 = vnoise(x * 23 + seed, y * 23, z * 23 - seed);
    const pull = amp * Math.max(0, cf - 0.9) * (0.4 + n) + amp * 0.25 * (n2 - 0.5);
    p.setXYZ(i, x - Math.sign(x) * pull * ax, y - Math.sign(y) * pull * ay * 0.7, z - Math.sign(z) * pull * az);
  }
  g.computeVertexNormals();
  return g;
}

/** Reverse triangle winding (non-indexed) so a closed shape is seen from inside. */
export function flip(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const name of ['position', 'normal', 'uv']) {
    const a = out.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!a) continue;
    const s = a.itemSize;
    const arr = a.array as Float32Array;
    for (let i = 0; i + 2 < a.count; i += 3) {
      for (let c = 0; c < s; c++) {
        const t = arr[(i + 1) * s + c];
        arr[(i + 1) * s + c] = arr[(i + 2) * s + c];
        arr[(i + 2) * s + c] = t;
      }
    }
  }
  const n = out.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (n) for (let i = 0; i < n.array.length; i++) (n.array as Float32Array)[i] *= -1;
  return out;
}

/** Extrude a 2D shape in the XY plane, depth along Z centred on 0. */
export function extrude(shape: THREE.Shape, depth: number, bevel = 0.01, curveSegs = 12, bevelSegs = 2) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.001),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevelSegs,
    curveSegments: curveSegs,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}

// ---------------------------------------------------------------- shared small items

/** A long bone with knobbly ends between a and b. */
export function addBone(k: Kit, a: [number, number, number], b: [number, number, number], r: number) {
  const ws = k.seg(5, 7, 8);
  k.between('bone', { x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] }, (len) => cyl(r * 0.7, r * 0.75, len, ws, true));
  for (const p of [a, b]) {
    k.add('bone', T(sphere(r * 1.15, ws, 4), p[0], p[1], p[2], 0, 0, 0, 1.25, 0.9, 1));
  }
}

/** A skull (front towards +Z), base at y = 0, ~0.12 long at s = 1. */
export function addSkull(k: Kit, m: THREE.Matrix4, dark = 'soot') {
  const ws = k.seg(7, 10, 12);
  k.push(m);
  k.add('bone', T(sphere(0.055, ws, ws - 4), 0, 0.058, -0.005, 0, 0, 0, 0.92, 0.88, 1.08));
  k.add('bone', T(rbox(k, 0.072, 0.042, 0.05, 0.016), 0, 0.03, 0.042));
  k.add('bone', T(rbox(k, 0.06, 0.018, 0.044, 0.008), 0, 0.009, 0.046, 0.12));
  k.add(dark, T(sphere(0.016, 8, 6), -0.021, 0.05, 0.078, 0, 0, 0, 1, 0.85, 0.6));
  k.add(dark, T(sphere(0.016, 8, 6), 0.021, 0.05, 0.078, 0, 0, 0, 1, 0.85, 0.6));
  k.add(dark, T(sphere(0.008, 6, 4), 0, 0.033, 0.085, 0, 0, 0, 0.8, 1.2, 0.6));
  k.pop();
}

/** A candle (wax + drips + wick); returns the flame spec at its tip. */
export function addCandle(k: Kit, x: number, y: number, z: number, h: number, r = 0.018, wax = 'wax'): FlameSpec {
  const s = k.seg(6, 9, 12);
  k.add(wax, T(cyl(r * 0.95, r * 1.05, h, s), x, y + h / 2, z));
  k.add(wax, T(cyl(r * 0.8, r * 0.95, 0.006, s), x, y + h + 0.002, z));
  const n = k.q === 'low' ? 1 : 3;
  for (let i = 0; i < n; i++) {
    const a = i * 2.2 + x * 13 + z * 7;
    const dl = h * (0.25 + 0.2 * ((i * 0.37 + x * 5) % 1));
    k.add(wax, T(sphere(r * 0.34, 6, 4), x + Math.cos(a) * r, y + h - dl / 2, z + Math.sin(a) * r, 0, 0, 0, 1, dl / (r * 0.6), 1));
  }
  k.add('soot', T(cyl(0.0025, 0.0025, 0.016, 4), x, y + h + 0.01, z));
  return { x, y: y + h + 0.01, z, w: Math.min(0.06, r * 2.6), h: Math.min(0.12, r * 5.2) };
}

/** Small iron candle dish. */
function addDish(k: Kit, x: number, y: number, z: number, r: number) {
  k.add('iron', T(lathe([[0, 0], [r, 0.002], [r * 1.05, 0.012], [r * 0.9, 0.012], [0, 0.006]], k.seg(8, 12, 16)), x, y, z));
}

// ---------------------------------------------------------------- textures

function mapTexture(): THREE.Texture {
  return canvasTex(256, (c, s) => {
    const r = rng(777);
    const g = c.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.75);
    g.addColorStop(0, '#dcc89a');
    g.addColorStop(1, '#9e8458');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(80,50,20,${r() * 0.08})`;
      c.fillRect(r() * s, r() * s, 2, 2);
    }
    c.strokeStyle = 'rgba(60,34,16,0.85)';
    c.lineWidth = 2;
    const rooms: Array<[number, number, number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const w = 30 + r() * 40;
      const h = 24 + r() * 36;
      const x = 18 + r() * (s - w - 36);
      const y = 18 + r() * (s - h - 36);
      rooms.push([x, y, w, h]);
      c.strokeRect(x, y, w, h);
    }
    c.lineWidth = 1.5;
    c.setLineDash([4, 3]);
    for (let i = 1; i < rooms.length; i++) {
      const [ax, ay, aw, ah] = rooms[i - 1];
      const [bx, by, bw, bh] = rooms[i];
      c.beginPath();
      c.moveTo(ax + aw / 2, ay + ah / 2);
      c.lineTo(bx + bw / 2, ay + ah / 2);
      c.lineTo(bx + bw / 2, by + bh / 2);
      c.stroke();
    }
    c.setLineDash([]);
    c.strokeStyle = 'rgba(140,20,10,0.9)';
    c.lineWidth = 3;
    const [tx, ty, tw, th] = rooms[rooms.length - 1];
    c.beginPath();
    c.moveTo(tx + tw / 2 - 7, ty + th / 2 - 7);
    c.lineTo(tx + tw / 2 + 7, ty + th / 2 + 7);
    c.moveTo(tx + tw / 2 + 7, ty + th / 2 - 7);
    c.lineTo(tx + tw / 2 - 7, ty + th / 2 + 7);
    c.stroke();
    // compass flourish
    c.strokeStyle = 'rgba(60,34,16,0.7)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(s - 34, s - 34, 16, 0, Math.PI * 2);
    c.moveTo(s - 34, s - 56);
    c.lineTo(s - 34, s - 12);
    c.moveTo(s - 56, s - 34);
    c.lineTo(s - 12, s - 34);
    c.stroke();
    // burnt edges
    const e = c.createRadialGradient(s / 2, s / 2, s * 0.38, s / 2, s / 2, s * 0.72);
    e.addColorStop(0, 'rgba(40,20,5,0)');
    e.addColorStop(1, 'rgba(40,20,5,0.75)');
    c.fillStyle = e;
    c.fillRect(0, 0, s, s);
  });
}

/** Procedural runic circle (white on transparent), tinted by the material. */
function glyphTexture(): THREE.Texture {
  return cachedTex('glyph', () =>
    canvasTex(256, (c, s) => {
      const r = rng(31337);
      const cx = s / 2;
      c.clearRect(0, 0, s, s);
      c.strokeStyle = '#fff';
      c.lineCap = 'round';
      const ring = (rad: number, w: number) => {
        c.lineWidth = w;
        c.beginPath();
        c.arc(cx, cx, rad, 0, Math.PI * 2);
        c.stroke();
      };
      c.shadowColor = '#fff';
      c.shadowBlur = 8;
      ring(118, 4);
      ring(104, 2);
      ring(62, 3);
      // runes between the outer rings
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        c.save();
        c.translate(cx + Math.cos(a) * 111, cx + Math.sin(a) * 111);
        c.rotate(a + Math.PI / 2);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(0, -6);
        c.lineTo(0, 6);
        const b = Math.floor(r() * 4);
        if (b & 1) {
          c.moveTo(0, -6);
          c.lineTo(5, -1);
        } else {
          c.moveTo(0, 0);
          c.lineTo(-5, -5);
        }
        if (b & 2) {
          c.moveTo(0, 6);
          c.lineTo(-5, 1);
        } else {
          c.moveTo(0, 2);
          c.lineTo(5, 6);
        }
        c.stroke();
        c.restore();
      }
      // seven-pointed star
      c.lineWidth = 2.5;
      c.beginPath();
      for (let i = 0; i <= 7; i++) {
        const a = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
        const x = cx + Math.cos(a) * 100;
        const y = cx + Math.sin(a) * 100;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      // central eye-of-ember sigil
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(cx - 30, cx);
      c.quadraticCurveTo(cx, cx - 24, cx + 30, cx);
      c.quadraticCurveTo(cx, cx + 24, cx - 30, cx);
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(cx, cx, 8, 0, Math.PI * 2);
      c.fill();
    })
  );
}

/** Scorch mark (dark, alpha). */
function scorchTexture(): THREE.Texture {
  return cachedTex('scorch', () =>
    canvasTex(128, (c, s) => {
      const r = rng(99);
      const g = c.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(10,6,4,0.85)');
      g.addColorStop(0.6, 'rgba(14,8,5,0.5)');
      g.addColorStop(1, 'rgba(14,8,5,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 300; i++) {
        c.fillStyle = `rgba(0,0,0,${r() * 0.25})`;
        const a = r() * Math.PI * 2;
        const d = r() * s * 0.45;
        c.fillRect(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 2, 2);
      }
    })
  );
}

// ================================================================ prop helpers

interface Built {
  root: THREE.Group;
  inner: THREE.Group;
  flames: FlameSet[];
  owned: Array<{ dispose(): void }>;
}

function shell(parts: PartDef[], name: string): Built {
  const root = new THREE.Group();
  root.name = name;
  const inner = new THREE.Group();
  root.add(inner);
  instance(parts, inner);
  return { root, inner, flames: [], owned: [] };
}

function addFlames(b: Built, specs: FlameSpec[], style: FlameStyle = 'ember', parent: THREE.Object3D = b.inner) {
  if (!specs.length) return;
  const f = createFlames(specs, style);
  parent.add(f.object);
  b.flames.push(f);
}

function finish(b: Built, extra?: (dt: number, t: number) => void): Prop {
  b.root.updateMatrixWorld(true);
  const hasUpdate = b.flames.length > 0 || !!extra;
  return {
    root: b.root,
    update: hasUpdate
      ? (dt: number, t: number) => {
          for (const f of b.flames) f.update(t);
          extra?.(dt, t);
        }
      : undefined,
    dispose() {
      b.flames.forEach((f) => f.dispose());
      b.owned.forEach((o) => o.dispose());
      b.root.removeFromParent();
    },
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);

// ================================================================ furniture

/** Footprint-normalised build: long axis along X (the instance rotates when h > w). */
export function createFurniture(type: FurnitureType, w: number, h: number, seed: number, quality: Quality): Prop {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  const L = Math.max(w, h);
  const S = Math.min(w, h);
  const r = rng(seed * 7919 + 17);
  const variant = Math.floor(r() * 3);
  const key = `${type}:${L}x${S}:v${variant}`;
  let built: Built;
  let light: LightAnchor | undefined;
  switch (type) {
    case 'table': {
      const c = cached(key, quality, (k) => buildTable(k, L, S, variant));
      built = shell(c.parts, 'table');
      addFlames(built, c.data);
      break;
    }
    case 'bookcase':
      built = shell(cached(key, quality, (k) => buildBookcase(k, L, S, variant)).parts, 'bookcase');
      break;
    case 'altar': {
      const c = cached(key, quality, (k) => buildAltar(k, L, S, variant));
      built = shell(c.parts, 'altar');
      addFlames(built, c.data);
      break;
    }
    case 'sarcophagus':
      built = shell(cached(key, quality, (k) => buildSarcophagus(k, L, S, variant)).parts, 'sarcophagus');
      break;
    case 'throne':
      built = shell(cached(key, quality, (k) => buildThrone(k, L, S, variant)).parts, 'throne');
      break;
    case 'weapon_rack':
      built = shell(cached(key, quality, (k) => buildWeaponRack(k, L, S, variant)).parts, 'weapon_rack');
      break;
    case 'alchemy_bench': {
      const c = cached(key, quality, (k) => buildAlchemy(k, L, S, variant));
      built = shell(c.parts, 'alchemy_bench');
      addFlames(built, c.data, 'blue');
      break;
    }
    case 'cage':
      built = shell(cached(key, quality, (k) => buildCage(k, S, variant)).parts, 'cage');
      break;
    case 'brazier': {
      const c = cached(`brazier:${S}:v${variant}`, quality, (k) => buildBrazier(k, S, variant));
      built = shell(c.parts, 'brazier');
      addFlames(built, c.data.flames);
      light = { position: c.data.light.clone(), color: 0xff8a3a, intensity: 2.4, flicker: 0.6 };
      break;
    }
    case 'pillar':
      built = shell(cached(`pillar:${S}:v${variant}`, quality, (k) => buildPillar(k, S, variant)).parts, 'pillar');
      break;
    case 'rubble':
      built = shell(cached(key, quality, (k) => buildRubble(k, L, S, variant)).parts, 'rubble');
      break;
    case 'well':
      built = shell(cached(`well:${S}:v${variant}`, quality, (k) => buildWell(k, S, variant)).parts, 'well');
      break;
    default: {
      const never: never = type;
      throw new Error(`unknown furniture ${String(never)}`);
    }
  }
  if (h > w) built.inner.rotation.y = Math.PI / 2;
  // a hand-placed feel: tiny yaw jitter (round things spin freely)
  const free = type === 'brazier' || type === 'well' || type === 'cage' || type === 'rubble';
  built.inner.rotation.y += free ? r() * Math.PI * 2 : (r() - 0.5) * 0.05;
  if (light) {
    built.inner.updateMatrix();
    light.position.applyMatrix4(built.inner.matrix);
    const base = light.intensity;
    const anchor = light;
    const prop = finish(built, (_dt, t) => {
      anchor.intensity = base * flameFlicker(t, seed * 0.13);
    }) as TorchProp;
    prop.light = anchor;
    return prop;
  }
  return finish(built);
}

// ---------------------------------------------------------------- table

function buildTable(k: Kit, L: number, S: number, v: number): FlameSpec[] {
  const r = rng(9100 + v * 31 + L * 7 + S);
  const TOP = 0.46;
  const TH = 0.065;
  const len = L * 0.9 - 0.04;
  const wid = Math.min(S * 0.78, 0.86);
  const n = Math.max(3, Math.round(wid / 0.19));
  const pw = wid / n;
  for (let i = 0; i < n; i++) {
    const z = -wid / 2 + pw * (i + 0.5);
    k.add('wood', T(rbox(k, len - r() * 0.04, TH, pw - 0.01, 0.014), (r() - 0.5) * 0.025, TOP - TH / 2 + (r() - 0.5) * 0.006, z, 0, 0, (r() - 0.5) * 0.006), {
      uv: 0.8,
    });
  }
  const tx = len / 2 - 0.24;
  for (const sx of [-1, 1]) {
    const x = sx * tx;
    for (const sz of [-1, 1]) {
      k.add('wood', T(rbox(k, 0.075, 0.47, 0.075, 0.016), x, 0.225, sz * wid * 0.24, -sz * 0.3), { swap: true });
    }
    k.add('wood', T(rbox(k, 0.1, 0.05, wid * 0.82, 0.015), x, 0.025, 0), { uv: 0.8 });
    k.add('wood', T(rbox(k, 0.09, 0.055, wid * 0.9, 0.015), x, TOP - TH - 0.027, 0), { uv: 0.8 });
    k.add('wood', T(rbox(k, 0.03, 0.1, 0.035, 0.006), x + sx * 0.075, 0.17, 0, 0, 0, sx * 0.1));
    // iron end bands wrapping the plank ends
    k.add('blackiron', T(rbox(k, 0.035, TH + 0.014, wid + 0.012, 0.006), sx * (len / 2 - 0.09), TOP - TH / 2, 0));
    for (const sz of [-1, 1]) k.add('iron', T(sphere(0.009, 6, 4), sx * (len / 2 - 0.09), TOP + 0.005, sz * wid * 0.3));
  }
  k.add('wood', T(rbox(k, 2 * tx + 0.1, 0.07, 0.055, 0.015), 0, 0.17, 0), { uv: 0.8 });

  // items on top
  const flames: FlameSpec[] = [];
  const slots = Math.max(2, Math.floor((len - 0.2) / 0.32));
  const pool = ['candles', 'map', 'tankard', 'plate', 'coins', 'tankard', 'book', 'skull', 'candles', 'dagger'];
  // deterministic shuffle by variant
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  if (!pool.slice(0, slots).includes('candles')) pool[0] = 'candles';
  for (let i = 0; i < slots; i++) {
    const x = -len / 2 + 0.2 + ((len - 0.4) * (i + 0.5)) / slots + (r() - 0.5) * 0.06;
    const z = (r() - 0.5) * wid * 0.45;
    const ry = r() * Math.PI * 2;
    addTableItem(k, pool[i], x, TOP, z, ry, r, flames);
  }
  return flames;
}

function addTableItem(k: Kit, item: string, x: number, y: number, z: number, ry: number, r: () => number, flames: FlameSpec[]) {
  switch (item) {
    case 'candles': {
      addDish(k, x, y, z, 0.05);
      const n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const a = ry + (i / n) * Math.PI * 2;
        const d = i === 0 ? 0 : 0.028;
        flames.push(addCandle(k, x + Math.cos(a) * d, y + 0.008, z + Math.sin(a) * d, 0.06 + r() * 0.09, 0.013 + r() * 0.006));
      }
      break;
    }
    case 'map': {
      const g = new THREE.PlaneGeometry(0.4, 0.28, 12, 1);
      g.rotateX(-Math.PI / 2);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i);
        const e = Math.max(0, Math.abs(px) - 0.15);
        p.setY(i, e * e * 9 + 0.003);
        p.setX(i, px - Math.sign(px) * e * e * 4);
      }
      g.computeVertexNormals();
      k.add('mapSheet', T(g, x, y, z, 0, ry, 0), { uv: false });
      break;
    }
    case 'tankard': {
      const m = mtx(x, y, z, 0, ry, 0);
      k.push(m);
      const s = k.seg(8, 12, 16);
      k.add('iron', lathe([[0, 0], [0.04, 0], [0.043, 0.006], [0.041, 0.05], [0.038, 0.09], [0.042, 0.096], [0.036, 0.098], [0.033, 0.03], [0, 0.03]], s));
      k.add('ale', T(cyl(0.034, 0.034, 0.002, s), 0, 0.082, 0));
      k.add('iron', T(torus(0.03, 0.006, 5, 10, Math.PI), 0.04, 0.05, 0, 0, 0, -Math.PI / 2));
      k.pop();
      break;
    }
    case 'plate': {
      const s = k.seg(10, 14, 18);
      k.add('iron', T(lathe([[0, 0], [0.07, 0.002], [0.09, 0.012], [0.095, 0.014], [0, 0.006]], s), x, y, z));
      k.add('paint|#9a6533|0.75|0', T(sphere(0.045, 10, 8), x, y + 0.02, z, 0, ry, 0, 1.3, 0.55, 0.85));
      k.add('paint|#7a2b1a|0.5|0', T(sphere(0.022, 8, 6), x + 0.05 * Math.cos(ry + 1.4), y + 0.028, z + 0.05 * Math.sin(ry + 1.4)));
      break;
    }
    case 'coins': {
      for (let i = 0; i < 7; i++) {
        k.add('gold', T(cyl(0.016, 0.016, 0.005, 8), x, y + 0.003 + i * 0.0052, z, (r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06));
      }
      for (let i = 0; i < 5; i++) {
        const a = r() * Math.PI * 2;
        const d = 0.03 + r() * 0.05;
        k.add('gold', T(cyl(0.016, 0.016, 0.005, 8), x + Math.cos(a) * d, y + 0.003, z + Math.sin(a) * d, (r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2));
      }
      k.add('leather|#4a2e1a', T(sphere(0.035, 8, 6), x - 0.05, y + 0.025, z + 0.04, 0, 0, 0, 1, 0.75, 1));
      break;
    }
    case 'book': {
      addClosedBook(k, mtx(x, y, z, 0, ry, 0), r() > 0.5 ? '#5a1e1e' : '#23324a');
      addClosedBook(k, mtx(x, y + 0.042, z, 0, ry + 0.3, 0, 0.85), '#2f3f26');
      break;
    }
    case 'skull': {
      addSkull(k, mtx(x, y, z, 0, ry, 0));
      addDish(k, x + 0.06, y, z + 0.04, 0.03);
      flames.push(addCandle(k, x + 0.06, y + 0.008, z + 0.04, 0.05, 0.012));
      break;
    }
    case 'dagger':
      addDagger(k, mtx(x, y + 0.006, z, 0, ry, 0));
      break;
  }
}

function addClosedBook(k: Kit, m: THREE.Matrix4, color: string) {
  k.push(m);
  const c = `leather|${color}`;
  k.add(c, T(rbox(k, 0.17, 0.008, 0.125, 0.003), 0, 0.004, 0));
  k.add(c, T(rbox(k, 0.17, 0.008, 0.125, 0.003), 0, 0.036, 0));
  k.add(c, T(rbox(k, 0.012, 0.04, 0.125, 0.005), -0.082, 0.02, 0));
  k.add('pages', T(box(0.155, 0.026, 0.115), 0.004, 0.02, 0));
  k.add('gold', T(box(0.002, 0.012, 0.03), -0.089, 0.02, 0));
  k.pop();
}

function addDagger(k: Kit, m: THREE.Matrix4) {
  k.push(m);
  const blade = new THREE.Shape();
  blade.moveTo(-0.012, 0);
  blade.lineTo(0.012, 0);
  blade.quadraticCurveTo(0.016, 0.07, 0.006, 0.12);
  blade.lineTo(0, 0.165);
  blade.lineTo(-0.006, 0.12);
  blade.quadraticCurveTo(-0.016, 0.07, -0.012, 0);
  k.add('blade', T(extrude(blade, 0.006, 0.002, 6, 1), 0, 0, 0, -Math.PI / 2, 0, 0), { uv: 6 });
  k.add('blackiron', T(rbox(k, 0.06, 0.012, 0.012, 0.004), 0, 0.0, 0.004));
  k.add('blackiron', T(sphere(0.007, 6, 4), 0.032, 0, 0.004));
  k.add('blackiron', T(sphere(0.007, 6, 4), -0.032, 0, 0.004));
  k.add('leather|#2a1a12', T(cyl(0.007, 0.0075, 0.06, 6), 0, 0, 0.04, Math.PI / 2));
  k.add('gold', T(sphere(0.011, 8, 6), 0, 0, 0.075));
  k.pop();
}

// ---------------------------------------------------------------- bookcase

const BOOK_COLORS = ['#7a2a24', '#2f4466', '#3f5530', '#6e4a2a', '#4e3852', '#8a6a3a'];

function buildBookcase(k: Kit, L: number, S: number, v: number) {
  const r = rng(4200 + v * 97 + L * 13 + S);
  const W = L * 0.94;
  const D = Math.min(0.46, S * 0.46);
  const H = 1.02;
  const bays = L;
  const bw = W / bays;
  // carcass
  for (let i = 0; i <= bays; i++) {
    const x = -W / 2 + i * bw;
    k.add('wood', T(rbox(k, 0.06, H - 0.04, D, 0.012), x, H / 2, 0), { swap: true });
  }
  k.add('wood', T(rbox(k, W + 0.06, 0.08, D + 0.02, 0.015), 0, 0.04, 0.005));
  k.add('wood', T(rbox(k, W + 0.12, 0.05, D + 0.07, 0.018), 0, H - 0.01, 0.02));
  k.add('wood', T(rbox(k, W + 0.06, 0.035, D + 0.035, 0.012), 0, H - 0.05, 0.01));
  k.add('woodRed', T(box(W, H - 0.06, 0.02), 0, H / 2, -D / 2 + 0.012), { swap: true, uv: 1.4 });
  const shelves = [0.08, 0.31, 0.54, 0.77];
  for (const y of shelves.slice(1)) k.add('wood', T(rbox(k, W - 0.02, 0.03, D - 0.02, 0.008), 0, y, 0.005));
  // iron corner straps
  for (const sx of [-1, 1]) {
    k.add('blackiron', T(rbox(k, 0.08, 0.035, 0.012, 0.004), sx * (W / 2 - 0.01), H - 0.13, D / 2 + 0.004));
    k.add('blackiron', T(rbox(k, 0.08, 0.035, 0.012, 0.004), sx * (W / 2 - 0.01), 0.16, D / 2 + 0.004));
  }
  // books
  const front = D / 2 - 0.035;
  for (let b = 0; b < bays; b++) {
    const x0 = -W / 2 + b * bw + 0.04;
    const x1 = -W / 2 + (b + 1) * bw - 0.04;
    for (let s = 0; s < shelves.length; s++) {
      const y = shelves[s] + 0.015;
      const space = (s + 1 < shelves.length ? shelves[s + 1] : H - 0.07) - y - 0.02;
      let x = x0 + r() * 0.03;
      while (x < x1 - 0.03) {
        const roll = r();
        if (roll < 0.07 && x < x1 - 0.18) {
          // a lying stack
          const n = 2 + Math.floor(r() * 3);
          let yy = y;
          for (let i = 0; i < n; i++) {
            const th = 0.025 + r() * 0.015;
            const bw2 = 0.13 + r() * 0.04;
            k.add(`leather|${BOOK_COLORS[Math.floor(r() * BOOK_COLORS.length)]}`, T(box(bw2, th, 0.17 + r() * 0.04), x + 0.08, yy + th / 2, front - 0.1, 0, (r() - 0.5) * 0.2, 0));
            yy += th;
          }
          x += 0.18;
          continue;
        }
        if (roll < 0.12 && x < x1 - 0.14) {
          // scrolls
          for (let i = 0; i < 3; i++) {
            k.add('parchment', T(cyl(0.018, 0.018, D * 0.75, 8), x + 0.025 + i * 0.038, y + 0.018, 0, Math.PI / 2));
          }
          k.add('parchment', T(cyl(0.018, 0.018, D * 0.75, 8), x + 0.045, y + 0.05, 0, Math.PI / 2));
          k.add('waxRed', T(cyl(0.02, 0.02, 0.012, 8), x + 0.045, y + 0.05, D * 0.37, Math.PI / 2));
          x += 0.14;
          continue;
        }
        if (roll < 0.135 && s > 0 && x < x1 - 0.14) {
          addSkull(k, mtx(x + 0.07, y, front - 0.06, 0, (r() - 0.5) * 0.8, 0, 0.9));
          x += 0.14;
          continue;
        }
        if (roll < 0.17) {
          x += 0.015 + r() * 0.03; // gap
          continue;
        }
        const tw = 0.022 + r() * 0.035;
        const th = Math.min(space, 0.12 + r() * 0.08);
        const td = 0.17 + r() * 0.08;
        const lean = r() < 0.08 ? (r() - 0.5) * 0.5 : 0;
        const col = BOOK_COLORS[Math.floor(r() * BOOK_COLORS.length)];
        const bx = x + tw / 2 + Math.abs(lean) * th * 0.5;
        k.add(`leather|${col}`, T(box(tw, th, td), bx, y + th / 2, front - td / 2 + 0.01, 0, 0, lean), { uv: 4 });
        if (r() < 0.55) {
          k.add('gold', T(box(tw + 0.002, 0.006, 0.004), bx, y + th * 0.78, front + 0.011, 0, 0, lean));
          if (r() < 0.5) k.add('gold', T(box(tw + 0.002, 0.006, 0.004), bx, y + th * 0.25, front + 0.011, 0, 0, lean));
        }
        x += tw + 0.003 + Math.abs(lean) * th;
      }
    }
  }
  // a candle stub and a scroll on top
  if (v !== 1) addSkull(k, mtx(-W / 2 + 0.2 + r() * 0.2, H + 0.015, 0, 0, 0.4, 0, 0.9));
  k.add('parchment', T(cyl(0.02, 0.02, 0.2, 8), W / 2 - 0.2, H + 0.035, 0, 0, 0.3, Math.PI / 2));
}

// ---------------------------------------------------------------- altar (furniture)

function buildAltar(k: Kit, L: number, S: number, v: number): FlameSpec[] {
  const r = rng(5100 + v * 13 + L);
  const len = Math.min(L * 0.85, 1.7);
  const dep = Math.min(S * 0.62, 0.66);
  k.add('stoneBlack', T(chipBlock(k, len + 0.16, 0.08, dep + 0.16, v * 3 + 1, 0.02), 0, 0.04, 0));
  k.add('stoneDark', T(chipBlock(k, len, 0.42, dep, v * 3 + 2, 0.025), 0, 0.29, 0));
  k.add('stoneBlack', T(rbox(k, len + 0.1, 0.075, dep + 0.1, 0.02), 0, 0.535, 0));
  // carved front & back panels with ember runes
  for (const sz of [-1, 1]) {
    const np = Math.max(1, Math.round(len / 0.45));
    for (let i = 0; i < np; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / np;
      k.add('stoneBlack', T(rbox(k, len / np - 0.08, 0.28, 0.03, 0.01), x, 0.29, sz * (dep / 2 + 0.008)));
      for (let j = 0; j < 3; j++) {
        const ry = 0.2 + j * 0.09;
        k.add('emberDim', T(box(0.012, 0.05, 0.006), x + (j - 1) * 0.05, ry + 0.02, sz * (dep / 2 + 0.025), 0, 0, (r() - 0.5) * 0.9));
        k.add('emberDim', T(box(0.03, 0.01, 0.006), x + (j - 1) * 0.05, ry, sz * (dep / 2 + 0.025), 0, 0, (r() - 0.5) * 1.2));
      }
    }
  }
  // cloth runner draped over the middle
  const TOP = 0.573;
  k.add('cloth|#5a1418', T(box(0.32, 0.006, dep + 0.1), 0, TOP + 0.003, 0));
  for (const sz of [-1, 1]) {
    k.add('cloth|#5a1418', T(box(0.32, 0.2, 0.006), 0, TOP - 0.1, sz * (dep / 2 + 0.054)));
    k.add('gold', T(box(0.32, 0.012, 0.008), 0, TOP - 0.19, sz * (dep / 2 + 0.054)));
  }
  // dagger and a bowl
  addDagger(k, mtx(0.02, TOP + 0.01, 0, 0, Math.PI / 2 + (r() - 0.5) * 0.3, 0));
  const bx = len / 2 - 0.32;
  k.add('bronze', T(lathe([[0, 0], [0.04, 0.005], [0.07, 0.04], [0.075, 0.05], [0.065, 0.05], [0.035, 0.012], [0, 0.012]], k.seg(10, 14, 18)), -bx, TOP, 0.05));
  k.add('blood', T(cyl(0.063, 0.063, 0.002, k.seg(10, 14, 18)), -bx, TOP + 0.04, 0.05));
  // candle clusters at both ends
  const flames: FlameSpec[] = [];
  for (const sx of [-1, 1]) {
    const cx = sx * (len / 2 - 0.1);
    k.add('wax', T(cyl(0.07, 0.08, 0.008, 12), cx, TOP + 0.004, 0, 0, 0, 0, 1, 1, 1.4));
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = i === 0 ? 0 : 0.04 + r() * 0.04;
      flames.push(addCandle(k, cx + Math.cos(a) * d * 0.7, TOP + 0.006, Math.sin(a) * d * 1.2, 0.06 + r() * 0.16, 0.014 + r() * 0.008, r() < 0.3 ? 'waxRed' : 'wax'));
    }
  }
  if (v === 2) addSkull(k, mtx(len / 2 - 0.32, TOP, -0.04, 0, -0.3, 0));
  return flames;
}

// ---------------------------------------------------------------- sarcophagus

function buildSarcophagus(k: Kit, L: number, S: number, v: number) {
  const r = rng(6100 + v * 41 + L);
  const len = Math.min(L * 0.9, 1.85);
  const wid = Math.min(S * 0.72, 0.7);
  const body = 'stoneWarm';
  k.add('stoneDark', T(chipBlock(k, len + 0.08, 0.07, wid + 0.08, v + 3, 0.015), 0, 0.035, 0));
  k.add(body, T(chipBlock(k, len, 0.38, wid, v + 4, 0.02), 0, 0.26, 0));
  // raised panels (long sides) and ends
  const np = 3;
  for (const sz of [-1, 1]) {
    for (let i = 0; i < np; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / np;
      k.add('stoneDark', T(rbox(k, len / np - 0.1, 0.24, 0.025, 0.008), x, 0.26, sz * (wid / 2 + 0.006)));
      k.add(body, T(rbox(k, 0.06, 0.06, 0.02, 0.01), x, 0.26, sz * (wid / 2 + 0.02), 0, 0, Math.PI / 4));
    }
  }
  for (const sx of [-1, 1]) k.add('stoneDark', T(rbox(k, 0.025, 0.24, wid - 0.12, 0.008), sx * (len / 2 + 0.006), 0.26, 0));
  // lid, askew in variant 2
  const lidX = v === 2 ? 0.07 : 0;
  const lidZ = v === 2 ? 0.05 : 0;
  const lidR = v === 2 ? 0.07 : 0;
  if (v === 2) k.add('void', T(box(len - 0.08, 0.004, wid - 0.08), 0, 0.452, 0));
  k.push(mtx(lidX, 0, lidZ, 0, lidR, 0));
  k.add(body, T(rbox(k, len + 0.06, 0.06, wid + 0.06, 0.02), 0, 0.48, 0));
  k.add(body, T(rbox(k, len - 0.02, 0.04, wid - 0.04, 0.02), 0, 0.525, 0));
  // effigy: head towards +X
  const E = 'stone|#b3ab9c';
  const y0 = 0.545;
  const s = k.seg(8, 12, 16);
  const hx = len / 2 - 0.17;
  k.add(E, T(rbox(k, 0.14, 0.04, 0.22, 0.02), hx + 0.02, y0 + 0.02, 0)); // pillow
  k.add(E, T(sphere(0.075, s, s - 2), hx, y0 + 0.1, 0, 0, 0, 0, 1.1, 0.95, 0.9)); // head
  k.add(E, T(rbox(k, 0.05, 0.05, 0.13, 0.02), hx + 0.06, y0 + 0.1, 0)); // hood back
  k.add('bronze', T(torus(0.07, 0.01, 5, 16), hx + 0.005, y0 + 0.11, 0, 0, 0, Math.PI / 2 - 0.25, 1, 1, 0.9)); // circlet
  // robe: tapered body from shoulders to feet
  const bodyLen = len - 0.42;
  const robe = cyl(0.12, 0.17, bodyLen, s + 2);
  k.add(E, T(robe, hx - 0.09 - bodyLen / 2, y0 + 0.055, 0, 0, 0, Math.PI / 2, 0.55, 1, 1));
  k.add(E, T(sphere(0.12, s, 6), hx - 0.1, y0 + 0.055, 0, 0, 0, 0, 0.6, 0.5, 1.15)); // shoulders
  // feet
  for (const sz of [-1, 1]) k.add(E, T(rbox(k, 0.05, 0.08, 0.05, 0.02), -len / 2 + 0.24, y0 + 0.08, sz * 0.045));
  // hands on a sword
  const sx = hx - 0.28;
  k.add(E, T(sphere(0.035, 8, 6), sx, y0 + 0.12, -0.03, 0, 0, 0, 1.3, 0.8, 1));
  k.add(E, T(sphere(0.035, 8, 6), sx, y0 + 0.12, 0.03, 0, 0, 0, 1.3, 0.8, 1));
  k.add(E, T(box(0.5, 0.014, 0.04), sx - 0.3, y0 + 0.115, 0)); // blade
  k.add(E, T(box(0.03, 0.022, 0.14), sx - 0.04, y0 + 0.12, 0)); // guard
  k.add(E, T(sphere(0.022, 8, 6), sx + 0.08, y0 + 0.12, 0)); // pommel
  k.pop();
  // chips of fallen stone
  for (let i = 0; i < 3; i++) {
    k.add(body, T(rock(i + v * 5, 0.025 + r() * 0.02, 0, 0.3), (r() - 0.5) * len, 0.015, (r() > 0.5 ? 1 : -1) * (wid / 2 + 0.08 + r() * 0.05)));
  }
}

// ---------------------------------------------------------------- throne

function buildThrone(k: Kit, L: number, S: number, v: number) {
  const r = rng(7100 + v * 5 + L);
  const sc = Math.min(S, 1.6);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  // dais
  k.add('stoneDark', T(chipBlock(k, 0.96, 0.07, 0.96, v + 11, 0.02), 0, 0.035, 0));
  k.add('stoneDark', T(chipBlock(k, 0.78, 0.07, 0.74, v + 12, 0.02), 0, 0.105, -0.06));
  // seat block
  k.add('stoneBlack', T(rbox(k, 0.56, 0.24, 0.46, 0.03), 0, 0.26, -0.08));
  k.add('cloth|#4a1016', T(rbox(k, 0.48, 0.05, 0.4, 0.022), 0, 0.395, -0.07));
  k.add('gold', T(box(0.5, 0.012, 0.012), 0, 0.37, 0.14));
  // back: pointed gable slab
  const back = new THREE.Shape();
  back.moveTo(-0.3, 0);
  back.lineTo(0.3, 0);
  back.lineTo(0.3, 0.82);
  back.lineTo(0.12, 0.96);
  back.lineTo(0, 1.12);
  back.lineTo(-0.12, 0.96);
  back.lineTo(-0.3, 0.82);
  back.closePath();
  k.add('stoneBlack', T(extrude(back, 0.12, 0.02, 2, k.seg(1, 2, 2)), 0, 0.37, -0.28));
  // inset cloth panel with an ember sigil
  const panel = new THREE.Shape();
  panel.moveTo(-0.2, 0);
  panel.lineTo(0.2, 0);
  panel.lineTo(0.2, 0.66);
  panel.lineTo(0, 0.86);
  panel.lineTo(-0.2, 0.66);
  panel.closePath();
  k.add('cloth|#3a0c12', T(extrude(panel, 0.02, 0.005, 2, 1), 0, 0.43, -0.215));
  const sig = 0.43 + 0.5;
  k.add('ember', T(torus(0.06, 0.008, 5, 18), 0, sig, -0.2));
  k.add('ember', T(box(0.012, 0.16, 0.008), 0, sig, -0.2));
  k.add('ember', T(box(0.08, 0.012, 0.008), 0, sig - 0.03, -0.2, 0, 0, 0.5));
  // iron framing along the back edges
  const edge: Array<[number, number, number]> = [
    [-0.31, 0.37, -0.21],
    [-0.31, 1.19, -0.21],
    [-0.13, 1.33, -0.21],
    [0, 1.5, -0.21],
    [0.13, 1.33, -0.21],
    [0.31, 1.19, -0.21],
    [0.31, 0.37, -0.21],
  ];
  k.add('blackiron', tube(edge, 0.016, k.seg(12, 24, 36), k.seg(4, 6, 8)));
  // armrests with skull finials
  for (const sx of [-1, 1]) {
    k.add('stoneBlack', T(rbox(k, 0.09, 0.22, 0.44, 0.025), sx * 0.31, 0.49, -0.08));
    k.add('blackiron', T(rbox(k, 0.11, 0.025, 0.46, 0.01), sx * 0.31, 0.61, -0.08));
    addSkull(k, mtx(sx * 0.31, 0.62, 0.12, 0, 0, 0, 0.8));
  }
  // ember spikes fanning from the crown
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = ((i - (n - 1) / 2) / n) * 1.5;
    const len = i === 2 ? 0.34 : 0.22 + r() * 0.06;
    const bx = Math.sin(a) * 0.1;
    const by = 1.38 + Math.cos(a) * 0.05;
    k.push(mtx(bx, by, -0.22, 0, 0, -a));
    k.add('blackiron', T(cyl(0.004, 0.026, len, k.seg(5, 8, 10)), 0, len / 2, 0));
    k.add('emberHot', T(cyl(0.002, 0.008, len * 0.25, 6), 0, len * 0.88, 0));
    k.pop();
  }
  for (const sx of [-1, 1]) {
    k.push(mtx(sx * 0.31, 1.19, -0.22, 0, 0, -sx * 0.5));
    k.add('blackiron', T(cyl(0.003, 0.022, 0.18, k.seg(5, 8, 10)), 0, 0.09, 0));
    k.add('emberHot', T(cyl(0.002, 0.007, 0.05, 6), 0, 0.16, 0));
    k.pop();
  }
  k.pop();
}

// ---------------------------------------------------------------- weapon rack

function buildWeaponRack(k: Kit, L: number, _S: number, v: number) {
  const r = rng(8100 + v * 19 + L);
  const W = Math.min(L * 0.88, 2.6);
  const s = k.seg(5, 8, 10);
  for (const sx of [-1, 1]) {
    k.add('wood', T(rbox(k, 0.065, 0.86, 0.065, 0.014), sx * W / 2, 0.43, 0), { swap: true });
    k.add('wood', T(rbox(k, 0.08, 0.06, 0.4, 0.015), sx * W / 2, 0.03, 0));
    for (const sz of [-1, 1]) k.add('wood', T(rbox(k, 0.04, 0.2, 0.04, 0.01), sx * W / 2, 0.11, sz * 0.09, sz * 0.75), { swap: true });
    k.add('blackiron', T(rbox(k, 0.075, 0.03, 0.075, 0.006), sx * W / 2, 0.66, 0));
  }
  // base slotted rail (two bars) and top rail with pegs
  k.add('wood', T(rbox(k, W, 0.05, 0.04, 0.012), 0, 0.14, 0.05), { uv: 0.9 });
  k.add('wood', T(rbox(k, W, 0.05, 0.04, 0.012), 0, 0.14, -0.05), { uv: 0.9 });
  k.add('wood', T(rbox(k, W, 0.06, 0.05, 0.014), 0, 0.66, -0.09), { uv: 0.9 });
  k.add('wood', T(rbox(k, W + 0.08, 0.04, 0.08, 0.012), 0, 0.88, 0), { uv: 0.9 });
  const n = Math.max(3, Math.floor((W - 0.12) / 0.16));
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.1 + ((W - 0.2) * i) / (n - 1);
    k.add('woodLight', T(cyl(0.008, 0.008, 0.06, 5), x - 0.06, 0.66, -0.04, Math.PI / 2));
    const kind = (i + v + Math.floor(r() * 2)) % 4;
    const lean = -0.1 - r() * 0.06;
    k.push(mtx(x, 0.14, 0, lean, 0, (r() - 0.5) * 0.06));
    if (kind === 0 || kind === 3) {
      // spear / glaive
      k.add('wood', T(cyl(0.011, 0.013, 0.95, s), 0, 0.42, 0), { swap: true });
      const leaf = new THREE.Shape();
      leaf.moveTo(0, 0);
      leaf.quadraticCurveTo(0.03, 0.06, 0, 0.17);
      leaf.quadraticCurveTo(-0.03, 0.06, 0, 0);
      if (kind === 3) {
        // a curved glaive blade instead
        leaf.moveTo(0, 0);
        leaf.quadraticCurveTo(0.06, 0.08, 0.01, 0.22);
        leaf.quadraticCurveTo(-0.02, 0.1, 0, 0);
      }
      k.add('blade', T(extrude(leaf, 0.008, 0.003, 6, 1), 0, 0.88, 0), { uv: 6 });
      k.add('blackiron', T(cyl(0.016, 0.014, 0.04, s), 0, 0.88, 0));
    } else if (kind === 1) {
      // sword, hilt up
      const blade = new THREE.Shape();
      blade.moveTo(-0.022, 0);
      blade.lineTo(0.022, 0);
      blade.lineTo(0.02, -0.5);
      blade.lineTo(0, -0.56);
      blade.lineTo(-0.02, -0.5);
      blade.closePath();
      k.add('blade', T(extrude(blade, 0.008, 0.003, 2, 1), 0, 0.62, 0), { uv: 6 });
      k.add('blackiron', T(rbox(k, 0.13, 0.018, 0.024, 0.006), 0, 0.625, 0));
      k.add('blackiron', T(sphere(0.012, 6, 4), 0.068, 0.63, 0));
      k.add('blackiron', T(sphere(0.012, 6, 4), -0.068, 0.63, 0));
      k.add('leather|#2a1a12', T(cyl(0.012, 0.013, 0.12, s), 0, 0.695, 0));
      k.add('bronze', T(sphere(0.02, 8, 6), 0, 0.765, 0));
    } else {
      // bearded axe
      k.add('wood', T(cyl(0.013, 0.015, 0.75, s), 0, 0.33, 0), { swap: true });
      const head = new THREE.Shape();
      head.moveTo(0, 0.04);
      head.lineTo(0.06, 0.05);
      head.quadraticCurveTo(0.14, 0.09, 0.16, 0.13);
      head.quadraticCurveTo(0.12, 0.0, 0.17, -0.12);
      head.quadraticCurveTo(0.1, -0.06, 0.06, -0.02);
      head.lineTo(0, -0.03);
      head.closePath();
      k.add('blade', T(extrude(head, 0.016, 0.005, 6, 1), 0, 0.62, 0), { uv: 6 });
      k.add('blackiron', T(cyl(0.02, 0.02, 0.08, s), 0, 0.62, 0));
    }
    k.pop();
  }
  // a round shield leaning on one end
  const shx = (v % 2 ? 1 : -1) * (W / 2 - 0.18);
  k.push(mtx(shx, 0.2, 0.17, -0.35, 0, 0));
  k.add('wood', T(cyl(0.19, 0.19, 0.03, k.seg(12, 20, 28)), 0, 0, 0, Math.PI / 2), { uv: 1.4, swap: true });
  k.add('blackiron', T(torus(0.19, 0.012, 5, k.seg(12, 20, 28)), 0, 0, 0));
  k.add('iron', T(sphere(0.05, 12, 8), 0, 0, 0.012, 0, 0, 0, 1, 1, 0.55));
  k.add('bronze', T(torus(0.11, 0.008, 4, 20), 0, 0, 0.017));
  k.pop();
}

// ---------------------------------------------------------------- alchemy bench

const LIQUIDS = ['glow|#6dff8a|1.8', 'glow|#b48cff|2', 'glow|#ffb347|1.8', 'glow|#ff4d6d|1.6'];

function buildAlchemy(k: Kit, L: number, S: number, v: number): FlameSpec[] {
  const r = rng(9900 + v * 23 + L);
  const len = L * 0.9 - 0.04;
  const dep = Math.min(S * 0.6, 0.62);
  const TOP = 0.46;
  const s = k.seg(8, 12, 16);
  const nP = 3;
  for (let i = 0; i < nP; i++) {
    k.add('wood', T(rbox(k, len, 0.05, dep / nP - 0.008, 0.012), 0, TOP - 0.025, -dep / 2 + (dep * (i + 0.5)) / nP), { uv: 0.8 });
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.add('wood', T(rbox(k, 0.06, TOP - 0.05, 0.06, 0.012), sx * (len / 2 - 0.06), (TOP - 0.05) / 2, sz * (dep / 2 - 0.06)), { swap: true });
    // back shelf uprights
    k.add('wood', T(rbox(k, 0.05, 0.42, 0.05, 0.012), sx * (len / 2 - 0.06), TOP + 0.21, -dep / 2 + 0.04), { swap: true });
  }
  k.add('wood', T(rbox(k, len - 0.06, 0.03, dep - 0.1, 0.01), 0, 0.12, 0), { uv: 0.8 }); // lower shelf
  k.add('wood', T(rbox(k, len, 0.03, 0.16, 0.01), 0, TOP + 0.3, -dep / 2 + 0.07), { uv: 0.8 }); // upper shelf
  k.add('wood', T(rbox(k, len, 0.025, 0.12, 0.01), 0, TOP + 0.43, -dep / 2 + 0.05));

  const liquids = [LIQUIDS[v % 4], LIQUIDS[(v + 1) % 4], LIQUIDS[(v + 2) % 4]];
  const flask = (x: number, y: number, z: number, kind: number, liq: string, sc = 1) => {
    k.push(mtx(x, y, z, 0, 0, 0, sc));
    if (kind === 0) {
      k.add('glass', lathe([[0, 0], [0.03, 0.004], [0.05, 0.03], [0.052, 0.05], [0.045, 0.075], [0.018, 0.095], [0.014, 0.15], [0.018, 0.156]], s));
      k.add(liq, lathe([[0, 0.006], [0.028, 0.009], [0.046, 0.03], [0.047, 0.045], [0, 0.045]], s));
      k.add('paint|#a07a4e|0.8|0', T(cyl(0.013, 0.011, 0.025, 6), 0, 0.16, 0));
    } else if (kind === 1) {
      k.add('glass', lathe([[0, 0], [0.045, 0], [0.047, 0.006], [0.016, 0.09], [0.016, 0.13], [0.02, 0.135]], s));
      k.add(liq, lathe([[0, 0.004], [0.042, 0.004], [0.028, 0.045], [0, 0.045]], s));
    } else {
      k.add('glass', T(cyl(0.016, 0.016, 0.11, s), 0, 0.055, 0));
      k.add(liq, T(cyl(0.013, 0.013, 0.06, s), 0, 0.032, 0));
      k.add('waxRed', T(cyl(0.017, 0.017, 0.012, 6), 0, 0.115, 0));
    }
    k.pop();
  };
  // alembic over a blue burner
  const ax = -len / 2 + 0.22;
  k.add('iron', T(torus(0.07, 0.006, 4, 16), ax, TOP + 0.1, 0.02, Math.PI / 2));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.between('iron', { x: ax + Math.cos(a) * 0.07, y: TOP + 0.1, z: 0.02 + Math.sin(a) * 0.07 }, { x: ax + Math.cos(a) * 0.09, y: TOP, z: 0.02 + Math.sin(a) * 0.09 }, (l) => cyl(0.005, 0.005, l, 4));
  }
  k.add('bronze', T(cyl(0.025, 0.03, 0.03, s), ax, TOP + 0.015, 0.02));
  k.add('bronze', T(lathe([[0, 0], [0.06, 0.01], [0.078, 0.05], [0.062, 0.1], [0.028, 0.12], [0.024, 0.15], [0.042, 0.17], [0.03, 0.2], [0, 0.21]], s), ax, TOP + 0.1, 0.02));
  k.add('bronze', tube([[ax + 0.03, TOP + 0.29, 0.02], [ax + 0.15, TOP + 0.3, 0.03], [ax + 0.26, TOP + 0.2, 0.05], [ax + 0.3, TOP + 0.14, 0.05]], 0.007, k.seg(8, 16, 20), 5));
  flask(ax + 0.3, TOP, 0.05, 0, liquids[0], 0.9);
  // flasks across the bench
  let x = ax + 0.42;
  let i = 0;
  while (x < len / 2 - 0.12) {
    if (r() < 0.25) {
      // mortar & pestle
      k.add('stoneDark', T(lathe([[0, 0], [0.05, 0], [0.055, 0.045], [0.046, 0.05], [0.04, 0.014], [0, 0.014]], s), x, TOP, (r() - 0.3) * 0.15));
      k.add('stoneDark', T(cyl(0.008, 0.013, 0.11, 6), x + 0.02, TOP + 0.06, 0, 0, 0, -0.5));
      x += 0.15;
    } else if (r() < 0.2) {
      addClosedBook(k, mtx(x, TOP, 0.06, 0, r() * 0.6, 0), BOOK_COLORS[Math.floor(r() * 5)]);
      x += 0.2;
    } else {
      flask(x, TOP, (r() - 0.4) * dep * 0.5, Math.floor(r() * 3), liquids[i % 3], 0.85 + r() * 0.4);
      x += 0.1 + r() * 0.06;
      i++;
    }
  }
  // shelf jars and vials
  x = -len / 2 + 0.12;
  while (x < len / 2 - 0.1) {
    flask(x, TOP + 0.315, -dep / 2 + 0.07, 2, liquids[Math.floor(r() * 3)], 0.9 + r() * 0.3);
    x += 0.07 + r() * 0.08;
  }
  // lower shelf: clay jars
  for (let j = 0; j < Math.max(2, L * 2); j++) {
    const jx = -len / 2 + 0.15 + j * ((len - 0.3) / Math.max(1, L * 2 - 1));
    k.add('paint|#7a4a2e|0.8|0', T(lathe([[0, 0], [0.04, 0], [0.055, 0.05], [0.045, 0.1], [0.03, 0.11], [0.032, 0.12], [0, 0.12]], s), jx, 0.135, (r() - 0.5) * 0.1));
  }
  return [{ x: ax, y: TOP + 0.032, z: 0.02, w: 0.05, h: 0.07 }];
}

// ---------------------------------------------------------------- cage

function buildCage(k: Kit, S: number, v: number) {
  const r = rng(1300 + v * 7);
  const sc = Math.min(S, 1.5);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const R = 0.33;
  const H = 0.86;
  const bars = k.seg(10, 14, 16);
  const s = k.seg(4, 6, 6);
  k.add('blackiron', T(cyl(R + 0.03, R + 0.04, 0.035, k.seg(12, 20, 28)), 0, 0.0175, 0));
  for (const y of [0.045, 0.45, H]) k.add('blackiron', T(torus(R, y === 0.045 ? 0.018 : 0.012, s, k.seg(16, 24, 32)), 0, y, 0, Math.PI / 2));
  for (let i = 0; i < bars; i++) {
    const a = (i / bars) * Math.PI * 2;
    // the front door bars are bent open in variant 1
    const bend = v === 1 && Math.abs(Math.sin(a / 2 - Math.PI / 4)) < 0.2 ? 0.08 : 0;
    k.add('blackiron', tube([[Math.cos(a) * R, 0.04, Math.sin(a) * R], [Math.cos(a) * (R + bend), 0.45, Math.sin(a) * (R + bend)], [Math.cos(a) * R, H, Math.sin(a) * R]], 0.009, 4, s));
  }
  const arcs = 6;
  for (let i = 0; i < arcs; i++) {
    const a = (i / arcs) * Math.PI * 2;
    const pts: Array<[number, number, number]> = [];
    for (let j = 0; j <= 4; j++) {
      const t = (j / 4) * (Math.PI / 2);
      pts.push([Math.cos(a) * R * Math.cos(t), H + 0.2 * Math.sin(t), Math.sin(a) * R * Math.cos(t)]);
    }
    k.add('blackiron', tube(pts, 0.011, 8, s));
  }
  k.add('blackiron', T(torus(0.04, 0.012, s, 12), 0, H + 0.2, 0, Math.PI / 2));
  k.add('iron', T(torus(0.03, 0.007, s, 12), 0, H + 0.24, 0));
  for (let i = 0; i < 4; i++) k.add('iron', T(torus(0.022, 0.005, 4, 10), 0, H + 0.29 + i * 0.035, 0, 0, (i % 2) * (Math.PI / 2), 0, 1, 1.4, 1));
  // padlock on the door
  k.add('iron', T(rbox(k, 0.05, 0.06, 0.02, 0.008), Math.cos(Math.PI / 2) * R, 0.45, R + 0.02));
  k.add('iron', T(torus(0.018, 0.005, 4, 10, Math.PI), 0, 0.48, R + 0.02));
  // seated skeleton slumped against the back bars
  const bz = -0.12;
  addBone(k, [-0.05, 0.07, bz + 0.02], [0.05, 0.07, bz + 0.02], 0.022); // pelvis
  k.add('bone', T(sphere(0.045, 8, 6), 0, 0.08, bz - 0.01, 0, 0, 0, 1.3, 0.7, 0.8));
  const spine: Array<[number, number, number]> = [
    [0, 0.09, bz - 0.02],
    [0, 0.18, bz - 0.06],
    [0.01, 0.27, bz - 0.08],
    [0.02, 0.34, bz - 0.07],
  ];
  k.add('bone', tube(spine, 0.012, 8, 5));
  for (let i = 0; i < (k.q === 'low' ? 4 : 7); i++) {
    const t = i / 7;
    k.add('bone', T(sphere(0.016, 6, 4), 0.003 + t * 0.017, 0.11 + t * 0.22, bz - 0.04 - t * 0.04));
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.2 + i * 0.035;
    const rr = 0.07 - Math.abs(i - 1.5) * 0.008;
    k.add('bone', T(torus(rr, 0.007, 4, 12, Math.PI * 1.6), 0.012, y, bz - 0.02, Math.PI / 2 + 0.25, 0, Math.PI * 0.7, 1, 0.75, 1));
  }
  addSkull(k, mtx(0.03, 0.36, bz - 0.04, 0.55, 0.3, 0.25, 0.95));
  const arm = v === 2 ? 1 : 0;
  // arms
  addBone(k, [-0.08, 0.32, bz - 0.06], [-0.11, 0.2, bz - 0.0], 0.011);
  addBone(k, [-0.11, 0.2, bz - 0.0], [-0.09, 0.1, bz + 0.08], 0.009);
  if (arm) {
    addBone(k, [0.09, 0.32, bz - 0.06], [0.19, 0.4, bz + 0.05], 0.011);
    addBone(k, [0.19, 0.4, bz + 0.05], [0.26, 0.48, bz + 0.18], 0.009);
  } else {
    addBone(k, [0.09, 0.32, bz - 0.06], [0.12, 0.2, bz + 0.0], 0.011);
    addBone(k, [0.12, 0.2, bz + 0.0], [0.08, 0.09, bz + 0.09], 0.009);
  }
  // legs, knees up
  for (const sx of [-1, 1]) {
    const kx = sx * (0.07 + r() * 0.02);
    addBone(k, [sx * 0.05, 0.07, bz + 0.03], [kx, 0.17, bz + 0.2], 0.014);
    addBone(k, [kx, 0.17, bz + 0.2], [sx * 0.1, 0.03, bz + 0.3], 0.011);
    k.add('bone', T(rbox(k, 0.03, 0.015, 0.06, 0.006), sx * 0.1, 0.045, bz + 0.33));
  }
  k.pop();
}

// ---------------------------------------------------------------- brazier

function buildBrazier(k: Kit, S: number, v: number) {
  const r = rng(1500 + v * 3);
  const sc = Math.min(S, 1.6);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const s = k.seg(12, 20, 28);
  // bowl with a lip, inside and out
  k.add('blackiron', lathe([[0, 0.42], [0.08, 0.425], [0.17, 0.46], [0.24, 0.53], [0.27, 0.58], [0.3, 0.6], [0.29, 0.615], [0.255, 0.6], [0.22, 0.56], [0.15, 0.5], [0, 0.48]], s));
  // decorative rim notches
  const notches = k.seg(6, 10, 12);
  for (let i = 0; i < notches; i++) {
    const a = (i / notches) * Math.PI * 2;
    k.add('blackiron', T(rbox(k, 0.04, 0.05, 0.02, 0.006), Math.cos(a) * 0.29, 0.625, Math.sin(a) * 0.29, 0, -a + Math.PI / 2, 0));
  }
  // legs with scroll feet
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const P = (rr: number, y: number): [number, number, number] => [c * rr, y, sn * rr];
    k.add('blackiron', tube([P(0.14, 0.47), P(0.2, 0.36), P(0.2, 0.2), P(0.25, 0.06), P(0.31, 0.03), P(0.33, 0.06), P(0.3, 0.08)], 0.016, k.seg(10, 20, 28), k.seg(4, 6, 8)));
    k.add('blackiron', T(sphere(0.026, 8, 6), ...P(0.2, 0.28)));
  }
  k.add('blackiron', T(torus(0.2, 0.01, 4, k.seg(12, 20, 28)), 0, 0.24, 0, Math.PI / 2));
  // heaped coals: dark lumps with glowing ones between
  const n = k.seg(8, 14, 18);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.2;
    const y = 0.53 + (0.2 - d) * 0.35 + r() * 0.02;
    k.add(i % 3 === 0 ? 'ember' : 'coal', T(rock(i + v * 31, 0.035 + r() * 0.025, 0, 0.3), Math.cos(a) * d, y, Math.sin(a) * d));
  }
  k.add('emberDim', T(sphere(0.21, 12, 6, ), 0, 0.53, 0, 0, 0, 0, 1, 0.25, 1));
  k.pop();
  const flames: FlameSpec[] = [
    { x: 0, y: 0.58 * sc, z: 0, w: 0.26 * sc, h: 0.5 * sc },
    { x: 0.08 * sc, y: 0.57 * sc, z: 0.05 * sc, w: 0.16 * sc, h: 0.3 * sc },
    { x: -0.07 * sc, y: 0.57 * sc, z: -0.06 * sc, w: 0.15 * sc, h: 0.28 * sc },
  ];
  return { flames, light: new THREE.Vector3(0, 0.85 * sc, 0) };
}

// ---------------------------------------------------------------- pillar

function flutedShaft(k: Kit, r0: number, r1: number, h: number, seed: number): THREE.BufferGeometry {
  const radial = k.seg(16, 48, 72);
  const g = new THREE.CylinderGeometry(1, 1, h, radial, k.seg(2, 8, 10), true);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const t = (y + h / 2) / h;
    const ang = Math.atan2(z, x);
    let rad = (r0 + (r1 - r0) * t) * (1 + 0.035 * Math.sin(t * Math.PI));
    if (k.q !== 'low') rad *= 1 - 0.075 * Math.pow(0.5 + 0.5 * Math.cos(ang * 16), 0.6);
    rad *= 1 + (vnoise(Math.cos(ang) * 3 + seed, y * 5, Math.sin(ang) * 3) - 0.5) * 0.06;
    p.setXYZ(i, Math.cos(ang) * rad, y, Math.sin(ang) * rad);
  }
  g.computeVertexNormals();
  return g;
}

function buildPillar(k: Kit, S: number, v: number) {
  const sc = Math.min(S, 2);
  const H = WALL_HEIGHT + 0.3;
  k.push(mtx(0, 0, 0, 0, 0, 0, sc, 1, sc));
  const s = k.seg(12, 24, 36);
  k.add('stoneWarm', T(chipBlock(k, 0.62, 0.1, 0.62, v + 21, 0.02), 0, 0.05, 0));
  k.add('stonePale', lathe([[0.28, 0.1], [0.285, 0.115], [0.275, 0.135], [0.235, 0.145], [0.225, 0.165], [0.24, 0.182], [0.215, 0.2], [0.2, 0.2]], s));
  k.add('stonePale', T(flutedShaft(k, 0.2, 0.18, 1.0, v * 3.7), 0, 0.7, 0), { uv: 1.8 });
  k.add('stonePale', lathe([[0.17, 1.2], [0.19, 1.205], [0.192, 1.225], [0.18, 1.235], [0.21, 1.26], [0.26, 1.3], [0.285, 1.33], [0.2, 1.35]], s));
  k.add('stoneWarm', T(chipBlock(k, 0.58, 0.1, 0.58, v + 22, 0.02), 0, H - 0.05, 0));
  if (v === 1) {
    // an iron band with a hanging ring
    k.add('blackiron', T(cyl(0.205, 0.205, 0.03, s, true), 0, 0.85, 0));
    k.add('iron', T(torus(0.05, 0.008, 5, 14), 0, 0.79, 0.21));
  }
  if (v === 2) {
    // fallen chunks at the foot
    const r = rng(41 + v);
    for (let i = 0; i < 3; i++) {
      const a = r() * Math.PI * 2;
      k.add('stonePale', T(rock(i + 5, 0.035 + r() * 0.03, 0, 0.35), Math.cos(a) * 0.38, 0.02, Math.sin(a) * 0.38));
    }
  }
  k.pop();
}

// ---------------------------------------------------------------- rubble

function buildRubble(k: Kit, L: number, S: number, v: number) {
  const r = rng(1700 + v * 59 + L * 3 + S);
  const W = L * 0.85;
  const D = S * 0.85;
  // dust mound
  k.add('stone|#7d766b', T(rock(v + 1, 0.5, k.seg(1, 2, 3), 0.25), 0, -0.02, 0, 0, 0, 0, W * 0.75, 0.16, D * 0.75));
  // masonry blocks
  const nb = Math.round((k.seg(5, 7, 8) * W * D) / 0.7);
  for (let i = 0; i < nb; i++) {
    const w = 0.16 + r() * 0.16;
    const h = 0.08 + r() * 0.08;
    const d = 0.12 + r() * 0.12;
    const x = (r() - 0.5) * W * 0.75;
    const z = (r() - 0.5) * D * 0.75;
    const centre = 1 - Math.min(1, Math.hypot(x / (W / 2), z / (D / 2)));
    const y = h * 0.4 + centre * 0.1 + r() * 0.03;
    k.add(r() < 0.5 ? 'stone' : 'stoneWarm', T(chipBlock(k, w, h, d, i * 7 + v, 0.03), x, y, z, (r() - 0.5) * 0.7, r() * Math.PI, (r() - 0.5) * 0.7));
  }
  // a broken column drum
  if (v !== 1) {
    k.add('stonePale', T(flutedShaft(k, 0.16, 0.16, 0.32, v), (r() - 0.5) * W * 0.3, 0.13, (r() - 0.5) * D * 0.3, 0, r() * Math.PI, Math.PI / 2 + 0.1), { uv: 1.8 });
  }
  // a beam
  if (v === 1) k.add('wood', T(rbox(k, W * 0.8, 0.08, 0.09, 0.01), 0, 0.12, 0, 0.1, 0.5, 0.15));
  // gravel
  const ng = k.seg(8, 18, 26);
  for (let i = 0; i < ng; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.2 + r() * 0.3;
    k.add('stoneWarm', T(rock(i + 100 + v, 0.02 + r() * 0.025, 0, 0.35), Math.cos(a) * d * W, 0.01, Math.sin(a) * d * D));
  }
}

// ---------------------------------------------------------------- well

function buildWell(k: Kit, S: number, v: number) {
  const r = rng(1900 + v * 11);
  const sc = Math.min(S, 1.8);
  k.push(mtx(0, 0, 0, 0, 0, 0, sc));
  const n = k.seg(8, 11, 13);
  const R = 0.36;
  for (let c = 0; c < 2; c++) {
    for (let i = 0; i < n; i++) {
      const a = ((i + c * 0.5) / n) * Math.PI * 2;
      const len = ((Math.PI * 2 * R) / n) * 0.97;
      const mat = r() < 0.3 ? 'stoneWarm' : 'stone';
      k.add(mat, T(chipBlock(k, len, 0.15, 0.13, i * 5 + c + v * 50, 0.025), Math.cos(a) * R, 0.075 + c * 0.155, Math.sin(a) * R, 0, -a + Math.PI / 2, 0));
    }
  }
  // inner liner (seen from inside) and dark water
  k.add('stoneBlack', flip(T(cyl(0.3, 0.3, 0.3, 16, true), 0, 0.17, 0)));
  k.add('water', T(new THREE.CircleGeometry(0.3, k.seg(12, 20, 28)), 0, 0.2, 0, -Math.PI / 2), { uv: 2 });
  // coping ring, faceted stones
  const cop = lathe([[0.28, 0.31], [0.28, 0.355], [0.3, 0.375], [0.43, 0.375], [0.45, 0.355], [0.45, 0.31]], n * 2).toNonIndexed();
  cop.computeVertexNormals();
  k.add('stonePale', cop);
  // winch frame and a small plank roof
  for (const sx of [-1, 1]) {
    k.add('wood', T(rbox(k, 0.07, 0.98, 0.07, 0.014), sx * 0.47, 0.49, 0), { swap: true });
    k.add('wood', T(rbox(k, 0.07, 0.28, 0.05, 0.01), sx * 0.47, 0.12, 0.08, 0.5), { swap: true });
  }
  k.add('wood', T(rbox(k, 1.04, 0.07, 0.08, 0.014), 0, 0.98, 0), { uv: 0.9 });
  for (const sz of [-1, 1]) {
    k.add('woodRed', T(rbox(k, 1.12, 0.025, 0.34, 0.008), 0, 1.07, sz * 0.14, sz * 0.55), { uv: 1.3 });
  }
  k.add('wood', T(rbox(k, 1.14, 0.05, 0.05, 0.012), 0, 1.15, 0));
  // drum with rope coils and crank
  k.add('wood', T(cyl(0.045, 0.045, 0.86, 10), 0, 0.72, 0, 0, 0, Math.PI / 2), { swap: true });
  for (let i = 0; i < 7; i++) k.add('rope', T(torus(0.05, 0.009, 4, 12), -0.12 + i * 0.022, 0.72, 0, 0, Math.PI / 2, 0));
  k.add('iron', T(cyl(0.012, 0.012, 0.12, 6), 0.55, 0.72, 0, 0, 0, Math.PI / 2));
  k.add('iron', T(box(0.02, 0.15, 0.02), 0.6, 0.66, 0));
  k.add('wood', T(cyl(0.014, 0.014, 0.1, 6), 0.65, 0.59, 0, 0, 0, Math.PI / 2));
  // rope to a hanging bucket
  k.add('rope', T(cyl(0.007, 0.007, 0.2, 5), 0, 0.6, 0.0));
  k.push(mtx(0, 0.4, 0));
  const s = k.seg(8, 12, 16);
  k.add('wood', lathe([[0, 0], [0.06, 0], [0.07, 0.1], [0.064, 0.1], [0.055, 0.012], [0, 0.012]], s), { swap: true });
  k.add('blackiron', T(torus(0.066, 0.005, 4, s), 0, 0.02, 0, Math.PI / 2));
  k.add('blackiron', T(torus(0.07, 0.005, 4, s), 0, 0.085, 0, Math.PI / 2));
  k.add('iron', T(torus(0.07, 0.004, 4, 12, Math.PI), 0, 0.1, 0));
  k.pop();
  // moss tufts at the base
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    k.add('paint|#3d4a24|0.95|0', T(rock(i + 70, 0.04, 0, 0.4), Math.cos(a) * 0.43, 0.01, Math.sin(a) * 0.43, 0, 0, 0, 1.3, 0.35, 1.3));
  }
  k.pop();
}

// ================================================================ door

/** Opening of a doorway: rectangle up to 0.78 with a segmental arch to 0.92. */
function archPath(sh: THREE.Path | THREE.Shape, hw: number, spring: number, rise: number, ccw: boolean) {
  const R = (hw * hw + rise * rise) / (2 * rise);
  const cy = spring + rise - R;
  const a0 = Math.atan2(spring - cy, hw);
  sh.absarc(0, cy, R, ccw ? a0 : Math.PI - a0, ccw ? Math.PI - a0 : a0, !ccw);
}

export function createDoor(secret: boolean, quality: Quality): DoorProp {
  const root = new THREE.Group();
  root.name = secret ? 'secret_door' : 'door';
  const moving = new THREE.Group();
  root.add(moving);
  const owned: Array<{ dispose(): void }> = [];
  let state = 0;
  let target = 0;
  if (secret) {
    const c = cached('secret_door', quality, (k) => {
      const g = box(1.0, WALL_HEIGHT, WALL_THICKNESS + 0.004);
      g.translate(0, WALL_HEIGHT / 2, 0);
      // world-like wall UVs: 1 unit = 0.5 repeat, matching the wall's block size
      k.add('wall', g, { uv: 0.5 });
      // hairline seams of a hidden leaf, faintly proud
      for (const sz of [-1, 1]) {
        const z = sz * (WALL_THICKNESS / 2 + 0.003);
        k.add('soot', T(box(0.008, 0.86, 0.004), -0.4, 0.43, z));
        k.add('soot', T(box(0.008, 0.86, 0.004), 0.4, 0.43, z));
        k.add('soot', T(box(0.81, 0.008, 0.004), 0, 0.86, z));
        k.add('emberDim', T(torus(0.035, 0.004, 4, 16), 0, 0.55, z), { shadow: false });
        k.add('emberDim', T(box(0.004, 0.05, 0.004), 0, 0.55, z));
      }
    });
    instance(c.parts, moving);
  } else {
    const c = cached('door', quality, (k) => {
      // jambs: stacked blocks of varied size, standing proud of the wall
      const D = 0.22;
      const heights = [0.27, 0.25, 0.26];
      for (const sx of [-1, 1]) {
        let y = 0;
        heights.forEach((h, i) => {
          const wide = (i + (sx > 0 ? 1 : 0)) % 2 === 0;
          const w = wide ? 0.2 : 0.16;
          k.add('stoneWarm', T(chipBlock(k, w, h - 0.008, D, i * 3 + sx * 7, 0.018), sx * (0.45 + w / 2), y + h / 2, 0));
          y += h;
        });
      }
      // arch head with a keystone
      const head = new THREE.Shape();
      head.moveTo(-0.62, 0.78);
      head.lineTo(-0.45, 0.78);
      archPath(head, 0.45, 0.78, 0.14, false);
      head.lineTo(0.62, 0.78);
      head.lineTo(0.62, WALL_HEIGHT);
      head.lineTo(-0.62, WALL_HEIGHT);
      head.closePath();
      k.add('stoneWarm', extrude(head, D, 0.015, k.seg(8, 16, 24), k.seg(1, 2, 3)));
      // voussoir joints scored into the head
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        const a = Math.PI / 2 - i * 0.22;
        for (const sz of [-1, 1]) {
          k.add('soot', T(box(0.006, 0.17, 0.004), Math.cos(a) * 0.88, 0.127 + Math.sin(a) * 0.88, sz * (D / 2 + 0.001), 0, 0, a - Math.PI / 2));
        }
      }
      k.add('stonePale', T(chipBlock(k, 0.15, 0.22, D + 0.05, 99, 0.012), 0, 1.0, 0));
      k.add('stoneDark', T(rbox(k, 1.0, 0.03, D + 0.02, 0.01), 0, 0.012, 0));
      // ember rune on the keystone
      for (const sz of [-1, 1]) {
        k.add('emberDim', T(box(0.01, 0.08, 0.004), 0, 1.0, sz * ((D + 0.05) / 2 + 0.002)));
        k.add('emberDim', T(box(0.05, 0.008, 0.004), 0, 1.02, sz * ((D + 0.05) / 2 + 0.002), 0, 0, 0.5));
      }
    });
    instance(c.parts, root);
    const leaf = cached('door_leaf', quality, (k) => {
      // leaf in hinge space: hinge axis at x = 0, leaf spans x 0.01..0.89, closed in the wall plane
      const sh = new THREE.Shape();
      sh.moveTo(-0.44, 0.012);
      sh.lineTo(0.44, 0.012);
      sh.lineTo(0.44, 0.78);
      archPath(sh, 0.44, 0.78, 0.13, true);
      sh.lineTo(-0.44, 0.012);
      const g = extrude(sh, 0.06, 0.008, k.seg(8, 16, 24), 1);
      g.translate(0.45, 0, -0.04);
      k.add('wood', g, { swap: true, uv: 1.1 });
      // iron straps with strap-hinge knuckles, studs, ring pull and lock plate
      for (const y of [0.14, 0.44, 0.72]) {
        k.add('blackiron', T(rbox(k, 0.8, 0.05, 0.075, 0.008), 0.43, y, -0.04));
        k.add('blackiron', T(cyl(0.022, 0.022, 0.08, 8), 0.0, y, -0.04));
        for (let i = 0; i < 5; i++) {
          for (const sz of [-1, 1]) k.add('iron', T(sphere(0.011, 6, 4), 0.12 + i * 0.16, y, -0.04 + sz * 0.04, 0, 0, 0, 1, 1, 0.6));
        }
      }
      for (const sz of [-1, 1]) {
        k.add('blackiron', T(rbox(k, 0.08, 0.12, 0.012, 0.004), 0.76, 0.5, -0.04 + sz * 0.036));
        k.add('iron', T(torus(0.04, 0.007, 5, 14), 0.76, 0.42, -0.04 + sz * 0.05));
        k.add('soot', T(box(0.012, 0.03, 0.004), 0.76, 0.53, -0.04 + sz * 0.043));
      }
    });
    const pivot = new THREE.Group();
    pivot.position.set(-0.45, 0, 0.04);
    instance(leaf.parts, pivot);
    moving.add(pivot);
  }
  const apply = () => {
    const e = ease(state);
    if (secret) {
      moving.position.y = -e * (WALL_HEIGHT + 0.02);
      moving.visible = state < 0.999;
    } else {
      // 85°, nearly flat open: a side wall often starts at the jamb (a corridor, a room corner),
      // and a leaf opened past 90° swings into it
      moving.children[0].rotation.y = -e * ((85 * Math.PI) / 180);
    }
  };
  apply();
  return {
    root,
    setOpen(open: boolean) {
      target = open ? 1 : 0;
    },
    update(dt: number) {
      if (state === target) return;
      const step = dt / (secret ? 0.9 : 0.6);
      state = target > state ? Math.min(target, state + step) : Math.max(target, state - step);
      apply();
    },
    dispose() {
      owned.forEach((o) => o.dispose());
      root.removeFromParent();
    },
  };
}

// ================================================================ chest

export function createChest(relic: boolean, quality: Quality): ChestProp & { light: LightAnchor } {
  const W = 0.56;
  const D = 0.36;
  const BH = 0.25;
  const wood = relic ? 'woodRed' : 'wood';
  const band = relic ? 'blackiron' : 'iron';
  const trim = relic ? 'gold' : 'blackiron';
  const lidProfile = () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(-D, 0);
    sh.absellipse(-D / 2, 0, D / 2, 0.11, Math.PI, 0, true, 0);
    sh.closePath();
    return sh;
  };
  const body = cached(`chest:${relic ? 1 : 0}`, quality, (k) => {
    k.add(wood, T(rbox(k, W, BH, D, 0.02), 0, BH / 2 + 0.02, 0), { uv: 1.3 });
    for (const sx of [-1, 1]) {
      k.add(band, T(rbox(k, 0.05, BH + 0.012, D + 0.014, 0.006), sx * 0.17, BH / 2 + 0.02, 0));
      for (const sz of [-1, 1]) {
        k.add(trim, T(rbox(k, 0.06, BH + 0.016, 0.06, 0.008), sx * (W / 2 - 0.02), BH / 2 + 0.02, sz * (D / 2 - 0.02)));
        k.add(trim, T(rbox(k, 0.07, 0.03, 0.07, 0.01), sx * (W / 2 - 0.03), 0.015, sz * (D / 2 - 0.03)));
      }
      k.add('iron', T(torus(0.035, 0.007, 5, 12, Math.PI), sx * (W / 2 + 0.012), BH - 0.02, 0, Math.PI, Math.PI / 2, 0));
    }
    k.add(trim, T(rbox(k, 0.09, 0.1, 0.014, 0.006), 0, BH - 0.03, D / 2 + 0.008));
    k.add('soot', T(box(0.014, 0.03, 0.004), 0, BH - 0.04, D / 2 + 0.016));
    if (relic) {
      for (const sx of [-1, 0, 1]) {
        if (sx === 0) continue;
        k.add('ember', T(box(0.01, 0.09, 0.004), sx * 0.09, BH / 2 + 0.02, D / 2 + 0.003));
        k.add('ember', T(box(0.05, 0.008, 0.004), sx * 0.09, BH / 2 + 0.04, D / 2 + 0.003, 0, 0, sx * 0.6));
        k.add('ember', T(torus(0.02, 0.004, 4, 12), sx * 0.09, BH / 2 - 0.02, D / 2 + 0.003));
      }
    }
    // the hoard: a heaped mound with coins and a gem
    k.add('coins', T(sphere(0.2, 16, 8, ), 0, BH + 0.0, 0, 0, 0, 0, 1.25, 0.28, 0.75));
    const r = rng(relic ? 7 : 3);
    for (let i = 0; i < k.seg(8, 18, 26); i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 0.16;
      const x = Math.cos(a) * d * 1.3;
      const z = Math.sin(a) * d * 0.7;
      const y = BH + 0.054 * Math.sqrt(Math.max(0, 1 - (x / 0.25) ** 2 - (z / 0.15) ** 2)) + 0.003;
      k.add('coins', T(cyl(0.018, 0.018, 0.005, 8), x, y, z, (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8));
    }
    k.add(relic ? 'glow|#b48cff|2.2' : 'glow|#ff4d6d|1.6', T(new THREE.OctahedronGeometry(0.025, 0), 0.06, BH + 0.065, 0.02, 0.4, 0.2, 0));
  });
  const lid = cached(`chest_lid:${relic ? 1 : 0}`, quality, (k) => {
    // lid space: hinge at origin (back top edge), closed lid extends towards +Z
    const g = extrude(lidProfile(), W, 0.012, k.seg(6, 12, 16), 1);
    g.rotateY(Math.PI / 2);
    k.add(wood, g, { uv: 1.3 });
    for (const sx of [-1, 1]) {
      const bandG = extrude(lidProfile(), 0.05, 0.004, k.seg(6, 12, 16), 1);
      bandG.scale(1.04, 1.12, 1);
      bandG.rotateY(Math.PI / 2);
      bandG.translate(sx * 0.17, -0.002, -0.007);
      k.add(band, bandG);
      const edge = extrude(lidProfile(), 0.04, 0.004, k.seg(6, 12, 16), 1);
      edge.scale(1.04, 1.1, 1);
      edge.rotateY(Math.PI / 2);
      edge.translate(sx * (W / 2 - 0.02), -0.002, -0.007);
      k.add(trim, edge);
    }
    k.add(trim, T(rbox(k, 0.06, 0.07, 0.012, 0.005), 0, -0.01, D + 0.01));
    if (relic) {
      k.add('ember', T(torus(0.035, 0.005, 4, 16), 0, 0.085, D / 2 + 0.03, -0.75, 0, 0));
      k.add('ember', T(box(0.008, 0.06, 0.004), 0, 0.085, D / 2 + 0.03, -0.75, 0, 0));
    }
  });
  const root = new THREE.Group();
  root.name = relic ? 'relic_chest' : 'chest';
  instance(body.parts, root);
  const pivot = new THREE.Group();
  pivot.position.set(0, BH + 0.02, -D / 2);
  instance(lid.parts, pivot);
  root.add(pivot);
  const glowColor = relic ? '#ffb347' : '#ffcf73';
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex('rgba(255,255,255,1)'),
    color: glowColor,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(relic ? 0.9 : 0.7);
  glow.position.set(0, BH + 0.2, 0.02);
  glow.renderOrder = 10;
  root.add(glow);
  excludeFromOverride(glow);
  const light: LightAnchor = {
    position: new THREE.Vector3(0, BH + 0.3, 0),
    color: relic ? 0xffa040 : 0xffc66a,
    intensity: 0,
    flicker: 0.15,
  };
  const peak = relic ? 1.8 : 1.1;
  let state = 0;
  let target = 0;
  const apply = (t: number) => {
    const e = ease(state);
    pivot.rotation.x = -e * 1.95;
    const pulse = relic ? 0.85 + 0.15 * Math.sin(t * 2.2) : 1;
    glowMat.opacity = e * (relic ? 0.55 : 0.4) * pulse;
    glow.visible = e > 0.01;
    light.intensity = e * peak * pulse;
  };
  apply(0);
  return {
    root,
    light,
    setOpen(open: boolean) {
      target = open ? 1 : 0;
    },
    update(dt: number, t: number) {
      if (state !== target) {
        const step = dt / 0.7;
        state = target > state ? Math.min(target, state + step) : Math.max(target, state - step);
      }
      if (state > 0) apply(t);
    },
    dispose() {
      glowMat.dispose();
      root.removeFromParent();
    },
  };
}

// ================================================================ holes (pit, stairs)

/** Depth punch over an opening of half-size `hs` at y = +0.002 (drawn after the board). */
function addPunch(k: Kit, hs: number) {
  const g = new THREE.PlaneGeometry(hs * 2, hs * 2);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.002, 0);
  k.add('punch', g, { order: PUNCH_ORDER, shadow: false });
}

/** Stone lip around an opening of half-size `hs`, outer half-size `os`. */
function addLip(k: Kit, hs: number, os: number, top: number, mat: string, seed: number, chipped = true) {
  const t = os - hs;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const len = 2 * os - (chipped ? 0.01 : 0);
    const g = chipped ? chipBlock(k, len, top, t, seed + i, 0.015) : rbox(k, len, top, t, 0.012);
    // place on side i, rotated so its length runs along the side
    const off = hs + t / 2;
    const x = Math.sin(a) * off;
    const z = Math.cos(a) * off;
    k.add(mat, T(g, x, top / 2 - 0.004, z, 0, a, 0));
  }
}

export function createTrap(type: TrapType): Prop {
  const quality: Quality = 'medium';
  switch (type) {
    case 'pit': {
      const HS = 0.4;
      const DEPTH = 0.62;
      const c = cached('trap_pit', quality, (k) => {
        const shade: Shade = (_x, y) => {
          const t = Math.min(1, Math.max(0, -y / DEPTH));
          const v = 0.8 * (1 - t) ** 1.2 + 0.14;
          return [v, v * 0.95, v * 0.9];
        };
        const o = { order: INTERIOR_ORDER, shade, shadow: false };
        addPunch(k, HS);
        addLip(k, HS, 0.5, 0.045, 'stoneDark', 3);
        // inner walls, seen from inside
        const walls = flip(T(new THREE.BoxGeometry(HS * 2, DEPTH, HS * 2, 2, 3, 2), 0, -DEPTH / 2, 0));
        k.add('pitStone', walls, o);
        // floor spikes, darkened bones
        const r = rng(5);
        const spikes = 16;
        for (let i = 0; i < spikes; i++) {
          const gx = ((i % 4) - 1.5) * 0.18 + (r() - 0.5) * 0.05;
          const gz = (Math.floor(i / 4) - 1.5) * 0.18 + (r() - 0.5) * 0.05;
          const h = 0.18 + r() * 0.12;
          k.add('pitStone', T(cyl(0.002, 0.022, h, 6), gx, -DEPTH + h / 2, gz, (r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25), o);
        }
        for (let i = 0; i < 3; i++) {
          const a = r() * Math.PI * 2;
          k.add('pitStone', T(cyl(0.012, 0.012, 0.2, 6), Math.cos(a) * 0.2, -DEPTH + 0.02, Math.sin(a) * 0.2, Math.PI / 2, a, 0), o);
        }
      });
      const b = shell(c.parts, 'trap_pit');
      return finish(b);
    }
    case 'spear': {
      const c = cached('trap_spear', quality, (k) => {
        k.add('stoneDark', T(chipBlock(k, 0.86, 0.03, 0.86, 8, 0.01), 0, 0.012, 0));
        k.add('blackiron', T(rbox(k, 0.88, 0.02, 0.03, 0.006), 0, 0.025, 0.43));
        k.add('blackiron', T(rbox(k, 0.88, 0.02, 0.03, 0.006), 0, 0.025, -0.43));
        k.add('blackiron', T(rbox(k, 0.03, 0.02, 0.88, 0.006), 0.43, 0.025, 0));
        k.add('blackiron', T(rbox(k, 0.03, 0.02, 0.88, 0.006), -0.43, 0.025, 0));
        const r = rng(9);
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 3; col++) {
            const x = (col - 1) * 0.26;
            const z = (row - 1) * 0.26;
            k.add('void', T(box(0.16, 0.004, 0.04), x, 0.029, z));
            for (const dx of [-0.04, 0.04]) {
              const h = 0.12 + r() * 0.08;
              const tip = new THREE.Shape();
              tip.moveTo(-0.018, 0);
              tip.lineTo(0.018, 0);
              tip.lineTo(0, h);
              tip.closePath();
              k.add('blade', T(extrude(tip, 0.008, 0.002, 1, 1), x + dx, 0.02, z, 0, (r() - 0.5) * 0.4, (r() - 0.5) * 0.15), { uv: 6 });
              if (r() < 0.3) k.add('blood', T(box(0.03, 0.03, 0.01), x + dx, 0.03 + h * 0.3, z));
            }
          }
        }
      });
      return finish(shell(c.parts, 'trap_spear'));
    }
    case 'glyph': {
      const root = new THREE.Group();
      root.name = 'trap_glyph';
      const scorchGeo = cachedGeo('decal:0.98', () => flatQuad(0.98));
      const glyphGeo = cachedGeo('decal:0.9', () => flatQuad(0.9));
      const scorchMat = own(
        'scorchMat',
        () =>
          new THREE.MeshBasicMaterial({
            map: scorchTexture(),
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          })
      );
      const scorch = new THREE.Mesh(scorchGeo, scorchMat);
      scorch.position.y = 0.003;
      scorch.receiveShadow = true;
      root.add(scorch);
      const glyphMat = new THREE.MeshBasicMaterial({
        map: glyphTexture(),
        color: new THREE.Color('#ff6a24').multiplyScalar(2.2),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const glyph = new THREE.Mesh(glyphGeo, glyphMat);
      glyph.position.y = 0.006;
      glyph.renderOrder = 2;
      root.add(glyph);
      excludeFromOverride(glyph);
      const base = new THREE.Color('#ff6a24');
      const hot = new THREE.Color('#ffb347');
      return {
        root,
        update(_dt: number, t: number) {
          const p = motionReduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.1);
          glyphMat.color.copy(base).lerp(hot, p * 0.5).multiplyScalar(1.6 + p * 1.4);
          glyph.rotation.y = motionReduced ? 0 : t * 0.08;
        },
        dispose() {
          glyphMat.dispose();
          root.removeFromParent();
        },
      };
    }
  }
}

const GEO_SINGLE = new Map<string, THREE.BufferGeometry>();
export function cachedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = GEO_SINGLE.get(key);
  if (!g) {
    g = make();
    GEO_SINGLE.set(key, g);
  }
  return g;
}

export function flatQuad(size: number, w = size): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, size);
  g.rotateX(-Math.PI / 2);
  return g;
}

let motionReduced = false;
/** Reduced motion for props: no glyph spin/pulse, slower crystals, still banners, calmer flames. */
export function setPropsReducedMotion(reduced: boolean) {
  motionReduced = reduced;
}
export function propsReducedMotion() {
  return motionReduced;
}

// ================================================================ ward altar

export function createAltar(): AltarProp & { light: LightAnchor } {
  const quality: Quality = 'high';
  const c = cached('ward_altar', quality, (k) => {
    const pts: Array<[number, number]> = [
      [0, 0],
      [0.44, 0],
      [0.44, 0.07],
      [0.38, 0.08],
      [0.38, 0.14],
      [0.3, 0.15],
      [0.27, 0.18],
      [0.26, 0.58],
      [0.3, 0.6],
      [0.35, 0.64],
      [0.35, 0.7],
      [0.2, 0.72],
      [0, 0.72],
    ];
    const g = lathe(pts, 8, Math.PI / 8).toNonIndexed();
    g.computeVertexNormals();
    k.add('stoneDark', g, { uv: 2 });
    // dark channels around the shaft faces
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + Math.PI / 8;
      const ap = 0.26 * Math.cos(Math.PI / 8);
      k.add('stoneBlack', T(box(0.15, 0.36, 0.01), Math.sin(a) * ap, 0.38, Math.cos(a) * ap, 0, a, 0));
    }
    // three blackiron prongs cradling the crystal
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const P = (rr: number, y: number): [number, number, number] => [Math.cos(a) * rr, y, Math.sin(a) * rr];
      k.add('blackiron', tube([P(0.2, 0.7), P(0.23, 0.8), P(0.19, 0.9), P(0.14, 0.95)], 0.014, 12, 6));
      k.add('blackiron', T(sphere(0.022, 8, 6), ...P(0.14, 0.95)));
    }
  });
  // runes: own geometry cache, own animated material
  const runes = cached('ward_runes', quality, (k) => {
    const r = rng(2024);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 4;
      const ap = 0.26 * Math.cos(Math.PI / 8) + 0.007;
      k.push(mtx(Math.sin(a) * ap, 0.38, Math.cos(a) * ap, 0, a, 0));
      k.add('glow|#ffffff|1', T(box(0.012, 0.2, 0.004), 0, 0, 0));
      const n = 2 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) {
        const y = (r() - 0.5) * 0.16;
        const side = r() < 0.5 ? -1 : 1;
        k.add('glow|#ffffff|1', T(box(0.008, 0.06, 0.004), side * 0.02, y, 0, 0, 0, side * (0.5 + r() * 0.5)));
      }
      k.pop();
    }
    // top ring of runes
    k.add('glow|#ffffff|1', T(torus(0.27, 0.006, 4, 32), 0, 0.705, 0, Math.PI / 2));
  });
  const root = new THREE.Group();
  root.name = 'ward_altar';
  instance(c.parts, root);
  const runeMat = new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color('#b48cff'), emissiveIntensity: 1.5, roughness: 0.4 });
  for (const p of runes.parts) {
    const m = new THREE.Mesh(p.geo, runeMat);
    m.matrixAutoUpdate = false;
    root.add(m);
  }
  const crystalGeo = cachedGeo('ward_crystal', () => {
    const g = new THREE.OctahedronGeometry(0.11, 0);
    g.scale(0.75, 1.9, 0.75);
    return g;
  });
  const shardGeo = cachedGeo('ward_shard', () => {
    const g = new THREE.OctahedronGeometry(0.03, 0);
    g.scale(0.6, 1.6, 0.6);
    return g;
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#2a1840',
    emissive: new THREE.Color('#b48cff'),
    emissiveIntensity: 1.8,
    roughness: 0.12,
    metalness: 0.2,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });
  const float = new THREE.Group();
  float.position.set(0, 1.02, 0);
  root.add(float);
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  float.add(crystal);
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(shardGeo, crystalMat);
    float.add(s);
    shards.push(s);
  }
  const haloMat = new THREE.SpriteMaterial({
    map: glowTex('rgba(255,255,255,1)'),
    color: '#b48cff',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(0.75);
  halo.renderOrder = 10;
  float.add(halo);
  excludeFromOverride(halo);
  excludeFromOverride(crystal);
  const light: LightAnchor = { position: new THREE.Vector3(0, 1.02, 0), color: 0xb48cff, intensity: 1.6, flicker: 0.6 };
  const violet = new THREE.Color('#b48cff');
  const blue = new THREE.Color('#7fb8ff');
  const tmp = new THREE.Color();
  let sealed = false;
  let mix = 0;
  const apply = (t: number) => {
    const m = ease(mix);
    tmp.copy(violet).lerp(blue, m);
    const calm = motionReduced ? 0.3 : 1;
    const unstable = (1 - m) * calm;
    const fl = 1 - unstable * (0.35 * (0.5 + 0.5 * Math.sin(t * 13.1)) * (0.5 + 0.5 * Math.sin(t * 5.3 + 1)) + 0.2 * Math.max(0, Math.sin(t * 29)));
    runeMat.emissive.copy(tmp);
    runeMat.emissiveIntensity = (0.9 + m * 1.6) * fl;
    crystalMat.emissive.copy(tmp);
    crystalMat.emissiveIntensity = (1.5 + m * 0.8) * fl;
    haloMat.color.copy(tmp);
    haloMat.opacity = (0.55 + m * 0.3) * fl;
    light.color = tmp.getHex();
    light.intensity = (1.4 + m * 0.6) * fl;
    light.flicker = 0.6 * (1 - m) + 0.05;
    const spin = motionReduced ? 0.15 : 1;
    crystal.rotation.y = t * (0.6 - m * 0.4) * spin;
    float.position.y = 1.02 + (motionReduced ? 0 : Math.sin(t * 1.4) * 0.025 * (1 - m * 0.5));
    crystal.position.x = unstable * 0.006 * Math.sin(t * 37);
    shards.forEach((s, i) => {
      const a = t * (1.6 - m * 1.2) * spin + (i * Math.PI * 2) / 3;
      const rr = 0.17 - m * 0.03;
      s.position.set(Math.cos(a) * rr, Math.sin(t * 2 + i) * 0.04 * (1 - m) - m * 0.02, Math.sin(a) * rr);
      s.rotation.set(t * 1.3 + i, t * 0.7, 0);
    });
  };
  apply(0);
  return {
    root,
    light,
    setSealed(s: boolean) {
      sealed = s;
    },
    update(dt: number, t: number) {
      const target = sealed ? 1 : 0;
      if (mix !== target) {
        const step = dt / 0.8;
        mix = target > mix ? Math.min(1, mix + step) : Math.max(0, mix - step);
      }
      apply(t);
    },
    dispose() {
      runeMat.dispose();
      crystalMat.dispose();
      haloMat.dispose();
      root.removeFromParent();
    },
  };
}

// ================================================================ stairs (exit)

export function createStairs(): TorchProp {
  const quality: Quality = 'high';
  const HS = 0.42;
  const N = 6;
  const RISE = 0.11;
  const c = cached('stairs', quality, (k) => {
    addPunch(k, HS);
    addLip(k, HS, 0.5, 0.05, 'stoneWarm', 11, true);
    // newel blocks at the corners
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add('stonePale', T(chipBlock(k, 0.1, 0.09, 0.1, sx * 3 + sz, 0.012), sx * 0.45, 0.045, sz * 0.45));
    const DEPTH = 0.95;
    const blueBelow: Shade = (_x, y, z) => {
      const t = Math.min(1, Math.max(0, -y / 0.8));
      const front = Math.min(1, Math.max(0, (z + HS) / (2 * HS)));
      const warm = 0.85 * (1 - t) ** 1.8;
      const cold = 0.55 * t ** 1.5 * (0.4 + 0.6 * front);
      return [warm + cold * 0.35, warm * 0.95 + cold * 0.55, warm * 0.9 + cold * 1.0];
    };
    const o = { order: INTERIOR_ORDER, shade: blueBelow, shadow: false };
    // side and back walls (seen from inside); the front opens into a tunnel
    const walls = new THREE.BoxGeometry(HS * 2, DEPTH, HS * 2, 2, 4, 2);
    walls.translate(0, -DEPTH / 2, 0);
    const nonIdx = walls.toNonIndexed();
    walls.dispose();
    // drop the +Z (front) face below the lintel so the stair runs into a tunnel
    const pos = nonIdx.getAttribute('position');
    const keep: number[] = [];
    for (let i = 0; i < pos.count; i += 3) {
      const z0 = pos.getZ(i);
      const z1 = pos.getZ(i + 1);
      const z2 = pos.getZ(i + 2);
      const ymax = Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      const front = z0 > HS - 1e-4 && z1 > HS - 1e-4 && z2 > HS - 1e-4;
      const top = pos.getY(i) > -1e-4 && pos.getY(i + 1) > -1e-4 && pos.getY(i + 2) > -1e-4;
      if (top) continue;
      if (front && ymax < -0.2) continue;
      keep.push(i);
    }
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = nonIdx.getAttribute(name);
      const arr = new Float32Array(keep.length * 3 * a.itemSize);
      keep.forEach((i, j) => {
        for (let v = 0; v < 3; v++) for (let c2 = 0; c2 < a.itemSize; c2++) arr[(j * 3 + v) * a.itemSize + c2] = a.array[(i + v) * a.itemSize + c2];
      });
      out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
    }
    nonIdx.dispose();
    k.add('pitStone', flip(out), o);
    // the steps, worn and slightly irregular
    const run = (2 * HS) / N;
    for (let i = 0; i < N; i++) {
      const top = -(i + 1) * RISE;
      const z0 = -HS + i * run;
      const h = DEPTH + top;
      k.add('pitStone', T(chipBlock(k, HS * 2 - 0.004, h, run + 0.02, i * 13, 0.012), 0, top - h / 2, z0 + run / 2 + 0.01), o);
    }
    // tunnel beyond: a dark void
    k.add('void', T(new THREE.PlaneGeometry(HS * 2, 0.8), 0, -0.6, HS + 0.25), { order: INTERIOR_ORDER, shadow: false });
    k.add('pitStone', flip(T(new THREE.BoxGeometry(HS * 2, 0.8, 0.5, 1, 1, 1), 0, -0.6, HS + 0.25)), o);
  });
  const b = shell(c.parts, 'stairs');
  // cold light rising from below: a glow card at the tunnel mouth and rising shafts
  const shaftMat = new THREE.MeshBasicMaterial({
    map: cachedTex('shaft', () =>
      canvasTex(64, (cx, s) => {
        const g = cx.createLinearGradient(0, s, 0, 0);
        g.addColorStop(0, 'rgba(255,255,255,0.9)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.25)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        cx.fillStyle = g;
        cx.fillRect(0, 0, s, s);
        const h = cx.createLinearGradient(0, 0, s, 0);
        h.addColorStop(0, 'rgba(0,0,0,1)');
        h.addColorStop(0.5, 'rgba(0,0,0,0)');
        h.addColorStop(1, 'rgba(0,0,0,1)');
        cx.globalCompositeOperation = 'destination-out';
        cx.fillStyle = h;
        cx.fillRect(0, 0, s, s);
      })
    ),
    color: new THREE.Color('#7fb8ff').multiplyScalar(0.45),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shafts = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const g = cachedGeo('stair_shaft', () => new THREE.PlaneGeometry(0.7, 1.0));
    const m = new THREE.Mesh(g, shaftMat);
    m.position.set((i - 1) * 0.15, -0.1, 0.05 + i * 0.05);
    m.rotation.y = (i - 1) * 0.6;
    m.renderOrder = 7;
    shafts.add(m);
  }
  b.inner.add(shafts);
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex('rgba(255,255,255,1)'),
    color: '#7fb8ff',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, -0.5, HS - 0.08);
  glow.scale.setScalar(0.7);
  glow.renderOrder = 7;
  b.inner.add(glow);
  excludeFromOverride(shafts);
  excludeFromOverride(glow);
  b.owned.push(shaftMat, glowMat);
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.05, 0.15), color: 0x7fb8ff, intensity: 1.4, flicker: 0.08 };
  const prop = finish(b, (_dt, t) => {
    const p = motionReduced ? 0.85 : 0.8 + 0.2 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1);
    shaftMat.opacity = 0.5 * p;
    glowMat.opacity = 0.55 * p;
    light.intensity = 1.4 * p;
  }) as TorchProp;
  prop.light = light;
  return prop;
}

// ================================================================ torch sconce

let torchCount = 0;

export function createTorch(): TorchProp {
  const quality: Quality = 'high';
  const c = cached('torch', quality, (k) => {
    const s = 8;
    // wall plate with rivets
    const plate = new THREE.Shape();
    plate.moveTo(-0.04, -0.09);
    plate.lineTo(0.04, -0.09);
    plate.lineTo(0.05, 0.02);
    plate.lineTo(0, 0.08);
    plate.lineTo(-0.05, 0.02);
    plate.closePath();
    k.add('blackiron', T(extrude(plate, 0.016, 0.004, 1, 1), 0, 0, 0.008));
    for (const [x, y] of [[0, 0.05], [-0.025, -0.06], [0.025, -0.06]]) k.add('iron', T(sphere(0.008, 6, 4), x, y, 0.018, 0, 0, 0, 1, 1, 0.6));
    // bracket arm with a curl, and the holding ring
    k.add('blackiron', tube([[0, -0.05, 0.015], [0, -0.06, 0.07], [0, -0.03, 0.12], [0, 0.0, 0.13]], 0.009, 12, 5));
    k.add('blackiron', tube([[0, -0.03, 0.015], [0, 0.0, 0.05], [0, 0.03, 0.06], [0, 0.04, 0.045], [0, 0.03, 0.035]], 0.006, 12, 5));
    k.add('blackiron', T(torus(0.03, 0.007, 5, 14), 0, 0.0, 0.135, Math.PI / 2 - 0.3, 0, 0));
    k.add('blackiron', T(lathe([[0.015, -0.05], [0.028, -0.01], [0.032, 0.02], [0.028, 0.02], [0.012, -0.04]], s), 0, 0.0, 0.135, -0.3, 0, 0));
    // torch: wooden stick tilted outward, charred head wrapped in cloth
    k.push(mtx(0, 0, 0.135, 0.3, 0, 0));
    k.add('wood', T(cyl(0.022, 0.016, 0.3, s), 0, 0.05, 0), { swap: true });
    k.add('cloth|#2a1d14', T(lathe([[0.0, 0.17], [0.03, 0.18], [0.04, 0.21], [0.038, 0.25], [0.028, 0.275], [0, 0.28]], 10), 0, 0, 0));
    for (const y of [0.19, 0.225, 0.255]) k.add('rope', T(torus(0.038 - Math.abs(y - 0.22) * 0.2, 0.006, 4, 12), 0, y, 0, Math.PI / 2 + 0.15, 0, 0.1));
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3;
      k.add('emberHot', T(sphere(0.008, 6, 4), Math.cos(a) * 0.033, 0.25 + (i % 2) * 0.02, Math.sin(a) * 0.033));
    }
    k.pop();
  });
  const b = shell(c.parts, 'torch');
  // flame base at the top of the tilted head
  const tilt = 0.3;
  const base = new THREE.Vector3(0, 0.27, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt).add(new THREE.Vector3(0, 0, 0.135));
  addFlames(b, [
    { x: base.x, y: base.y - 0.02, z: base.z, w: 0.13, h: 0.3, seed: 1.7 },
    { x: base.x + 0.012, y: base.y - 0.01, z: base.z - 0.01, w: 0.08, h: 0.2, seed: 4.1 },
  ]);
  const light: LightAnchor = { position: new THREE.Vector3(base.x, base.y + 0.1, base.z + 0.02), color: 0xff9a4a, intensity: 1.8, flicker: 0.7 };
  const seed = (torchCount++ * 2.39) % 10;
  const prop = finish(b, (_dt, t) => {
    light.intensity = 1.8 * flameFlicker(t, seed);
  }) as TorchProp;
  prop.light = light;
  return prop;
}
