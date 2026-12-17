import { Board } from './board';
import { passable } from './los';
import { DX, DY, DoorState } from './types';

export interface BfsResult {
  dist: Int16Array;
  prev: Int32Array;
}

/**
 * Breadth-first search over orthogonal steps from (sx, sy).
 * `enter(i)` says whether a tile may be walked through; the search never
 * expands past `limit` steps.
 */
export function bfs(
  b: Board,
  doors: DoorState[],
  sx: number,
  sy: number,
  enter: (i: number) => boolean,
  limit = 9999,
  /** Tiles that can be entered but not crossed (the walk ends there). */
  stop?: (i: number) => boolean
): BfsResult {
  const n = b.w * b.h;
  const dist = new Int16Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const start = sy * b.w + sx;
  dist[start] = 0;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    if (dist[cur] >= limit || (cur !== start && stop?.(cur))) continue;
    const x = cur % b.w;
    const y = (cur - x) / b.w;
    for (let d = 0; d < 4; d++) {
      if (!passable(b, doors, x, y, d)) continue;
      const ni = (y + DY[d]) * b.w + x + DX[d];
      if (dist[ni] !== -1 || !enter(ni)) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

/** Steps from the BFS start to `target` (start excluded). */
export function pathTo(r: BfsResult, w: number, target: number): Array<[number, number]> {
  if (r.dist[target] < 0) return [];
  const out: Array<[number, number]> = [];
  let cur = target;
  while (r.prev[cur] !== -1) {
    out.push([cur % w, Math.floor(cur / w)]);
    cur = r.prev[cur];
  }
  return out.reverse();
}

/**
 * Cheapest paths from (sx, sy) where entering tile i costs `cost(i)` (a small positive integer):
 * a bucket-queue Dijkstra, deterministic (buckets in order, first come first served, directions
 * N E S W). `dist` holds the cost spent (-1: not reached); nothing beyond `limit` is expanded.
 * `tie(i)` (optional, 0..15) breaks ties between paths of equal cost: the path with the smaller
 * sum of `tie` wins (heroes walk round embers when it costs nothing more).
 */
export function costed(
  b: Board,
  doors: DoorState[],
  sx: number,
  sy: number,
  enter: (i: number) => boolean,
  cost: (i: number) => number,
  limit = 9999,
  stop?: (i: number) => boolean,
  tie?: (i: number) => number
): BfsResult {
  const n = b.w * b.h;
  const key = new Int32Array(n).fill(-1);
  const dist = new Int16Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const start = sy * b.w + sx;
  // key = cost × 16 + tie sum: the cheapest path first, then the fewest hazards
  const T = tie ? 16 : 1;
  key[start] = 0;
  dist[start] = 0;
  const buckets: number[][] = [[start]];
  for (let k = 0; k < buckets.length; k++) {
    const bucket = buckets[k];
    if (!bucket) continue;
    for (let bi = 0; bi < bucket.length; bi++) {
      const cur = bucket[bi];
      if (done[cur] || key[cur] !== k) continue;
      done[cur] = 1;
      if (dist[cur] >= limit || (cur !== start && stop?.(cur))) continue;
      const x = cur % b.w;
      const y = (cur - x) / b.w;
      for (let d = 0; d < 4; d++) {
        if (!passable(b, doors, x, y, d)) continue;
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (done[ni] || !enter(ni)) continue;
        const c = dist[cur] + cost(ni);
        if (c > limit) continue;
        const nk = c * T + (tie ? Math.min(T - 1, (key[cur] % T) + tie(ni)) : 0);
        if (key[ni] !== -1 && key[ni] <= nk) continue;
        key[ni] = nk;
        dist[ni] = c;
        prev[ni] = cur;
        (buckets[nk] ??= []).push(ni);
      }
    }
  }
  return { dist, prev };
}
