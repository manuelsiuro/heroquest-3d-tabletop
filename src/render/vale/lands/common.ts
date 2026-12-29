// What the lands' recipes share: shapes of ground, where plants and houses find room, what goes along a road.

import { rng, smoothstep, vnoise } from '../../../lib/math';
import type { Quality } from '../../types';
import type { Land, Pt } from '../land';
import { mix, UNIT } from '../land';
import type { Scenery } from '../scenery';
import type { Spot } from '../woods';

/** So many pieces of a line are asked together, or passed over together. */
const RUN = 12;
interface Course {
  /** Its points again, x and y in turn. */
  at: Float64Array;
  /** What each run of its pieces spans: west, north, east, south. */
  boxes: Float64Array;
  /** The run that was nearest last time. A land's fields are read point by point: it is mostly so again. */
  last: number;
}
const courses = new WeakMap<readonly Pt[], Course>();
function courseOf(line: readonly Pt[]): Course {
  const known = courses.get(line);
  if (known) return known;
  const runs = Array.from({ length: Math.ceil((line.length - 1) / RUN) }, (_, r) => line.slice(r * RUN, (r + 1) * RUN + 1));
  const span = (run: readonly Pt[]) => [0, 1].map((k) => Math.min(...run.map((p) => p[k]))).concat([0, 1].map((k) => Math.max(...run.map((p) => p[k]))));
  const course = { at: Float64Array.from(line.flat()), boxes: Float64Array.from(runs.flatMap(span)), last: 0 };
  courses.set(line, course);
  return course;
}

/** Tiles from a point to the nearest piece of a line. (Lands ask this a million times over: runs that lie further off than what was found are not looked at.) */
export function toLine(line: readonly Pt[], x: number, y: number): number {
  const course = courseOf(line);
  const { at, boxes } = course;
  const runs = boxes.length / 4;
  const first = course.last;
  let d = Infinity;
  for (let n = 0; n < runs; n++) {
    // (last time's before the others)
    const r = n === 0 ? first : n <= first ? n - 1 : n;
    const [far, down] = [Math.max(0, boxes[r * 4] - x, x - boxes[r * 4 + 2]), Math.max(0, boxes[r * 4 + 1] - y, y - boxes[r * 4 + 3])];
    if (far * far + down * down >= d) continue;
    for (let i = r * RUN * 2, end = Math.min(at.length - 2, i + RUN * 2); i < end; i += 2) {
      const [ex, ey, wx, wy] = [at[i + 2] - at[i], at[i + 3] - at[i + 1], x - at[i], y - at[i + 1]];
      const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
      const [qx, qy] = [wx - ex * t, wy - ey * t];
      if (qx * qx + qy * qy < d) [d, course.last] = [qx * qx + qy * qy, r];
    }
  }
  return Math.sqrt(d);
}

const rims = new WeakMap<readonly Pt[], Pt[]>();
/** Tiles to the edge of a closed shape: above 0 inside it. */
export function inside(shape: readonly Pt[], x: number, y: number): number {
  let rim = rims.get(shape);
  if (!rim) rims.set(shape, (rim = [...shape, shape[0]]));
  let within = false;
  for (let i = 1; i < rim.length; i++) {
    const [[ax, ay], [bx, by]] = [rim[i - 1], rim[i]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
  }
  return within ? toLine(rim, x, y) : -toLine(rim, x, y);
}

/** The same field, that knows what it said last: a land's colours and heights ask several things about one point, which come back to it. */
export function remembered(field: (x: number, y: number) => number): (x: number, y: number) => number {
  let [px, py, said] = [NaN, NaN, 0];
  return (x, y) => {
    if (x !== px || y !== py) [px, py, said] = [x, y, field(x, y)];
    return said;
  };
}

/** 1 in the middle of an ellipse, 0 on its rim, below that outside; its rim a little ragged. */
export const islet = (x: number, y: number, c: { x: number; y: number }, rx: number, ry: number, rough = 0.35) =>
  1 - Math.hypot((x - c.x) / rx, (y - c.y) / ry) + (vnoise(x * 0.45, y * 0.45, 17) - 0.5) * rough;

/** The share of small plants a machine is asked to draw. */
export const SHARE: Record<Quality, number> = { high: 1, medium: 0.6, low: 0.35 };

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

/** Whether something this tall (world units) could stand here and hide neither a road nor a place behind it. */
export function hidesNothing(land: Land, x: number, y: number, tall: number, wide: number): boolean {
  // (the view looks down at some 53°: a height hides three quarters as much of the ground behind it, north)
  const reach = (tall * 0.76) / UNIT;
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
