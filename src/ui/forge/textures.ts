// The interface's materials, drawn once at startup: hammered iron, aged parchment and
// glowing cracks (canvas tiles), and the riveted iron frames (SVG, nine-slice). They are
// published as CSS custom properties, which forge.css uses.

import { FRAMES } from './frames';

/** Small seeded random, so the materials look the same on every visit. */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

/** Blotchy value noise, drawn tileable by wrapping each blob at the edges. */
function blobs(ctx: CanvasRenderingContext2D, size: number, r: () => number, n: number, rad: [number, number], col: (r: () => number) => string) {
  for (let i = 0; i < n; i++) {
    const x = r() * size;
    const y = r() * size;
    const rr = rad[0] + r() * (rad[1] - rad[0]);
    const fill = col(r);
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
        g.addColorStop(0, fill);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - rr, y + dy - rr, rr * 2, rr * 2);
      }
  }
}

function grain(ctx: CanvasRenderingContext2D, size: number, r: () => number, amount: number) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (r() - 0.5) * amount;
    d[i] += v;
    d[i + 1] += v;
    d[i + 2] += v;
  }
  ctx.putImageData(img, 0, 0);
}

/** Dark hammered iron: mottled plate, hammer dimples, fine scratches, a little rust. */
function iron(): HTMLCanvasElement {
  const S = 256;
  const [c, ctx] = canvas(S);
  const r = rand(71);
  ctx.fillStyle = '#1a1714';
  ctx.fillRect(0, 0, S, S);
  blobs(ctx, S, r, 40, [30, 80], (q) => (q() < 0.5 ? 'rgba(60,52,44,0.35)' : 'rgba(0,0,0,0.35)'));
  // hammer dimples: a lit rim on the upper left, a shadow on the lower right
  for (let i = 0; i < 46; i++) {
    const x = r() * S;
    const y = r() * S;
    const rr = 6 + r() * 12;
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + dx - rr * 0.3, y + dy - rr * 0.3, rr * 0.2, x + dx, y + dy, rr);
        g.addColorStop(0, 'rgba(0,0,0,0.16)');
        g.addColorStop(0.75, 'rgba(0,0,0,0.04)');
        g.addColorStop(0.95, 'rgba(150,130,110,0.045)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, rr, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  blobs(ctx, S, r, 14, [6, 18], () => 'rgba(110,52,22,0.18)');
  ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = r() * S;
    const y = r() * S;
    const a = r() * Math.PI;
    const l = 4 + r() * 22;
    ctx.strokeStyle = r() < 0.5 ? 'rgba(190,170,150,0.07)' : 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  grain(ctx, S, r, 14);
  return c;
}

/** Aged parchment: warm mottling, fibres, darker stains. */
function parchment(): HTMLCanvasElement {
  const S = 256;
  const [c, ctx] = canvas(S);
  const r = rand(19);
  ctx.fillStyle = '#d2b986';
  ctx.fillRect(0, 0, S, S);
  blobs(ctx, S, r, 90, [10, 40], (q) => (q() < 0.55 ? 'rgba(240,222,180,0.28)' : 'rgba(150,104,52,0.10)'));
  blobs(ctx, S, r, 6, [6, 16], () => 'rgba(120,70,30,0.12)');
  ctx.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const x = r() * S;
    const y = r() * S;
    const a = r() * Math.PI * 2;
    const l = 3 + r() * 14;
    ctx.strokeStyle = r() < 0.6 ? 'rgba(90,64,36,0.13)' : 'rgba(250,240,215,0.25)';
    ctx.lineWidth = 0.5 + r() * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  grain(ctx, S, r, 12);
  return c;
}

/** Glowing cracks on black, for heated iron (drawn with `screen` blending over the plate). */
function cracks(): HTMLCanvasElement {
  const S = 256;
  const [c, ctx] = canvas(S);
  const r = rand(5);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const crack = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const pts: Array<[number, number]> = [[x, y]];
    for (let i = 0; i < len; i++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * 7;
      y += Math.sin(a) * 7;
      pts.push([x, y]);
      if (depth < 2 && r() < 0.12) crack(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.6), Math.floor(len * 0.5), w * 0.6, depth + 1);
    }
    for (const [blur, col, lw] of [
      [10, 'rgba(255,90,20,0.5)', w * 3],
      [4, 'rgba(255,150,50,0.8)', w * 1.4],
      [0, 'rgba(255,225,150,0.9)', w * 0.6],
    ] as const) {
      ctx.shadowBlur = blur;
      ctx.shadowColor = col;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          ctx.beginPath();
          pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy)));
          ctx.stroke();
        }
    }
    ctx.shadowBlur = 0;
  };
  for (let i = 0; i < 7; i++) crack(r() * S, r() * S, r() * Math.PI * 2, 10 + Math.floor(r() * 14), 1 + r() * 0.8, 0);
  return c;
}

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' '))}")`;

let done = false;

/** Publish the materials as CSS custom properties on <html>. Call once, before the first screen. */
export function installForge() {
  if (done) return;
  done = true;
  const root = document.documentElement.style;
  for (const [name, svg] of Object.entries(FRAMES)) root.setProperty(`--frame-${name}`, svgUrl(svg));
  const publish = (name: string, c: HTMLCanvasElement) => {
    // blob URLs are lighter than data URLs for the style engine; toBlob is async, so set a data URL first
    root.setProperty(`--tex-${name}`, `url("${c.toDataURL('image/png')}")`);
    c.toBlob((b) => b && root.setProperty(`--tex-${name}`, `url("${URL.createObjectURL(b)}")`), 'image/png');
  };
  try {
    publish('iron', iron());
    publish('parchment', parchment());
    publish('cracks', cracks());
  } catch {
    // no canvas (tests, very old browsers): the flat colours in forge.css still apply
  }
}
