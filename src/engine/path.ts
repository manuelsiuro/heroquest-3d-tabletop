import { Board } from './board';
import { passable } from './los';
import { DX, DY, DoorState } from './types';

export interface BfsResult {
  dist: Int16Array;
  prev: Int32Array;
}

/** The tiles walked from the search's start to `target`, in order (start excluded, target included). */
export function stepsTo(r: BfsResult, target: number): number[] {
  const out: number[] = [];
  for (let cur = target; r.prev[cur] !== -1; cur = r.prev[cur]) out.push(cur);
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
  return cheapest(b, doors, [sy * b.w + sx], enter, cost, limit, stop, tie);
}

/**
 * The search behind costed(), from several tiles at once (each at cost 0; a stop tile among them
 * is still left). `cost(to, from)` is paid stepping from `from` into `to`: costed() pays for the
 * tile entered, a field walked backwards (the monsters' way to the heroes) for the tile left.
 */
export function cheapest(
  b: Board,
  doors: DoorState[],
  starts: number[],
  enter: (i: number) => boolean,
  cost: (to: number, from: number) => number,
  limit = 9999,
  stop?: (i: number) => boolean,
  tie?: (i: number) => number
): BfsResult {
  const n = b.w * b.h;
  const key = new Int32Array(n).fill(-1);
  const dist = new Int16Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  // key = cost × 16 + tie sum: the cheapest path first, then the fewest hazards
  const T = tie ? 16 : 1;
  for (const start of starts) {
    key[start] = 0;
    dist[start] = 0;
  }
  const buckets: number[][] = [starts.slice()];
  for (let k = 0; k < buckets.length; k++) {
    const bucket = buckets[k];
    if (!bucket) continue;
    for (let bi = 0; bi < bucket.length; bi++) {
      const cur = bucket[bi];
      if (done[cur] || key[cur] !== k) continue;
      done[cur] = 1;
      if (dist[cur] >= limit || (stop && !starts.includes(cur) && stop(cur))) continue;
      const x = cur % b.w;
      const y = (cur - x) / b.w;
      for (let d = 0; d < 4; d++) {
        if (!passable(b, doors, x, y, d)) continue;
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (done[ni] || !enter(ni)) continue;
        const c = dist[cur] + cost(ni, cur);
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
