// The masonry of every wall style: how each is drawn, 2 tiles wide and one wall high.

import * as THREE from 'three';
import type { WallStyle } from '../biomes';
import { crack, grey, type Pen, repeated, rm, shade, stone, veins } from './environPen';

/** Rows of blocks with staggered joints; wraps sideways. `S` wide, drawn from y0 to y1. */
function courses(p: Pen, color: string, rows: number, y0: number, y1: number, long = 1.5, rough = 0.92, lift = 1) {
  const { S, r } = p;
  const rh = (y1 - y0) / rows;
  for (let row = 0; row < rows; row++) {
    let x = row % 2 ? -rh * long * 0.5 : 0;
    while (x < S) {
      const w = Math.min(rh * long * (0.8 + r() * 0.5), S - x > rh * 0.6 ? S : S - x);
      const ww = x + w > S - rh * 0.5 && x + w < S ? S - x : w;
      repeated(p, x + ww > S ? [0, -S] : [0], (ox) => stone(p, x + ox + 1.5, y0 + row * rh + 1.5, ww - 3, rh - 3, 4, color, rough, lift));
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
      repeated(p, cx + rx > S ? [0, -S] : cx - rx < 0 ? [0, S] : [0], (ox) => stone(p, cx + ox - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.7, color, 0.95, 1.2));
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

/** A house's plastered wall, down to its plinth: blotched, and flaked off here and there to the bricks below. */
function plaster(p: Pen, color: string) {
  const { S, r } = p;
  p.c.fillStyle = color;
  p.c.fillRect(0, 0, S, S * 0.8);
  p.h.fillStyle = grey(150);
  p.h.fillRect(0, 0, S, S * 0.8);
  p.m.fillStyle = rm(0.95);
  p.m.fillRect(0, 0, S, S * 0.8);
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
}

/** A shuttered window on a house front's left tile. */
function shutteredWindow(p: Pen) {
  const { S } = p;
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

/** A boarded doorway on a house front's right tile. */
function boardedDoor(p: Pen) {
  const { S, r } = p;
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

/** The old water line of a drowned house, slime and wet below it. */
function waterLine(p: Pen) {
  const { S, r } = p;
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
}

/** Wall styles left without the soot under the ceiling and damp at the foot (sooty already, panelled, open-air, house fronts). */
export const CLEAN_WALLS: ReadonlySet<WallStyle> = new Set<WallStyle>(['soot', 'panel', 'yard', 'house']);

export const WALLS: Record<WallStyle, (p: Pen, stoneCol: string) => void> = {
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
    veins(p, 12, 6, 24, 1.5, () => `rgba(210,200,225,${0.08 + r() * 0.16})`);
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
    // window over one tile, a boarded doorway on the other
    const { S } = p;
    plaster(p, new THREE.Color(col).lerp(new THREE.Color('#b8b49a'), 0.45).getStyle());
    // the stone plinth
    courses(p, shade(col, 0.75), 2, S * 0.8, S, 1.8, 0.9, 1);
    // timbers: posts at the tile joints and a rail under the eaves and at mid height
    for (const x of [0, S * 0.5]) wood(p, x - 7, 0, 14, S * 0.8, '#3a2a1c', true);
    wood(p, -2, S * 0.04, S + 4, 12, '#33251a', false);
    wood(p, -2, S * 0.44, S + 4, 10, '#3a2a1c', false);
    shutteredWindow(p);
    boardedDoor(p);
    waterLine(p);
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
