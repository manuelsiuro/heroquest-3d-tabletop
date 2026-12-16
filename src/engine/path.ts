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
