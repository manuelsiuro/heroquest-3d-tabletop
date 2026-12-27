// The pen the dungeon's surfaces are drawn with (environFloors.ts, environWalls.ts): stones, cracks,
// veins, damp and dust, each at once in the colour, height and roughness canvases.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import { roundRect } from '../canvas';

export type Ctx = CanvasRenderingContext2D;

const C = new THREE.Color();
/** A colour made lighter or darker (k), as a CSS string. Takes '#rrggbb' or any CSS colour. */
export function shade(color: string, k: number, a = 1): string {
  if (!color.startsWith('#') || color.length !== 7) color = '#' + C.set(color).getHexString();
  const n = parseInt(color.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  const s = `${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)}`;
  return a >= 1 ? `rgb(${s})` : `rgba(${s},${a})`;
}
export const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
/** Roughness (green) and metalness (blue) as a fill colour. */
export const rm = (rough: number, metal = 0, a = 1) => `rgba(0,${Math.round(rough * 255)},${Math.round(metal * 255)},${a})`;

/** One drawing surface: colour, height, roughness/metal, and glow where a pattern has one. */
export interface Pen {
  c: Ctx;
  h: Ctx;
  m: Ctx;
  e: Ctx | null;
  S: number;
  r: () => number;
}

export function speckle(p: Pen, light: number, dark: number, relief: number) {
  const { S, r } = p;
  const n = Math.round((S * S) / 28);
  for (let i = 0; i < n; i++) {
    const s = 1 + r() * 2.2;
    const x = r() * S;
    const y = r() * S;
    if (r() < 0.5) {
      p.c.fillStyle = grey(255, light * r());
      p.c.fillRect(x, y, s, s);
    } else {
      p.c.fillStyle = grey(0, dark * r());
      p.c.fillRect(x, y, s, s);
      if (r() < relief) {
        p.h.fillStyle = grey(0, 0.25 * r());
        p.h.fillRect(x, y, s, s);
      }
    }
  }
}

/** A stone: a rounded block, pillowed in the height map. */
export function stone(p: Pen, x: number, y: number, w: number, h: number, rad: number, color: string, rough = 0.88, lift = 1, metal = 0) {
  const { c, r } = p;
  const g = c.createLinearGradient(x, y, x + w, y + h);
  const k = 0.86 + r() * 0.28;
  g.addColorStop(0, shade(color, k * (0.96 + r() * 0.1)));
  g.addColorStop(1, shade(color, k * (0.9 + r() * 0.1)));
  c.fillStyle = g;
  roundRect(c, x, y, w, h, rad);
  c.fill();
  const top = 150 + 90 * lift * (0.75 + r() * 0.25);
  const hg = p.h.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.2, x + w / 2, y + h / 2, Math.max(w, h) * 0.72);
  hg.addColorStop(0, grey(top));
  hg.addColorStop(0.75, grey(top * 0.88));
  hg.addColorStop(1, grey(top * 0.5));
  p.h.fillStyle = hg;
  roundRect(p.h, x, y, w, h, rad + 1);
  p.h.fill();
  p.m.fillStyle = rm(Math.min(1, rough * (0.94 + r() * 0.1)), metal);
  roundRect(p.m, x, y, w, h, rad);
  p.m.fill();
}

export function crack(p: Pen, x: number, y: number, len: number, steps = 6, width = 1.3) {
  const { r } = p;
  for (const ctx of [p.c, p.h]) {
    ctx.strokeStyle = ctx === p.c ? 'rgba(14,11,9,0.7)' : 'rgba(0,0,0,0.85)';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
  }
  let a = r() * Math.PI * 2;
  p.c.beginPath();
  p.h.beginPath();
  p.c.moveTo(x, y);
  p.h.moveTo(x, y);
  for (let i = 0; i < steps; i++) {
    a += (r() - 0.5) * 1.3;
    x += Math.cos(a) * (len / steps);
    y += Math.sin(a) * (len / steps);
    p.c.lineTo(x, y);
    p.h.lineTo(x, y);
  }
  p.c.stroke();
  p.h.stroke();
}

/** Soft round patches of colour over a ground, faded at their edge. */
export function patches(p: Pen, n: number, rad: [number, number], color: () => string) {
  const { S, r } = p;
  for (let i = 0; i < n; i++) {
    const [x, y, q] = [r() * S, r() * S, rad[0] + r() * (rad[1] - rad[0])];
    const g = p.c.createRadialGradient(x, y, 0, x, y, q);
    g.addColorStop(0, color());
    g.addColorStop(1, 'rgba(0,0,0,0)');
    p.c.fillStyle = g;
    p.c.fillRect(x - q, y - q, q * 2, q * 2);
  }
}

/** Fills the whole surface: one colour, one height, one roughness. */
export function ground(p: Pen, color: string, height: number, rough: number) {
  const { S } = p;
  p.c.fillStyle = color;
  p.c.fillRect(0, 0, S, S);
  p.h.fillStyle = grey(height);
  p.h.fillRect(0, 0, S, S);
  p.m.fillStyle = rm(rough);
  p.m.fillRect(0, 0, S, S);
}

/** `n` veins wandering through polished stone, `steps` steps of `step` each; the wider ones are up to `width` more. */
export function veins(p: Pen, n: number, steps: number, step: number, width: number, color: () => string) {
  const { S, r } = p;
  p.c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let x = r() * S;
    let y = r() * S;
    let a = r() * Math.PI * 2;
    p.c.strokeStyle = color();
    p.c.lineWidth = 0.6 + r() * width;
    p.c.beginPath();
    p.c.moveTo(x, y);
    for (let k = 0; k < steps; k++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      p.c.lineTo(x, y);
    }
    p.c.stroke();
  }
}

/** A damp patch: darker (`tint`, as 'r,g,b', at `a`) and glossier, with soft edges. */
export function damp(p: Pen, x: number, y: number, rad: number, tint: string, a: number, rough: number) {
  for (const [ctx, inner, outer] of [
    [p.c, `rgba(${tint},${a})`, `rgba(${tint},0)`],
    [p.m, rm(rough), rm(rough, 0, 0)],
  ] as const) {
    const g = ctx.createRadialGradient(x, y, rad * 0.2, x, y, rad);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draws the same thing (the same randoms) at each of `offsets`: a stone that crosses the edge comes in again at the other, so the texture tiles. */
export function repeated(p: Pen, offsets: readonly number[], draw: (ox: number, seed: number) => void) {
  const seed = Math.floor(p.r() * 1e9);
  const save = p.r;
  for (const ox of offsets) {
    p.r = rng(seed);
    draw(ox, seed);
  }
  p.r = save;
}
