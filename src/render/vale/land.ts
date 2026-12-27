// The lie of the land on the vale's map: roads that wind between the places (content/world/places.ts),
// a river down from the mountains, hills in the west, peaks in the north-east, and fallen Varnhold beyond them. Heights and colours
// come from the same few fields, so roads run on level ground and forests keep off them. Sheet
// coordinates are the places' own (x east, y south, 136 × 72); world units are `toWorld`'s.

import * as THREE from 'three';
import { PLACE_IDS, PLACES, TRACKS, type PlaceId, type Track } from '../../content/world/places';
import { hashStr, rng, smoothstep, vnoise } from '../../lib/math';
import { canvasTexture, makeCanvas } from '../canvas';

export const SHEET = { w: 136, h: 72 };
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

/** The lesser streets of Varnhold, off the roads that cross it: nobody travels them, but its houses stood along them. */
const LANES: ReadonlyArray<Pt[]> = ([
  [[99.6, 39.6], [105.6, 37.4], [112, 38.6], [118, 37.2], [124, 38.6]],
  [[105.6, 37.4], [105, 41.4], [105.8, 45.4]],
  [[112, 38.6], [111.4, 35.6], [110.2, 33], [109, 30.4]],
  [[118, 37.2], [118.6, 41.6], [118.2, 45.3]],
  [[98.4, 44], [98.2, 48.6], [99, 53.4], [99.6, 57.6]],
  [[98.2, 48.6], [104.2, 50.6], [110, 51.6], [115.8, 51.4]],
  [[104.2, 50.6], [105.2, 54.6], [105.4, 58]],
  [[110, 51.6], [110.8, 55.6], [113, 58.4]],
  [[121.4, 45.8], [122.8, 51.6], [120.6, 57]],
] as Pt[][]).map((l) => sample(l, Math.ceil(l.length * 14)));
/** Where they open into squares: the market's, with its fountain, and a small one with its statue. */
export const SQUARES = [{ x: 112, y: 38.6, r: 2.5 }, { x: 104.2, y: 50.6, r: 1.7 }] as const;
/** Every street of the city, lanes and roads, as lines of points. */
export const streets = (): Pt[][] => [...LANES, ...[...LINES.values()].map((l) => l.filter(([x, y]) => cityAt(x, y) > 0.4)).filter((l) => l.length > 6)];

const RIVER = sample([[63, 0], [62, 8], [55, 17], [47.5, 24], [44, 31], [35, 36], [28, 41.5], [17, 44], [8, 50], [0, 52]], 330);

/** The flood over Varnhold's low streets, and the cleft the miners bridged. */
export const LAKE = { x: 107, y: 65.4, r: 4.3 };
export const CLEFT = sample([[109, 21], [113, 23.4], [117.5, 23], [123, 20.5]], 45);
const lakeEdge = (x: number, y: number) => Math.hypot((x - LAKE.x) * 0.8, y - LAKE.y) - LAKE.r + (vnoise(x * 0.4, y * 0.4, 8) - 0.5) * 2.6 + (vnoise(x * 0.8, y * 0.8, 9) - 0.5) * 0.3;

const bump = (x: number, y: number, cx: number, cy: number, r: number) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
/** 0 in the lowland … 1 among the peaks. */
const peaks = (x: number, y: number) => smoothstep(7, 34, (x - 55) * 0.6 + (30 - y) * 0.9 + (vnoise(x * 0.09, y * 0.09, 4) - 0.5) * 9);
/** 0..1: the ground Varnhold was built on, levelled and paved. */
export const cityAt = (x: number, y: number) => smoothstep(1.15, 0.75, Math.hypot((x - 113) / 21, (y - 45) / 21) + (vnoise(x * 0.12, y * 0.12, 41) - 0.5) * 0.3);
/** Level ground, where roads run: rolling, and climbing with the mountains. */
const floorAt = (x: number, y: number) =>
  0.12 + vnoise(x * 0.055, y * 0.055, 1) * 0.34 + peaks(x, y) ** 1.4 * 0.85 + bump(x, y, PLACES.crown.x, PLACES.crown.y, 6) * 0.75 + bump(x, y, PLACES.sisters.x, PLACES.sisters.y, 6) * 0.3;
/** East of Varnhold the hills are low, or the evening sun would never reach its streets. */
const eastRim = (x: number, y: number) => smoothstep(112, 124, x) * smoothstep(30, 38, y);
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
  return floorAt(x, y) + vnoise(x * 0.16, y * 0.16, 2) * 0.12 + west * ridge * 0.6 + smoothstep(0.12, 0.6, m) * (1 - cityAt(x, y) * 0.85) * (1 - eastRim(x, y) * 0.85) * (ridge * ridge * 0.85 + vnoise(x * 0.55, y * 0.55, 6) * 0.55 + vnoise(x * 1.3, y * 1.3, 7) * 0.22);
}

// ---- the fields, read off a grid two points to a tile
const N = 2;
/** The water's surface, under the level it was carved to. */
const WATERLINE = 0.03;
export const GW = SHEET.w * N + 1;
export const GH = SHEET.h * N + 1;

export interface Land {
  /** Height of the ground, in world units. */
  height(x: number, y: number): number;
  /** The same without its rocks and hollows: how high the country lies. */
  lie(x: number, y: number): number;
  /** Tiles to the nearest road, the nearest place and the river (up to a few). */
  road(x: number, y: number): number;
  place(x: number, y: number): number;
  river(x: number, y: number): number;
  cleft(x: number, y: number): number;
  /** Height of the flood's water. */
  lake: number;
  /** How deep the water stands at each grid point (GW × GH; less than 0 on dry land). */
  depth: Float32Array;
  mountain(x: number, y: number): number;
  /** The river's course with its water's height. */
  water: Array<{ at: Pt; y: number }>;
  /** Where roads cross it, and which way the road runs. */
  bridges: Array<{ at: Pt; y: number; turn: number }>;
}

export function surveyLand(): Land {
  const all = [...LINES.values(), ...LANES].flat();
  let level = Infinity;
  const water = RIVER.map(([x, y]) => ({ at: [x, y] as Pt, y: (level = Math.min(level, floorAt(x, y) - 0.05)) }));
  const [h, dRoad, dPlace, dRiver, dCleft, depth] = [0, 0, 0, 0, 0, 0].map(() => new Float32Array(GW * GH));
  const near = new Uint16Array(GW * GH);
  const REACH = 7;
  /** Each grid point's distance to a line of close points (up to REACH), and the nearest one's number. */
  const measure = (out: Float32Array, line: readonly Pt[], nearest?: Uint16Array) => {
    out.fill(REACH);
    line.forEach(([px, py], n) => {
      for (let j = Math.max(0, Math.ceil((py - REACH) * N)); j <= Math.min(GH - 1, (py + REACH) * N); j++)
        for (let i = Math.max(0, Math.ceil((px - REACH) * N)); i <= Math.min(GW - 1, (px + REACH) * N); i++) {
          const k = j * GW + i;
          const d = Math.hypot(px - i / N, py - j / N);
          if (d >= out[k]) continue;
          out[k] = d;
          if (nearest) nearest[k] = n;
        }
    });
  };
  measure(dRoad, all);
  measure(dRiver, RIVER, near);
  measure(dCleft, CLEFT);
  let lake = Infinity;
  for (let a = 0; a < 6.3; a += 0.3) lake = Math.min(lake, floorAt(LAKE.x + Math.cos(a) * 6, LAKE.y + Math.sin(a) * 5) - 0.05);
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const [x, y] = [i / N, j / N];
      const k = j * GW + i;
      // (a village takes more room than a crossing)
      dPlace[k] = Math.min(...PLACE_IDS.map((p) => Math.max(0, Math.hypot(PLACES[p].x - x, PLACES[p].y - y) - (PLACES[p].village ? 5 : 0))));
      const clear = Math.min(dRoad[k], Math.max(0, dPlace[k] - 2.2));
      h[k] = mix(floorAt(x, y), reliefAt(x, y), smoothstep(0.8, 4.6, clear));
      h[k] = mix(water[near[k]].y - 0.1, h[k], smoothstep(0.35, 2.4, dRiver[k]));
      const shore = lakeEdge(x, y);
      h[k] = mix(lake - 0.16, h[k], smoothstep(-1.6, 1.6, shore));
      depth[k] = Math.max(dRiver[k] < 3 ? water[near[k]].y : -1, shore < 2 ? lake : -1) - WATERLINE - h[k];
      dRiver[k] = Math.min(dRiver[k], Math.max(0, shore));
      h[k] -= 0.75 * (1 - smoothstep(0.3, 1, dCleft[k]));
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
  return { height: read(h), lie: floorAt, road: read(dRoad), place: read(dPlace), river: read(dRiver), cleft: read(dCleft), lake, depth, mountain: peaks, water, bridges };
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
  return d * (1 - cityAt(x, y) * 0.9) * smoothstep(1, 2.4, land.cleft(x, y)) * smoothstep(0.7, 1.7, land.road(x, y)) * smoothstep(1.6, 3.6, land.place(x, y)) * smoothstep(0.7, 1.6, land.river(x, y));
}

/** 0..1: how far the green has come back between the city's houses. */
export const weedsAt = (x: number, y: number) => smoothstep(0.42, 0.68, vnoise(x * 0.2, y * 0.2, 51));

/** The ground's colours alone, small and soft: meadow, moss, rock, sand and the dead city's ash. */
function groundTones(land: Land): HTMLCanvasElement {
  const S = 6;
  const [low, lg] = makeCanvas(SHEET.w * S, SHEET.h * S);
  const img = lg.createImageData(low.width, low.height);
  const hex = (s: string) => new THREE.Color(s).convertLinearToSRGB().toArray().map((v) => v * 255);
  const [MEADOW, DRY, MOSS, ROCK, SAND, ASH, WEED, CHAR, PIT] = ['#737e44', '#9c935a', '#465130', '#77705f', '#857a52', '#6f695e', '#5d6638', '#3a3531', '#16130f'].map(hex);
  const c = [0, 0, 0];
  const to = (b: number[], t: number) => {
    for (let k = 0; k < 3; k++) c[k] = mix(c[k], b[k], t);
  };
  for (let j = 0; j < low.height; j++)
    for (let i = 0; i < low.width; i++) {
      const [x, y] = [(i + 0.5) / S, (j + 0.5) / S];
      const n = vnoise(x * 0.7, y * 0.7, 31);
      const m = land.mountain(x, y);
      c.splice(0, 3, ...MEADOW);
      to(DRY, smoothstep(0.35, 0.8, vnoise(x * 0.13, y * 0.13, 33)) * 0.75);
      to(MOSS, Math.min(1, woodAt(land, x, y) * 1.1));
      to(ROCK, smoothstep(0.22, 0.55, m + (n - 0.5) * 0.25));
      const c1 = cityAt(x, y);
      to(ASH, Math.min(1, c1 * (0.72 + n * 0.5)));
      // away from its streets the city goes back to weeds, but where it burned
      to(WEED, c1 * weedsAt(x, y) * smoothstep(1, 2.2, land.road(x, y)) * 0.85);
      to(CHAR, c1 * smoothstep(0.62, 0.8, vnoise(x * 0.24, y * 0.24, 52)) * 0.6);
      to(SAND, 1 - smoothstep(0.5, 1.3, land.river(x, y) + (n - 0.5) * 0.9));
      to(PIT, 1 - smoothstep(0.35, 1.05, land.cleft(x, y)));
      const k = (j * low.width + i) * 4;
      const tone = 0.9 + n * 0.2;
      for (let q = 0; q < 3; q++) img.data[k + q] = c[q] * tone;
      img.data[k + 3] = 255;
    }
  lg.putImageData(img, 0, 0);
  return low;
}

function paintFields(g: CanvasRenderingContext2D) {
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
}

function paintRoads(g: CanvasRenderingContext2D) {
  g.lineCap = g.lineJoin = 'round';
  for (const [width, style] of [[0.95, 'rgba(82,64,38,0.55)'], [0.62, '#a88c60'], [0.26, 'rgba(210,186,140,0.55)']] as const)
    for (const [track, line] of LINES) {
      // (a footpath is only trodden earth)
      g.strokeStyle = track.path && width > 0.9 ? 'rgba(82,64,38,0.3)' : style;
      g.lineWidth = width * (track.path ? 0.5 : 1);
      g.beginPath();
      line.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
}

/** The city's streets and squares: a dark gutter, worn paving, its stones. */
function paintStreets(g: CanvasRenderingContext2D, r: () => number) {
  const paved = streets();
  const disc = (x: number, y: number, rad: number, style: string) => {
    g.fillStyle = style;
    g.beginPath();
    g.arc(x, y, rad, 0, 6.3);
    g.fill();
  };
  for (const [wide, tone, alpha] of [[0.56, '52,47,42', 0.5], [0.44, '133,126,113', 0.8]] as const) {
    for (const line of paved) for (const [x, y] of line) disc(x, y, wide, `rgba(${tone},${(alpha * smoothstep(0.3, 0.8, cityAt(x, y))).toFixed(2)})`);
    for (const q of SQUARES) disc(q.x, q.y, q.r + wide - 0.44, `rgba(${tone},${alpha})`);
  }
  const stone = (x: number, y: number, turn: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    const k = r();
    g.fillStyle = k < 0.4 ? 'rgba(88,82,73,0.7)' : k < 0.8 ? 'rgba(158,150,134,0.7)' : 'rgba(96,104,66,0.6)';
    g.fillRect(-0.07, -0.05, 0.14, 0.1);
    g.restore();
  };
  for (const line of paved)
    line.forEach(([x, y], n) => {
      const [px, py] = line[Math.max(0, n - 1)];
      const turn = Math.atan2(y - py, x - px);
      if (n) for (let k = -2; k <= 2; k++) for (const s of [0.25, 0.75]) if (r() < 0.75 * cityAt(x, y)) stone(px + (x - px) * s - Math.sin(turn) * k * 0.17, py + (y - py) * s + Math.cos(turn) * k * 0.17, turn);
    });
  for (const q of SQUARES)
    for (let ring = 0.4; ring < q.r; ring += 0.19)
      for (let a = 0; a < 6.28; a += 0.2 / ring) if (r() < 0.7) stone(q.x + Math.cos(a) * ring, q.y + Math.sin(a) * ring, a + 1.57);
}

/** The sheet's painted ground. (Bare rock and snow go by slope and height: `landMaterial` in ground.ts.) */
export function paintLand(land: Land, detail: 1 | 2): THREE.CanvasTexture {
  const P = 10 * detail;
  const [cv, g] = makeCanvas(SHEET.w * P, SHEET.h * P);
  g.imageSmoothingQuality = 'high';
  g.drawImage(groundTones(land), 0, 0, cv.width, cv.height);
  g.scale(P, P);
  const r = rng(77);
  // a fleck of brush here and there keeps the ground from looking airbrushed
  for (let n = 0; n < 12000; n++) {
    g.fillStyle = r() < 0.5 ? 'rgba(30,26,12,0.07)' : 'rgba(255,244,200,0.05)';
    g.beginPath();
    g.ellipse(r() * SHEET.w, r() * SHEET.h, 0.06 + r() * 0.3, 0.05 + r() * 0.12, r() * 3, 0, 6.3);
    g.fill();
  }
  paintFields(g);
  paintRoads(g);
  paintStreets(g, r);
  // trodden earth where people live and meet
  for (const p of PLACE_IDS) {
    const { x, y, village } = PLACES[p];
    if (cityAt(x, y) > 0.5) continue;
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
  const uv = top.attributes.uv;
  const peak = new Float32Array(pos.count);
  const r = rng(61);
  for (let i = 0; i < pos.count; i++) {
    let [x, y] = [pos.getX(i) / UNIT + SHEET.w / 2, pos.getZ(i) / UNIT + SHEET.h / 2];
    const m = land.mountain(x, y);
    const [sx, sy] = [(r() - 0.5) * 0.36, (r() - 0.5) * 0.36];
    // the grid is shaken among the peaks, or their slopes would show its rows as stripes
    if (m > 0.2 && x > 0 && x < SHEET.w && y > 0 && y < SHEET.h) [x, y] = [x + sx, y + sy];
    pos.setXYZ(i, (x - SHEET.w / 2) * UNIT, land.height(x, y), (y - SHEET.h / 2) * UNIT);
    uv.setXY(i, x / SHEET.w, 1 - y / SHEET.h);
    // (among the streets there is no bare rock, and the snow of a snowy day only lies thin)
    peak[i] = m * (1 - cityAt(x, y));
  }
  top.setAttribute('peak', new THREE.BufferAttribute(peak, 1));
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

/** The river's surface: a ribbon a little wider than its bed; its uv runs with the stream, in tiles. */
export function riverMesh(land: Land): THREE.BufferGeometry {
  const p: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  land.water.forEach(({ at: [x, y], y: h }, n, all) => {
    const [q, s] = [all[Math.max(0, n - 1)].at, all[Math.min(all.length - 1, n + 1)].at];
    const len = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1;
    const [nx, ny] = [-(s[1] - q[1]) / len, (s[0] - q[0]) / len];
    for (const side of [-1.3, 1.3]) {
      const [wx, wz] = toWorld(Math.min(SHEET.w, Math.max(0, x + nx * side)), Math.min(SHEET.h, Math.max(0, y + ny * side)));
      p.push(wx, h - WATERLINE, wz);
      uv.push(side, n / 3);
    }
    if (n) idx.push(n * 2 - 2, n * 2, n * 2 - 1, n * 2 - 1, n * 2, n * 2 + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The flood's surface: a sheet of water a little wider than its shore, which hides the rim. */
export function lakeMesh(land: Land): THREE.BufferGeometry {
  const [x, z] = toWorld(LAKE.x, LAKE.y);
  const r = (LAKE.r + 2.2) * UNIT;
  return new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2).scale(1.25, 1, Math.min(1, ((SHEET.h - LAKE.y) * UNIT) / r)).translate(x, land.lake - WATERLINE, z);
}
