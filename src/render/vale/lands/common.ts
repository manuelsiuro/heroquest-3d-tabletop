// What the lands' recipes share: shapes of ground, where plants and houses find room, what goes along a road.

import { rng, smoothstep, vnoise } from '../../../lib/math';
import type { Land, Pt } from '../land';
import { mix } from '../land';
import type { Scenery } from '../scenery';
import type { Spot } from '../woods';

/** Tiles to the edge of a closed shape: above 0 inside it. */
export function inside(shape: readonly Pt[], x: number, y: number): number {
  let d = Infinity;
  let within = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [[ax, ay], [bx, by]] = [shape[j], shape[i]];
    const [ex, ey, wx, wy] = [bx - ax, by - ay, x - ax, y - ay];
    const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) within = !within;
  }
  return within ? d : -d;
}

/** Tiles from a point to the nearest piece of a line of few points. */
export function toLine(line: readonly Pt[], x: number, y: number): number {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const [ex, ey] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}

/** 1 in the middle of an ellipse, 0 on its rim, below that outside; its rim a little ragged. */
export const islet = (x: number, y: number, c: { x: number; y: number }, rx: number, ry: number, rough = 0.35) =>
  1 - Math.hypot((x - c.x) / rx, (y - c.y) / ry) + (vnoise(x * 0.45, y * 0.45, 17) - 0.5) * rough;

/** Tries `tries` spots over the sheet and keeps those a share of chance lets stand. */
export function scatter(land: Land, seed: number, tries: number, share: (x: number, y: number) => number, size: [number, number], tone: [number, number] = [0.85, 0.3]): Spot[] {
  const r = rng(seed);
  const out: Spot[] = [];
  for (let i = 0; i < tries; i++) {
    const [x, y, chance, s, turn, t] = [r() * land.sheet.w, r() * land.sheet.h, r(), r(), r(), r()];
    if (chance < share(x, y)) out.push({ x, y, s: mix(size[0], size[1], s), turn: turn * 6.3, tone: tone[0] + t * tone[1] });
  }
  return out;
}

/** Keeps spots a distance apart: the first come stay. */
export function apart(spots: readonly Spot[], room: number): Spot[] {
  const out: Spot[] = [];
  for (const s of spots) if (!out.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < room)) out.push(s);
  return out;
}

/** 0..1: whether something this tall (world units) could stand here and hide neither a road nor a place behind it. */
export function hidesNothing(land: Land, x: number, y: number, tall: number, wide: number): boolean {
  // (the view looks down at some 53°: a height hides three quarters as much of the ground behind it, north)
  const reach = (tall * 0.76) / 0.2;
  for (let d = 0; d <= reach + wide; d += 1) if (land.road(x, y - d) < wide || land.place(x, y - d) < wide + 0.8) return false;
  return land.road(x, y) > wide * 0.8;
}

/** Room for houses round a place: `n` spots between two distances, clear of roads, of water and of each other, each turned to the middle. */
export function round(land: Land, at: { x: number; y: number }, n: number, [from, to]: [number, number], o: { seed: number; room?: number; road?: number; squash?: number; fit?(x: number, y: number): boolean }): Array<{ x: number; y: number; turn: number }> {
  const r = rng(o.seed);
  const out: Array<{ x: number; y: number; turn: number }> = [];
  for (let tries = 0; tries < 900 && out.length < n; tries++) {
    const a = r() * Math.PI * 2;
    // (the nearest first)
    const d = mix(from, to, Math.min(1, tries / 500) * r());
    const [x, y] = [at.x + Math.cos(a) * d, at.y + Math.sin(a) * d * (o.squash ?? 0.85)];
    if (x < 1.5 || y < 1.5 || x > land.sheet.w - 1.5 || y > land.sheet.h - 1.5) continue;
    if (land.road(x, y) < (o.road ?? 1.5) || !(o.fit?.(x, y) ?? land.wet(x, y) < -0.01)) continue;
    if (out.some((q) => Math.hypot(q.x - x, q.y - y) < (o.room ?? 2.9))) continue;
    out.push({ x, y, turn: Math.atan2(at.x - x, at.y - y) + (r() - 0.5) * 0.3 });
  }
  return out;
}

/** Something every `step` tiles along a road, `aside` of it, clear of both ends by `ends` tiles; `turn` goes with the road. */
export function along(line: readonly Pt[], step: number, aside: number, ends: number, each: (x: number, y: number, turn: number, i: number) => void) {
  const every = Math.max(1, Math.round(step * 3));
  let i = 0;
  for (let n = Math.round(ends * 3); n < line.length - ends * 3; n += every) {
    const [x, y] = line[n];
    const [q, s] = [line[Math.max(0, n - 1)], line[Math.min(line.length - 1, n + 1)]];
    const turn = Math.atan2(s[1] - q[1], s[0] - q[0]);
    each(x + Math.sin(turn) * aside, y - Math.cos(turn) * aside, -turn, i++);
  }
}

/** Marks what stands, so that nothing grows through it. */
export function standing() {
  const taken: Array<[number, number, number]> = [];
  return {
    take: (x: number, y: number, r: number) => void taken.push([x, y, r]),
    builtUp: (x: number, y: number) => taken.some(([tx, ty, r]) => Math.hypot(tx - x, ty - y) < r),
  };
}
/** A `put` round a place, in tiles from it, that keeps plants out of what it stands (`r` tiles). */
export function placeAt({ put }: Scenery, take: (x: number, y: number, r: number) => void, p: { x: number; y: number }) {
  return (kind: Parameters<Scenery['put']>[0], dx: number, dy: number, o: Parameters<Scenery['put']>[3] & { r?: number } = {}) => {
    put(kind, p.x + dx, p.y + dy, o);
    take(p.x + dx, p.y + dy, o.r ?? 1.2);
  };
}

/** 1 at a point, 0 from `r` tiles on. */
export const near = (p: { x: number; y: number }, x: number, y: number, r: number, soft = 0.5) => smoothstep(r, r * soft, Math.hypot(p.x - x, p.y - y));
