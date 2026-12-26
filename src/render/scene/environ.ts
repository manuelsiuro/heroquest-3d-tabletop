// Surfaces of the dungeon, drawn on canvases at start-up: a paving pattern per
// room theme (four variants each, in one atlas), a wall texture per wall style,
// the marks scattered on floors (cracks, moss, soot…), rock and water.
// Everything is cached; call disposeEnviron() on teardown.

import * as THREE from 'three';
import { normalFromHeight } from '../materials';
import type { FloorKind, WallStyle } from '../biomes';
import { rng } from '../../lib/math';
import { makeCanvas, roundRect } from '../canvas';

type Ctx = CanvasRenderingContext2D;

const textures: THREE.Texture[] = [];
const cache = new Map<string, THREE.Material>();
let anisotropy = 4;
export function setEnvironAnisotropy(n: number) {
  anisotropy = n;
}

function tex(c: HTMLCanvasElement, srgb: boolean, wrap = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = anisotropy;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  textures.push(t);
  return t;
}

const C = new THREE.Color();
/** A colour made lighter or darker (k), as a CSS string. Takes '#rrggbb' or any CSS colour. */
function shade(color: string, k: number, a = 1): string {
  if (!color.startsWith('#') || color.length !== 7) color = '#' + C.set(color).getHexString();
  const n = parseInt(color.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  const s = `${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)}`;
  return a >= 1 ? `rgb(${s})` : `rgba(${s},${a})`;
}
const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
/** Roughness (green) and metalness (blue) as a fill colour. */
const rm = (rough: number, metal = 0, a = 1) => `rgba(0,${Math.round(rough * 255)},${Math.round(metal * 255)},${a})`;

/** One drawing surface: colour, height, roughness/metal, and glow where a pattern has one. */
interface Pen {
  c: Ctx;
  h: Ctx;
  m: Ctx;
  e: Ctx | null;
  S: number;
  r: () => number;
}

function speckle(p: Pen, light: number, dark: number, relief: number) {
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
function stone(p: Pen, x: number, y: number, w: number, h: number, rad: number, color: string, rough = 0.88, lift = 1, metal = 0) {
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

function crack(p: Pen, x: number, y: number, len: number, steps = 6, width = 1.3) {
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

// ---------------------------------------------------------------- floors

export interface FloorSet {
  material: THREE.MeshStandardMaterial;
  /** Tiles may be turned by quarter turns (false for patterns that run across tiles). */
  turn: boolean;
  /** The four variants are two dark and two light: tiles alternate like a chessboard. */
  checker: boolean;
  /** How uneven the tiles lie (0 polished … 1 rough). */
  rough: number;
}

interface FloorDef {
  base: string;
  alt: string;
  grout: string;
  turn: boolean;
  checker?: boolean;
  uneven: number;
  /** Glowing joints (an emissive map: the forge's embers). */
  glow?: boolean;
  /** Relief of the fine speckle over the paving (default 0.6; polished stone less). */
  relief?: number;
  draw: (p: Pen, def: FloorDef, variant: number) => void;
}

function flags(p: Pen, d: FloorDef, _v: number, gap = 5, rough = 0.88) {
  const { S, r } = p;
  const rects: Array<[number, number, number, number]> = [[0, 0, S, S]];
  for (let k = 0; k < 3; k++) {
    // split the biggest stone across its long side
    let bi = 0;
    rects.forEach((q, i) => {
      if (q[2] * q[3] > rects[bi][2] * rects[bi][3]) bi = i;
    });
    const [x, y, w, h] = rects[bi];
    const t = 0.36 + r() * 0.28;
    rects.splice(bi, 1, ...(w >= h ? ([[x, y, w * t, h], [x + w * t, y, w * (1 - t), h]] as const) : ([[x, y, w, h * t], [x, y + h * t, w, h * (1 - t)]] as const)).map((q) => [...q] as [number, number, number, number]));
  }
  for (const [x, y, w, h] of rects) stone(p, x + gap / 2, y + gap / 2, w - gap, h - gap, 7, r() > 0.5 ? d.base : d.alt, rough);
  for (let i = 0; i < 2 + r() * 3; i++) crack(p, r() * S, r() * S, 30 + r() * 50);
}

function slab(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  const g = 4;
  if (v % 2 === 0) stone(p, g / 2, g / 2, S - g, S - g, 6, d.base, 0.8, 0.8);
  else {
    const t = 0.42 + r() * 0.16;
    stone(p, g / 2, g / 2, S * t - g, S - g, 6, d.base, 0.8, 0.8);
    stone(p, S * t + g / 2, g / 2, S * (1 - t) - g, S - g, 6, d.alt, 0.8, 0.8);
  }
  // a chipped corner
  const cx = r() < 0.5 ? 0 : S;
  const cy = r() < 0.5 ? 0 : S;
  const cs = 18 + r() * 26;
  for (const ctx of [p.c, p.h]) {
    ctx.fillStyle = ctx === p.c ? shade(d.grout, 1) : grey(40);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (cx ? -cs : cs), cy);
    ctx.lineTo(cx, cy + (cy ? -cs * 0.8 : cs * 0.8));
    ctx.fill();
  }
  for (let i = 0; i < 3 + v; i++) crack(p, r() * S, r() * S, 50 + r() * 90, 8, 1.5);
  // a worn inscription line on some
  if (v === 3) {
    p.c.strokeStyle = 'rgba(15,12,10,0.4)';
    p.h.strokeStyle = 'rgba(0,0,0,0.5)';
    for (const ctx of [p.c, p.h]) {
      ctx.lineWidth = 2;
      ctx.strokeRect(S * 0.16, S * 0.16, S * 0.68, S * 0.68);
    }
  }
}

function herring(p: Pen, d: FloorDef) {
  const { S, r } = p;
  const u = S / 8;
  const g = 2.5;
  const brick = (x: number, y: number, w: number, h: number) => stone(p, x + g / 2, y + g / 2, w - g, h - g, 3, r() > 0.45 ? d.base : d.alt, 0.9, 0.7);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const k = (((x - y) % 4) + 4) % 4;
      if (k === 0) {
        brick(x * u, y * u, 2 * u, u);
        if (x === 7) brick(-u, y * u, 2 * u, u);
      } else if (k === 3) {
        brick(x * u, y * u, u, 2 * u);
        if (y === 7) brick(x * u, -u, u, 2 * u);
      }
    }
}

function planks(p: Pen, d: FloorDef) {
  const { S, r } = p;
  const n = 4;
  const bh = S / n;
  for (let i = 0; i < n; i++) {
    const y = i * bh;
    const joint = S * (0.15 + r() * 0.7);
    for (const [x0, x1] of [
      [0, joint],
      [joint, S],
    ]) {
      const col = r() > 0.5 ? d.base : d.alt;
      stone(p, x0 + 1, y + 1.5, x1 - x0 - 2, bh - 3, 2, col, 0.72, 0.45);
      // grain
      p.c.save();
      p.c.beginPath();
      p.c.rect(x0 + 1, y + 1.5, x1 - x0 - 2, bh - 3);
      p.c.clip();
      for (let k = 0; k < 9; k++) {
        const gy = y + 3 + r() * (bh - 6);
        p.c.strokeStyle = shade(col, 0.6 + r() * 0.25, 0.5);
        p.c.lineWidth = 0.6 + r();
        p.c.beginPath();
        p.c.moveTo(x0, gy);
        p.c.bezierCurveTo(x0 + (x1 - x0) * 0.3, gy + (r() - 0.5) * 7, x0 + (x1 - x0) * 0.7, gy + (r() - 0.5) * 7, x1, gy + (r() - 0.5) * 4);
        p.c.stroke();
      }
      if (r() < 0.4) {
        // a knot
        const kx = x0 + 12 + r() * Math.max(1, x1 - x0 - 24);
        const ky = y + bh * (0.3 + r() * 0.4);
        p.c.fillStyle = shade(col, 0.5, 0.8);
        p.c.beginPath();
        p.c.ellipse(kx, ky, 5, 3, 0, 0, Math.PI * 2);
        p.c.fill();
      }
      p.c.restore();
      // nails at the ends
      for (const nx of [x0 + 7, x1 - 7])
        for (const ny of [y + bh * 0.28, y + bh * 0.72]) {
          p.c.fillStyle = '#1c1714';
          p.c.beginPath();
          p.c.arc(nx, ny, 1.8, 0, Math.PI * 2);
          p.c.fill();
          p.h.fillStyle = grey(255);
          p.h.beginPath();
          p.h.arc(nx, ny, 1.8, 0, Math.PI * 2);
          p.h.fill();
          p.m.fillStyle = rm(0.5, 1);
          p.m.fillRect(nx - 2, ny - 2, 4, 4);
        }
    }
  }
}

function forgeFloor(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  const rows = 4;
  const rh = S / rows;
  const g = 4;
  for (let row = 0; row < rows; row++) {
    const off = row % 2 ? S / 4 : 0;
    for (let k = -1; k < 2; k++) stone(p, k * (S / 2) + off + g / 2, row * rh + g / 2, S / 2 - g, rh - g, 4, r() > 0.5 ? d.base : d.alt, 0.92, 0.75);
  }
  // soot
  for (let i = 0; i < 7; i++) {
    p.c.fillStyle = 'rgba(0,0,0,0.2)';
    p.c.beginPath();
    p.c.ellipse(r() * S, r() * S, 14 + r() * 34, 8 + r() * 20, r() * 3, 0, Math.PI * 2);
    p.c.fill();
  }
  if (v >= 2) {
    // an iron plate bolted over the bricks
    const m = 26 + r() * 14;
    stone(p, m, m, S - 2 * m, S - 2 * m, 5, '#44444a', 0.46, 1.15, 1);
    p.c.strokeStyle = 'rgba(0,0,0,0.35)';
    p.c.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      p.c.beginPath();
      p.c.moveTo(m + 6, m + ((S - 2 * m) * i) / 6);
      p.c.lineTo(S - m - 6, m + ((S - 2 * m) * i) / 6);
      p.c.stroke();
    }
    for (const bx of [m + 10, S - m - 10])
      for (const by of [m + 10, S / 2, S - m - 10]) {
        p.c.fillStyle = '#6a6a70';
        p.h.fillStyle = grey(255);
        for (const ctx of [p.c, p.h]) {
          ctx.beginPath();
          ctx.arc(bx, by, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
  }
  // embers glow in some of the joints
  if (p.e) {
    p.e.lineCap = 'round';
    for (let i = 0; i < 2 + v; i++) {
      const row = 1 + Math.floor(r() * (rows - 1));
      const x = r() * S * 0.7;
      const len = 20 + r() * 60;
      const grad = p.e.createLinearGradient(x, 0, x + len, 0);
      grad.addColorStop(0, 'rgba(255,90,20,0)');
      grad.addColorStop(0.5, 'rgba(255,120,30,0.95)');
      grad.addColorStop(1, 'rgba(255,90,20,0)');
      p.e.strokeStyle = grad;
      p.e.lineWidth = 3;
      p.e.beginPath();
      p.e.moveTo(x, row * rh);
      p.e.lineTo(x + len, row * rh);
      p.e.stroke();
    }
  }
}

function wetFloor(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  flags(p, d, v, 5, 0.6);
  // moss in the joints, then standing water
  for (let i = 0; i < 26; i++) {
    p.c.fillStyle = `rgba(${50 + r() * 30},${80 + r() * 40},${40 + r() * 20},${0.25 + r() * 0.3})`;
    p.c.beginPath();
    p.c.arc(r() * S, r() * S, 3 + r() * 7, 0, Math.PI * 2);
    p.c.fill();
  }
  // damp patches: darker and glossier, with soft edges (the water itself is a sheet in board.ts)
  for (let i = 0; i < 2 + v; i++) {
    const x = S * (0.15 + r() * 0.7);
    const y = S * (0.15 + r() * 0.7);
    const rad = 30 + r() * 50;
    for (const [ctx, inner, outer] of [
      [p.c, 'rgba(14,30,34,0.4)', 'rgba(14,30,34,0)'],
      [p.m, rm(0.12), rm(0.12, 0, 0)],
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
}

function mosaic(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  const n = 12;
  const u = S / n;
  const mid = (n - 1) / 2;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const dx = Math.abs(i - mid);
      const dy = Math.abs(j - mid);
      const ring = Math.max(dx, dy);
      const dia = dx + dy;
      let col = d.base;
      if (ring > mid - 0.6) col = '#3a2c30';
      else if (ring > mid - 1.6) col = '#b08a4a';
      else if (v % 2 === 0 ? dia < 2.2 : ring < 1.2) col = '#8a3a34';
      else if (v % 2 === 0 ? Math.abs(dia - 4.5) < 0.8 : Math.abs(ring - 3) < 0.6) col = d.alt;
      // a lost piece now and then
      if (r() < 0.03 + v * 0.012) continue;
      stone(p, i * u + 1.2, j * u + 1.2, u - 2.4, u - 2.4, 2.5, col, 0.5, 0.5);
    }
}

function cobbles(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  const n = 5;
  const u = S / n;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const cx = (i + 0.5 + (r() - 0.5) * 0.3 + (j % 2 ? 0.25 : -0.25)) * u;
      const cy = (j + 0.5 + (r() - 0.5) * 0.3) * u;
      const rx = u * (0.36 + r() * 0.12);
      const ry = u * (0.34 + r() * 0.1);
      const wrap = cx < rx ? S : cx > S - rx ? -S : 0;
      const seed = Math.floor(r() * 1e9);
      const save = p.r;
      for (const ox of wrap ? [0, wrap] : [0]) {
        p.r = rng(seed);
        stone(p, cx + ox - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry), seed % 2 ? d.base : d.alt, 0.9, 1.1);
      }
      p.r = save;
    }
  // straw
  if (v >= 1) {
    p.c.lineCap = 'round';
    for (let i = 0; i < 14 * v; i++) {
      const x = r() * S;
      const y = r() * S;
      const a = r() * Math.PI;
      const l = 14 + r() * 22;
      p.c.strokeStyle = `rgba(${170 + r() * 40},${140 + r() * 30},${60 + r() * 30},0.75)`;
      p.c.lineWidth = 1.4;
      p.c.beginPath();
      p.c.moveTo(x, y);
      p.c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      p.c.stroke();
    }
  }
}

function marble(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  const dark = v < 2;
  const col = dark ? d.base : d.alt;
  stone(p, 1.5, 1.5, S - 3, S - 3, 3, col, 0.36, 0.25); // polished, yet a candle leaves a sheen on it, not a second flame
  // veins
  p.c.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let x = r() * S;
    let y = r() * S;
    let a = r() * Math.PI * 2;
    p.c.strokeStyle = dark ? `rgba(200,190,215,${0.1 + r() * 0.22})` : `rgba(60,50,60,${0.12 + r() * 0.2})`;
    p.c.lineWidth = 0.6 + r() * 1.8;
    p.c.beginPath();
    p.c.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * 26;
      y += Math.sin(a) * 26;
      p.c.lineTo(x, y);
    }
    p.c.stroke();
  }
  // a brass inlay
  const m = 20;
  p.c.strokeStyle = '#b08a3a';
  p.c.lineWidth = 3;
  p.c.strokeRect(m, m, S - 2 * m, S - 2 * m);
  p.m.strokeStyle = rm(0.35, 1);
  p.m.lineWidth = 3;
  p.m.strokeRect(m, m, S - 2 * m, S - 2 * m);
  if (v % 2) crack(p, r() * S, r() * S, 90, 8, 1.2);
}

/** Dark earth with tufts of night grass, leaf litter and a stone or two. */
function grass(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  p.c.fillStyle = d.base;
  p.c.fillRect(0, 0, S, S);
  p.h.fillStyle = grey(120);
  p.h.fillRect(0, 0, S, S);
  p.m.fillStyle = rm(0.96);
  p.m.fillRect(0, 0, S, S);
  // soft patches of bare earth and darker turf
  for (let i = 0; i < 18; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 20 + r() * 50;
    const g = p.c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() < 0.5 ? shade(d.alt, 1.05, 0.55) : 'rgba(20,22,14,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    p.c.fillStyle = g;
    p.c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // blades: short strokes in clumps, raised in the height map
  p.c.lineCap = 'round';
  p.h.lineCap = 'round';
  const clumps = 34 + v * 6;
  for (let k = 0; k < clumps; k++) {
    const cx = r() * S;
    const cy = r() * S;
    const n = 10 + Math.floor(r() * 16);
    for (let i = 0; i < n; i++) {
      const x = cx + (r() - 0.5) * 22;
      const y = cy + (r() - 0.5) * 22;
      const a = -Math.PI / 2 + (r() - 0.5) * 1.6;
      const l = 5 + r() * 11;
      const t = r();
      p.c.strokeStyle = `rgba(${48 + t * 40},${62 + t * 46},${34 + t * 20},0.85)`;
      p.c.lineWidth = 1 + r() * 1.2;
      p.c.beginPath();
      p.c.moveTo(x, y);
      p.c.lineTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l);
      p.c.stroke();
      p.h.strokeStyle = grey(150 + t * 90, 0.8);
      p.h.lineWidth = 1.4;
      p.h.beginPath();
      p.h.moveTo(x, y);
      p.h.lineTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l);
      p.h.stroke();
    }
  }
  // dead leaves and a few stones
  for (let i = 0; i < 26; i++) {
    p.c.fillStyle = `rgba(${70 + r() * 40},${48 + r() * 20},${24 + r() * 12},0.75)`;
    p.c.beginPath();
    p.c.ellipse(r() * S, r() * S, 2 + r() * 3, 1 + r() * 1.5, r() * 3, 0, Math.PI * 2);
    p.c.fill();
  }
  for (let i = 0; i < 3 + v; i++) stone(p, r() * S, r() * S, 6 + r() * 10, 5 + r() * 8, 3, '#5a5a54', 0.9, 0.9);
}

/** A gravel path: dense small stones in grey and buff, a little grass at the edges. */
/** Soft round patches of colour over a ground, faded at their edge. */
function patches(p: Pen, n: number, rad: [number, number], color: () => string) {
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

function ground(p: Pen, color: string, height: number, rough: number) {
  const { S } = p;
  p.c.fillStyle = color;
  p.c.fillRect(0, 0, S, S);
  p.h.fillStyle = grey(height);
  p.h.fillRect(0, 0, S, S);
  p.m.fillStyle = rm(rough);
  p.m.fillRect(0, 0, S, S);
}

/** Living turf by day: short blades in many greens, and a flower or two. */
function turf(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  ground(p, d.base, 120, 0.95);
  patches(p, 16, [24, 80], () => (r() < 0.5 ? shade(d.alt, 1, 0.45) : shade(d.grout, 1, 0.5)));
  for (const c of [p.c, p.h]) c.lineCap = 'round';
  for (let k = 0; k < 900; k++) {
    const [x, y, len, a] = [r() * S, r() * S, 4 + r() * 8, r() * Math.PI * 2];
    const [x1, y1] = [x + Math.cos(a) * len, y + Math.sin(a) * len];
    p.c.strokeStyle = shade(r() < 0.3 ? d.alt : d.base, 0.75 + r() * 0.6, 0.75);
    p.h.strokeStyle = grey(130 + r() * 90);
    for (const c of [p.c, p.h]) {
      c.lineWidth = 1 + r() * 1.2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x1, y1);
      c.stroke();
    }
  }
  if (v < 2) return;
  for (let k = 0; k < 5 + v * 2; k++) {
    p.c.fillStyle = r() < 0.6 ? 'rgba(236,230,206,0.9)' : 'rgba(222,186,70,0.9)';
    p.c.beginPath();
    p.c.arc(r() * S, r() * S, 1.6 + r() * 1.4, 0, Math.PI * 2);
    p.c.fill();
  }
}

/** Old snow on the high pass, thin over stones. */
function snowfield(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  ground(p, d.base, 170, 0.8);
  patches(p, 14, [30, 90], () => (r() < 0.5 ? 'rgba(150,170,196,0.3)' : 'rgba(246,249,252,0.6)'));
  for (let i = 0; i < 10 + v * 14; i++) {
    const s = 6 + r() * 16;
    stone(p, r() * S - s / 2, r() * S - s / 2, s, s * (0.6 + r() * 0.3), s * 0.4, d.alt, 0.92, 0.9);
  }
  patches(p, 8, [16, 50], () => 'rgba(240,245,250,0.55)');
}

/** A trodden way: packed earth, wheel ruts and small stones. */
function trail(p: Pen, d: FloorDef, _v: number) {
  const { S, r } = p;
  ground(p, d.base, 130, 0.96);
  patches(p, 20, [16, 60], () => (r() < 0.5 ? shade(d.alt, 1.05, 0.5) : shade(d.grout, 1.1, 0.4)));
  for (let i = 0; i < 70; i++) {
    const s = 3 + r() * 9;
    stone(p, r() * S - s / 2, r() * S - s / 2, s, s * (0.6 + r() * 0.4), s * 0.45, shade(d.alt, 0.85 + r() * 0.4), 0.93, 0.5);
  }
}

function gravel(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  p.c.fillStyle = d.grout;
  p.c.fillRect(0, 0, S, S);
  const n = 420;
  for (let i = 0; i < n; i++) {
    const x = r() * S;
    const y = r() * S;
    const s = 3 + r() * 6;
    stone(p, x - s / 2, y - s / 2, s, s * (0.7 + r() * 0.4), s * 0.45, r() < 0.55 ? d.base : d.alt, 0.92, 0.6);
  }
  for (let i = 0; i < 4 + v * 2; i++) {
    const x = r() < 0.5 ? r() * 30 : S - r() * 30;
    const y = r() * S;
    for (let k = 0; k < 8; k++) {
      p.c.strokeStyle = `rgba(${50 + r() * 30},${64 + r() * 30},${36 + r() * 14},0.8)`;
      p.c.lineWidth = 1.2;
      p.c.beginPath();
      p.c.moveTo(x + (r() - 0.5) * 12, y + (r() - 0.5) * 12);
      p.c.lineTo(x + (r() - 0.5) * 14, y - 6 - r() * 8);
      p.c.stroke();
    }
  }
}

/** The uneven floor of a cave: bulging rock, cracks, grit and a damp hollow. */
function caveFloor(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  p.c.fillStyle = d.base;
  p.c.fillRect(0, 0, S, S);
  p.h.fillStyle = grey(110);
  p.h.fillRect(0, 0, S, S);
  p.m.fillStyle = rm(0.9);
  p.m.fillRect(0, 0, S, S);
  // bulges and hollows, wrapped so the rock runs on across tiles
  for (let i = 0; i < 26; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 18 + r() * 46;
    const up = r() < 0.6;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      const hg = p.h.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      hg.addColorStop(0, up ? grey(220, 0.55) : grey(10, 0.5));
      hg.addColorStop(1, grey(128, 0));
      p.h.fillStyle = hg;
      p.h.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      const cg = p.c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      cg.addColorStop(0, up ? shade(d.alt, 1.18, 0.5) : 'rgba(10,9,8,0.4)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      p.c.fillStyle = cg;
      p.c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  // strata: faint bands running one way
  for (let i = 0; i < 6; i++) {
    const y = r() * S;
    p.c.strokeStyle = `rgba(${r() < 0.5 ? '210,200,180' : '10,8,6'},${0.05 + r() * 0.06})`;
    p.c.lineWidth = 3 + r() * 6;
    p.c.beginPath();
    p.c.moveTo(0, y);
    p.c.bezierCurveTo(S * 0.3, y + (r() - 0.5) * 30, S * 0.7, y + (r() - 0.5) * 30, S, y);
    p.c.stroke();
  }
  for (let i = 0; i < 4 + v; i++) crack(p, r() * S, r() * S, 40 + r() * 70, 8, 1.8);
  // grit
  for (let i = 0; i < 60; i++) {
    const s = 2 + r() * 4;
    stone(p, r() * S, r() * S, s, s * 0.8, s * 0.4, r() < 0.5 ? d.alt : d.base, 0.95, 0.7);
  }
  if (v % 2 === 1) {
    // a damp hollow, dark and glossy
    const x = S * (0.25 + r() * 0.5);
    const y = S * (0.25 + r() * 0.5);
    const rad = 26 + r() * 30;
    for (const [ctx, inner, outer] of [
      [p.c, 'rgba(12,18,20,0.5)', 'rgba(12,18,20,0)'],
      [p.m, rm(0.15), rm(0.15, 0, 0)],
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
}

/** A drowned street: round cobbles, slick and dark between the stones, slime in the joints. */
function street(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  // the joints hold water: glossy (the stones lay their own roughness over this)
  p.m.fillStyle = rm(0.25);
  p.m.fillRect(0, 0, S, S);
  // squared setts laid in staggered rows, tight joints
  const rows = 7;
  const u = S / rows;
  for (let j = 0; j < rows; j++) {
    const len = u * (1.25 + r() * 0.2);
    let x = (j % 2 ? -0.5 : 0) * len;
    while (x < S) {
      const w = len * (0.8 + r() * 0.4);
      const seed = Math.floor(r() * 1e9);
      const save = p.r;
      for (const ox of x < 0 ? [0, S] : x + w > S ? [0, -S] : [0]) {
        p.r = rng(seed);
        stone(p, x + ox + 1.5, j * u + 1.5, w - 3, u - 3, u * 0.22, seed % 2 ? d.base : d.alt, 0.9, 1.1);
      }
      p.r = save;
      x += w;
    }
  }
  for (let i = 0; i < 30; i++) {
    p.c.fillStyle = `rgba(${36 + r() * 24},${70 + r() * 30},${52 + r() * 20},${0.18 + r() * 0.22})`;
    p.c.beginPath();
    p.c.arc(r() * S, r() * S, 3 + r() * 8, 0, Math.PI * 2);
    p.c.fill();
  }
  for (let i = 0; i < 1 + v; i++) {
    const x = S * (0.2 + r() * 0.6);
    const y = S * (0.2 + r() * 0.6);
    const rad = 26 + r() * 36;
    for (const [ctx, inner, outer] of [
      [p.c, 'rgba(10,24,26,0.42)', 'rgba(10,24,26,0)'],
      [p.m, rm(0.1), rm(0.1, 0, 0)],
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
}

/** The broken marble of a great hall: big pale slabs, cracked through, corners gone, dust in the cracks. */
function ruinedMarble(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  const g = 3;
  // one great slab, or two
  if (v < 2) stone(p, g / 2, g / 2, S - g, S - g, 4, v === 0 ? d.base : d.alt, 0.45, 0.6);
  else {
    const t = 0.4 + r() * 0.2;
    stone(p, g / 2, g / 2, S - g, S * t - g, 4, d.base, 0.45, 0.6);
    stone(p, g / 2, S * t + g / 2, S - g, S * (1 - t) - g, 4, d.alt, 0.45, 0.6);
  }
  p.c.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    let x = r() * S;
    let y = r() * S;
    let a = r() * Math.PI * 2;
    p.c.strokeStyle = `rgba(90,80,70,${0.1 + r() * 0.16})`;
    p.c.lineWidth = 0.6 + r() * 1.4;
    p.c.beginPath();
    p.c.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * 26;
      y += Math.sin(a) * 26;
      p.c.lineTo(x, y);
    }
    p.c.stroke();
  }
  // a dark inlay border, half worn away
  p.c.strokeStyle = 'rgba(40,34,30,0.45)';
  p.c.lineWidth = 5;
  p.c.setLineDash([30 + r() * 40, 8 + r() * 20]);
  p.c.strokeRect(16, 16, S - 32, S - 32);
  p.c.setLineDash([]);
  // cracks right through, with grit
  for (let i = 0; i < 3 + v; i++) crack(p, r() * S, r() * S, 80 + r() * 110, 9, 2.2);
  // a corner broken off, showing the bed below
  const cx = r() < 0.5 ? 0 : S;
  const cy = r() < 0.5 ? 0 : S;
  const cs = 30 + r() * 40;
  for (const ctx of [p.c, p.h]) {
    ctx.fillStyle = ctx === p.c ? '#2a2420' : grey(20);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (cx ? -cs : cs), cy);
    ctx.lineTo(cx + (cx ? -cs * 0.4 : cs * 0.4), cy + (cy ? -cs * 0.5 : cs * 0.5));
    ctx.lineTo(cx, cy + (cy ? -cs * 0.9 : cs * 0.9));
    ctx.fill();
  }
  // dust settled in the low parts
  for (let i = 0; i < 5; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 20 + r() * 40;
    const gg = p.c.createRadialGradient(x, y, 0, x, y, rad);
    gg.addColorStop(0, 'rgba(200,190,170,0.16)');
    gg.addColorStop(1, 'rgba(200,190,170,0)');
    p.c.fillStyle = gg;
    p.c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

const FLOORS: Record<FloorKind, FloorDef> = {
  corridor: { base: '#5b564f', alt: '#4a4640', grout: '#1b1714', turn: true, uneven: 0.8, draw: flags },
  crypt: { base: '#62656a', alt: '#51545a', grout: '#17181a', turn: true, uneven: 0.6, draw: slab },
  hall: { base: '#86694a', alt: '#74583e', grout: '#1f1711', turn: false, uneven: 0.3, draw: herring },
  library: { base: '#6f5238', alt: '#5e442e', grout: '#17100b', turn: false, uneven: 0.25, draw: planks },
  forge: { base: '#5a4234', alt: '#49352a', grout: '#120c0a', turn: false, uneven: 0.5, glow: true, draw: forgeFloor },
  flooded: { base: '#4c5e60', alt: '#3f4f52', grout: '#10191a', turn: true, uneven: 0.7, draw: wetFloor },
  shrine: { base: '#8a7f78', alt: '#4f6a72', grout: '#1a1416', turn: false, uneven: 0.15, relief: 0.1, draw: mosaic },
  cell: { base: '#625c54', alt: '#514b45', grout: '#2a2119', turn: true, uneven: 1, draw: cobbles },
  throne: { base: '#2f2a36', alt: '#827b7a', grout: '#0c0a0e', turn: false, checker: true, uneven: 0.05, relief: 0.1, draw: marble },
  grass: { base: '#2c2c20', alt: '#3a3426', grout: '#141410', turn: true, uneven: 0.9, draw: grass },
  gravel: { base: '#6e6a62', alt: '#7a6e5a', grout: '#22201c', turn: true, uneven: 0.6, draw: gravel },
  cave: { base: '#4e4a44', alt: '#5e5850', grout: '#141210', turn: true, uneven: 1, draw: caveFloor },
  street: { base: '#565e5a', alt: '#4a524e', grout: '#121a18', turn: true, uneven: 0.9, draw: street },
  ruined: { base: '#a8a296', alt: '#948e82', grout: '#1c1814', turn: true, uneven: 0.45, relief: 0.1, draw: ruinedMarble },
  // the open air (biomes.ts OpenAir)
  cobbles: { base: '#857c6c', alt: '#716a5e', grout: '#26221c', turn: true, uneven: 0.8, draw: street },
  scree: { base: '#a29d94', alt: '#8b857b', grout: '#57534c', turn: true, uneven: 0.6, draw: gravel },
  flags: { base: '#8f8676', alt: '#7d7567', grout: '#1f1b16', turn: true, uneven: 0.5, relief: 0.1, draw: ruinedMarble },
  meadow: { base: '#63763a', alt: '#8a8a48', grout: '#414c26', turn: true, uneven: 0.7, draw: turf },
  moss: { base: '#4a5a30', alt: '#6a5a38', grout: '#2e361e', turn: true, uneven: 0.9, draw: turf },
  snow: { base: '#b2bdc9', alt: '#8c9298', grout: '#70767c', turn: true, uneven: 0.6, draw: snowfield },
  trail: { base: '#8e7750', alt: '#a08c64', grout: '#5a4a30', turn: true, uneven: 0.6, draw: trail },
};

/** A paving (a room theme's or a setting's): one material holding four variants (2×2 atlas). */
export function floorSet(theme: FloorKind, size = 256): FloorSet {
  const def = FLOORS[theme];
  const key = `floor:${theme}:${size}`;
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    const glow = Boolean(def.glow);
    const [col, c] = makeCanvas(size * 2);
    const [hgt, h] = makeCanvas(size * 2);
    const [rmc, mc] = makeCanvas(size * 2);
    const [emc, ec] = glow ? makeCanvas(size * 2) : [null, null];
    c.fillStyle = def.grout;
    c.fillRect(0, 0, size * 2, size * 2);
    h.fillStyle = '#000';
    h.fillRect(0, 0, size * 2, size * 2);
    mc.fillStyle = rm(0.97);
    mc.fillRect(0, 0, size * 2, size * 2);
    if (ec) {
      ec.fillStyle = '#000';
      ec.fillRect(0, 0, size * 2, size * 2);
    }
    for (let v = 0; v < 4; v++) {
      const p: Pen = { c, h, m: mc, e: ec, S: 256, r: rng(theme.length * 977 + theme.charCodeAt(0) * 31 + v * 7919) };
      const ox = (v % 2) * size;
      const oy = Math.floor(v / 2) * size;
      for (const ctx of [c, h, mc, ec]) {
        if (!ctx) continue;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.beginPath();
        ctx.rect(0, 0, size, size);
        ctx.clip();
        ctx.scale(size / 256, size / 256);
      }
      def.draw(p, def, v);
      speckle(p, 0.07, 0.16, def.relief ?? 0.6);
      for (const ctx of [c, h, mc, ec]) ctx?.restore();
    }
    const rmt = tex(rmc, false, false);
    m = new THREE.MeshStandardMaterial({
      map: tex(col, true, false),
      normalMap: tex(normalFromHeight(hgt, 3), false, false),
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: rmt,
      metalnessMap: rmt,
      roughness: 1,
      metalness: 1,
    });
    if (emc) {
      m.emissiveMap = tex(emc, true, false);
      m.emissive = new THREE.Color(0xffffff);
      m.emissiveIntensity = 1.6;
    }
    cache.set(key, m);
  }
  return { material: m, turn: def.turn, checker: !!def.checker, rough: def.uneven };
}

/** Lets an instanced mesh pick a cell of an n×n atlas through the `aCell` attribute (x, row from the bottom). */
export function atlas<M extends THREE.Material>(m: M, n: number): M {
  m.onBeforeCompile = (shader) => {
    const maps = ['MAP', 'NORMALMAP', 'ROUGHNESSMAP', 'METALNESSMAP', 'EMISSIVEMAP'];
    const vary = ['vMapUv', 'vNormalMapUv', 'vRoughnessMapUv', 'vMetalnessMapUv', 'vEmissiveMapUv'];
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n' +
          maps.map((d, i) => `#ifdef USE_${d}\n  ${vary[i]} = (clamp(${vary[i]}, 0.004, 0.996) + aCell) / ${n.toFixed(1)};\n#endif`).join('\n')
      );
  };
  m.customProgramCacheKey = () => `atlas${n}`;
  return m;
}

// ---------------------------------------------------------------- walls

/** Rows of blocks with staggered joints; wraps sideways. `S` wide, drawn from y0 to y1. */
function courses(p: Pen, color: string, rows: number, y0: number, y1: number, long = 1.5, rough = 0.92, lift = 1) {
  const { S, r } = p;
  const rh = (y1 - y0) / rows;
  for (let row = 0; row < rows; row++) {
    let x = row % 2 ? -rh * long * 0.5 : 0;
    while (x < S) {
      const w = Math.min(rh * long * (0.8 + r() * 0.5), S - x > rh * 0.6 ? S : S - x);
      const ww = x + w > S - rh * 0.5 && x + w < S ? S - x : w;
      const save = p.r;
      // draw twice with the same randoms when the block crosses the edge, so it tiles
      const seed = Math.floor(r() * 1e9);
      for (const ox of x + ww > S ? [0, -S] : [0]) {
        p.r = rng(seed);
        stone(p, x + ox + 1.5, y0 + row * rh + 1.5, ww - 3, rh - 3, 4, color, rough, lift);
      }
      p.r = save;
      x += ww;
    }
  }
}

function rubble(p: Pen, color: string, y0: number, y1: number) {
  const { S, r } = p;
  const nx = 7;
  const ny = Math.max(2, Math.round(((y1 - y0) / S) * 6.5));
  const ux = S / nx;
  const uy = (y1 - y0) / ny;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const cx = (i + 0.5 + (r() - 0.5) * 0.35 + (j % 2 ? 0.3 : 0)) * ux;
      const cy = y0 + (j + 0.5 + (r() - 0.5) * 0.3) * uy;
      const rx = ux * (0.42 + r() * 0.12);
      const ry = uy * (0.4 + r() * 0.1);
      const seed = Math.floor(r() * 1e9);
      const save = p.r;
      for (const ox of cx + rx > S ? [0, -S] : cx - rx < 0 ? [0, S] : [0]) {
        p.r = rng(seed);
        stone(p, cx + ox - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.7, color, 0.95, 1.2);
      }
      p.r = save;
    }
}

function wood(p: Pen, x: number, y: number, w: number, h: number, color: string, vertical: boolean) {
  const { r } = p;
  stone(p, x, y, w, h, 2, color, 0.7, 0.6);
  p.c.save();
  p.c.beginPath();
  p.c.rect(x, y, w, h);
  p.c.clip();
  for (let k = 0; k < (vertical ? w : h) / 3; k++) {
    p.c.strokeStyle = shade(color, 0.55 + r() * 0.3, 0.45);
    p.c.lineWidth = 0.6 + r();
    p.c.beginPath();
    if (vertical) {
      const gx = x + r() * w;
      p.c.moveTo(gx, y);
      p.c.bezierCurveTo(gx + (r() - 0.5) * 5, y + h * 0.3, gx + (r() - 0.5) * 5, y + h * 0.7, gx + (r() - 0.5) * 3, y + h);
    } else {
      const gy = y + r() * h;
      p.c.moveTo(x, gy);
      p.c.bezierCurveTo(x + w * 0.3, gy + (r() - 0.5) * 5, x + w * 0.7, gy + (r() - 0.5) * 5, x + w, gy + (r() - 0.5) * 3);
    }
    p.c.stroke();
  }
  p.c.restore();
}

function rivet(p: Pen, x: number, y: number, rad = 3) {
  p.c.fillStyle = '#77777c';
  p.h.fillStyle = grey(255);
  p.m.fillStyle = rm(0.4, 1);
  for (const ctx of [p.c, p.h, p.m]) {
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Wall styles left without the soot under the ceiling and damp at the foot (sooty already, panelled, open-air, house fronts). */
const CLEAN_WALLS: ReadonlySet<WallStyle> = new Set<WallStyle>(['soot', 'panel', 'yard', 'house']);

const WALLS: Record<WallStyle, (p: Pen, stoneCol: string) => void> = {
  ashlar(p, col) {
    courses(p, col, 5, 0, p.S, 1.9);
  },
  rubble(p, col) {
    rubble(p, col, 0, p.S);
  },
  brick(p, col) {
    courses(p, new THREE.Color(col).lerp(new THREE.Color('#7a4a3a'), 0.45).getStyle(), 9, 0, p.S, 2.3, 0.9, 0.8);
  },
  ossuary(p, col) {
    const { S, r } = p;
    courses(p, col, 5, 0, S, 1.9);
    // a row of niches, each with a skull
    const n = 4;
    const w = S / n;
    for (let i = 0; i < n; i++) {
      const x = i * w + w * 0.18;
      const y = S * 0.3;
      const nw = w * 0.64;
      const nh = S * 0.3;
      for (const ctx of [p.c, p.h, p.m]) {
        ctx.fillStyle = ctx === p.c ? '#0e0c0b' : ctx === p.h ? grey(10) : rm(1);
        ctx.beginPath();
        ctx.moveTo(x, y + nh);
        ctx.lineTo(x, y + nw / 2);
        ctx.arc(x + nw / 2, y + nw / 2, nw / 2, Math.PI, 0);
        ctx.lineTo(x + nw, y + nh);
        ctx.closePath();
        ctx.fill();
      }
      if (r() < 0.8) {
        const sx = x + nw / 2 + (r() - 0.5) * 4;
        const sy = y + nh - nw * 0.36;
        const sr = nw * 0.3;
        const bone = shade('#cfc5a8', 0.75 + r() * 0.25);
        p.c.fillStyle = bone;
        p.h.fillStyle = grey(190);
        for (const ctx of [p.c, p.h]) {
          ctx.beginPath();
          ctx.ellipse(sx, sy, sr, sr * 1.05, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(sx - sr * 0.55, sy + sr * 0.5, sr * 1.1, sr * 0.7);
        }
        p.c.fillStyle = '#17120f';
        p.h.fillStyle = grey(40);
        for (const ctx of [p.c, p.h]) {
          for (const k of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(sx + k * sr * 0.4, sy + sr * 0.05, sr * 0.24, sr * 0.28, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.moveTo(sx, sy + sr * 0.35);
          ctx.lineTo(sx - sr * 0.12, sy + sr * 0.62);
          ctx.lineTo(sx + sr * 0.12, sy + sr * 0.62);
          ctx.fill();
        }
      }
    }
  },
  carved(p, col) {
    const { S, r } = p;
    courses(p, col, 2, 0, S * 0.16, 2.4);
    courses(p, col, 2, S * 0.84, S, 2.4);
    // two framed panels, each with an incised sign
    for (let i = 0; i < 2; i++) {
      const x = i * (S / 2) + 4;
      const w = S / 2 - 8;
      stone(p, x, S * 0.18, w, S * 0.64, 5, col, 0.8, 1.1);
      stone(p, x + 10, S * 0.18 + 10, w - 20, S * 0.64 - 20, 4, shade(col, 0.86), 0.85, 0.7);
      const cx = x + w / 2;
      const cy = S * 0.5;
      for (const ctx of [p.c, p.h]) {
        ctx.strokeStyle = ctx === p.c ? 'rgba(20,14,14,0.75)' : grey(0, 0.9);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let k = 0; k < 4; k++) {
        const a = r() * Math.PI * 2;
        for (const ctx of [p.c, p.h]) {
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
          ctx.lineTo(cx - Math.cos(a + 0.6) * 18, cy - Math.sin(a + 0.6) * 18);
          ctx.stroke();
        }
      }
    }
  },
  panel(p) {
    const { S, r } = p;
    const n = 8;
    for (let i = 0; i < n; i++) wood(p, i * (S / n) + 1, 0, S / n - 2, S, r() > 0.5 ? '#5a3f2a' : '#4c3524', true);
    // rails
    for (const [y, h] of [
      [S * 0.04, 12],
      [S * 0.42, 14],
      [S * 0.9, 20],
    ]) {
      wood(p, 0, y, S, h, '#3e2a1b', false);
      for (let i = 0; i < n; i++) rivet(p, (i + 0.5) * (S / n), y + h / 2, 1.8);
    }
  },
  soot(p, col) {
    const { S } = p;
    courses(p, new THREE.Color(col).lerp(new THREE.Color('#4a2a22'), 0.5).getStyle(), 8, 0, S, 2.2, 0.95, 0.8);
    // an iron band
    stone(p, -4, S * 0.4, S + 8, S * 0.12, 2, '#3c3b40', 0.5, 1.2, 1);
    for (let i = 0; i < 8; i++) rivet(p, (i + 0.5) * (S / 8), S * 0.46, 3.2);
    const g = p.c.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, 'rgba(0,0,0,0.6)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0.3)');
    p.c.fillStyle = g;
    p.c.fillRect(0, 0, S, S);
  },
  mossy(p, col) {
    const { S, r } = p;
    courses(p, col, 5, 0, S, 1.9);
    // the stone is dark and slick below the old water line
    const g = p.c.createLinearGradient(0, S * 0.5, 0, S);
    g.addColorStop(0, 'rgba(10,30,30,0)');
    g.addColorStop(0.25, 'rgba(10,30,30,0.4)');
    g.addColorStop(1, 'rgba(8,24,22,0.6)');
    p.c.fillStyle = g;
    p.c.fillRect(0, S * 0.5, S, S * 0.5);
    p.m.fillStyle = rm(0.3, 0, 0.75);
    p.m.fillRect(0, S * 0.64, S, S * 0.36);
    p.c.fillStyle = 'rgba(190,200,180,0.18)';
    p.c.fillRect(0, S * 0.62, S, 2.5);
    for (let i = 0; i < 90; i++) {
      const y = S * (0.55 + Math.pow(r(), 0.6) * 0.45);
      p.c.fillStyle = `rgba(${40 + r() * 30},${80 + r() * 50},${36 + r() * 24},${0.3 + r() * 0.4})`;
      p.c.beginPath();
      p.c.arc(r() * S, y, 2 + r() * 8, 0, Math.PI * 2);
      p.c.fill();
    }
    // streaks
    for (let i = 0; i < 12; i++) {
      const x = r() * S;
      p.c.fillStyle = 'rgba(8,20,20,0.25)';
      p.c.fillRect(x, r() * S * 0.4, 2 + r() * 3, S * (0.3 + r() * 0.5));
    }
  },
  timber(p, col) {
    const { S } = p;
    rubble(p, shade(col, 0.8), 0, S);
    wood(p, -2, S * 0.05, S + 4, S * 0.11, '#5c4126', false);
    for (const x of [S * 0.25, S * 0.75]) {
      wood(p, x - 13, 0, 26, S, '#674a2c', true);
      rivet(p, x, S * 0.105, 3);
    }
    // a brace
    wood(p, S * 0.25 + 13, S * 0.2, S * 0.5 - 26, 10, '#553c24', false);
  },
  marble(p, col) {
    const { S, r } = p;
    courses(p, col, 3, 0, S, 2.6, 0.3, 0.4);
    p.c.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      let x = r() * S;
      let y = r() * S;
      let a = r() * Math.PI * 2;
      p.c.strokeStyle = `rgba(210,200,225,${0.08 + r() * 0.16})`;
      p.c.lineWidth = 0.6 + r() * 1.5;
      p.c.beginPath();
      p.c.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        a += (r() - 0.5) * 0.9;
        x += Math.cos(a) * 24;
        y += Math.sin(a) * 24;
        p.c.lineTo(x, y);
      }
      p.c.stroke();
    }
    // a brass line
    p.c.fillStyle = '#a8823a';
    p.c.fillRect(0, S * 0.33 - 2, S, 4);
    p.m.fillStyle = rm(0.35, 1);
    p.m.fillRect(0, S * 0.33 - 2, S, 4);
    p.h.fillStyle = grey(235);
    p.h.fillRect(0, S * 0.33 - 2, S, 4);
  },
  yard(p, col) {
    // a churchyard wall: rough fieldstone laid dry, lichen and moss, grass at the foot
    const { S, r } = p;
    rubble(p, col, 0, S);
    for (let i = 0; i < 70; i++) {
      const x = r() * S;
      const y = r() * S;
      const t = r();
      p.c.fillStyle = t < 0.5 ? `rgba(${150 + r() * 40},${160 + r() * 30},${110 + r() * 30},${0.12 + r() * 0.2})` : `rgba(${50 + r() * 20},${74 + r() * 30},${40 + r() * 14},${0.25 + r() * 0.3})`;
      p.c.beginPath();
      p.c.arc(x, y, 2 + r() * 7, 0, Math.PI * 2);
      p.c.fill();
    }
    const g = p.c.createLinearGradient(0, S * 0.78, 0, S);
    g.addColorStop(0, 'rgba(22,30,16,0)');
    g.addColorStop(1, 'rgba(22,30,16,0.6)');
    p.c.fillStyle = g;
    p.c.fillRect(0, S * 0.78, S, S * 0.22);
  },
  cave(p, col) {
    // raw rock: no blocks, only bulges, strata, fissures and damp streaks
    const { S, r } = p;
    p.c.fillStyle = shade(col, 0.82);
    p.c.fillRect(0, 0, S, S);
    p.h.fillStyle = grey(120);
    p.h.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) {
      const x = r() * S;
      const y = r() * S;
      const rad = 14 + r() * 50;
      const up = r() < 0.55;
      for (const ox of [0, S, -S]) {
        const hg = p.h.createRadialGradient(x + ox, y, 0, x + ox, y, rad);
        hg.addColorStop(0, up ? grey(230, 0.6) : grey(10, 0.55));
        hg.addColorStop(1, grey(128, 0));
        p.h.fillStyle = hg;
        p.h.fillRect(x + ox - rad, y - rad, rad * 2, rad * 2);
        const cg = p.c.createRadialGradient(x + ox, y, 0, x + ox, y, rad);
        cg.addColorStop(0, up ? shade(col, 1.15, 0.45) : 'rgba(8,7,6,0.4)');
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        p.c.fillStyle = cg;
        p.c.fillRect(x + ox - rad, y - rad, rad * 2, rad * 2);
      }
    }
    // strata running sideways, gently tilted
    for (let i = 0; i < 9; i++) {
      const y = r() * S;
      const tilt = (r() - 0.5) * 30;
      for (const ctx of [p.c, p.h]) {
        ctx.strokeStyle = ctx === p.c ? `rgba(${r() < 0.5 ? '200,190,170' : '8,6,5'},${0.07 + r() * 0.08})` : grey(r() < 0.5 ? 200 : 40, 0.4);
        ctx.lineWidth = 2 + r() * 5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(S * 0.33, y + tilt * 0.5 + (r() - 0.5) * 12, S * 0.66, y - tilt * 0.5 + (r() - 0.5) * 12, S, y);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 7; i++) crack(p, r() * S, r() * S, 40 + r() * 80, 8, 1.8);
    // damp streaks running down, glossy
    for (let i = 0; i < 10; i++) {
      const x = r() * S;
      const y = r() * S * 0.5;
      const h = S * (0.2 + r() * 0.5);
      p.c.fillStyle = 'rgba(14,18,20,0.3)';
      p.c.fillRect(x, y, 2 + r() * 4, h);
      p.m.fillStyle = rm(0.3);
      p.m.fillRect(x, y, 2 + r() * 4, h);
    }
  },
  house(p, col) {
    // a drowned house front: a stone plinth, plastered walls between dark timbers, a shuttered
    // window over one tile, a boarded doorway on the other, the old water line and slime below it
    const { S, r } = p;
    const plaster = new THREE.Color(col).lerp(new THREE.Color('#b8b49a'), 0.45).getStyle();
    p.c.fillStyle = plaster;
    p.c.fillRect(0, 0, S, S * 0.8);
    p.h.fillStyle = grey(150);
    p.h.fillRect(0, 0, S, S * 0.8);
    p.m.fillStyle = rm(0.95);
    p.m.fillRect(0, 0, S, S * 0.8);
    // plaster blotches and flaking
    for (let i = 0; i < 40; i++) {
      const x = r() * S;
      const y = r() * S * 0.78;
      const rad = 6 + r() * 24;
      const g = p.c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, r() < 0.6 ? 'rgba(60,64,50,0.22)' : 'rgba(230,226,200,0.14)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      p.c.fillStyle = g;
      p.c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 6; i++) {
      // flaked off, showing the bricks below
      const x = r() * S;
      const y = S * (0.1 + r() * 0.6);
      const w = 10 + r() * 26;
      const h = 8 + r() * 16;
      p.c.fillStyle = '#5a4236';
      p.h.fillStyle = grey(90);
      for (const ctx of [p.c, p.h]) {
        ctx.beginPath();
        ctx.ellipse(x, y, w / 2, h / 2, r(), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // the stone plinth
    courses(p, shade(col, 0.75), 2, S * 0.8, S, 1.8, 0.9, 1);
    // timbers: posts at the tile joints and a rail under the eaves and at mid height
    for (const x of [0, S * 0.5]) wood(p, x - 7, 0, 14, S * 0.8, '#3a2a1c', true);
    wood(p, -2, S * 0.04, S + 4, 12, '#33251a', false);
    wood(p, -2, S * 0.44, S + 4, 10, '#3a2a1c', false);
    // a shuttered window on the left tile
    {
      const x = S * 0.12;
      const w = S * 0.26;
      const y = S * 0.12;
      const h = S * 0.26;
      p.c.fillStyle = '#0e0c0a';
      p.c.fillRect(x, y, w, h);
      p.h.fillStyle = grey(30);
      p.h.fillRect(x, y, w, h);
      wood(p, x - 4, y + h, w + 8, 6, '#2e2216', false);
      // two shutters, one hanging askew
      wood(p, x - w * 0.42, y, w * 0.42, h, '#4a3826', true);
      p.c.save();
      p.c.translate(x + w, y);
      p.c.rotate(0.12);
      p.c.translate(-(x + w), -y);
      wood(p, x + w, y, w * 0.42, h, '#443222', true);
      p.c.restore();
      for (const sx of [x - w * 0.21, x + w * 1.21]) rivet(p, sx, y + h * 0.5, 1.6);
    }
    // a boarded doorway on the right tile
    {
      const x = S * 0.62;
      const w = S * 0.24;
      const top = S * 0.5;
      for (const ctx of [p.c, p.h, p.m]) {
        ctx.fillStyle = ctx === p.c ? '#0f0d0b' : ctx === p.h ? grey(20) : rm(1);
        ctx.beginPath();
        ctx.moveTo(x, S * 0.8);
        ctx.lineTo(x, top + w / 2);
        ctx.arc(x + w / 2, top + w / 2, w / 2, Math.PI, 0);
        ctx.lineTo(x + w, S * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      for (let k = 0; k < 4; k++) {
        const y = top + 10 + k * (S * 0.075);
        p.c.save();
        p.c.translate(x + w / 2, y);
        p.c.rotate((r() - 0.5) * 0.25);
        wood(p, -w * 0.62, -5, w * 1.24, 10, r() < 0.5 ? '#4a3826' : '#3e2e1e', false);
        p.c.restore();
      }
    }
    // the old water line, slime and wet below it
    const line = S * 0.62;
    const g = p.c.createLinearGradient(0, line, 0, S);
    g.addColorStop(0, 'rgba(14,34,30,0.25)');
    g.addColorStop(0.3, 'rgba(14,34,30,0.45)');
    g.addColorStop(1, 'rgba(8,22,20,0.65)');
    p.c.fillStyle = g;
    p.c.fillRect(0, line, S, S - line);
    p.c.fillStyle = 'rgba(200,210,190,0.2)';
    p.c.fillRect(0, line - 1, S, 2.5);
    p.m.fillStyle = rm(0.35, 0, 0.8);
    p.m.fillRect(0, line, S, S - line);
    for (let i = 0; i < 70; i++) {
      const y = line + Math.pow(r(), 0.7) * (S - line);
      p.c.fillStyle = `rgba(${36 + r() * 24},${78 + r() * 40},${46 + r() * 20},${0.25 + r() * 0.35})`;
      p.c.beginPath();
      p.c.arc(r() * S, y, 2 + r() * 6, 0, Math.PI * 2);
      p.c.fill();
    }
    for (let i = 0; i < 14; i++) {
      p.c.fillStyle = 'rgba(16,26,22,0.2)';
      p.c.fillRect(r() * S, r() * S * 0.5, 1.5 + r() * 2.5, S * (0.15 + r() * 0.35));
    }
  },
  colossal(p, col) {
    // monumental masonry: a blind arcade of two tall round-headed niches between pilasters, a
    // carved frieze under the top, and great blocks below
    const { S, r } = p;
    courses(p, col, 3, 0, S, 2.8, 0.75, 1.1);
    // frieze: a band of square cuts
    stone(p, -4, S * 0.03, S + 8, S * 0.09, 2, shade(col, 1.06), 0.7, 1.2);
    for (let i = 0; i < 16; i++) {
      const x = (i + 0.5) * (S / 16);
      for (const ctx of [p.c, p.h]) {
        ctx.fillStyle = ctx === p.c ? 'rgba(20,16,12,0.5)' : grey(30);
        ctx.fillRect(x - 3, S * 0.05, 6, S * 0.05);
      }
    }
    for (let i = 0; i < 2; i++) {
      const cx = (i + 0.5) * (S / 2);
      const w = S * 0.26;
      const top = S * 0.2;
      const bottom = S * 0.94;
      // the pilaster between the niches (at the tile joint) stands proud
      stone(p, i * (S / 2) - 9, S * 0.13, 18, S * 0.85, 2, shade(col, 1.1), 0.7, 1.3);
      // the niche: a deep recess, darker inward
      for (const ctx of [p.c, p.h, p.m]) {
        const g = ctx === p.c ? ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0) : null;
        if (g) {
          g.addColorStop(0, shade(col, 0.32));
          g.addColorStop(0.5, shade(col, 0.5));
          g.addColorStop(1, shade(col, 0.28));
        }
        ctx.fillStyle = ctx === p.c ? g! : ctx === p.h ? grey(25) : rm(0.95);
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, bottom);
        ctx.lineTo(cx - w / 2, top + w / 2);
        ctx.arc(cx, top + w / 2, w / 2, Math.PI, 0);
        ctx.lineTo(cx + w / 2, bottom);
        ctx.closePath();
        ctx.fill();
      }
      // the arch's voussoirs
      for (let k = 0; k <= 8; k++) {
        const a = Math.PI + (k / 8) * Math.PI;
        const x0 = cx + Math.cos(a) * (w / 2);
        const y0 = top + w / 2 + Math.sin(a) * (w / 2);
        const x1 = cx + Math.cos(a) * (w / 2 + 12);
        const y1 = top + w / 2 + Math.sin(a) * (w / 2 + 12);
        for (const ctx of [p.c, p.h]) {
          ctx.strokeStyle = ctx === p.c ? 'rgba(20,16,12,0.55)' : grey(40);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
      }
      for (const ctx of [p.c, p.h]) {
        ctx.strokeStyle = ctx === p.c ? 'rgba(20,16,12,0.5)' : grey(60);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, top + w / 2, w / 2 + 12, Math.PI, 0);
        ctx.stroke();
      }
      // a ledge at the niche's foot
      stone(p, cx - w / 2 - 6, bottom - 8, w + 12, 10, 2, shade(col, 1.08), 0.7, 1.2);
    }
    for (let i = 0; i < 5; i++) crack(p, r() * S, r() * S, 50 + r() * 70, 8, 1.6);
  },
};

/** A wall texture: 2 tiles wide, one wall high (the top of the canvas is the top of the wall). */
export function wallSet(style: WallStyle, stoneCol: string, size = 256): THREE.MeshStandardMaterial {
  const key = `wall:${style}:${stoneCol}:${size}`;
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (m) return m;
  const [col, c] = makeCanvas(size);
  const [hgt, h] = makeCanvas(size);
  const [rmc, mc] = makeCanvas(size);
  c.fillStyle = shade(stoneCol, 0.28);
  c.fillRect(0, 0, size, size);
  h.fillStyle = '#1c1c1c';
  h.fillRect(0, 0, size, size);
  mc.fillStyle = rm(0.97);
  mc.fillRect(0, 0, size, size);
  for (const ctx of [c, h, mc]) ctx.scale(size / 256, size / 256);
  const p: Pen = { c, h, m: mc, e: null, S: 256, r: rng(style.length * 613 + style.charCodeAt(1) * 17 + stoneCol.charCodeAt(2)) };
  WALLS[style](p, stoneCol);
  speckle(p, 0.08, 0.2, 0.7);
  if (!CLEAN_WALLS.has(style)) {
    // soot under the ceiling, damp at the foot
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(8,6,5,0.4)');
    g.addColorStop(0.45, 'rgba(8,6,5,0)');
    g.addColorStop(1, 'rgba(20,24,16,0.3)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  }
  const rmt = tex(rmc, false);
  m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 4), false),
    roughnessMap: rmt,
    metalnessMap: rmt,
    roughness: 1,
    metalness: 1,
  });
  cache.set(key, m);
  return m;
}

// ---------------------------------------------------------------- floor marks

export const MARKS = { crack: [0, 1, 2], moss: [3, 4, 5], soot: [6, 7], stain: [8, 9], puddle: [10, 11], straw: [12, 13], rubble: [14, 15] } as const;
export type Mark = keyof typeof MARKS;

/** Sixteen floor marks in a 4×4 atlas, drawn with alpha. */
export function marksMaterial(): THREE.MeshStandardMaterial {
  const hit = cache.get('marks') as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 128;
  const [cv, c] = makeCanvas(S * 4);
  const r = rng(90210);
  const cell = (i: number, draw: () => void) => {
    c.save();
    c.translate((i % 4) * S, Math.floor(i / 4) * S);
    c.beginPath();
    c.rect(2, 2, S - 4, S - 4);
    c.clip();
    draw();
    c.restore();
  };
  const blot = (color: (a: number) => string, n: number, spread: number, rad: number) => {
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2;
      const d = Math.pow(r(), 0.7) * spread;
      const x = S / 2 + Math.cos(a) * d;
      const y = S / 2 + Math.sin(a) * d;
      const rr = rad * (0.4 + r() * 0.8);
      const g = c.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, color(0.5));
      g.addColorStop(1, color(0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, rr, 0, Math.PI * 2);
      c.fill();
    }
  };
  for (const i of MARKS.crack)
    cell(i, () => {
      c.lineCap = 'round';
      for (let b = 0; b < 2 + i; b++) {
        let x = S / 2 + (r() - 0.5) * 20;
        let y = S / 2 + (r() - 0.5) * 20;
        let a = r() * Math.PI * 2;
        for (let k = 0; k < 9; k++) {
          const nx = x + Math.cos(a) * 7;
          const ny = y + Math.sin(a) * 7;
          c.strokeStyle = `rgba(8,6,5,${0.85 * (1 - k / 10)})`;
          c.lineWidth = 2.2 * (1 - k / 11);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(nx, ny);
          c.stroke();
          x = nx;
          y = ny;
          a += (r() - 0.5) * 1.1;
        }
      }
    });
  for (const i of MARKS.moss) cell(i, () => blot((a) => `rgba(${30 + r() * 18},${50 + r() * 24},${26 + r() * 12},${a * 1.15})`, 46, 38, 13));
  for (const i of MARKS.soot) cell(i, () => blot((a) => `rgba(6,5,5,${a * 0.42})`, 34, 44, 17));
  for (const i of MARKS.stain) cell(i, () => blot((a) => (i === 8 ? `rgba(40,12,10,${a * 0.6})` : `rgba(26,20,14,${a * 0.6})`), 20, 34, 18));
  for (const i of MARKS.puddle)
    cell(i, () => {
      // a soft-edged dark pool
      const rx = 36 + r() * 10;
      const g = c.createRadialGradient(S / 2, S / 2, rx * 0.45, S / 2, S / 2, rx);
      g.addColorStop(0, 'rgba(10,22,26,0.42)');
      g.addColorStop(1, 'rgba(10,22,26,0)');
      c.fillStyle = g;
      c.save();
      c.translate(S / 2, S / 2);
      c.rotate(r() * 3);
      c.scale(1, 0.62 + r() * 0.25);
      c.translate(-S / 2, -S / 2);
      c.beginPath();
      c.arc(S / 2, S / 2, rx, 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.strokeStyle = 'rgba(150,190,200,0.22)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(S / 2 - 6, S / 2 - 4, 20, 11, 0.3, 3.4, 5.2);
      c.stroke();
    });
  for (const i of MARKS.straw)
    cell(i, () => {
      c.lineCap = 'round';
      for (let k = 0; k < 46; k++) {
        const a = r() * Math.PI;
        const d = Math.pow(r(), 0.8) * 34;
        const t = r() * Math.PI * 2;
        const x = S / 2 + Math.cos(t) * d;
        const y = S / 2 + Math.sin(t) * d;
        const l = 8 + r() * 14;
        c.strokeStyle = `rgba(${160 + r() * 50},${130 + r() * 40},${56 + r() * 30},0.9)`;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l);
        c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        c.stroke();
      }
    });
  for (const i of MARKS.rubble)
    cell(i, () => {
      for (let k = 0; k < 20; k++) {
        const t = r() * Math.PI * 2;
        const d = Math.pow(r(), 0.8) * 40;
        const x = S / 2 + Math.cos(t) * d;
        const y = S / 2 + Math.sin(t) * d;
        const s = 2.5 + r() * 6;
        const v = 70 + r() * 60;
        c.fillStyle = 'rgba(0,0,0,0.5)';
        c.beginPath();
        c.ellipse(x + 1.5, y + 2, s, s * 0.8, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
        c.beginPath();
        c.ellipse(x, y, s, s * (0.6 + r() * 0.3), r() * 3, 0, Math.PI * 2);
        c.fill();
      }
    });
  const t = tex(cv, true, false);
  const m = new THREE.MeshStandardMaterial({
    map: t,
    roughness: 0.95,
    metalness: 0,
    // blended, yet drawn with the opaque floor so pits can still cut through it
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  cache.set('marks', m);
  return m;
}

// ---------------------------------------------------------------- rock and water

/** Faceted rock for outside the map; `glow` adds lit seams. */
export function rockMaterial(color: string, glow?: string): THREE.MeshStandardMaterial {
  const key = `rock:${color}:${glow ?? ''}`;
  const hit = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 128;
  const [col, c] = makeCanvas(S);
  const [hgt, h] = makeCanvas(S);
  const [, mc] = makeCanvas(S);
  c.fillStyle = shade(color, 1);
  c.fillRect(0, 0, S, S);
  h.fillStyle = grey(140);
  h.fillRect(0, 0, S, S);
  mc.fillStyle = rm(0.95);
  mc.fillRect(0, 0, S, S);
  const p: Pen = { c, h, m: mc, e: null, S, r: rng(color.charCodeAt(1) * 331 + 5) };
  speckle(p, 0.12, 0.3, 0.9);
  for (let i = 0; i < 8; i++) crack(p, p.r() * S, p.r() * S, 30 + p.r() * 40, 6, 1.4);
  const m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 3), false),
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
  });
  if (glow) {
    const [emc, e] = makeCanvas(S);
    e.fillStyle = '#000';
    e.fillRect(0, 0, S, S);
    e.lineCap = 'round';
    const r = rng(77);
    for (let i = 0; i < 5; i++) {
      let x = r() * S;
      let y = r() * S;
      let a = r() * Math.PI * 2;
      e.strokeStyle = glow;
      e.shadowColor = glow;
      e.shadowBlur = 6;
      e.lineWidth = 1.6;
      e.beginPath();
      e.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        a += (r() - 0.5) * 1.4;
        x += Math.cos(a) * 9;
        y += Math.sin(a) * 9;
        e.lineTo(x, y);
      }
      e.stroke();
    }
    m.emissiveMap = tex(emc, true);
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = 1.4;
  }
  cache.set(key, m);
  return m;
}

/** Dark night earth for outside a churchyard: soil, grass in clumps, leaf litter (tiles every 2 units). */
export function earthMaterial(color: string, living = false): THREE.MeshStandardMaterial {
  const key = `earth:${color}:${living}`;
  const hit = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 256;
  const [col, c] = makeCanvas(S);
  const [hgt, h] = makeCanvas(S);
  const [, mc] = makeCanvas(S);
  const p: Pen = { c, h, m: mc, e: null, S, r: rng(color.charCodeAt(2) * 91 + 3) };
  if (living) turf(p, { ...FLOORS.meadow, base: color, alt: shade(color, 1.12), grout: shade(color, 0.8) }, 1);
  else grass(p, { ...FLOORS.grass, base: color, alt: shade(color, 1.25) }, 2);
  speckle(p, 0.06, 0.2, 0.8);
  const m = new THREE.MeshStandardMaterial({
    map: tex(col, true),
    normalMap: tex(normalFromHeight(hgt, 3), false),
    roughness: 0.97,
    metalness: 0,
  });
  cache.set(key, m);
  return m;
}

/** Shallow standing water: a dark, glossy sheet with slow ripples (move `normalMap.offset`). */
export function waterMaterial(): THREE.MeshStandardMaterial {
  const hit = cache.get('water') as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const S = 128;
  const [hgt, h] = makeCanvas(S);
  h.fillStyle = grey(128);
  h.fillRect(0, 0, S, S);
  const r = rng(4711);
  for (let i = 0; i < 26; i++) {
    const x = r() * S;
    const y = r() * S;
    const rr = 8 + r() * 22;
    for (const [ox, oy] of [
      [0, 0],
      [S, 0],
      [-S, 0],
      [0, S],
      [0, -S],
    ]) {
      const g = h.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      g.addColorStop(0, grey(r() > 0.5 ? 235 : 30, 0.45));
      g.addColorStop(1, grey(128, 0));
      h.fillStyle = g;
      h.beginPath();
      h.arc(x + ox, y + oy, rr, 0, Math.PI * 2);
      h.fill();
    }
  }
  const m = new THREE.MeshStandardMaterial({
    color: 0x1a3236,
    normalMap: tex(normalFromHeight(hgt, 1.6), false),
    normalScale: new THREE.Vector2(0.5, 0.5),
    // (glossier, a lantern over it is a white hole)
    roughness: 0.2,
    envMapIntensity: 0.4,
    metalness: 0,
    opacity: 0.6,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false,
  });
  cache.set('water', m);
  return m;
}

export function disposeEnviron() {
  textures.forEach((t) => t.dispose());
  textures.length = 0;
  cache.forEach((m) => m.dispose());
  cache.clear();
}
