// Shared character rig kit: geometry helpers, a figure builder that bakes every
// static part into one skinned mesh per material (rigid or blended weights, so a
// whole miniature costs ~6–9 draw calls however many joints it has), the
// miniature plinth, contact shadow, highlight ring, boss aura, the procedural
// animation state machine and the hit-flash / ash-dissolve shader patch.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Quality, Rig, RigAnim, RigOptions } from '../types';
import {
  boneMaterial,
  clothMaterial,
  glowMaterial,
  leatherMaterial,
  metalMaterial,
  paintMaterial,
  rng,
  skinMaterial,
  stoneMaterial,
  woodMaterial,
} from '../materials';

// ---------------------------------------------------------------- basics

export type V3 = [number, number, number];
export type Kind = 'cloth' | 'leather' | 'metal' | 'skin' | 'paint' | 'glow' | 'bone' | 'stone' | 'wood';

export const PLINTH_H = 0.06;
const QMUL: Record<Quality, number> = { low: 0.5, medium: 0.75, high: 1 };

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export const vec = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Scale, rotate (Euler XYZ), then translate a geometry in place. */
export function xf(g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1): THREE.BufferGeometry {
  const sc = typeof s === 'number' ? [s, s, s] : s;
  _m4.compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _v2.set(sc[0], sc[1], sc[2]));
  g.applyMatrix4(_m4);
  return g;
}

/** Orient a geometry authored along +Y (from y = 0) so it runs from a towards b, placed at a. */
export function orient(g: THREE.BufferGeometry, a: V3, b: V3): THREE.BufferGeometry {
  const dir = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  _q.setFromUnitVectors(UP, dir);
  _m4.compose(_v2.set(a[0], a[1], a[2]), _q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(_m4);
  return g;
}

export function dist(a: V3, b: V3) {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** Cheap deterministic 3D value noise in [0,1] for vertex deformation. */
export function vnoise(x: number, y: number, z: number): number {
  const h = (i: number, j: number, k: number) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf_ = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf_ * xf_ * (3 - 2 * xf_);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w
  );
}

/** Move every vertex through fn (mutating a scratch vector), then rebuild normals. */
export function deform(g: THREE.BufferGeometry, fn: (p: THREE.Vector3) => void, normals = true): THREE.BufferGeometry {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    fn(p);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
  if (normals) g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- small vector helpers

export function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
export function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function rotX(v: V3, a: number): V3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}
export function xf_z(g: THREE.BufferGeometry, z: number) {
  g.scale(1, 1, z);
  return g;
}
/** Rotate around the local origin, then translate to p. */
export function xf_place(g: THREE.BufferGeometry, p: V3, r: V3, sc: V3 = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...sc));
  g.applyMatrix4(m);
  return g;
}
/** Place a geometry authored along +Y at p, oriented along direction d. */
export function orientPlace(g: THREE.BufferGeometry, p: V3, d: V3) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d));
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1)));
  return g;
}
export const orientBox = orientPlace;
/** Euler rotation that turns a torus (in the XY plane) to ring around the segment a→b. */
export function dirRot(a: V3, b: V3): V3 {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}


// ---------------------------------------------------------------- primitive shapes

/** Geometry factory bound to a quality level (segment counts scale with it). */
export class Shapes {
  readonly k: number;
  constructor(readonly quality: Quality) {
    this.k = QMUL[quality];
  }
  n(base: number, min = 4) {
    return Math.max(min, Math.round(base * this.k));
  }

  /** Surface of revolution; profiles are normalised to run bottom→top so faces point outwards. */
  lathe(profile: Array<[number, number]>, seg = 16, phiStart = 0, phiLen = Math.PI * 2) {
    const pts = profile[0][1] > profile[profile.length - 1][1] ? [...profile].reverse() : profile;
    return new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)),
      this.n(seg, 5),
      phiStart,
      phiLen
    );
  }

  /** Tapered capsule from a to b (radius r0 at a, r1 at b). */
  limb(a: V3, b: V3, r0: number, r1 = r0, seg = 10) {
    const L = dist(a, b);
    const cap = Math.max(2, Math.round(3 * this.k));
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= cap; i++) {
      const t = -Math.PI / 2 + (Math.PI / 2) * (i / cap);
      pts.push([r0 * Math.cos(t), r0 * Math.sin(t)]);
    }
    for (let i = 0; i <= cap; i++) {
      const t = (Math.PI / 2) * (i / cap);
      pts.push([r1 * Math.cos(t), L + r1 * Math.sin(t)]);
    }
    return orient(this.lathe(pts, seg), a, b);
  }

  /** Ellipsoid centred at c. */
  ell(c: V3, r: V3, rot: V3 = [0, 0, 0], seg = 14) {
    const g = new THREE.SphereGeometry(1, this.n(seg, 6), this.n(Math.round(seg * 0.7), 4));
    return xf(g, c, rot, r);
  }

  /** Partial sphere (caps, helmets, hoods). theta measured from +Y. */
  dome(c: V3, r: V3, thetaLen = Math.PI / 2, rot: V3 = [0, 0, 0], seg = 16, phiStart = 0, phiLen = Math.PI * 2) {
    const g = new THREE.SphereGeometry(1, this.n(seg, 6), this.n(Math.round(seg * 0.6), 3), phiStart, phiLen, 0, thetaLen);
    return xf(g, c, rot, r);
  }

  box(c: V3, size: V3, radius = 0.01, rot: V3 = [0, 0, 0]) {
    const rr = Math.min(radius, Math.min(size[0], size[1], size[2]) * 0.49);
    const g = new RoundedBoxGeometry(size[0], size[1], size[2], this.quality === 'low' ? 1 : 2, rr);
    return xf(g, c, rot);
  }

  cyl(a: V3, b: V3, r0: number, r1 = r0, seg = 12, open = false) {
    const L = dist(a, b);
    const g = new THREE.CylinderGeometry(r1, r0, L, this.n(seg, 5), 1, open);
    g.translate(0, L / 2, 0);
    return orient(g, a, b);
  }

  cone(a: V3, b: V3, r: number, seg = 8) {
    const L = dist(a, b);
    const g = new THREE.ConeGeometry(r, L, this.n(seg, 4), 1);
    g.translate(0, L / 2, 0);
    return orient(g, a, b);
  }

  torus(c: V3, R: number, r: number, rot: V3 = [Math.PI / 2, 0, 0], seg = 16, arc = Math.PI * 2) {
    const g = new THREE.TorusGeometry(R, r, this.n(6, 3), this.n(seg, 6), arc);
    return xf(g, c, rot);
  }

  /** A tube along a Catmull-Rom curve whose radius follows rf(t), t in [0,1], with closed ends. */
  tube(points: V3[], rf: number | ((t: number) => number), tubular = 16, radial = 8) {
    const curve = new THREE.CatmullRomCurve3(points.map(vec));
    const T = this.n(tubular, 3);
    const R = this.n(radial, 4);
    const frames = curve.computeFrenetFrames(T, false);
    const radius = typeof rf === 'number' ? () => rf : rf;
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const P = new THREE.Vector3();
    const N = new THREE.Vector3();
    for (let i = 0; i <= T; i++) {
      curve.getPointAt(i / T, P);
      const r = radius(i / T);
      for (let j = 0; j <= R; j++) {
        const a = (j / R) * Math.PI * 2;
        N.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a)).normalize();
        pos.push(P.x + N.x * r, P.y + N.y * r, P.z + N.z * r);
        nor.push(N.x, N.y, N.z);
        uv.push(i / T, j / R);
      }
    }
    for (let i = 0; i < T; i++) {
      for (let j = 0; j < R; j++) {
        const a = i * (R + 1) + j;
        const b = (i + 1) * (R + 1) + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    // end caps
    for (const end of [0, 1]) {
      const i = end ? T : 0;
      curve.getPointAt(end, P);
      const t = frames.tangents[i].clone().multiplyScalar(end ? 1 : -1);
      const c = pos.length / 3;
      pos.push(P.x, P.y, P.z);
      nor.push(t.x, t.y, t.z);
      uv.push(end, 0.5);
      for (let j = 0; j < R; j++) {
        const a = i * (R + 1) + j;
        if (end) idx.push(c, a, a + 1);
        else idx.push(c, a + 1, a);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  /** Flat shape in XY extruded along Z (centred on z = 0), with an optional bevel. */
  extrude(points: Array<[number, number]>, depth: number, bevel = 0, holes: Array<Array<[number, number]>> = []) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 0.85,
      bevelSegments: this.quality === 'low' ? 1 : 2,
      curveSegments: this.n(8, 3),
    });
    g.translate(0, 0, -depth / 2);
    return g;
  }
}

// ---------------------------------------------------------------- figure builder

export type WeightFn = (p: THREE.Vector3) => Array<[string, number]>;

interface PartDef {
  kind: Kind;
  geom: THREE.BufferGeometry;
  color: THREE.Color;
  bone?: string;
  weights?: WeightFn;
}

interface BoneDef {
  name: string;
  parent: string | null;
  pos: V3;
}

export type AttackStyle = 'slash' | 'thrust' | 'overhead' | 'great' | 'sweep' | 'claw' | 'slam' | 'bite' | 'hammer';

export interface Motion {
  plan: 'biped' | 'quad';
  attack: AttackStyle;
  cast: 'staff' | 'hands' | 'brazier' | 'howl' | 'blade';
  shoot: 'bow' | 'throw' | 'howl';
  /** Walk cycles per second and leg swing (radians). */
  cadence: number;
  stride: number;
  /** 0 nimble … 1 ponderous (slower idle, heavier bob, slower strike). */
  heavy: number;
  /** Idle nervous twitching (goblin, ghoul). */
  twitch: number;
  /** Arm swing while walking. */
  armSwing: number;
  /** Forward lean while walking. */
  lean: number;
  /** Colour of the cast flare and its socket. */
  flare: string;
  focus: string;
  /** Both arms join weapon swings. */
  twoHanded: boolean;
  baseR: number;
  /** Per-figure replacements for the default clips. */
  clips?: Partial<Record<RigAnim, Clip>>;
}

export interface ExtrasCtx {
  /** Attachment groups; their transforms are offsets from the authored pivot (identity = rest). */
  attach: Record<string, THREE.Object3D>;
  bones: Record<string, THREE.Bone>;
  time: number;
  dt: number;
  anim: RigAnim | null;
  /** 0..1 progress of the current one-shot. */
  t: number;
  walk: number;
  reduced: boolean;
  glow: { value: number };
  seed: number;
}

interface AttachDef {
  name: string;
  bone: string;
  pivot: V3;
  parts: PartDef[];
}

export class FigureBuilder {
  readonly s: Shapes;
  readonly bones: BoneDef[] = [];
  readonly parts: PartDef[] = [];
  readonly attachments: AttachDef[] = [];
  readonly sockets: Record<string, { bone: string; pos: V3 }> = {};
  height = 0.8;
  motion: Motion = {
    plan: 'biped',
    attack: 'slash',
    cast: 'hands',
    shoot: 'throw',
    cadence: 1.6,
    stride: 0.55,
    heavy: 0.2,
    twitch: 0,
    armSwing: 0.35,
    lean: 0.08,
    flare: '#ffb347',
    focus: 'handR',
    twoHanded: false,
    baseR: 0.36,
  };
  extras?: (ctx: ExtrasCtx) => void;

  constructor(quality: Quality) {
    this.s = new Shapes(quality);
  }

  bone(name: string, parent: string | null, pos: V3) {
    this.bones.push({ name, parent, pos });
    return name;
  }
  bonePos(name: string): V3 {
    const b = this.bones.find((x) => x.name === name);
    if (!b) throw new Error(`no bone ${name}`);
    return b.pos;
  }
  socket(name: string, bone: string, pos: V3) {
    this.sockets[name] = { bone, pos };
  }

  /** Add a static part (in figure space) bound rigidly to a bone or blended by a weight function. */
  add(bone: string | WeightFn, kind: Kind, color: string, geom: THREE.BufferGeometry, intensity = 1) {
    this.parts.push({
      kind,
      geom,
      color: tintFor(kind, color, intensity),
      ...(typeof bone === 'string' ? { bone } : { weights: bone }),
    });
  }

  /** A separately moving attachment parented to a bone at `pivot` (figure space); its parts are authored around the pivot. */
  attach(name: string, bone: string, pivot: V3) {
    const def: AttachDef = { name, bone, pivot, parts: [] };
    this.attachments.push(def);
    return {
      add: (kind: Kind, color: string, geom: THREE.BufferGeometry, intensity = 1) => {
        def.parts.push({ kind, geom, color: tintFor(kind, color, intensity) });
      },
    };
  }
}

const METAL_BASE = new THREE.Color('rgb(190,194,200)');
function tintFor(kind: Kind, hex: string, intensity: number): THREE.Color {
  const c = new THREE.Color(hex);
  if (kind === 'metal') {
    c.r /= METAL_BASE.r;
    c.g /= METAL_BASE.g;
    c.b /= METAL_BASE.b;
  }
  if (kind === 'bone') {
    c.r /= 0.69;
    c.g /= 0.62;
    c.b /= 0.46;
  }
  return c.multiplyScalar(intensity);
}

// ---------------------------------------------------------------- humanoid skeleton

export interface HumanSpec {
  hipY: number;
  hipW: number;
  kneeY: number;
  ankleY: number;
  waistY: number;
  shoulderY: number;
  shoulderW: number;
  neckY: number;
  headY: number;
  upper: number;
  fore: number;
  /** [pitch, splay] of the upper arm and forearm, radians (pitch < 0 = forward). */
  armR: [number, number];
  foreR: [number, number];
  armL: [number, number];
  foreL: [number, number];
  /** Forward shift of the shoulders / head (hunched figures). */
  hunch?: number;
  /** Extra spread of the feet. */
  stance?: number;
  /** Knee bend (crouch), moves knees forward. */
  crouch?: number;
  cape?: { top: number; z: number };
}

export interface HumanJoints {
  hip: V3;
  waist: V3;
  chest: V3;
  neck: V3;
  head: V3;
  shoulderL: V3;
  elbowL: V3;
  handL: V3;
  shoulderR: V3;
  elbowR: V3;
  handR: V3;
  hipL: V3;
  kneeL: V3;
  ankleL: V3;
  hipR: V3;
  kneeR: V3;
  ankleR: V3;
  capeTop?: V3;
  capeMid?: V3;
}

function armDir(pitch: number, splay: number, side: number): V3 {
  const d = new THREE.Vector3(0, -1, 0).applyEuler(_e.set(pitch, 0, splay * side));
  return [d.x, d.y, d.z];
}

/** Creates the standard biped bones (hips, torso, head, arms, forearms, item sockets, legs, shins, cape chain). */
export function human(b: FigureBuilder, s: HumanSpec): HumanJoints {
  const h = s.hunch ?? 0;
  const st = s.stance ?? 0;
  const cr = s.crouch ?? 0;
  const hip: V3 = [0, s.hipY, 0];
  const waist: V3 = [0, s.waistY, h * 0.35];
  const chest: V3 = [0, (s.waistY + s.shoulderY) / 2, h * 0.65];
  const neck: V3 = [0, s.neckY, h];
  const head: V3 = [0, s.headY, h * 1.1];
  const shoulderL: V3 = [s.shoulderW, s.shoulderY, h * 0.85];
  const shoulderR: V3 = [-s.shoulderW, s.shoulderY, h * 0.85];
  const mul = (d: V3, l: number): V3 => [d[0] * l, d[1] * l, d[2] * l];
  const elbowL = add3(shoulderL, mul(armDir(s.armL[0], s.armL[1], 1), s.upper));
  const handL = add3(elbowL, mul(armDir(s.foreL[0], s.foreL[1], 1), s.fore));
  const elbowR = add3(shoulderR, mul(armDir(s.armR[0], s.armR[1], -1), s.upper));
  const handR = add3(elbowR, mul(armDir(s.foreR[0], s.foreR[1], -1), s.fore));
  const hipL: V3 = [s.hipW, s.hipY - 0.01, 0];
  const hipR: V3 = [-s.hipW, s.hipY - 0.01, 0];
  const kneeL: V3 = [s.hipW + st * 0.5, s.kneeY, 0.012 + cr];
  const kneeR: V3 = [-s.hipW - st * 0.5, s.kneeY, 0.012 + cr];
  const ankleL: V3 = [s.hipW + st, s.ankleY, 0];
  const ankleR: V3 = [-s.hipW - st, s.ankleY, 0];
  b.bone('hips', null, hip);
  b.bone('torso', 'hips', waist);
  b.bone('head', 'torso', neck);
  b.bone('armL', 'torso', shoulderL);
  b.bone('foreL', 'armL', elbowL);
  b.bone('itemL', 'foreL', handL);
  b.bone('armR', 'torso', shoulderR);
  b.bone('foreR', 'armR', elbowR);
  b.bone('itemR', 'foreR', handR);
  b.bone('legL', 'hips', hipL);
  b.bone('shinL', 'legL', kneeL);
  b.bone('legR', 'hips', hipR);
  b.bone('shinR', 'legR', kneeR);
  b.socket('handR', 'itemR', handR);
  b.socket('handL', 'itemL', handL);
  const J: HumanJoints = { hip, waist, chest, neck, head, shoulderL, elbowL, handL, shoulderR, elbowR, handR, hipL, kneeL, ankleL, hipR, kneeR, ankleR };
  if (s.cape) {
    const top: V3 = [0, s.cape.top, s.cape.z + h * 0.8];
    const mid: V3 = [0, s.cape.top * 0.55, s.cape.z + h * 0.4 - 0.02];
    b.bone('cape1', 'torso', top);
    b.bone('cape2', 'cape1', mid);
    J.capeTop = top;
    J.capeMid = mid;
  }
  return J;
}

/** Weights for skirts / robes / tabards: hips above, blending into the legs (partially) below. */
export function skirtWeights(J: HumanJoints, legShare = 0.55, top = J.hip[1]): WeightFn {
  return (p) => {
    const t = clamp01((top - p.y) / Math.max(0.05, top - J.ankleL[1])) * legShare;
    if (t <= 0) return [['hips', 1]];
    const sl = smooth(-0.035, 0.035, p.x);
    return [
      ['hips', 1 - t],
      ['legL', t * sl],
      ['legR', t * (1 - sl)],
    ];
  };
}

/** Weights for a full robe or coat: torso above the waist, hips around them, legs (partially) below. */
export function robeWeights(J: HumanJoints, legShare = 0.45): WeightFn {
  const sk = skirtWeights(J, legShare);
  return (p) => {
    if (p.y >= J.waist[1]) return [['torso', 1]];
    if (p.y >= J.hip[1]) {
      const a = smooth(J.hip[1], J.waist[1], p.y);
      return [
        ['torso', a],
        ['hips', 1 - a],
      ];
    }
    return sk(p);
  };
}

/** Weights for a cape hanging from the shoulders: torso → cape1 → cape2 by height. */
export function capeWeights(J: HumanJoints): WeightFn {
  const top = J.capeTop![1];
  const mid = J.capeMid![1];
  return (p) => {
    if (p.y > top - 0.02) return [['torso', 1]];
    const a = smooth(top - 0.02, top - 0.08, p.y);
    const c = smooth(mid + 0.06, mid - 0.06, p.y);
    return [
      ['torso', 1 - a],
      ['cape1', a * (1 - c)],
      ['cape2', a * c],
    ];
  };
}

export interface LimbLook {
  kind: Kind;
  color: string;
  r0: number;
  r1: number;
}

/** Upper arm + forearm + hand for one side. */
export function addArm(
  b: FigureBuilder,
  J: HumanJoints,
  side: 'L' | 'R',
  upper: LimbLook,
  fore: LimbLook,
  hand: { kind: Kind; color: string; r: number; fist?: boolean }
) {
  const sh = side === 'L' ? J.shoulderL : J.shoulderR;
  const el = side === 'L' ? J.elbowL : J.elbowR;
  const ha = side === 'L' ? J.handL : J.handR;
  b.add('arm' + side, upper.kind, upper.color, b.s.limb(sh, el, upper.r0, upper.r1));
  b.add('fore' + side, fore.kind, fore.color, b.s.limb(el, lerp3(el, ha, 0.92), fore.r0, fore.r1));
  const r = hand.r;
  b.add('item' + side, hand.kind, hand.color, b.s.ell(ha, [r * 0.95, r * 1.15, r * (hand.fist ? 1.05 : 0.8)], [0, 0, 0], 10));
}

/** Thigh, shin and boot for one side. */
export function addLeg(
  b: FigureBuilder,
  J: HumanJoints,
  side: 'L' | 'R',
  thigh: LimbLook,
  shin: LimbLook,
  boot: { kind: Kind; color: string; len: number; w: number; h: number }
) {
  const hp = side === 'L' ? J.hipL : J.hipR;
  const kn = side === 'L' ? J.kneeL : J.kneeR;
  const an = side === 'L' ? J.ankleL : J.ankleR;
  b.add('leg' + side, thigh.kind, thigh.color, b.s.limb(hp, kn, thigh.r0, thigh.r1));
  b.add('shin' + side, shin.kind, shin.color, b.s.limb(kn, an, shin.r0, shin.r1));
  b.add(
    'shin' + side,
    boot.kind,
    boot.color,
    b.s.ell([an[0], boot.h * 0.55, an[2] + boot.len * 0.3], [boot.w, boot.h, boot.len], [0.08, 0, 0], 12)
  );
}

// ---------------------------------------------------------------- templates

interface MeshTpl {
  kind: Kind;
  geom: THREE.BufferGeometry;
}

interface Template {
  bones: BoneDef[];
  meshes: MeshTpl[];
  attachments: Array<{ name: string; bone: string; local: V3; meshes: MeshTpl[] }>;
  sockets: Record<string, { bone: string; local: V3 }>;
  height: number;
  motion: Motion;
  extras?: (ctx: ExtrasCtx) => void;
}

function prepGeom(g: THREE.BufferGeometry, color: THREE.Color, skin: { idx: number[]; w: number[] } | ((p: THREE.Vector3) => [number[], number[]]) | null) {
  let geo = g;
  if (!geo.index) {
    const n = geo.getAttribute('position').count;
    const ix = new Array<number>(n);
    for (let i = 0; i < n; i++) ix[i] = i;
    geo.setIndex(ix);
  }
  for (const name of Object.keys(geo.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
  }
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const n = geo.getAttribute('position').count;
  if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = color.r;
    col[i * 3 + 1] = color.g;
    col[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (skin) {
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      let idx: number[];
      let w: number[];
      if (typeof skin === 'function') {
        p.fromBufferAttribute(pos, i);
        [idx, w] = skin(p);
      } else {
        idx = skin.idx;
        w = skin.w;
      }
      for (let k = 0; k < 4; k++) {
        si[i * 4 + k] = idx[k] ?? 0;
        sw[i * 4 + k] = w[k] ?? 0;
      }
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  }
  return geo;
}

function mergeByKind(parts: Array<{ kind: Kind; geom: THREE.BufferGeometry }>): MeshTpl[] {
  const groups = new Map<Kind, THREE.BufferGeometry[]>();
  for (const p of parts) {
    const list = groups.get(p.kind) ?? [];
    list.push(p.geom);
    groups.set(p.kind, list);
  }
  const out: MeshTpl[] = [];
  groups.forEach((list, kind) => {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) throw new Error('merge failed for ' + kind);
    if (list.length > 1) list.forEach((g) => g.dispose());
    merged.computeBoundingSphere();
    out.push({ kind, geom: merged });
  });
  return out;
}

function compile(b: FigureBuilder): Template {
  const index = new Map<string, number>();
  b.bones.forEach((bd, i) => index.set(bd.name, i));
  const boneIdx = (n: string) => {
    const i = index.get(n);
    if (i === undefined) throw new Error(`unknown bone ${n}`);
    return i;
  };
  const prepared = b.parts.map((p) => {
    let skin: { idx: number[]; w: number[] } | ((v: THREE.Vector3) => [number[], number[]]);
    if (p.weights) {
      const fn = p.weights;
      skin = (v) => {
        const ws = fn(v).filter(([, w]) => w > 1e-4);
        const tot = ws.reduce((a, [, w]) => a + w, 0) || 1;
        return [ws.map(([n]) => boneIdx(n)), ws.map(([, w]) => w / tot)];
      };
    } else {
      skin = { idx: [boneIdx(p.bone!)], w: [1] };
    }
    return { kind: p.kind, geom: prepGeom(p.geom, p.color, skin) };
  });
  const attachments = b.attachments.map((a) => {
    const bp = b.bonePos(a.bone);
    return {
      name: a.name,
      bone: a.bone,
      local: [a.pivot[0] - bp[0], a.pivot[1] - bp[1], a.pivot[2] - bp[2]] as V3,
      meshes: mergeByKind(a.parts.map((p) => ({ kind: p.kind, geom: prepGeom(p.geom, p.color, null) }))),
    };
  });
  const sockets: Template['sockets'] = {};
  for (const [name, sk] of Object.entries(b.sockets)) {
    const bp = b.bonePos(sk.bone);
    sockets[name] = { bone: sk.bone, local: [sk.pos[0] - bp[0], sk.pos[1] - bp[1], sk.pos[2] - bp[2]] };
  }
  return {
    bones: b.bones,
    meshes: mergeByKind(prepared),
    attachments,
    sockets,
    height: b.height,
    motion: b.motion,
    extras: b.extras,
  };
}

const templates = new Map<string, Template>();
const plinths = new Map<string, MeshTpl[]>();

export function getTemplate(key: string, quality: Quality, build: (b: FigureBuilder) => void): Template {
  const k = `${key}:${quality}`;
  let t = templates.get(k);
  if (!t) {
    const b = new FigureBuilder(quality);
    build(b);
    t = compile(b);
    templates.set(k, t);
  }
  return t;
}

// ---------------------------------------------------------------- plinth

export type PlinthStyle = { kind: 'hero'; color: string } | { kind: 'monster' } | { kind: 'boss' } | { kind: 'companion' };

function plinthTemplate(style: PlinthStyle, radius: number, quality: Quality): MeshTpl[] {
  const key = `${JSON.stringify(style)}:${radius}:${quality}`;
  const hit = plinths.get(key);
  if (hit) return hit;
  const s = new Shapes(quality);
  const R = radius;
  const H = PLINTH_H;
  const parts: Array<{ kind: Kind; geom: THREE.BufferGeometry; color: THREE.Color }> = [];
  const push = (kind: Kind, color: string, geom: THREE.BufferGeometry, intensity = 1) =>
    parts.push({ kind, geom, color: tintFor(kind, color, intensity) });
  const rim =
    style.kind === 'hero' ? '#b5863e' : style.kind === 'companion' ? '#9a7a4a' : style.kind === 'boss' ? '#3a3638' : '#2e2c2f';
  // bevelled rim band
  push(
    'metal',
    rim,
    s.lathe(
      [
        [0, 0],
        [R - 0.012, 0],
        [R, 0.006],
        [R + 0.004, 0.02],
        [R + 0.002, H - 0.016],
        [R - 0.008, H - 0.004],
        [R - 0.02, H],
        [R - 0.03, H - 0.003],
      ],
      40
    )
  );
  // scenic top: dark slate with a few pebbles and a flagstone crack
  const top = deform(s.lathe([[R - 0.03, H - 0.004], [R - 0.028, H - 0.001], [R * 0.5, H - 0.0015], [0, H - 0.002]], 36), (p) => {
    if (p.y > H - 0.0025) p.y += (vnoise(p.x * 40, 0, p.z * 40) - 0.5) * 0.004;
  });
  {
    const pos = top.getAttribute('position');
    const uv = top.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 1.6 + 0.5, pos.getZ(i) * 1.6 + 0.5);
  }
  const topCol = style.kind === 'hero' || style.kind === 'companion' ? '#5b5249' : '#3e3a38';
  push('stone', topCol, top);
  const r = rng(R * 1000 + (style.kind === 'hero' ? style.color.length * 7 + style.color.charCodeAt(2) : style.kind.length));
  const pebbles = quality === 'low' ? 3 : 7;
  for (let i = 0; i < pebbles; i++) {
    const a = r() * Math.PI * 2;
    const d = R * (0.45 + r() * 0.45);
    const sz = 0.008 + r() * 0.012;
    push('stone', r() > 0.5 ? '#6d655c' : '#4a4540', s.ell([Math.cos(a) * d, H, Math.sin(a) * d], [sz, sz * 0.55, sz * 0.8], [0, r() * 3, 0], 6));
  }
  if (style.kind === 'hero') {
    // inlay band in the hero colour
    push('glow', style.color, s.torus([0, H - 0.002, 0], R - 0.026, 0.0042, [Math.PI / 2, 0, 0], 48), 0.55);
    // tiny brass studs
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      push('metal', '#d6a650', s.ell([Math.cos(a) * (R + 0.003), H * 0.5, Math.sin(a) * (R + 0.003)], [0.006, 0.006, 0.006], [0, 0, 0], 6));
    }
  }
  if (style.kind === 'companion') {
    push('glow', '#e8c27a', s.torus([0, H - 0.002, 0], R - 0.026, 0.0035, [Math.PI / 2, 0, 0], 48), 0.35);
  }
  if (style.kind === 'boss' || style.kind === 'monster') {
    // rivets on blackened iron
    const n = style.kind === 'boss' ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      push('metal', '#4a4448', s.ell([Math.cos(a) * (R + 0.003), H * 0.5, Math.sin(a) * (R + 0.003)], [0.007, 0.007, 0.007], [0, 0, 0], 6));
    }
  }
  if (style.kind === 'boss') {
    // glowing ember cracks running down the rim and across the top
    for (let i = 0; i < 9; i++) {
      const a0 = r() * Math.PI * 2;
      const pts: V3[] = [];
      let a = a0;
      let y = H - 0.004;
      for (let k = 0; k < 4; k++) {
        pts.push([Math.cos(a) * (R + 0.0045), y, Math.sin(a) * (R + 0.0045)]);
        a += (r() - 0.5) * 0.12;
        y -= 0.014 + r() * 0.004;
      }
      push('glow', '#ff7a2a', s.tube(pts, (t) => 0.0035 * (1 - t * 0.6), 6, 4), 2.4);
      // crack on the top face
      const top2: V3[] = [];
      let d = R - 0.03;
      let b2 = a0;
      for (let k = 0; k < 4; k++) {
        top2.push([Math.cos(b2) * d, H + 0.0005, Math.sin(b2) * d]);
        d -= 0.03 + r() * 0.03;
        b2 += (r() - 0.5) * 0.4;
      }
      push('glow', '#ff8a3a', s.tube(top2, (t) => 0.003 * (1 - t * 0.7), 6, 4), 2);
    }
  }
  const out = mergeByKind(parts.map((p) => ({ kind: p.kind, geom: prepGeom(p.geom, p.color, null) })));
  plinths.set(key, out);
  return out;
}

// ---------------------------------------------------------------- shared FX textures / geometries

let softTex: THREE.CanvasTexture | null = null;
let shadowTex: THREE.CanvasTexture | null = null;
let ringGeo: THREE.PlaneGeometry | null = null;
let planeGeo: THREE.PlaneGeometry | null = null;

function radial(stops: Array<[number, string]>, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function getSoftTex() {
  softTex ??= radial([
    [0, 'rgba(255,255,255,1)'],
    [0.25, 'rgba(255,255,255,0.55)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  return softTex;
}
function getShadowTex() {
  shadowTex ??= radial([
    [0, 'rgba(0,0,0,0.75)'],
    [0.55, 'rgba(0,0,0,0.5)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  return shadowTex;
}
function getPlane() {
  planeGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return planeGeo;
}
function getRingGeo() {
  ringGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return ringGeo;
}

/** Free every cached template geometry and FX texture (call on renderer teardown). */
export function disposeCharacterCache() {
  templates.forEach((t) => {
    t.meshes.forEach((m) => m.geom.dispose());
    t.attachments.forEach((a) => a.meshes.forEach((m) => m.geom.dispose()));
  });
  templates.clear();
  plinths.forEach((l) => l.forEach((m) => m.geom.dispose()));
  plinths.clear();
  softTex?.dispose();
  shadowTex?.dispose();
  ringGeo?.dispose();
  planeGeo?.dispose();
  softTex = shadowTex = null;
  ringGeo = planeGeo = null;
}

// ---------------------------------------------------------------- materials + shader patch

interface RigUniforms {
  uDissolve: { value: number };
  uFlash: { value: THREE.Color };
  uRim: { value: THREE.Color };
  uGlow: { value: number };
  uOrigin: { value: THREE.Vector3 };
  uHeight: { value: number };
  [k: string]: THREE.IUniform;
}

const FRAG_HEAD = /* glsl */ `
uniform float uDissolve;
uniform vec3 uFlash;
uniform vec3 uRim;
uniform float uGlow;
uniform vec3 uOrigin;
uniform float uHeight;
varying vec3 vRigPos;
varying vec3 vRigRest;
float rigHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rigNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rigHash(i), rigHash(i + vec3(1,0,0)), f.x), mix(rigHash(i + vec3(0,1,0)), rigHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(rigHash(i + vec3(0,0,1)), rigHash(i + vec3(1,0,1)), f.x), mix(rigHash(i + vec3(0,1,1)), rigHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const FRAG_DISCARD = /* glsl */ `
float rigEdge = 0.0;
float rigChar = 0.0;
if (uDissolve > 0.0) {
  vec3 lp = vRigRest;
  float n = rigNoise(lp * 16.0) * 0.55 + rigNoise(lp * 37.0) * 0.25 + rigNoise(lp * 6.0) * 0.2;
  float h = clamp(lp.y / uHeight, 0.0, 1.0);
  float v = n * 0.62 + (1.0 - h) * 0.38;
  float th = uDissolve * 1.12 - 0.04;
  if (v < th) discard;
  rigEdge = 1.0 - smoothstep(0.0, 0.028, v - th);
  rigChar = 1.0 - smoothstep(0.0, 0.18, v - th);
}
`;

const FRAG_EMIT = /* glsl */ `
#ifdef RIG_EMISSIVE_VC
  totalEmissiveRadiance *= vColor.rgb * uGlow;
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.026, 0.024), rigChar);
{
  float rigFres = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float rigAbove = smoothstep(0.07, 0.14, (vRigPos.y - uOrigin.y) / max(uHeight * 1.2, 0.001));
  totalEmissiveRadiance += (uRim * rigFres * rigFres * rigFres + uFlash * (0.35 + 0.65 * rigFres)) * rigAbove;
}
totalEmissiveRadiance += vec3(1.0, 0.42, 0.1) * rigEdge * 3.2;
`;

function patchMaterial(m: THREE.MeshStandardMaterial, U: RigUniforms, emissiveVC: boolean) {
  if (emissiveVC) m.defines = { ...(m.defines ?? {}), RIG_EMISSIVE_VC: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader =
      'varying vec3 vRigPos;\nvarying vec3 vRigRest;\n' +
      sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRigRest = transformed;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vRigPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader =
      FRAG_HEAD +
      sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_DISCARD)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_EMIT);
  };
  m.customProgramCacheKey = () => 'ashen-rig-1' + (emissiveVC ? 'g' : '');
}

function baseMaterial(kind: Kind): THREE.MeshStandardMaterial {
  switch (kind) {
    case 'cloth':
      return clothMaterial('#ffffff');
    case 'leather':
      return leatherMaterial('#ffffff');
    case 'metal':
      return metalMaterial('steel');
    case 'skin':
      return skinMaterial('#ffffff');
    case 'paint':
      return paintMaterial('#ffffff', 0.62, 0);
    case 'glow':
      return glowMaterial('#ffffff', 1);
    case 'bone':
      return boneMaterial();
    case 'stone':
      return stoneMaterial('#c4c0b8');
    case 'wood':
      return woodMaterial('light');
  }
}

// ---------------------------------------------------------------- animation clips

export type Pose = Record<string, V3>;
export interface Key {
  t: number;
  p: Pose;
  /** easing into this key */
  e?: 'in' | 'out' | 'io';
}
export type Clip = Key[];

const DUR: Record<RigAnim, number> = { attack: 0.55, shoot: 0.6, cast: 0.7, hit: 0.35, death: 0.6, cheer: 0.8 };
const DISSOLVE = 1.0;

function ease(x: number, e: Key['e']) {
  if (e === 'in') return x * x * x;
  if (e === 'out') return 1 - (1 - x) * (1 - x) * (1 - x);
  return x * x * (3 - 2 * x);
}

function sampleClip(clip: Clip, t: number, acc: Map<string, THREE.Vector3>, w = 1) {
  let i = 0;
  while (i < clip.length - 2 && t > clip[i + 1].t) i++;
  const a = clip[i];
  const b = clip[Math.min(i + 1, clip.length - 1)];
  const span = b.t - a.t;
  const x = span <= 0 ? 1 : ease(clamp01((t - a.t) / span), b.e);
  const names = new Set([...Object.keys(a.p), ...Object.keys(b.p)]);
  names.forEach((n) => {
    const va = a.p[n] ?? [0, 0, 0];
    const vb = b.p[n] ?? [0, 0, 0];
    const v = acc.get(n);
    if (!v) return;
    v.x += (va[0] + (vb[0] - va[0]) * x) * w;
    v.y += (va[1] + (vb[1] - va[1]) * x) * w;
    v.z += (va[2] + (vb[2] - va[2]) * x) * w;
  });
}

function mirrorL(p: Pose): Pose {
  // copy right-arm values onto the left arm (mirrored splay/yaw) for two-handed swings
  const out: Pose = { ...p };
  for (const [r, l] of [
    ['armR', 'armL'],
    ['foreR', 'foreL'],
  ] as const) {
    const v = p[r];
    if (v && !p[l]) out[l] = [v[0] * 0.95, -v[1], -v[2]];
  }
  return out;
}

function bipedClips(m: Motion, H: number): Record<RigAnim, Clip> {
  const k = H / 0.8; // translation scale
  const P = (x: number, y: number, z: number): V3 => [x * k, y * k, z * k];
  let attack: Clip;
  switch (m.attack) {
    case 'thrust':
      attack = [
        { t: 0, p: {} },
        { t: 0.4, p: { armR: [0.75, 0, -0.25], foreR: [-1.0, 0, 0], torso: [-0.05, -0.4, 0], itemR: [0.3, 0, 0], $rot: [-0.05, 0, 0], $pos: P(0, 0, -0.03) }, e: 'out' },
        { t: 0.6, p: { armR: [-1.35, 0, 0.15], foreR: [0.2, 0, 0], torso: [0.15, 0.35, 0], itemR: [-0.4, 0, 0], armL: [0.4, 0, 0.2], $rot: [0.16, 0, 0], $pos: P(0, -0.01, 0.09) }, e: 'in' },
        { t: 0.75, p: { armR: [-1.2, 0, 0.1], foreR: [0.1, 0, 0], torso: [0.12, 0.3, 0], $rot: [0.12, 0, 0], $pos: P(0, 0, 0.07) } },
        { t: 1, p: {} },
      ];
      break;
    case 'overhead':
    case 'hammer':
    case 'great': {
      const up: Pose = { armR: [-2.7, 0, -0.35], foreR: [-0.5, 0, 0], itemR: [0.3, 0, 0], torso: [-0.22, -0.15, 0], head: [-0.1, 0, 0], $rot: [-0.08, 0, 0], $pos: P(0, 0.01, -0.02) };
      const down: Pose = { armR: [-0.75, 0, 0.2], foreR: [-0.1, 0, 0], itemR: [1.1, 0, 0], torso: [0.25, 0.12, 0], head: [-0.05, 0, 0], $rot: [0.16, 0, 0], $pos: P(0, -0.025, 0.08), legL: [-0.4, 0, 0], shinL: [0.5, 0, 0], legR: [0.25, 0, 0] };
      attack = [
        { t: 0, p: {} },
        { t: 0.45, p: m.twoHanded ? mirrorL(up) : { ...up, armL: [-0.5, 0, 0.35] }, e: 'out' },
        { t: 0.62, p: m.twoHanded ? mirrorL(down) : { ...down, armL: [0.35, 0, 0.25] }, e: 'in' },
        { t: 0.78, p: m.twoHanded ? mirrorL(down) : { ...down, armL: [0.3, 0, 0.25] } },
        { t: 1, p: {} },
      ];
      break;
    }
    case 'sweep': {
      const back: Pose = { armR: [-1.5, 0, -1.1], foreR: [-0.3, 0, 0], torso: [-0.05, -0.75, 0], hips: [0, -0.25, 0], armL: [-1.3, 0, 0.6], itemR: [0, 0, 0.4], $rot: [-0.04, 0, 0] };
      const fwd: Pose = { armR: [-1.3, 0, 0.8], foreR: [-0.1, 0, 0], torso: [0.15, 0.7, 0], hips: [0, 0.25, 0], armL: [-0.9, 0, -0.4], itemR: [0, 0, -0.3], $rot: [0.12, 0, 0], $pos: P(0, -0.01, 0.06) };
      attack = [
        { t: 0, p: {} },
        { t: 0.45, p: back, e: 'out' },
        { t: 0.66, p: fwd, e: 'in' },
        { t: 0.78, p: fwd },
        { t: 1, p: {} },
      ];
      break;
    }
    case 'claw':
      attack = [
        { t: 0, p: {} },
        { t: 0.22, p: { armR: [-2.2, 0, -0.5], foreR: [-0.6, 0, 0], torso: [-0.1, -0.3, 0], $rot: [-0.04, 0, 0] }, e: 'out' },
        { t: 0.38, p: { armR: [-0.4, 0, 0.6], foreR: [-0.2, 0, 0], armL: [-2.1, 0, -0.4], foreL: [-0.6, 0, 0], torso: [0.25, 0.35, 0], $rot: [0.15, 0, 0], $pos: P(0, -0.01, 0.07) }, e: 'in' },
        { t: 0.6, p: { armR: [0.2, 0, 0.3], armL: [-0.4, 0, -0.6], foreL: [-0.2, 0, 0], torso: [0.3, -0.35, 0], $rot: [0.18, 0, 0], $pos: P(0, -0.015, 0.09) }, e: 'in' },
        { t: 0.75, p: { armL: [-0.3, 0, -0.5], torso: [0.25, -0.25, 0], $rot: [0.14, 0, 0], $pos: P(0, -0.01, 0.07) } },
        { t: 1, p: {} },
      ];
      break;
    case 'slam': {
      const up: Pose = { armR: [-2.8, 0, 0.35], foreR: [-0.35, 0, 0], armL: [-2.8, 0, 0.35], foreL: [-0.35, 0, 0], torso: [-0.25, 0, 0], head: [-0.15, 0, 0], $rot: [-0.06, 0, 0], $pos: P(0, 0.02, -0.02) };
      const down: Pose = { armR: [-0.7, 0, 0.25], foreR: [-0.2, 0, 0], armL: [-0.7, 0, 0.25], foreL: [-0.2, 0, 0], torso: [0.42, 0, 0], head: [0.1, 0, 0], $rot: [0.15, 0, 0], $pos: P(0, -0.05, 0.07), legL: [-0.35, 0, 0], legR: [-0.35, 0, 0], shinL: [0.7, 0, 0], shinR: [0.7, 0, 0] };
      attack = [
        { t: 0, p: {} },
        { t: 0.48, p: up, e: 'out' },
        { t: 0.64, p: down, e: 'in' },
        { t: 0.8, p: down },
        { t: 1, p: {} },
      ];
      break;
    }
    case 'slash':
    default:
      attack = [
        { t: 0, p: {} },
        { t: 0.42, p: { armR: [-2.35, 0, -0.55], foreR: [-0.55, 0, 0], itemR: [0.35, 0, 0], torso: [-0.05, -0.35, 0], armL: [-0.45, 0, 0.3], $rot: [-0.05, 0, 0] }, e: 'out' },
        { t: 0.62, p: { armR: [-0.95, 0, 0.45], foreR: [0.2, 0, 0], itemR: [0.95, 0, 0], torso: [0.14, 0.35, 0], armL: [0.3, 0, 0.25], $rot: [0.14, 0, 0], $pos: P(0, -0.01, 0.075), legL: [-0.35, 0, 0], shinL: [0.35, 0, 0] }, e: 'in' },
        { t: 0.76, p: { armR: [-0.9, 0, 0.42], foreR: [0.2, 0, 0], itemR: [0.9, 0, 0], torso: [0.12, 0.3, 0], $rot: [0.12, 0, 0], $pos: P(0, -0.01, 0.065), legL: [-0.3, 0, 0], shinL: [0.3, 0, 0] } },
        { t: 1, p: {} },
      ];
  }

  let cast: Clip;
  switch (m.cast) {
    case 'staff':
      cast = [
        { t: 0, p: {} },
        { t: 0.35, p: { armR: [-1.0, 0, 0.1], foreR: [-0.5, 0, 0], armL: [-1.6, 0, 0.35], foreL: [-0.6, 0, 0], torso: [-0.12, 0.15, 0], head: [-0.15, 0, 0], $pos: P(0, 0.03, 0) }, e: 'out' },
        { t: 0.62, p: { armR: [-1.45, 0, 0.1], foreR: [-0.2, 0, 0], armL: [-1.5, 0, 0.1], foreL: [-0.1, 0, 0], torso: [0.12, -0.1, 0], head: [0.05, 0, 0], $rot: [0.08, 0, 0], $pos: P(0, 0.015, 0.04) }, e: 'in' },
        { t: 1, p: {} },
      ];
      break;
    case 'brazier':
      cast = [
        { t: 0, p: {} },
        { t: 0.4, p: { armR: [-1.4, 0, 0.1], foreR: [-0.6, 0, 0], armL: [-1.8, 0, 0.4], torso: [-0.18, 0, 0], head: [-0.2, 0, 0], $pos: P(0, 0.015, 0) }, e: 'out' },
        { t: 0.65, p: { armR: [-0.6, 0, 0.1], foreR: [-0.9, 0, 0], armL: [-1.2, 0, -0.1], torso: [0.25, 0, 0], head: [0.1, 0, 0], $rot: [0.1, 0, 0], $pos: P(0, 0, 0.05) }, e: 'in' },
        { t: 1, p: {} },
      ];
      break;
    case 'blade':
      cast = [
        { t: 0, p: {} },
        { t: 0.45, p: { armR: [-2.9, 0, 0.1], foreR: [-0.2, 0, 0], itemR: [0.2, 0, 0], armL: [-1.4, 0, 0.6], torso: [-0.2, 0, 0], head: [-0.25, 0, 0], $pos: P(0, 0.02, 0) }, e: 'out' },
        { t: 0.7, p: { armR: [-2.9, 0, 0.1], foreR: [-0.2, 0, 0], armL: [-1.6, 0, 0.9], torso: [-0.2, 0, 0], head: [-0.25, 0, 0], $pos: P(0, 0.025, 0) } },
        { t: 1, p: {} },
      ];
      break;
    case 'hands':
    default:
      cast = [
        { t: 0, p: {} },
        { t: 0.4, p: { armR: [-1.9, 0, -0.35], foreR: [-0.5, 0, 0], armL: [-1.9, 0, 0.35], foreL: [-0.5, 0, 0], torso: [-0.15, 0, 0], head: [-0.2, 0, 0], $pos: P(0, 0.02, 0) }, e: 'out' },
        { t: 0.65, p: { armR: [-1.4, 0, 0.15], foreR: [-0.1, 0, 0], armL: [-1.4, 0, -0.15], foreL: [-0.1, 0, 0], torso: [0.12, 0, 0], $rot: [0.08, 0, 0], $pos: P(0, 0, 0.04) }, e: 'in' },
        { t: 1, p: {} },
      ];
  }

  const shoot: Clip =
    m.shoot === 'bow'
      ? [
          { t: 0, p: {} },
          { t: 0.22, p: { armL: [-1.45, 0.0, -0.05], foreL: [-0.15, 0, 0], itemL: [0, 0, -0.35], torso: [0, 0.55, 0], head: [0, -0.5, 0], armR: [-1.4, 0, 0.55], foreR: [-1.2, 0, 0] }, e: 'out' },
          { t: 0.6, p: { armL: [-1.5, 0.0, -0.05], foreL: [-0.1, 0, 0], itemL: [0, 0, -0.35], torso: [0, 0.6, 0], head: [0, -0.55, 0], armR: [-1.35, 0.0, -0.75], foreR: [-1.9, 0, 0] } },
          { t: 0.68, p: { armL: [-1.4, 0, -0.05], foreL: [-0.1, 0, 0], itemL: [0, 0, -0.35], torso: [-0.04, 0.6, 0], head: [0, -0.55, 0], armR: [-1.1, 0, -1.1], foreR: [-0.9, 0, 0], $rot: [-0.03, 0, 0] }, e: 'in' },
          { t: 1, p: {} },
        ]
      : [
          { t: 0, p: {} },
          { t: 0.45, p: { armR: [-2.5, 0, -0.5], foreR: [-1.0, 0, 0], torso: [-0.15, -0.45, 0], armL: [-0.8, 0, 0.4], $rot: [-0.06, 0, 0] }, e: 'out' },
          { t: 0.62, p: { armR: [-1.0, 0, 0.3], foreR: [-0.1, 0, 0], torso: [0.2, 0.35, 0], armL: [0.2, 0, 0.3], $rot: [0.12, 0, 0], $pos: P(0, 0, 0.05) }, e: 'in' },
          { t: 1, p: {} },
        ];

  const hit: Clip = [
    { t: 0, p: {} },
    { t: 0.28, p: { torso: [-0.32, 0.1, 0.06], head: [-0.4, 0, 0.1], armR: [0.35, 0, -0.25], armL: [0.35, 0, 0.25], $rot: [-0.12, 0, 0.04], $pos: P(0, 0, -0.06) }, e: 'out' },
    { t: 1, p: {} },
  ];

  const cheerUp: Pose = { armR: [-2.9, 0, -0.25], foreR: [-0.2, 0, 0], itemR: [0.3, 0, 0], armL: [-0.4, 0, 0.5], head: [-0.25, 0, 0], torso: [-0.1, 0, 0] };
  const cheer: Clip = [
    { t: 0, p: {} },
    { t: 0.22, p: { ...cheerUp, $pos: P(0, 0.07, 0) }, e: 'out' },
    { t: 0.42, p: { ...cheerUp, $pos: P(0, 0, 0) }, e: 'in' },
    { t: 0.6, p: { ...cheerUp, $pos: P(0, 0.05, 0) }, e: 'out' },
    { t: 0.78, p: { ...cheerUp, $pos: P(0, 0, 0) }, e: 'in' },
    { t: 1, p: {} },
  ];

  const kneel: Pose = {
    legL: [-1.25, 0, 0.12],
    legR: [-0.95, 0, -0.12],
    shinL: [2.0, 0, 0],
    shinR: [1.8, 0, 0],
    torso: [0.45, 0, 0.1],
    head: [0.45, 0.2, 0],
    armL: [0.1, 0, 0.35],
    armR: [0.15, 0, -0.3],
    cape1: [0.2, 0, 0],
    $pos: P(0, -0.2, 0.04),
  };
  const death: Clip = [
    { t: 0, p: {} },
    { t: 0.18, p: { torso: [-0.35, 0, 0], head: [-0.4, 0, 0], armR: [0.4, 0, -0.3], armL: [0.4, 0, 0.3], $rot: [-0.1, 0, 0] }, e: 'out' },
    { t: 0.55, p: kneel, e: 'io' },
    { t: 1, p: { ...kneel, torso: [0.85, 0.1, 0.25], head: [0.55, 0.35, 0], armL: [0.35, 0, 0.6], armR: [0.5, 0, -0.5], $rot: [0.3, 0, 0.32], $pos: P(0, -0.24, -0.05) }, e: 'in' },
  ];
  return { attack, cast, shoot, hit, cheer, death };
}

function quadClips(H: number): Record<RigAnim, Clip> {
  const k = H / 0.5;
  const P = (x: number, y: number, z: number): V3 => [x * k, y * k, z * k];
  const bite: Clip = [
    { t: 0, p: {} },
    { t: 0.4, p: { hips: [0.12, 0, 0], torso: [0.08, 0, 0], head: [0.25, 0, 0], jaw: [0.1, 0, 0], legBL: [-0.35, 0, 0], legBR: [-0.35, 0, 0], legFL: [0.3, 0, 0], legFR: [0.3, 0, 0], $pos: P(0, -0.03, -0.05), tail1: [-0.4, 0, 0] }, e: 'out' },
    { t: 0.6, p: { hips: [-0.1, 0, 0], torso: [-0.1, 0, 0], head: [-0.35, 0, 0], jaw: [0.75, 0, 0], legFL: [-0.9, 0, 0], legFR: [-0.7, 0, 0], legBL: [0.45, 0, 0], legBR: [0.45, 0, 0], $pos: P(0, 0.03, 0.14), tail1: [0.3, 0, 0] }, e: 'in' },
    { t: 0.72, p: { head: [0.1, 0, 0], jaw: [0, 0, 0], legFL: [-0.4, 0, 0], legFR: [-0.3, 0, 0], $pos: P(0, 0, 0.1) } },
    { t: 1, p: {} },
  ];
  const howl: Clip = [
    { t: 0, p: {} },
    { t: 0.35, p: { torso: [-0.25, 0, 0], head: [-0.9, 0, 0], jaw: [0.55, 0, 0], legFL: [-0.2, 0, 0], legFR: [-0.2, 0, 0], tail1: [-0.3, 0, 0] }, e: 'out' },
    { t: 0.75, p: { torso: [-0.25, 0, 0], head: [-0.95, 0.1, 0], jaw: [0.6, 0, 0], legFL: [-0.2, 0, 0], legFR: [-0.2, 0, 0], tail1: [-0.3, 0, 0] } },
    { t: 1, p: {} },
  ];
  const hit: Clip = [
    { t: 0, p: {} },
    { t: 0.28, p: { torso: [0.2, 0.2, 0.1], head: [-0.35, 0.3, 0], hips: [0, 0, -0.1], $pos: P(0, 0.02, -0.06), $rot: [-0.1, 0, 0.08] }, e: 'out' },
    { t: 1, p: {} },
  ];
  const cheer: Clip = [
    { t: 0, p: {} },
    { t: 0.25, p: { torso: [-0.3, 0, 0], head: [-0.8, 0, 0], jaw: [0.5, 0, 0], legFL: [-0.6, 0, 0], legFR: [-0.6, 0, 0], $pos: P(0, 0.05, 0), tail1: [-0.5, 0.4, 0] }, e: 'out' },
    { t: 0.55, p: { torso: [-0.2, 0, 0], head: [-0.7, 0, 0], jaw: [0.4, 0, 0], tail1: [-0.5, -0.4, 0] } },
    { t: 1, p: {} },
  ];
  const slump: Pose = {
    legFL: [-0.9, 0, 0.5],
    legFR: [-0.7, 0, -0.3],
    legBL: [0.8, 0, 0.5],
    legBR: [0.7, 0, -0.2],
    shinFL: [1.2, 0, 0],
    shinBL: [-1.0, 0, 0],
    head: [0.6, 0.4, 0],
    tail1: [0.4, 0.3, 0],
    $pos: P(0, -0.17, 0),
    $rot: [0, 0, 1.15],
  };
  const death: Clip = [
    { t: 0, p: {} },
    { t: 0.2, p: { head: [-0.6, 0, 0], jaw: [0.5, 0, 0], torso: [-0.15, 0, 0], $rot: [-0.1, 0, 0] }, e: 'out' },
    { t: 1, p: slump, e: 'io' },
  ];
  return { attack: bite, cast: howl, shoot: howl, hit, cheer, death };
}

// ---------------------------------------------------------------- the rig instance

const HL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const HL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAmt; uniform float uTime; uniform float uDash; uniform float uR;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float d = (r - uR) / 0.035;
  float core = exp(-d * d * 2.5);
  float halo = exp(-pow((r - uR) / 0.16, 2.0)) * 0.45;
  float a = atan(p.y, p.x);
  float dash = mix(1.0, 0.45 + 0.55 * step(0.0, sin(a * 9.0 + uTime * 2.4)), uDash);
  float inner = smoothstep(uR - 0.25, uR, r) * (r < uR ? 0.25 : 0.0);
  float v = (core * dash + halo + inner) * uAmt;
  if (v < 0.003) discard;
  gl_FragColor = vec4(uColor * v, v);
}
`;

const ASH_COUNT = 48;

class RigInstance implements Rig {
  root = new THREE.Group();
  height: number;
  private scaleG = new THREE.Group();
  private figure = new THREE.Group();
  private bones: Record<string, THREE.Bone> = {};
  private boneList: THREE.Bone[] = [];
  private skeleton: THREE.Skeleton;
  private meshes: THREE.Mesh[] = [];
  private mats = new Map<Kind, THREE.MeshStandardMaterial>();
  private owned: Array<{ dispose(): void }> = [];
  private U: RigUniforms;
  private acc = new Map<string, THREE.Vector3>();
  private clips: Record<RigAnim, Clip>;
  private motion: Motion;
  private attach: Record<string, THREE.Object3D> = {};
  private anim: RigAnim | null = null;
  private animT = 0;
  private animDur = 0;
  private walkW = 0;
  private moving = false;
  private phase = 0;
  private dead = false;
  private highlight: 0 | 1 | 2 = 0;
  private hlMat: THREE.ShaderMaterial;
  private hlMesh: THREE.Mesh;
  private flare: THREE.Sprite;
  private flareMat: THREE.SpriteMaterial;
  private aura?: { sprite: THREE.Sprite; ground: THREE.Mesh; base: number };
  private ash?: { points: THREE.Points; vel: Float32Array; seed: Float32Array };
  private shadow: THREE.Mesh;
  private seedPhase: number;
  private tpl: Template;
  private flash = 0;
  private bodyH: number;
  private scale: number;
  private baseGlow = 1;

  /** Follows the setting mid-quest (idle breathing, pulses, boss glow). */
  setReducedMotion(v: boolean) {
    this.opts = { ...this.opts, reducedMotion: v };
  }

  constructor(tpl: Template, private opts: RigOptions, plinth: PlinthStyle, tint?: (kind: Kind, r: () => number) => THREE.Color | null) {
    this.tpl = tpl;
    this.motion = tpl.motion;
    const r = rng(opts.seed * 7919 + 13);
    this.seedPhase = r() * Math.PI * 2;
    this.scale = (opts.boss ? 1.25 : 1) * (plinth.kind === 'monster' ? 0.97 + r() * 0.06 : 1);
    this.bodyH = tpl.height;
    this.height = (PLINTH_H + tpl.height) * this.scale;
    this.root.name = 'rig';
    this.scaleG.scale.setScalar(this.scale);
    this.root.add(this.scaleG);
    this.figure.position.y = PLINTH_H;
    this.scaleG.add(this.figure);

    this.U = {
      uDissolve: { value: 0 },
      uFlash: { value: new THREE.Color(0, 0, 0) },
      uRim: { value: new THREE.Color(0, 0, 0) },
      uGlow: { value: 1 },
      uOrigin: { value: new THREE.Vector3() },
      uHeight: { value: tpl.height },
    };
    if (opts.boss) this.U.uRim.value.set('#ff6a1a').multiplyScalar(0.25);

    // materials (cloned per rig so the flash/dissolve uniforms are per figure)
    const mat = (kind: Kind) => {
      let m = this.mats.get(kind);
      if (!m) {
        m = baseMaterial(kind).clone() as THREE.MeshStandardMaterial;
        m.vertexColors = true;
        if (kind === 'cloth') m.side = THREE.DoubleSide;
        if (kind === 'skin') (m as THREE.MeshPhysicalMaterial).sheen = 0.16;
        // stay readable in scenes without an environment map
        if (kind === 'metal') {
          m.metalness = 0.72;
          m.roughness = 0.34;
        }
        const t = tint?.(kind, r);
        if (t) m.color.multiply(t);
        if (opts.boss && kind === 'glow') m.emissiveIntensity *= 1.35;
        patchMaterial(m, this.U, kind === 'glow');
        this.mats.set(kind, m);
      }
      return m;
    };

    // bones
    const byName = new Map<string, BoneDef>();
    tpl.bones.forEach((bd) => byName.set(bd.name, bd));
    for (const bd of tpl.bones) {
      const bone = new THREE.Bone();
      bone.name = bd.name;
      const parent = bd.parent ? byName.get(bd.parent)! : null;
      bone.position.set(bd.pos[0] - (parent?.pos[0] ?? 0), bd.pos[1] - (parent?.pos[1] ?? 0), bd.pos[2] - (parent?.pos[2] ?? 0));
      this.bones[bd.name] = bone;
      this.boneList.push(bone);
      this.acc.set(bd.name, new THREE.Vector3());
    }
    for (const bd of tpl.bones) {
      const bone = this.bones[bd.name];
      if (bd.parent) this.bones[bd.parent].add(bone);
      else this.figure.add(bone);
    }
    this.acc.set('$rot', new THREE.Vector3());
    this.acc.set('$pos', new THREE.Vector3());

    // attachments
    for (const a of tpl.attachments) {
      const pivot = new THREE.Group();
      pivot.position.set(a.local[0], a.local[1], a.local[2]);
      const g = new THREE.Group();
      g.name = a.name;
      pivot.add(g);
      for (const mt of a.meshes) {
        const mesh = new THREE.Mesh(mt.geom, mat(mt.kind));
        mesh.castShadow = mt.kind !== 'glow' && opts.quality !== 'low';
        g.add(mesh);
        this.meshes.push(mesh);
      }
      this.bones[a.bone].add(pivot);
      this.attach[a.name] = g;
    }

    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.boneList);
    const sphere = new THREE.Sphere(new THREE.Vector3(0, tpl.height * 0.5, 0), tpl.height * 1.1);
    for (const mt of tpl.meshes) {
      const mesh = new THREE.SkinnedMesh(mt.geom, mat(mt.kind));
      mesh.castShadow = mt.kind !== 'glow';
      mesh.receiveShadow = true;
      this.figure.add(mesh);
      mesh.bind(this.skeleton);
      mesh.boundingSphere = sphere.clone();
      this.meshes.push(mesh);
    }

    // plinth
    for (const mt of plinthTemplate(plinth, tpl.motion.baseR, opts.quality)) {
      const mesh = new THREE.Mesh(mt.geom, mat(mt.kind));
      mesh.receiveShadow = true;
      mesh.castShadow = mt.kind === 'metal' && opts.quality === 'high';
      this.scaleG.add(mesh);
      this.meshes.push(mesh);
    }

    // contact shadow
    const shMat = new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, depthWrite: false, opacity: 0.85 });
    this.owned.push(shMat);
    this.shadow = new THREE.Mesh(getPlane(), shMat);
    this.shadow.scale.setScalar(tpl.motion.baseR * 2.9);
    this.shadow.position.y = 0.002;
    this.shadow.renderOrder = -1;
    this.scaleG.add(this.shadow);

    // highlight ring
    this.hlMat = new THREE.ShaderMaterial({
      vertexShader: HL_VERT,
      fragmentShader: HL_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color('#ffc864') },
        uAmt: { value: 0 },
        uTime: { value: 0 },
        uDash: { value: 0 },
        uR: { value: 0.7 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.owned.push(this.hlMat);
    this.hlMesh = new THREE.Mesh(getRingGeo(), this.hlMat);
    const ringSize = (tpl.motion.baseR + 0.03) / 0.7;
    this.hlMesh.scale.setScalar(ringSize * 2);
    this.hlMesh.position.y = 0.006;
    this.hlMesh.visible = false;
    this.hlMesh.renderOrder = 2;
    this.scaleG.add(this.hlMesh);

    // cast flare at the focus socket
    this.flareMat = new THREE.SpriteMaterial({
      map: getSoftTex(),
      color: new THREE.Color(tpl.motion.flare),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      toneMapped: false,
    });
    this.owned.push(this.flareMat);
    this.flare = new THREE.Sprite(this.flareMat);
    this.flare.visible = false;
    const sk = tpl.sockets[tpl.motion.focus];
    if (sk) {
      this.flare.position.set(sk.local[0], sk.local[1], sk.local[2]);
      this.bones[sk.bone].add(this.flare);
    } else {
      this.flare.position.set(0, tpl.height * 0.7, 0.1);
      this.figure.add(this.flare);
    }

    // boss aura
    if (opts.boss) {
      const am = new THREE.SpriteMaterial({
        map: getSoftTex(),
        color: new THREE.Color('#ff6a1a'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.22,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(am);
      sprite.scale.set(tpl.height * 1.5, tpl.height * 1.9, 1);
      sprite.position.set(0, PLINTH_H + tpl.height * 0.5, -0.12);
      sprite.renderOrder = -2;
      this.scaleG.add(sprite);
      const gm = new THREE.MeshBasicMaterial({
        map: getSoftTex(),
        color: new THREE.Color('#ff5a10'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.22,
        toneMapped: false,
      });
      const ground = new THREE.Mesh(getPlane(), gm);
      ground.scale.setScalar(tpl.motion.baseR * 3.6);
      ground.position.y = 0.004;
      this.scaleG.add(ground);
      this.owned.push(am, gm);
      this.aura = { sprite, ground, base: 0.22 };
    }

    this.clips = { ...(tpl.motion.plan === 'quad' ? quadClips(tpl.height) : bipedClips(tpl.motion, tpl.height)), ...(tpl.motion.clips ?? {}) };
  }

  play(anim: RigAnim): number {
    if (this.dead) return 0;
    let dur = DUR[anim];
    if (anim === 'attack') dur *= 1 + this.motion.heavy * 0.25;
    if (this.opts.reducedMotion && anim === 'cheer') dur *= 0.75;
    this.anim = anim;
    this.animT = 0;
    this.animDur = dur;
    if (anim === 'hit') this.flash = 1;
    if (anim === 'death') {
      this.dead = true;
      this.moving = false;
      return dur + DISSOLVE;
    }
    return dur;
  }

  setMoving(moving: boolean) {
    if (!this.dead) this.moving = moving;
  }

  setHighlight(mode: 0 | 1 | 2) {
    this.highlight = mode;
    this.hlMesh.visible = mode !== 0 && !this.dead;
    const u = this.hlMat.uniforms;
    if (mode === 1) {
      (u.uColor.value as THREE.Color).set('#ffc864').multiplyScalar(1.3);
      u.uDash.value = 0;
    } else if (mode === 2) {
      (u.uColor.value as THREE.Color).set('#ff3b2a').multiplyScalar(1.4);
      u.uDash.value = 1;
    }
  }

  update(dt: number, time: number) {
    const reduced = !!this.opts.reducedMotion;
    const m = this.motion;
    const ph = this.seedPhase;
    dt = Math.min(dt, 0.1);

    // one-shot clock
    let t01 = 0;
    if (this.anim) {
      this.animT += dt;
      t01 = this.animT / this.animDur;
      if (this.anim !== 'death' && t01 >= 1) {
        this.anim = null;
        t01 = 0;
      }
    }

    // walk blend
    const target = this.moving ? 1 : 0;
    this.walkW += (target - this.walkW) * Math.min(1, dt * 8);
    if (this.walkW > 0.001) this.phase += dt * m.cadence * Math.PI * 2 * (0.4 + 0.6 * this.walkW);

    this.acc.forEach((v) => v.set(0, 0, 0));
    const A = (n: string, x: number, y = 0, z = 0) => {
      const v = this.acc.get(n);
      if (v) {
        v.x += x;
        v.y += y;
        v.z += z;
      }
    };

    // idle (breathing, looking around)
    if (!reduced && !this.dead) {
      const sp = 1 - m.heavy * 0.45;
      const br = Math.sin(time * 1.7 * sp + ph);
      const look = Math.sin(time * 0.31 * sp + ph * 1.7) + 0.4 * Math.sin(time * 0.83 + ph);
      const iw = 1 - this.walkW * 0.6;
      if (m.plan === 'biped') {
        A('torso', br * 0.022 * iw, 0, 0);
        A('head', -br * 0.015 + Math.sin(time * 0.47 + ph) * 0.03, look * 0.1 * iw, 0);
        A('armL', br * 0.02, 0, br * 0.025 * iw);
        A('armR', br * 0.02, 0, -br * 0.025 * iw);
        A('hips', 0, Math.sin(time * 0.23 + ph) * 0.03 * iw, 0);
        A('$pos', 0, (br * 0.5 + 0.5) * 0.002 * this.bodyH, 0);
        A('cape1', 0.04 + Math.sin(time * 1.1 + ph) * 0.035, 0, Math.sin(time * 0.7 + ph) * 0.03);
        A('cape2', Math.sin(time * 1.3 + ph + 1) * 0.05, 0, 0);
        A('braid', Math.sin(time * 1.2 + ph) * 0.06, 0, Math.sin(time * 0.9 + ph) * 0.05);
      } else {
        A('torso', br * 0.03, 0, 0);
        A('hips', -br * 0.02, 0, 0);
        A('head', Math.sin(time * 0.6 + ph) * 0.06, look * 0.2 * iw, 0);
        A('jaw', (Math.sin(time * 2.6 + ph) * 0.5 + 0.5) * 0.12, 0, 0);
        const wag = Math.sin(time * 2.2 + ph);
        A('tail1', 0, wag * 0.25, 0);
        A('tail2', 0, wag * 0.3, 0);
        A('tail3', 0, wag * 0.35, 0);
      }
      if (m.twitch > 0) {
        const tw = Math.pow(Math.max(0, Math.sin(time * 1.9 + ph * 3)), 12);
        A('head', 0, tw * 0.5 * m.twitch * Math.sign(Math.sin(time * 0.7 + ph)), tw * 0.2 * m.twitch);
      }
    }

    // walk cycle
    const w = this.walkW;
    if (w > 0.001) {
      const s = Math.sin(this.phase);
      const c = Math.cos(this.phase);
      const st = m.stride * w;
      const H = this.bodyH;
      if (m.plan === 'biped') {
        A('legL', -s * st);
        A('legR', s * st);
        A('shinL', Math.max(0, c) * st * 1.3);
        A('shinR', Math.max(0, -c) * st * 1.3);
        A('armL', s * m.armSwing * w);
        A('armR', -s * m.armSwing * w * 0.7);
        A('foreL', -Math.max(0, s) * 0.2 * w);
        A('foreR', -Math.max(0, -s) * 0.2 * w);
        A('torso', 0.03 * w, s * 0.09 * w, 0);
        A('hips', 0, -s * 0.07 * w, c * 0.03 * w);
        A('head', -0.03 * w, -s * 0.05 * w, 0);
        A('$pos', 0, (Math.abs(c) - 0.6) * 0.025 * H * w * (1 + m.heavy), 0);
        A('$rot', m.lean * w, 0, s * 0.03 * w * (1 + m.heavy));
        A('cape1', 0.3 * w, 0, 0);
        A('cape2', (0.2 + Math.sin(this.phase * 2) * 0.1) * w, 0, 0);
        A('braid', 0.35 * w + Math.sin(this.phase * 2) * 0.1 * w, 0, 0);
      } else {
        A('legFL', -s * st);
        A('legBR', -s * st);
        A('legFR', s * st);
        A('legBL', s * st);
        A('shinFL', Math.max(0, c) * st * 1.1);
        A('shinBR', -Math.max(0, c) * st * 1.0);
        A('shinFR', Math.max(0, -c) * st * 1.1);
        A('shinBL', -Math.max(0, -c) * st * 1.0);
        A('torso', Math.sin(this.phase * 2) * 0.04 * w);
        A('head', Math.sin(this.phase * 2 + 1) * 0.06 * w);
        A('tail1', -0.2 * w, Math.sin(this.phase) * 0.2 * w, 0);
        A('tail2', 0, Math.sin(this.phase + 0.6) * 0.25 * w, 0);
        A('$pos', 0, (Math.abs(Math.sin(this.phase * 2)) - 0.5) * 0.02 * H * w, 0);
      }
    }

    // one-shot
    if (this.anim) {
      const clip = this.clips[this.anim];
      sampleClip(clip, clamp01(t01), this.acc, 1);
    }

    // apply to bones
    for (const name in this.bones) {
      const v = this.acc.get(name)!;
      this.bones[name].rotation.set(v.x, v.y, v.z);
    }
    const rot = this.acc.get('$rot')!;
    const pos = this.acc.get('$pos')!;
    this.figure.rotation.set(rot.x, rot.y, rot.z);
    this.figure.position.set(pos.x, PLINTH_H + pos.y, pos.z);

    // effects
    this.flash = Math.max(0, this.flash - dt / 0.3);
    const f = this.flash * this.flash;
    this.U.uFlash.value.setRGB(1.25 * f, 0.1 * f, 0.05 * f);

    let glow = this.baseGlow;
    let flareAmt = 0;
    if (this.anim === 'cast' || (this.anim === 'shoot' && m.shoot === 'howl')) {
      const k = Math.sin(clamp01(t01) * Math.PI);
      glow += k * 1.6;
      flareAmt = k;
    } else if (this.anim === 'attack' && m.attack === 'hammer') {
      glow += Math.sin(clamp01(t01) * Math.PI) * 1.2;
    }
    if (this.opts.boss && !reduced) glow *= 1 + Math.sin(time * 2.1 + ph) * 0.12;
    this.U.uGlow.value = glow;
    this.flare.visible = flareAmt > 0.01;
    if (this.flare.visible) {
      this.flareMat.opacity = flareAmt;
      const sz = (0.09 + flareAmt * 0.13) * (reduced ? 1 : 1 + Math.sin(time * 30) * 0.05);
      this.flare.scale.setScalar(sz);
    }

    // highlight ring
    if (this.highlight) {
      const u = this.hlMat.uniforms;
      u.uTime.value = reduced ? 0 : time;
      u.uAmt.value = this.highlight === 2 && !reduced ? 0.75 + Math.sin(time * 6) * 0.35 : this.highlight === 1 && !reduced ? 0.9 + Math.sin(time * 2) * 0.1 : 0.9;
    }

    // boss aura
    if (this.aura) {
      const p = reduced ? 0 : Math.sin(time * 1.7 + ph);
      (this.aura.sprite.material as THREE.SpriteMaterial).opacity = this.aura.base * (1 + p * 0.25) * (1 - this.U.uDissolve.value);
      (this.aura.ground.material as THREE.MeshBasicMaterial).opacity = 0.22 * (1 + p * 0.2) * (1 - this.U.uDissolve.value);
    }

    // death → ash
    if (this.dead && this.anim === 'death') {
      const dIn = this.animT - this.animDur;
      if (dIn > 0) {
        const d = clamp01(dIn / DISSOLVE);
        if (this.U.uDissolve.value === 0) this.startAsh();
        this.U.uDissolve.value = Math.max(0.001, d);
        (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - d);
        this.updateAsh(dt, d);
        if (d >= 1) {
          this.root.visible = false;
          this.anim = null;
        }
      }
    }

    this.root.getWorldPosition(this.U.uOrigin.value);

    if (this.tpl.extras) {
      this.tpl.extras({
        attach: this.attach,
        bones: this.bones,
        time,
        dt,
        anim: this.anim,
        t: clamp01(t01),
        walk: this.walkW,
        reduced,
        glow: this.U.uGlow,
        seed: ph,
      });
    }
  }

  private startAsh() {
    this.hlMesh.visible = false;
    this.meshes.forEach((m) => (m.castShadow = false));
    const n = this.opts.quality === 'low' ? ASH_COUNT / 2 : ASH_COUNT;
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    const r = rng(this.opts.seed + 99);
    const H = this.bodyH;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.16;
      pos[i * 3] = Math.cos(a) * d;
      pos[i * 3 + 1] = PLINTH_H + r() * H * 0.8;
      pos[i * 3 + 2] = Math.sin(a) * d;
      vel[i * 3] = (r() - 0.5) * 0.12;
      vel[i * 3 + 1] = 0.12 + r() * 0.3;
      vel[i * 3 + 2] = (r() - 0.5) * 0.12;
      seed[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      map: getSoftTex(),
      color: new THREE.Color('#ff9a4a'),
      size: 0.05,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 1,
      toneMapped: false,
    });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    this.scaleG.add(points);
    this.owned.push(g, m);
    this.ash = { points, vel, seed };
  }

  private updateAsh(dt: number, d: number) {
    if (!this.ash) return;
    const pos = this.ash.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      arr[i * 3] += this.ash.vel[i * 3] * dt;
      arr[i * 3 + 1] += this.ash.vel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.ash.vel[i * 3 + 2] * dt;
      this.ash.vel[i * 3] += Math.sin(d * 9 + this.ash.seed[i] * 20) * dt * 0.08;
    }
    pos.needsUpdate = true;
    const m = this.ash.points.material as THREE.PointsMaterial;
    m.opacity = Math.sin(Math.min(1, d * 1.15) * Math.PI) * 0.95;
    m.color.setRGB(1, 0.6 - d * 0.35, 0.29 - d * 0.2);
  }

  dispose() {
    this.root.removeFromParent();
    this.skeleton.dispose();
    this.mats.forEach((m) => m.dispose());
    this.mats.clear();
    this.owned.forEach((o) => o.dispose());
    this.owned.length = 0;
  }
}

export function makeRig(
  tpl: Template,
  opts: RigOptions,
  plinth: PlinthStyle,
  tint?: (kind: Kind, r: () => number) => THREE.Color | null
): Rig {
  const rig = new RigInstance(tpl, opts, plinth, tint);
  rig.update(0, 0);
  return rig;
}
