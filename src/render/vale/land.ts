// The lie of a land on its map: the roads that wind between its places, its waters, and the few fields
// that heights and colours come from, so that roads run on level ground and forests keep off them. The
// land itself is a recipe's (recipe.ts, lands/). Sheet coordinates are the places' own (x east, y
// south, in tiles); world units are `toWorld`'s.

import * as THREE from 'three';
import type { Track } from '../../content/world/places';
import { hashStr, rng, smoothstep, vnoise } from '../../lib/math';
import type { LandRecipe, SpanKind } from './recipe';

/** World units to a tile of the sheet. */
export const UNIT = 0.2;
export type Pt = [number, number];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const sample = (pts: readonly Pt[], n: number): Pt[] =>
  new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, 0, y)), false, 'centripetal').getSpacedPoints(n).map((p) => [p.x, p.z]);
export const bump = (x: number, y: number, cx: number, cy: number, r: number) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
/** Broken ground, 0 in its valleys to some 3 on its crests: `octaves` of folded noise, the first `f` to a tile. */
export function ridges(x: number, y: number, f = 0.075, seed = 11, octaves = 4) {
  let ridge = 0;
  let amp = 1;
  for (let o = 0; o < octaves; o++, f *= 2, amp *= 0.46) ridge += amp * (1 - Math.abs(2 * vnoise(x * f, y * f, seed + o) - 1)) ** 2;
  return ridge;
}
/** Tiles to a line of points. */
export const farFrom = (line: readonly Pt[], x: number, y: number) => {
  let d = Infinity;
  for (const [px, py] of line) d = Math.min(d, Math.hypot(px - x, py - y));
  return d;
};

/** A road as points a third of a tile apart, from `a` to `b`, bending a little on the way (or by the recipe's own points). */
function trackLine({ places, via }: LandRecipe, t: Track): Pt[] {
  const [a, b] = [places[t.a], places[t.b]];
  const by = via?.[`${t.a}-${t.b}`];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const len = Math.hypot(dx, dy);
  if (by) return sample([[a.x, a.y], ...by, [b.x, b.y]], Math.ceil(len * 3.4));
  const r = rng(hashStr(`${t.a}-${t.b}`));
  const bend = (k: number): Pt => {
    const off = (r() - 0.5) * len * 0.22;
    return [a.x + dx * k - (dy / len) * off, a.y + dy * k + (dx / len) * off];
  };
  return sample([[a.x, a.y], bend(0.3), bend(0.68), [b.x, b.y]], Math.ceil(len * 3));
}

// ---- the fields, read off a grid two points to a tile
const N = 2;
/** A stream's or pool's surface, under the level it was carved to. */
export const WATERLINE = 0.03;

/** What stands on water by day and hour: how high a sea is now (sea.ts moves it with the watch). */
export interface Tide {
  level: number;
}

export interface Land {
  readonly recipe: LandRecipe;
  readonly sheet: { w: number; h: number };
  /** The land's size in world units, and how many points its grid has. */
  readonly size: readonly [number, number];
  readonly grid: readonly [number, number];
  toWorld(x: number, y: number): Pt;
  /** Every road with its line, and the line from one place to the next in the order walked. */
  readonly roads: ReadonlyMap<Track, Pt[]>;
  roadLine(from: string, to: string): Pt[];
  /** Height of the ground (or a water's bed), in world units. */
  height(x: number, y: number): number;
  /** Height of what one stands on there: the ground, or a boat on the water over it. */
  surface(x: number, y: number): number;
  /** The same without its rocks and hollows: how high the country lies. */
  lie(x: number, y: number): number;
  /** Tiles to the nearest road, the nearest place and the nearest shore of a stream or pool (up to a few). */
  road(x: number, y: number): number;
  place(x: number, y: number): number;
  river(x: number, y: number): number;
  /** Tiles to the nearest cut in the ground. */
  cleft(x: number, y: number): number;
  mountain(x: number, y: number): number;
  /** Under water at the highest tide (0: at the shore; below: dry). */
  wet(x: number, y: number): number;
  tide: Tide;
  /** How deep streams and pools stand at each grid point (less than 0 on dry land). */
  depth: Float32Array;
  /** Each stream's course with its water's height, and each pool's height. */
  streams: Array<Array<{ at: Pt; y: number }>>;
  pools: number[];
  /** Where roads cross streams, and which way the road runs. */
  bridges: Array<{ at: Pt; y: number; turn: number }>;
  /** Bridges that hang from brink to brink along a road. */
  spans: ReadonlyArray<{ line: Pt[]; kind: SpanKind }>;
  /** How high the deck of a hanging bridge is over a point, if one does. */
  span(x: number, y: number): number | undefined;
}

/** How a bridge's middle hangs or rises, by its length. */
const SAG: Record<SpanKind, number> = { rope: -0.015, stone: 0.032, root: 0.02 };
/** The parts of roads that bridges carry: those a recipe names, and wherever a road that wants one goes through water. */
function findSpans({ spans = [], bridge }: LandRecipe, roads: ReadonlyMap<Track, Pt[]>, wet: (x: number, y: number) => boolean): Land['spans'] {
  const out: Array<{ line: Pt[]; kind: SpanKind }> = [];
  for (const { from, to, kind } of spans) {
    const gap = ([ax, ay]: Pt, [bx, by]: Pt) => Math.hypot(ax - bx, ay - by);
    const nearest = (line: Pt[], p: Pt) => line.reduce((best, q, i) => (gap(q, p) < gap(line[best], p) ? i : best), 0);
    const over = [...roads.values()].map((line) => ({ line, i: nearest(line, from), j: nearest(line, to) })).find(({ line, i, j }) => gap(line[i], from) < 0.5 && gap(line[j], to) < 0.5);
    // (a place may be the middle of its bridge, where two roads meet: it is as straight as they are there)
    const line = over ? over.line.slice(Math.min(over.i, over.j), Math.max(over.i, over.j) + 1) : sample([from, to], Math.round(gap(from, to) * 3));
    out.push({ line, kind });
  }
  if (bridge)
    for (const [track, line] of roads) {
      const kind = bridge(track);
      if (!kind) continue;
      for (let i = 0; i < line.length; i++) {
        if (!wet(...line[i])) continue;
        let j = i;
        // (a dry spot of a step or two does not break a bridge)
        while (j < line.length - 1 && line.slice(j + 1, j + 5).some((p) => wet(...p))) j++;
        out.push({ line: line.slice(Math.max(0, i - 2), j + 3), kind });
        i = j + 2;
      }
    }
  return out;
}

export function surveyLand(recipe: LandRecipe): Land {
  const { sheet, places, tracks, floor, relief } = recipe;
  const [GW, GH] = [sheet.w * N + 1, sheet.h * N + 1];
  const toWorld = (x: number, y: number): Pt => [(x - sheet.w / 2) * UNIT, (y - sheet.h / 2) * UNIT];
  const roads = new Map(tracks.map((t) => [t, trackLine(recipe, t)]));
  const streams = (recipe.streams ?? []).map(({ line }) => {
    let level = Infinity;
    return line.map(([x, y]) => ({ at: [x, y] as Pt, y: (level = Math.min(level, floor(x, y) - 0.05)) }));
  });
  const field = () => new Float32Array(GW * GH);
  const [h, dRoad, dTimed, dPlace, dRiver, dCleft, depth] = [0, 0, 0, 0, 0, 0, 0].map(field);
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
  measure(dRoad, [...roads.values(), ...(recipe.lanes ?? [])].flat());
  measure(dTimed, [...roads].filter(([t]) => t.open).flatMap(([, line]) => line));
  dRiver.fill(REACH);
  const beds = streams.map((water, i) => {
    const [d, near] = [field(), new Uint16Array(GW * GH)];
    measure(d, recipe.streams![i].line, near);
    return { water, d, near, wide: recipe.streams![i].wide ?? 1 };
  });
  const cuts = (recipe.clefts ?? []).map((c) => {
    const d = field();
    measure(d, c.line);
    return { ...c, d };
  });
  const pools = (recipe.pools ?? []).map(({ x, y, r }) => {
    let level = Infinity;
    for (let a = 0; a < 6.3; a += 0.3) level = Math.min(level, floor(x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.16) - 0.05);
    return level;
  });
  const people = Object.values(places);
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const [x, y] = [i / N, j / N];
      const k = j * GW + i;
      // (a village takes more room than a crossing)
      dPlace[k] = Math.min(...people.map((p) => Math.max(0, Math.hypot(p.x - x, p.y - y) - (p.village ? 5 : 0))));
      const clear = Math.min(dRoad[k], Math.max(0, dPlace[k] - 2.2));
      h[k] = mix(floor(x, y), relief(x, y), smoothstep(0.8, 4.6, clear));
      depth[k] = -1;
      for (const { water, d, near, wide } of beds) {
        h[k] = mix(water[near[k]].y - 0.1, h[k], smoothstep(0.35 * wide, 2.4 * wide, d[k]));
        dRiver[k] = Math.min(dRiver[k], d[k] / wide);
      }
      (recipe.pools ?? []).forEach((p, n) => {
        const shore = Math.hypot((x - p.x) * 0.8, y - p.y) - p.r + (vnoise(x * 0.4, y * 0.4, 8) - 0.5) * p.ragged + (vnoise(x * 0.8, y * 0.8, 9) - 0.5) * 0.3;
        const slope = Math.min(1.6, p.r * 0.5);
        h[k] = mix(pools[n] - 0.16, h[k], smoothstep(-slope, slope, shore));
        if (shore < 2) depth[k] = Math.max(depth[k], pools[n] - WATERLINE - h[k]);
        dRiver[k] = Math.min(dRiver[k], Math.max(0, shore));
      });
      for (const { water, d, near, wide } of beds) if (d[k] < 3 * wide) depth[k] = Math.max(depth[k], water[near[k]].y - WATERLINE - h[k]);
      dCleft[k] = REACH;
      for (const c of cuts) {
        h[k] -= c.deep * (1 - smoothstep(c.from, c.to, c.d[k]));
        dCleft[k] = Math.min(dCleft[k], c.d[k]);
      }
      if (recipe.sculpt) h[k] = recipe.sculpt(x, y, h[k], { any: dRoad[k], timed: dTimed[k] });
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
  for (const line of roads.values())
    for (const water of streams) {
      let best = { d: 0.4, n: -1, w: 0 };
      line.forEach(([x, y], n) => water.forEach(({ at }, w) => {
        const d = Math.hypot(at[0] - x, at[1] - y);
        if (d < best.d) best = { d, n, w };
      }));
      if (best.n < 1 || best.n >= line.length - 1) continue;
      const [p, q] = [line[best.n - 1], line[best.n + 1]];
      bridges.push({ at: line[best.n], y: water[best.w].y, turn: -Math.atan2(q[1] - p[1], q[0] - p[0]) });
    }
  const height = read(h);
  const high = recipe.sea ? Math.max(...recipe.sea.levels) : -Infinity;
  const tide = { level: recipe.sea?.levels[1] ?? -Infinity };
  const spans = findSpans(recipe, roads, (x, y) => height(x, y) < high + 0.012);
  const span = (x: number, y: number) => {
    let best = 0.6;
    let deck: number | undefined;
    for (const { line, kind } of spans)
      for (let i = 1; i < line.length; i++) {
        const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
        const [ex, ey] = [bx - ax, by - ay];
        const k = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
        const d = Math.hypot(ax + ex * k - x, ay + ey * k - y);
        if (d >= best) continue;
        best = d;
        const t = (i - 1 + k) / (line.length - 1);
        deck = mix(height(...line[0]), height(...line[line.length - 1]), t) + t * (1 - t) * line.length * SAG[kind];
      }
    return deck;
  };
  return {
    recipe, sheet, toWorld, roads, height, streams, pools, bridges, spans, depth, tide, span,
    size: [sheet.w * UNIT, sheet.h * UNIT],
    grid: [GW, GH],
    roadLine(from, to) {
      const t = tracks.find((x) => (x.a === from && x.b === to) || (x.a === to && x.b === from))!;
      const line = roads.get(t)!;
      return t.a === from ? line : line.slice().reverse();
    },
    surface: (x, y) => span(x, y) ?? Math.max(height(x, y), tide.level),
    lie: (x, y) => Math.max(floor(x, y), tide.level),
    road: read(dRoad),
    place: read(dPlace),
    river: read(dRiver),
    cleft: read(dCleft),
    mountain: recipe.mountain,
    wet: (x, y) => high - height(x, y),
  };
}

/** The top of the sheet, and its cut edge of earth and stone down to `foot`. */
export function landMeshes(land: Land, foot: number): { top: THREE.BufferGeometry; edge: THREE.BufferGeometry } {
  const { sheet: { w: W, h: H }, recipe } = land;
  const top = new THREE.PlaneGeometry(...land.size, land.grid[0] - 1, land.grid[1] - 1).rotateX(-Math.PI / 2);
  const pos = top.attributes.position;
  const uv = top.attributes.uv;
  const nature = new Float32Array(pos.count * 2);
  const r = rng(61);
  for (let i = 0; i < pos.count; i++) {
    let [x, y] = [pos.getX(i) / UNIT + W / 2, pos.getZ(i) / UNIT + H / 2];
    const [sx, sy] = [(r() - 0.5) * 0.36, (r() - 0.5) * 0.36];
    // the grid is shaken among the peaks, or their slopes would show its rows as stripes
    if (land.mountain(x, y) > 0.2 && x > 0 && x < W && y > 0 && y < H) [x, y] = [x + sx, y + sy];
    pos.setXYZ(i, ...lift(land.toWorld(x, y), land.height(x, y)));
    uv.setXY(i, x / W, 1 - y / H);
    nature.set(recipe.nature?.(x, y) ?? [land.mountain(x, y), 0], i * 2);
  }
  top.setAttribute('nature', new THREE.BufferAttribute(nature, 2));
  if (recipe.crests) foldAlongCrests(top, land.grid[0]);
  top.computeVertexNormals();

  const { layers } = recipe.table;
  const p: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  rimOf(land).forEach(([x, y], n) => {
    const h = land.height(x, y);
    for (const [d, color] of layers) {
      p.push(...lift(land.toWorld(x, y), mix(h, foot, d)));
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
/** Cuts each square of the grid along the flatter of its diagonals: a sharp crest that runs aslant is no saw then. */
function foldAlongCrests(top: THREE.BufferGeometry, wide: number) {
  const [pos, index] = [top.attributes.position, top.index!];
  for (let q = 0; q < index.count; q += 6) {
    const a = index.getX(q);
    const [b, c, d] = [a + wide, a + wide + 1, a + 1];
    // (where both are nearly even the grid's own does)
    if (Math.abs(pos.getY(a) - pos.getY(c)) < Math.abs(pos.getY(b) - pos.getY(d)) - 0.012) [a, b, c, a, c, d].forEach((v, i) => index.setX(q + i, v));
  }
}
const lift = ([x, z]: Pt, y: number): [number, number, number] => [x, y, z];

/** Points round the sheet's edge, half a tile apart, from its south-west corner. */
export function rimOf({ sheet: { w, h } }: Land): Pt[] {
  const rim: Pt[] = [];
  for (let x = 0; x < w; x += 0.5) rim.push([x, h]);
  for (let y = h; y > 0; y -= 0.5) rim.push([w, y]);
  for (let x = w; x > 0; x -= 0.5) rim.push([x, 0]);
  for (let y = 0; y <= h; y += 0.5) rim.push([0, y]);
  return rim;
}

/** A stream's surface: a ribbon a little wider than its bed; its uv runs with the stream, in tiles. */
export function streamMesh(land: Land, nth: number): THREE.BufferGeometry {
  const { w: W, h: H } = land.sheet;
  const half = 1.3 * (land.recipe.streams![nth].wide ?? 1);
  const p: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  land.streams[nth].forEach(({ at: [x, y], y: h }, n, all) => {
    const [q, s] = [all[Math.max(0, n - 1)].at, all[Math.min(all.length - 1, n + 1)].at];
    const len = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1;
    const [nx, ny] = [-(s[1] - q[1]) / len, (s[0] - q[0]) / len];
    for (const side of [-half, half]) {
      p.push(...lift(land.toWorld(Math.min(W, Math.max(0, x + nx * side)), Math.min(H, Math.max(0, y + ny * side))), h - WATERLINE));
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

/** A pool's surface: a sheet of water a little wider than its shore, which hides the rim. */
export function poolMesh(land: Land, nth: number): THREE.BufferGeometry {
  const p = land.recipe.pools![nth];
  const [x, z] = land.toWorld(p.x, p.y);
  const r = (p.r + p.ragged * 0.85) * UNIT;
  return new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2).scale(1.25, 1, Math.min(1, ((land.sheet.h - p.y) * UNIT) / r)).translate(x, land.pools[nth] - WATERLINE, z);
}
