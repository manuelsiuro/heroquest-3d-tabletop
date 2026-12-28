// What the menu scene lends its parts, and the pieces they share: the shaders' noise, broken
// columns and rocks.
import * as THREE from 'three';
import { rng } from '../lib/math';
import type { Quality } from './types';

/** What the title scene lends the parts it builds: where to add them, what to dispose of with it. */
export interface TitleKit {
  scene: THREE.Object3D;
  own<T extends { dispose(): void }>(x: T): T;
  tex(c: HTMLCanvasElement, srgb?: boolean): THREE.CanvasTexture;
  /** Shader time, shared by every animated material. */
  timeU: { value: number };
  q: Quality;
  /** How many sides round things have. */
  segs: number;
}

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
