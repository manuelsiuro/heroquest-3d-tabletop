// The marks scattered on floors (cracks, moss, soot, stains, puddles, straw, rubble): sixteen in one canvas.

import { rng } from '../../lib/math';
import { makeCanvas } from '../canvas';
import type { Ctx } from './environPen';

/** The cells of the 4×4 atlas each kind has. */
export const MARKS = { crack: [0, 1, 2], moss: [3, 4, 5], soot: [6, 7], stain: [8, 9], puddle: [10, 11], straw: [12, 13], rubble: [14, 15] } as const;
export type Mark = keyof typeof MARKS;

/** The side of a cell. */
const S = 128;

/** Draws the atlas, on nothing. */
export function drawMarks(): HTMLCanvasElement {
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
  for (const i of MARKS.crack) cell(i, () => cracks(c, r, 2 + i));
  for (const i of MARKS.moss) cell(i, () => blot(c, r, (a) => `rgba(${30 + r() * 18},${50 + r() * 24},${26 + r() * 12},${a * 1.15})`, 46, 38, 13));
  for (const i of MARKS.soot) cell(i, () => blot(c, r, (a) => `rgba(6,5,5,${a * 0.42})`, 34, 44, 17));
  for (const i of MARKS.stain) cell(i, () => blot(c, r, (a) => (i === 8 ? `rgba(40,12,10,${a * 0.6})` : `rgba(26,20,14,${a * 0.6})`), 20, 34, 18));
  for (const i of MARKS.puddle) cell(i, () => puddle(c, r));
  for (const i of MARKS.straw) cell(i, () => straw(c, r));
  for (const i of MARKS.rubble) cell(i, () => rubble(c, r));
  return cv;
}

/** A soft blot of `n` dabs of colour. */
function blot(c: Ctx, r: () => number, color: (a: number) => string, n: number, spread: number, rad: number) {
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
}

function cracks(c: Ctx, r: () => number, n: number) {
  c.lineCap = 'round';
  for (let b = 0; b < n; b++) {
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
}

/** A soft-edged dark pool. */
function puddle(c: Ctx, r: () => number) {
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
}

function straw(c: Ctx, r: () => number) {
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
}

function rubble(c: Ctx, r: () => number) {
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
}
