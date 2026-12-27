// Digs a corridor of a delve floor through the rock, from one doorway to another.

import { DX, DY } from '../../engine/types';
import type { Rand } from '../../lib/draw';

/** What a tile of the grid holds, when it is no room's index. */
export const ROCK = -1;
export const CORRIDOR = -2;

/** The corridor from rock tile `a` to `b` of the `W`×`H` grid, room tiles being walls: its tiles, or null when there is no way. */
export function dig(grid: readonly number[], W: number, H: number, a: number, b: number, r: Rand): number[] | null {
  // A* over rock and corridor
  const N = W * H;
  const g = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const bx = b % W;
  const by = (b - bx) / W;
  const heap = new MinHeap();
  g[a] = 0;
  heap.push(a, Math.abs((a % W) - bx) + Math.abs(Math.floor(a / W) - by));
  while (heap.size) {
    const cur = heap.pop();
    if (cur === b) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const x = cur % W;
    const y = (cur - x) / W;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
      const ni = ny * W + nx;
      if (grid[ni] >= 0 || closed[ni]) continue;
      // corridors already dug are cheaper (paths merge), turns dearer (straight runs)
      const turn = prev[cur] >= 0 && prev[cur] !== cur - DX[d] - DY[d] * W ? 0.4 : 0;
      const c = g[cur] + (grid[ni] === CORRIDOR ? 0.6 : 1) + turn + r() * 0.05;
      if (c >= g[ni]) continue;
      g[ni] = c;
      prev[ni] = cur;
      heap.push(ni, c + Math.abs(nx - bx) + Math.abs(ny - by));
    }
  }
  if (prev[b] < 0 && a !== b) return null;
  const path: number[] = [];
  for (let cur = b; cur !== -1; cur = prev[cur]) path.push(cur);
  return path;
}

/** A binary heap of tile indices by priority (the corridor search on big maps). */
class MinHeap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, key: number) {
    const it = this.items;
    const ks = this.keys;
    let i = it.length;
    it.push(item);
    ks.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (ks[p] <= key) break;
      it[i] = it[p];
      ks[i] = ks[p];
      i = p;
    }
    it[i] = item;
    ks[i] = key;
  }
  pop(): number {
    const it = this.items;
    const ks = this.keys;
    const top = it[0];
    const item = it.pop()!;
    const key = ks.pop()!;
    const n = it.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && ks[c + 1] < ks[c]) c++;
        if (ks[c] >= key) break;
        it[i] = it[c];
        ks[i] = ks[c];
        i = c;
      }
      it[i] = item;
      ks[i] = key;
    }
    return top;
  }
}
