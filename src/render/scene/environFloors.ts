// The paving of every kind of floor (a room theme's or a setting's): how each is drawn, in four variants.

import type { FloorKind } from '../biomes';
import { crack, damp, grey, ground, patches, type Pen, repeated, rm, shade, stone, veins } from './environPen';

export interface FloorDef {
  base: string;
  alt: string;
  grout: string;
  turn: boolean;
  checker?: boolean;
  uneven: number;
  /** Glowing joints (an emissive map: the forge's embers); `night`: as brightly as the hour is dark. */
  glow?: true | 'night';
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
  // damp patches: darker and glossier, with soft edges (the water itself is a sheet in boardFloor.ts)
  for (let i = 0; i < 2 + v; i++) {
    damp(p, S * (0.15 + r() * 0.7), S * (0.15 + r() * 0.7), 30 + r() * 50, '14,30,34', 0.4, 0.12);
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
      repeated(p, wrap ? [0, wrap] : [0], (ox, seed) => stone(p, cx + ox - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry), seed % 2 ? d.base : d.alt, 0.9, 1.1));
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
  veins(p, 9, 7, 26, 1.8, () => (dark ? `rgba(200,190,215,${0.1 + r() * 0.22})` : `rgba(60,50,60,${0.12 + r() * 0.2})`));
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
export function grass(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  ground(p, d.base, 120, 0.96);
  // soft patches of bare earth and darker turf
  patches(p, 18, [20, 70], () => (r() < 0.5 ? shade(d.alt, 1.05, 0.55) : 'rgba(20,22,14,0.45)'));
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

/** Living turf by day: short blades in many greens, and a flower or two. */
export function turf(p: Pen, d: FloorDef, v: number) {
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

/** A gravel path: dense small stones in grey and buff, a little grass at the edges. */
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
  ground(p, d.base, 110, 0.9);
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
    damp(p, S * (0.25 + r() * 0.5), S * (0.25 + r() * 0.5), 26 + r() * 30, '12,18,20', 0.5, 0.15);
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
      repeated(p, x < 0 ? [0, S] : x + w > S ? [0, -S] : [0], (ox, seed) => stone(p, x + ox + 1.5, j * u + 1.5, w - 3, u - 3, u * 0.22, seed % 2 ? d.base : d.alt, 0.9, 1.1));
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
    damp(p, S * (0.2 + r() * 0.6), S * (0.2 + r() * 0.6), 26 + r() * 36, '10,24,26', 0.42, 0.1);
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
  veins(p, 8, 6, 26, 1.4, () => `rgba(90,80,70,${0.1 + r() * 0.16})`);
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

/** Fine lines the wind or the tide has drawn across loose sand, running on from tile to tile. */
function ripples(p: Pen, n: number, light: string, dark: string, a: number) {
  const { S, r } = p;
  const [k1, k2] = [r() * 6, r() * 6];
  for (let i = 0; i < n; i++) {
    const y0 = ((i + 0.5) * S) / n;
    const amp = S * 0.018;
    for (const [c, dy, color] of [[p.c, 0, light], [p.c, S / n / 2, dark], [p.h, 0, grey(180, 0.4)], [p.h, S / n / 2, grey(96, 0.4)]] as const) {
      c.strokeStyle = c === p.c ? shade(color, 1, a) : color;
      c.lineWidth = S / n / 2.6;
      c.beginPath();
      for (let x = 0; x <= S; x += S / 32) {
        const u = (x / S) * Math.PI * 2;
        const y = y0 + dy + Math.sin(u + k1) * amp + Math.sin(u * 2 + k2 + i * 0.9) * amp * 0.7;
        if (x) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.stroke();
    }
  }
}

/** Sand: fine, rippled, a shell or a pebble in it. */
export function sandy(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  ground(p, d.base, 128, 0.95);
  patches(p, 12, [40, 100], () => (r() < 0.5 ? shade(d.alt, 1, 0.4) : shade(d.grout, 1, 0.16)));
  if (v !== 1) ripples(p, v === 3 ? 6 : 9, d.alt, d.grout, 0.13);
  for (let i = 0; i < 6 + v * 6; i++) {
    const s = 2 + r() * 5;
    stone(p, r() * S, r() * S, s, s * 0.8, s * 0.4, shade(r() < 0.5 ? d.alt : d.grout, 1.1), 0.8, 0.7);
  }
}

/** The way over loose sand: trodden hollows, and at the water's edge a gloss of wet. */
function troddenSand(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  ground(p, d.base, 128, 0.95);
  patches(p, 16, [24, 70], () => shade(r() < 0.5 ? d.alt : d.grout, 1, 0.2));
  for (let i = 0; i < 17; i++) {
    const [x, y, a] = [S * (0.08 + r() * 0.84), S * (0.08 + r() * 0.84), r() * 3];
    p.c.fillStyle = shade(d.grout, 1, 0.3);
    p.h.fillStyle = grey(70, 0.7);
    for (const c of [p.c, p.h]) {
      c.beginPath();
      c.ellipse(x, y, 7 + r() * 4, 4 + r() * 2, a, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (d === FLOORS.wetsand) for (let i = 0; i <= v; i++) damp(p, S * (0.2 + r() * 0.6), S * (0.2 + r() * 0.6), 30 + r() * 40, '58,70,66', 0.4, 0.1);
}

/** Rock in broad worn plates, split along its bedding. */
function plates(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  ground(p, d.base, 118, 0.88);
  patches(p, 18, [30, 90], () => (r() < 0.6 ? shade(d.alt, 1, 0.32) : shade(d.grout, 1.2, 0.2)));
  // its beds, seen on edge
  for (let i = 0; i < 3; i++) {
    const [y, w, up] = [r() * S, 5 + r() * 14, r() < 0.5];
    for (const [c, color] of [[p.c, up ? shade(d.alt, 1.15, 0.16) : shade(d.grout, 1.1, 0.14)], [p.h, up ? grey(170, 0.5) : grey(90, 0.5)]] as const) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(-9, y);
      c.bezierCurveTo(S * 0.3, y + i * 40 - 50, S * 0.7, y + 40 - i * 50, S + 9, y);
      c.stroke();
    }
  }
  for (let i = 0; i < 4 + v; i++) crack(p, r() * S, r() * S, 60 + r() * 90, 8, 1.8);
  for (let i = 0; i < 30; i++) {
    const s = 2 + r() * 5;
    stone(p, r() * S, r() * S, s, s * 0.8, s * 0.4, r() < 0.5 ? d.alt : d.base, 0.95, 0.7);
  }
}

/** The bed of a river that has gone: mud dried into plates. */
function dryBed(p: Pen, d: FloorDef, _v: number) {
  const { S, r } = p;
  ground(p, d.grout, 60, 0.96);
  const n = 5;
  const u = S / n;
  // the corners of the plates are shared, and wrap from side to side
  const jog = Array.from({ length: n * n }, () => [(r() - 0.5) * u * 0.62, (r() - 0.5) * u * 0.62]);
  const at = (i: number, j: number) => {
    const [dx, dy] = jog[(j % n) * n + (i % n)];
    return [i * u + dx, j * u + dy];
  };
  for (let j = -1; j < n + 1; j++)
    for (let i = -1; i < n + 1; i++) {
      const pts = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => at(a + n, b + n).map((k) => k - S));
      const [cx, cy] = [0, 1].map((k) => pts.reduce((s, q) => s + q[k], 0) / 4);
      const tone = 0.88 + (((i + n) * 7 + (j + n) * 3) % 5) * 0.05;
      for (const [c, fill] of [[p.c, shade(d.base, tone)], [p.h, grey(200)]] as const) {
        c.fillStyle = fill;
        c.beginPath();
        pts.forEach(([x, y], k) => {
          const q = [cx + (x - cx) * 0.93, cy + (y - cy) * 0.93] as const;
          if (k) c.lineTo(...q);
          else c.moveTo(...q);
        });
        c.fill();
      }
    }
  patches(p, 12, [14, 50], () => shade(d.alt, 1, 0.3));
}

/** Deep snow, blown smooth: long soft waves, and a sparkle. */
function driftFloor(p: Pen, d: FloorDef, _v: number) {
  const { S, r } = p;
  ground(p, d.base, 160, 0.72);
  patches(p, 18, [40, 110], () => (r() < 0.55 ? shade(d.alt, 1, 0.24) : 'rgba(250,252,255,0.5)'));
  ripples(p, 5, '#ffffff', d.grout, 0.07);
  for (let i = 0; i < 40; i++) {
    p.c.fillStyle = 'rgba(255,255,255,0.9)';
    p.c.fillRect(r() * S, r() * S, 1.4, 1.4);
  }
}

/** Blue ice, clear to a depth: white flaws run through it, bubbles hang in it. */
function iceFloor(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  ground(p, d.base, 128, 0.16);
  patches(p, 16, [30, 100], () => shade(r() < 0.5 ? d.alt : d.grout, 1, 0.4));
  p.m.fillStyle = rm(0.14);
  p.m.fillRect(0, 0, S, S);
  veins(p, 7 + v * 2, 6, 34, 1.6, () => `rgba(236,250,255,${0.25 + r() * 0.45})`);
  for (let i = 0; i < 26; i++) {
    p.c.fillStyle = `rgba(230,248,255,${0.2 + r() * 0.3})`;
    p.c.beginPath();
    p.c.arc(r() * S, r() * S, 1 + r() * 2.4, 0, Math.PI * 2);
    p.c.fill();
  }
  if (v > 1) crack(p, r() * S, r() * S, 110, 9, 1.4);
}

/** Trodden or swept snow over ice or earth: rough at the edges of what shows through. */
function sweptFloor(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  iceFloor(p, d, v);
  patches(p, 24, [18, 60], () => 'rgba(236,244,250,0.5)');
  for (let i = 0; i < 24; i++) {
    const s = 3 + r() * 7;
    stone(p, r() * S, r() * S, s, s * 0.8, s * 0.4, '#e8f1f7', 0.6, 0.7);
  }
}

/** Specks that glow by night, in the glow canvas. */
function glowSpecks(p: Pen, n: number, colors: readonly string[]) {
  const { S, r, e } = p;
  if (!e) return;
  for (let i = 0; i < n; i++) {
    const [x, y, rad] = [S * (0.06 + r() * 0.88), S * (0.06 + r() * 0.88), 3 + r() * 6];
    const color = colors[Math.floor(r() * colors.length)];
    const g = e.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, shade(color, 1));
    g.addColorStop(0.3, shade(color, 0.7, 0.7));
    g.addColorStop(1, shade(color, 1, 0));
    e.fillStyle = g;
    e.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

/** The floor of the great wood: deep moss over roots that cross it. */
function rootMoss(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  turf(p, d, 0);
  for (let i = 0; i < 1 + (v % 3); i++) {
    const [y0, y1, w] = [r() * S, r() * S, 7 + r() * 9];
    for (const [c, color, k] of [[p.c, '#2a2118', 1.3], [p.c, '#5c4630', 0.85], [p.c, '#7c6142', 0.3], [p.h, grey(150), 1], [p.h, grey(250), 0.5]] as const) {
      c.strokeStyle = color;
      c.lineWidth = w * k;
      c.beginPath();
      c.moveTo(-4, y0);
      c.bezierCurveTo(S * 0.3, y0 + (y1 - y0) * 0.1 + 20, S * 0.6, y1 - 24, S + 4, y1);
      c.stroke();
    }
  }
  glowSpecks(p, 3 + v * 2, ['#58e0d0', '#9cf08c']);
}

/** Old steps of cut stone, sunk in moss. */
function stepstones(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  turf(p, { ...d, base: '#4c6630', alt: '#6c8040', grout: '#2c3a1e' }, 0);
  const n = 2;
  const u = S / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) stone(p, i * u + 7 + r() * 5, j * u + 7 + r() * 5, u - 18, u - 18, 9, r() < 0.5 ? d.base : d.alt, 0.9, 1.1);
  if (v) crack(p, r() * S, r() * S, 80, 7, 1.8);
  patches(p, 9 + v * 3, [8, 26], () => 'rgba(84,112,48,0.6)');
}

/** Sodden black earth and moss, water standing in it. */
function boggy(p: Pen, d: FloorDef, v: number) {
  const { S, r } = p;
  turf(p, d, 0);
  for (let i = 0; i < 2 + v; i++) damp(p, S * (0.15 + r() * 0.7), S * (0.15 + r() * 0.7), 24 + r() * 40, '8,14,14', 0.6, 0.34);
  glowSpecks(p, 2 + v * 2, ['#48b8f0', '#f0a83c', '#58e0d0']);
}

/** Split logs laid side by side over the mud. */
function logs(p: Pen, d: FloorDef, _v: number) {
  const { S, r } = p;
  ground(p, d.grout, 40, 0.8);
  const n = 6;
  const u = S / n;
  for (let i = 0; i < n; i++) {
    const [col, x0, x1] = [r() < 0.5 ? d.base : d.alt, r() * 9, S - r() * 9];
    stone(p, x0, i * u + 2, x1 - x0, u - 4, u * 0.4, col, 0.85, 1.2);
    for (let k = 0; k < 7; k++) {
      const y = i * u + 5 + r() * (u - 10);
      p.c.strokeStyle = shade(col, 0.55 + r() * 0.3, 0.55);
      p.c.lineWidth = 0.8 + r();
      p.c.beginPath();
      p.c.moveTo(x0 + 4, y);
      p.c.lineTo(x1 - 4, y + (r() - 0.5) * 4);
      p.c.stroke();
    }
  }
  patches(p, 9, [10, 30], () => 'rgba(76,100,46,0.5)');
}

export const FLOORS: Record<FloorKind, FloorDef> = {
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
  // the lands beyond the vale (lands.ts)
  sand: { base: '#cdb98c', alt: '#ded0a8', grout: '#8c7a54', turn: false, uneven: 0.5, relief: 0.2, draw: sandy },
  wetsand: { base: '#b8a578', alt: '#ccb98c', grout: '#7c6a48', turn: true, uneven: 0.5, relief: 0.2, draw: troddenSand },
  skerry: { base: '#4a5054', alt: '#62686a', grout: '#1c2022', turn: true, uneven: 1, draw: plates },
  planking: { base: '#8c7e68', alt: '#76695a', grout: '#1c1814', turn: false, uneven: 0.7, draw: planks },
  dunesand: { base: '#d9a860', alt: '#ebc582', grout: '#9c6c38', turn: false, uneven: 0.5, relief: 0.2, draw: sandy },
  sandway: { base: '#b8844c', alt: '#cc9c60', grout: '#7c5430', turn: true, uneven: 0.5, relief: 0.2, draw: troddenSand },
  redrock: { base: '#a8664a', alt: '#c48a64', grout: '#643828', turn: true, uneven: 0.9, draw: plates },
  drybed: { base: '#c49468', alt: '#d8b084', grout: '#6c4630', turn: false, uneven: 0.4, relief: 0.3, draw: dryBed },
  drift: { base: '#dbe4ec', alt: '#b8cadb', grout: '#8ca4bc', turn: false, uneven: 0.4, relief: 0.1, draw: driftFloor },
  packed: { base: '#98a4ac', alt: '#76808a', grout: '#5c5448', turn: true, uneven: 0.7, draw: snowfield },
  blueice: { base: '#7fb4d0', alt: '#a8d4e6', grout: '#33688c', turn: true, uneven: 0.4, relief: 0.05, draw: iceFloor },
  sweptice: { base: '#9cc4d8', alt: '#c8e2ee', grout: '#5c8cac', turn: true, uneven: 0.5, relief: 0.1, draw: sweptFloor },
  rootmoss: { base: '#4c5e34', alt: '#76783f', grout: '#2c3820', turn: true, uneven: 0.9, glow: 'night', draw: rootMoss },
  stepstone: { base: '#8a8e7c', alt: '#747a6a', grout: '#28301e', turn: true, uneven: 0.6, draw: stepstones },
  bog: { base: '#3e4c2c', alt: '#5c6236', grout: '#1a2018', turn: true, uneven: 0.8, glow: 'night', draw: boggy },
  logs: { base: '#76603f', alt: '#645036', grout: '#171410', turn: false, uneven: 0.9, draw: logs },
};
