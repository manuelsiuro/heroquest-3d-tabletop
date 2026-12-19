// The geometry kit of the procedural models (props, decor, set pieces, terrain, loot).
//
// Every static part is built once per (kind, size, variant, quality) into a few
// merged geometries (one per material) and cached at module level; instances
// only create Meshes that share them. UVs are box-projected in model space so the
// shared canvas materials keep a constant texel density on every part.
//
// Holes (pit trap, stairs, chasm) use a depth "punch": a colour-less quad that resets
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
import type { Quality } from '../types';
import { WALL_HEIGHT } from '../types';
import type { FlameSpec } from './flame';
import { vnoise } from '../../lib/math';
import { KeyedCache } from './kitCache';
import { defaultUV, mat, NO_SHADOW, retint } from './kitMaterials';

/** renderOrder the scene must give the board mesh(es) so holes can be punched after it. */
export const BOARD_RENDER_ORDER = -10;
/** Depth punches over holes (drawn right after the board), then the holes' interiors. */
export const PUNCH_ORDER = -6;
export const INTERIOR_ORDER = -5;

// ================================================================ geometry kit

/** The value for a quality tier (segment counts, particle and detail budgets). */
export const byQuality = <T>(q: Quality, low: T, medium: T, high: T): T => (q === 'low' ? low : q === 'medium' ? medium : high);

export type Shade = (x: number, y: number, z: number) => [number, number, number];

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
    return byQuality(this.q, low, med, high);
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

interface CachedParts<D> {
  parts: PartDef[];
  data: D;
  dispose(): void;
}
const PARTS = new KeyedCache<CachedParts<unknown>>();

/** Build (once) and cache the merged parts for `key` at quality `q`. */
export function cached<D = undefined>(key: string, q: Quality, build: (k: Kit) => D): { parts: PartDef[]; data: D } {
  return PARTS.get(`${key}@${q}`, () => {
    const k = new Kit(q);
    const data = build(k);
    const parts = k.build();
    return { parts, data, dispose: () => parts.forEach((p) => p.geo.dispose()) };
  }) as CachedParts<D>;
}

/** Create meshes sharing the cached geometries (materials resolved by `matOf`, shared kit materials by default). */
export function instance(parts: PartDef[], into: THREE.Object3D = new THREE.Group(), matOf: (key: string) => THREE.Material = mat): THREE.Object3D {
  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, matOf(p.mat));
    m.castShadow = p.shadow;
    m.receiveShadow = !NO_SHADOW.test(p.mat);
    m.renderOrder = p.order;
    m.matrixAutoUpdate = false;
    into.add(m);
  }
  return into;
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

/** A horizontal size×w quad (facing up) centred on the origin. */
export function flatQuad(size: number, w = size): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, size);
  g.rotateX(-Math.PI / 2);
  return g;
}

/**
 * The board's wall mapping (scene/board.ts) on a wall piece along X, in place: two tiles to one
 * texture repeat sideways, one wall height upwards; the top takes the texture across its width.
 */
export function wallUV<G extends THREE.BufferGeometry>(g: G): G {
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const up = pos.getY(i) / WALL_HEIGHT;
    uv.setXY(i, pos.getX(i) * 0.5, Math.abs(nrm.getY(i)) > 0.5 ? pos.getZ(i) * 0.5 + up : up);
  }
  return g;
}

/** Opening of a doorway: rectangle up to 0.78 with a segmental arch to 0.92. */
export function archPath(sh: THREE.Path | THREE.Shape, hw: number, spring: number, rise: number, ccw: boolean) {
  const R = (hw * hw + rise * rise) / (2 * rise);
  const cy = spring + rise - R;
  const a0 = Math.atan2(spring - cy, hw);
  sh.absarc(0, cy, R, ccw ? a0 : Math.PI - a0, ccw ? Math.PI - a0 : a0, !ccw);
}

/** A doorway's head above its arch, up to the wall's top (a door frame's and a portcullis's). */
export function doorHeadShape(): THREE.Shape {
  const head = new THREE.Shape();
  head.moveTo(-0.62, 0.78);
  head.lineTo(-0.45, 0.78);
  archPath(head, 0.45, 0.78, 0.14, false);
  head.lineTo(0.62, 0.78);
  head.lineTo(0.62, WALL_HEIGHT);
  head.lineTo(-0.62, WALL_HEIGHT);
  head.closePath();
  return head;
}
