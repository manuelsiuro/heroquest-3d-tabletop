// The lie of the land on the vale's map: roads that wind between the places (content/world/places.ts),
// a river down from the mountains, hills in the west and peaks in the north-east. Heights and colours
// come from the same few fields, so roads run on level ground and forests keep off them. Sheet
// coordinates are the places' own (x east, y south, 100 × 72); world units are `toWorld`'s.

import * as THREE from 'three';
import { PLACE_IDS, PLACES, TRACKS, type PlaceId, type Track } from '../../content/world/places';
import { hashStr, rng, smoothstep, vnoise } from '../../lib/math';
import { canvasTexture, makeCanvas } from '../canvas';

export const SHEET = { w: 100, h: 72 };
/** World units to a tile of the sheet. */
export const UNIT = 0.2;
export type Pt = [number, number];
export const toWorld = (x: number, y: number): Pt => [(x - SHEET.w / 2) * UNIT, (y - SHEET.h / 2) * UNIT];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sample = (pts: Array<Pt>, n: number): Pt[] =>
  new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, 0, y)), false, 'centripetal').getSpacedPoints(n).map((p) => [p.x, p.z]);

/** A road as points a third of a tile apart, from `a` to `b`, bending a little on the way. */
function trackLine(t: Track): Pt[] {
  const [a, b] = [PLACES[t.a], PLACES[t.b]];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const len = Math.hypot(dx, dy);
  const r = rng(hashStr(`${t.a}-${t.b}`));
  const bend = (k: number): Pt => {
    const off = (r() - 0.5) * len * 0.22;
    return [a.x + dx * k - (dy / len) * off, a.y + dy * k + (dx / len) * off];
  };
  return sample([[a.x, a.y], bend(0.3), bend(0.68), [b.x, b.y]], Math.ceil(len * 3));
}
const LINES = new Map(TRACKS.map((t) => [t, trackLine(t)]));

/** The road from one place to the next, in the order walked. */
export function roadLine(from: PlaceId, to: PlaceId): Pt[] {
  const t = TRACKS.find((x) => (x.a === from && x.b === to) || (x.a === to && x.b === from))!;
  const line = LINES.get(t)!;
  return t.a === from ? line : line.slice().reverse();
}

const RIVER = sample([[63, 0], [62, 8], [55, 17], [47.5, 24], [44, 31], [35, 36], [28, 41.5], [17, 44], [8, 50], [0, 52]], 330);

/** Distance from a point to a line of close points. */
const toLine = (x: number, y: number, line: readonly Pt[], cap: number) => {
  let d = cap * cap;
  for (const [px, py] of line) d = Math.min(d, (px - x) ** 2 + (py - y) ** 2);
  return Math.sqrt(d);
};

const bump = (x: number, y: number, cx: number, cy: number, r: number) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
/** 0 in the lowland … 1 among the peaks. */
const peaks = (x: number, y: number) => smoothstep(7, 34, (x - 55) * 0.6 + (30 - y) * 0.9 + (vnoise(x * 0.09, y * 0.09, 4) - 0.5) * 9);
/** Level ground, where roads run: rolling, and climbing with the mountains. */
const floorAt = (x: number, y: number) =>
  0.12 + vnoise(x * 0.055, y * 0.055, 1) * 0.34 + peaks(x, y) ** 1.4 * 0.85 + bump(x, y, PLACES.crown.x, PLACES.crown.y, 6) * 0.75 + bump(x, y, PLACES.sisters.x, PLACES.sisters.y, 6) * 0.3;
function reliefAt(x: number, y: number) {
  const m = peaks(x, y);
  let ridge = 0;
  let amp = 1;
  for (let o = 0; o < 4; o++) {
    const f = 0.075 * 2 ** o;
    ridge += amp * (1 - Math.abs(2 * vnoise(x * f, y * f, 11 + o) - 1)) ** 2;
    amp *= 0.46;
  }
  const west = smoothstep(16, 0, x) * 0.5 + smoothstep(12, 0, y) * 0.3 * (1 - m);
  return floorAt(x, y) + vnoise(x * 0.16, y * 0.16, 2) * 0.12 + west * ridge * 0.6 + smoothstep(0.12, 0.6, m) * (ridge * ridge * 0.85 + vnoise(x * 0.55, y * 0.55, 6) * 0.55 + vnoise(x * 1.3, y * 1.3, 7) * 0.22);
}

// ---- the fields, read off a grid two points to a tile
const N = 2;
const GW = SHEET.w * N + 1;
const GH = SHEET.h * N + 1;

export interface Land {
  /** Height of the ground, in world units. */
  height(x: number, y: number): number;
  /** Tiles to the nearest road, the nearest place and the river (up to a few). */
  road(x: number, y: number): number;
  place(x: number, y: number): number;
  river(x: number, y: number): number;
  mountain(x: number, y: number): number;
  /** The river's course with its water's height. */
  water: Array<{ at: Pt; y: number }>;
  /** Where roads cross it, and which way the road runs. */
  bridges: Array<{ at: Pt; y: number; turn: number }>;
}

export function surveyLand(): Land {
  const all = [...LINES.values()].flat();
  let level = Infinity;
  const water = RIVER.map(([x, y]) => ({ at: [x, y] as Pt, y: (level = Math.min(level, floorAt(x, y) - 0.05)) }));
  const [h, dRoad, dPlace, dRiver] = [0, 0, 0, 0].map(() => new Float32Array(GW * GH));
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const [x, y] = [i / N, j / N];
      const k = j * GW + i;
      dRoad[k] = toLine(x, y, all, 7);
      // (a village takes more room than a crossing)
      dPlace[k] = Math.min(...PLACE_IDS.map((p) => Math.max(0, Math.hypot(PLACES[p].x - x, PLACES[p].y - y) - (PLACES[p].village ? 5 : 0))));
      const clear = Math.min(dRoad[k], Math.max(0, dPlace[k] - 2.2));
      h[k] = mix(floorAt(x, y), reliefAt(x, y), smoothstep(0.8, 4.6, clear));
      let near = 0;
      let d = 49;
      RIVER.forEach(([rx, ry], n) => {
        const q = (rx - x) ** 2 + (ry - y) ** 2;
        if (q < d) [d, near] = [q, n];
      });
      dRiver[k] = Math.sqrt(d);
      h[k] = mix(water[near].y - 0.1, h[k], smoothstep(0.35, 2.4, dRiver[k]));
    }
  const read = (f: Float32Array) => (x: number, y: number) => {
    const gx = Math.min(GW - 1.001, Math.max(0, x * N));
    const gy = Math.min(GH - 1.001, Math.max(0, y * N));
    const [i, j] = [Math.floor(gx), Math.floor(gy)];
    const [u, v] = [gx - i, gy - j];
    const k = j * GW + i;
    return mix(mix(f[k], f[k + 1], u), mix(f[k + GW], f[k + GW + 1], u), v);
  };
  const bridges: Land['bridges'] = [];
  for (const line of LINES.values()) {
    let best = { d: 0.4, n: -1, w: 0 };
    line.forEach(([x, y], n) => water.forEach(({ at }, w) => {
      const d = Math.hypot(at[0] - x, at[1] - y);
      if (d < best.d) best = { d, n, w };
    }));
    if (best.n < 1 || best.n >= line.length - 1) continue;
    const [p, q] = [line[best.n - 1], line[best.n + 1]];
    bridges.push({ at: line[best.n], y: water[best.w].y, turn: -Math.atan2(q[1] - p[1], q[0] - p[0]) });
  }
  return { height: read(h), road: read(dRoad), place: read(dPlace), river: read(dRiver), mountain: peaks, water, bridges };
}

/** Tilled ground round the village and the mill: a corner, two sides, the crop. */
const FIELDS: Array<{ x: number; y: number; w: number; h: number; turn: number; crop: string; furrow: string }> = [
  { x: 28.5, y: 48.5, w: 5, h: 3.6, turn: 0.2, crop: '#b99a4c', furrow: '#95793a' },
  { x: 29.5, y: 53, w: 5.4, h: 3, turn: 0.12, crop: '#7a5f41', furrow: '#5f4931' },
  { x: 40.5, y: 50.8, w: 5, h: 3.8, turn: -0.28, crop: '#8c9a4a', furrow: '#6f7d3a' },
  { x: 43.6, y: 46.6, w: 4.2, h: 2.8, turn: -0.1, crop: '#c0a458', furrow: '#9b8040' },
  { x: 36.2, y: 54.2, w: 4, h: 3, turn: 0.02, crop: '#a3a050', furrow: '#828040' },
  { x: 15.4, y: 39.6, w: 4, h: 2.8, turn: 0.3, crop: '#b99a4c', furrow: '#95793a' },
];
export const inField = (x: number, y: number) => FIELDS.some((f) => Math.hypot(f.x + f.w / 2 - x, f.y + f.h / 2 - y) < Math.max(f.w, f.h) * 0.62);

/** 0..1: how thick the wood stands. Thornwood and the hills round the kilns are dark with it; tilled land and the roads' edges are clear. */
export function woodAt(land: Land, x: number, y: number): number {
  if (inField(x, y)) return 0;
  const m = land.mountain(x, y);
  const spots = bump(x, y, 17, 17, 11) * 1.1 + bump(x, y, 37, 13, 10) * 0.75 + bump(x, y, 60, 63, 9) * 0.5 + bump(x, y, 8, 62, 10) * 0.6;
  const wild = smoothstep(0.5, 0.72, vnoise(x * 0.085, y * 0.085, 21)) * 0.8;
  const d = Math.min(1, spots + wild + smoothstep(0.03, 0.2, m) * 0.5) * (1 - smoothstep(0.4, 0.72, m));
  return d * smoothstep(0.7, 1.7, land.road(x, y)) * smoothstep(1.6, 3.6, land.place(x, y)) * smoothstep(0.7, 1.6, land.river(x, y));
}

/** The sheet's painted ground. */
export function paintLand(land: Land, detail: 1 | 2): THREE.CanvasTexture {
  const S = 6;
  const [low, lg] = makeCanvas(SHEET.w * S, SHEET.h * S);
  const img = lg.createImageData(low.width, low.height);
  const hex = (s: string) => new THREE.Color(s).convertLinearToSRGB().toArray().map((v) => v * 255);
  const [MEADOW, DRY, MOSS, ROCK, DARK, SNOW, SAND] = ['#737e44', '#9c935a', '#465130', '#77705f', '#565248', '#e8edf4', '#a8925f'].map(hex);
  const c = [0, 0, 0];
  const to = (b: number[], t: number) => {
    for (let k = 0; k < 3; k++) c[k] = mix(c[k], b[k], t);
  };
  for (let j = 0; j < low.height; j++)
    for (let i = 0; i < low.width; i++) {
      const [x, y] = [(i + 0.5) / S, (j + 0.5) / S];
      const h = land.height(x, y);
      const n = vnoise(x * 0.7, y * 0.7, 31);
      const steep = Math.hypot(land.height(x + 0.5, y) - h, land.height(x, y + 0.5) - h) * 5;
      const m = land.mountain(x, y);
      c.splice(0, 3, ...MEADOW);
      to(DRY, smoothstep(0.35, 0.8, vnoise(x * 0.13, y * 0.13, 33)) * 0.75);
      to(MOSS, Math.min(1, woodAt(land, x, y) * 1.1));
      to(ROCK, smoothstep(0.22, 0.55, m + (n - 0.5) * 0.25));
      to(DARK, smoothstep(0.6, 1.9, steep) * 0.7);
      to(SNOW, smoothstep(1.5, 1.75, h + (n - 0.5) * 0.5) * (1 - smoothstep(1.5, 2.6, steep) * 0.85));
      to(SAND, 1 - smoothstep(0.6, 1.5, land.river(x, y) + (n - 0.5) * 0.7));
      const k = (j * low.width + i) * 4;
      const tone = 0.9 + n * 0.2;
      for (let q = 0; q < 3; q++) img.data[k + q] = c[q] * tone;
      img.data[k + 3] = 255;
    }
  lg.putImageData(img, 0, 0);

  const P = 10 * detail;
  const [cv, g] = makeCanvas(SHEET.w * P, SHEET.h * P);
  g.imageSmoothingQuality = 'high';
  g.drawImage(low, 0, 0, cv.width, cv.height);
  g.scale(P, P);
  const r = rng(77);
  // a fleck of brush here and there keeps the ground from looking airbrushed
  for (let n = 0; n < 9000; n++) {
    g.fillStyle = r() < 0.5 ? 'rgba(30,26,12,0.07)' : 'rgba(255,244,200,0.05)';
    g.beginPath();
    g.ellipse(r() * SHEET.w, r() * SHEET.h, 0.06 + r() * 0.3, 0.05 + r() * 0.12, r() * 3, 0, 6.3);
    g.fill();
  }
  for (const f of FIELDS) {
    g.save();
    g.translate(f.x, f.y);
    g.rotate(f.turn);
    g.fillStyle = '#5b6632';
    g.fillRect(-0.18, -0.18, f.w + 0.36, f.h + 0.36);
    g.fillStyle = f.crop;
    g.fillRect(0, 0, f.w, f.h);
    g.fillStyle = f.furrow;
    for (let y = 0.12; y < f.h; y += 0.34) g.fillRect(0, y, f.w, 0.13);
    g.restore();
  }
  g.lineCap = g.lineJoin = 'round';
  for (const [width, style] of [[0.95, 'rgba(82,64,38,0.55)'], [0.62, '#a88c60'], [0.26, 'rgba(210,186,140,0.55)']] as const)
    for (const line of LINES.values()) {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.beginPath();
      line.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
  // trodden earth where people live and meet
  for (const p of PLACE_IDS) {
    const { x, y, village } = PLACES[p];
    const rad = village ? 3.4 : 1.7;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, 'rgba(168,140,96,0.9)');
    grad.addColorStop(1, 'rgba(168,140,96,0)');
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return canvasTexture(cv, { anisotropy: 8 });
}

/** The top of the sheet, and its cut edge of earth and stone down to `foot`. */
export function landMeshes(land: Land, foot: number): { top: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const top = new THREE.PlaneGeometry(SHEET.w * UNIT, SHEET.h * UNIT, GW - 1, GH - 1).rotateX(-Math.PI / 2);
  const pos = top.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, land.height(pos.getX(i) / UNIT + SHEET.w / 2, pos.getZ(i) / UNIT + SHEET.h / 2));
  top.computeVertexNormals();

  const rim: Pt[] = [];
  for (let x = 0; x < SHEET.w; x += 0.5) rim.push([x, SHEET.h]);
  for (let y = SHEET.h; y > 0; y -= 0.5) rim.push([SHEET.w, y]);
  for (let x = SHEET.w; x > 0; x -= 0.5) rim.push([x, 0]);
  for (let y = 0; y <= SHEET.h; y += 0.5) rim.push([0, y]);
  const layers: Array<[number, string]> = [[0, '#4a4a28'], [0.05, '#5a432c'], [0.4, '#4a3826'], [0.42, '#6a6054'], [1, '#3c3833']];
  const p: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  rim.forEach(([x, y], n) => {
    const [wx, wz] = toWorld(x, y);
    const h = land.height(x, y);
    for (const [d, color] of layers) {
      p.push(wx, mix(h, foot, d), wz);
      c.set(color).multiplyScalar(0.85 + vnoise(x * 0.5, d * 7, y * 0.5) * 0.35).toArray(col, col.length);
    }
    if (!n) return;
    for (let k = 0; k < layers.length - 1; k++) {
      const [a, b] = [(n - 1) * layers.length + k, n * layers.length + k];
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  });
  const edge = new THREE.BufferGeometry();
  edge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  edge.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  edge.setIndex(idx);
  edge.computeVertexNormals();
  return { top, edge };
}

/** The river's surface: a ribbon a little wider than its bed. */
export function riverMesh(land: Land): THREE.BufferGeometry {
  const p: number[] = [];
  const idx: number[] = [];
  land.water.forEach(({ at: [x, y], y: h }, n, all) => {
    const [q, s] = [all[Math.max(0, n - 1)].at, all[Math.min(all.length - 1, n + 1)].at];
    const len = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1;
    const [nx, ny] = [-(s[1] - q[1]) / len, (s[0] - q[0]) / len];
    for (const side of [-1.3, 1.3]) {
      const [wx, wz] = toWorld(Math.min(SHEET.w, Math.max(0, x + nx * side)), Math.min(SHEET.h, Math.max(0, y + ny * side)));
      p.push(wx, h - 0.03, wz);
    }
    if (n) idx.push(n * 2 - 2, n * 2, n * 2 - 1, n * 2 - 1, n * 2, n * 2 + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
