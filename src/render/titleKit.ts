// The title backdrop's layout and shared pieces: where the gate stands, the noise its shaders
// share, the broken columns and rocks, the rune atlas; and what the scene lends its parts.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeCanvas } from './canvas';
import { plain } from './geometry';
import { rng } from '../lib/math';
import type { Quality } from './types';

/** What the title scene lends the parts it builds: where to add them, what to dispose of with it. */
export interface TitleKit {
  scene: THREE.Scene;
  own<T extends { dispose(): void }>(x: T): T;
  tex(c: HTMLCanvasElement, srgb?: boolean): THREE.CanvasTexture;
  /** Shader time, shared by every animated material. */
  timeU: { value: number };
  q: Quality;
  /** How many sides round things have. */
  segs: number;
}

/** The materials the backdrop is built of. */
export interface TitleStone {
  arch: THREE.MeshStandardMaterial;
  statue: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  throne: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
}

/** World x of the gate's centre (right of frame centre, leaving the left for the menu). */
export const GX = 2.2;
export const ARCH_R = 2.6;
export const ARCH_SPRING = 6;
export const WALL_DEPTH = 2.4;
export const CEILING = 15.5;
/** The stair down from the gate, and the deep hall at its foot. */
export const STEPS = 22;
export const STEP_RISE = 0.19;
export const STEP_RUN = 0.78;
export const HALL_Y = -STEPS * STEP_RISE;
export const STAIR_END = -WALL_DEPTH / 2 - STEPS * STEP_RUN;
/** The ash throne sits off-axis, on the camera's line of sight through the gate. */
export const THRONE_X = GX + 9.5;
export const THRONE_Z = STAIR_END - 10;
/** Which way the light falls through the cracks above. */
export const RAY_DIR = new THREE.Vector3(0.32, -1, 0.42).normalize();

export const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 i1 = i + vec2(1.0, 0.0);
  vec2 i2 = i + vec2(0.0, 1.0);
  vec2 i3 = i + vec2(1.0, 1.0);
  if (period > 0.0) {
    i.x = mod(i.x, period); i1.x = mod(i1.x, period); i2.x = mod(i2.x, period); i3.x = mod(i3.x, period);
  }
  return mix(mix(hash12(i), hash12(i1), u.x), mix(hash12(i2), hash12(i3), u.x), u.y);
}
float fbm(vec2 p, float period) {
  float v = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) {
    v += a * vnoise(p, period);
    p = p * 2.0 + vec2(1.7, 9.2);
    period *= 2.0;
    a *= 0.5;
  }
  return v;
}
`;

// ---------------------------------------------------------------- geometry helpers

export type Geo = THREE.BufferGeometry;

/** A fluted column shaft whose top edge is broken off. */
export function brokenColumn(r: number, h: number, seed: number, segs: number): Geo {
  const g = new THREE.CylinderGeometry(r * 0.94, r, h, segs, Math.max(4, Math.round(h * 1.5)), false);
  const rand = rng(seed);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const breaks = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    if (rad > 1e-4) {
      const flute = 1 - 0.05 * Math.max(0, Math.cos(a * 12));
      pos.setX(i, x * flute);
      pos.setZ(i, z * flute);
    }
    if (y > h / 2 - 1e-4) {
      // jagged break: shared per angle so the cap and the side stay welded
      const key = rad > 1e-4 ? a.toFixed(3) : 'c';
      if (!breaks.has(key)) breaks.set(key, -rand() * Math.min(1.1, h * 0.3) + (key === 'c' ? -0.25 : 0));
      pos.setY(i, y + breaks.get(key)!);
    }
  }
  g.computeVertexNormals();
  g.translate(0, h / 2, 0);
  return g;
}

/**
 * A king's head in worn stone, facing +z, about 1 in radius before the beard: heavy brow, shut
 * eyes, a long nose, moustache and a grooved beard drawn to a point. A sphere pushed into shape.
 */
export function carvedHead(cols: number, rows: number): Geo {
  const g = new THREE.SphereGeometry(1, cols, rows);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  /** A soft bump of width `w` round 0. */
  const bump = (d: number, w: number) => Math.exp(-(d * d) / (w * w));
  const step = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);
    // only the front carries the face
    const front = step(z, 0.05, 0.45);
    const beard = step(-y, 0.42, 0.95);
    let d = 0;
    // the brow, lower between the eyes, over deep sockets with shut lids
    d += 0.17 * bump(y - 0.2 - 0.2 * ax, 0.09) * step(0.85 - ax, 0, 0.3);
    d -= 0.24 * bump(ax - 0.32, 0.17) * bump(y - 0.06, 0.12);
    d += 0.13 * bump(ax - 0.32, 0.12) * bump(y - 0.02, 0.06);
    // the nose: from the brow, wider and higher towards its tip, cut under it
    const tip = step(0.26 - y, 0, 0.42) * step(y, -0.27, -0.2);
    d += (0.1 + 0.27 * tip) * bump(x, 0.075 + 0.055 * tip) * step(y, -0.27, -0.2) * step(0.32 - y, 0, 0.1);
    // cheekbones and hollow cheeks
    d += 0.08 * bump(ax - 0.5, 0.16) * bump(y + 0.12, 0.11);
    d -= 0.1 * bump(ax - 0.46, 0.13) * bump(y + 0.36, 0.13);
    // a drooping moustache over a shut mouth
    d += 0.13 * bump(ax - 0.17, 0.17) * bump(y + 0.33 + 0.22 * ax, 0.06);
    d -= 0.1 * bump(x, 0.2) * bump(y + 0.46, 0.035);
    d += 0.07 * bump(x, 0.16) * bump(y + 0.55, 0.06);
    // the beard's strands
    d += 0.035 * beard * Math.sin(x * 34 + y * 3);
    pos.setXYZ(i, x * (1 - 0.18 * beard), y - 1.15 * beard, z + d * front + 0.95 * beard * front);
  }
  g.computeVertexNormals();
  return g;
}

/** A stone king's armoured hand closed on the sword's grip (which stands at x 0, z 1.06), from side `sx` at height `y`. */
export function gauntlet(sx: number, y: number, lo: boolean): Geo[] {
  const at = (x: number, dy: number, z: number, turn = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y + dy, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(1, 1, 1));
  // the back of the hand and its knuckle plate
  const parts = [plain(new RoundedBoxGeometry(0.24, 0.4, 0.3, 2, 0.08), at(sx * 0.2, 0, 1.03, -sx * 0.25)), plain(new RoundedBoxGeometry(0.1, 0.34, 0.24, 1, 0.04), at(sx * 0.27, 0.01, 1.1, -sx * 0.5))];
  // four fingers round the grip
  const arc = Math.PI * 1.2;
  for (let k = 0; k < 4; k++) {
    const finger = new THREE.TorusGeometry(0.15 - Math.abs(k - 1.4) * 0.008, 0.052, lo ? 5 : 8, lo ? 8 : 14, arc).rotateZ(sx > 0 ? -0.2 : Math.PI + 0.2 - arc).rotateX(Math.PI / 2);
    parts.push(plain(finger, at(0, 0.15 - k * 0.1, 1.06)));
  }
  // the thumb laid over them
  const thumb = new THREE.CapsuleGeometry(0.055, 0.16, 3, lo ? 6 : 10).rotateZ(sx * 1.1);
  parts.push(plain(thumb, at(sx * 0.1, 0.2, 1.2)));
  return parts;
}

export function rock(seed: number): Geo {
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const rand = rng(seed);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const moved = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!moved.has(k)) {
      const f = 0.7 + rand() * 0.5;
      moved.set(k, [pos.getX(i) * f * 1.2, pos.getY(i) * f * 0.7, pos.getZ(i) * f]);
    }
    const [x, y, z] = moved.get(k)!;
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- canvases

/** 4×2 atlas of original angular runes (white on black), last cell = a vertical inscription band. */
export function runeAtlas(): HTMLCanvasElement {
  const cell = 128;
  const [c, g] = makeCanvas(cell * 4, cell * 2);
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const r = rng(777);
  for (let k = 0; k < 7; k++) {
    const ox = (k % 4) * cell;
    const oy = Math.floor(k / 4) * cell;
    const P = (x: number, y: number) => [ox + x * cell, oy + y * cell] as const;
    g.save();
    g.shadowColor = '#fff';
    for (const pass of [0, 1]) {
      g.shadowBlur = pass ? 0 : 14;
      g.lineWidth = pass ? 7 : 11;
      g.globalAlpha = pass ? 1 : 0.5;
      const rr = rng(100 + k);
      g.beginPath();
      // the stave
      const sx = 0.5 + (rr() - 0.5) * 0.1;
      g.moveTo(...P(sx, 0.18));
      g.lineTo(...P(sx, 0.82));
      // two or three branches
      const n = 2 + Math.floor(rr() * 2);
      for (let b = 0; b < n; b++) {
        const y0 = 0.22 + rr() * 0.5;
        const dir = rr() > 0.5 ? 1 : -1;
        const len = 0.18 + rr() * 0.14;
        const dy = (rr() - 0.35) * 0.3;
        g.moveTo(...P(sx, y0));
        g.lineTo(...P(sx + dir * len, y0 + dy));
        if (rr() > 0.6) g.lineTo(...P(sx + dir * len, y0 + dy + 0.16));
      }
      if (rr() > 0.5) {
        g.moveTo(...P(sx + 0.13, 0.82));
        g.arc(ox + sx * cell, oy + 0.82 * cell, 0.13 * cell, 0, Math.PI, false);
      }
      g.stroke();
    }
    g.restore();
  }
  // inscription band for sword fullers: small glyph strokes stacked vertically
  const ox = 3 * cell;
  const oy = cell;
  g.save();
  g.shadowColor = '#fff';
  g.shadowBlur = 6;
  g.lineWidth = 3;
  for (let y = 6; y < cell - 6; y += 10) {
    g.beginPath();
    const w = 6 + r() * 10;
    g.moveTo(ox + cell / 2 - w / 2, oy + y);
    g.lineTo(ox + cell / 2 + w / 2, oy + y + (r() - 0.5) * 6);
    g.stroke();
  }
  g.restore();
  return c;
}
