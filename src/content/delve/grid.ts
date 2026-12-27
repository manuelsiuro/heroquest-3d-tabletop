// Small helpers the delve generator's steps share: weighted draws, shuffles, walks over the grid,
// what stands on each tile, and whether a room stays one piece once something more is put in it.

import { SOLID_PIECE } from '../pieces';
import { DX, DY, type DoorDef, type QuestDef } from '../../engine/types';
import { DIR_OF, furnitureTiles, pieceTiles } from '../../engine/board';

/** A random stream of numbers in [0, 1) (lib/math.ts rng). */
export type Rand = () => number;

/** The sides of a tile, by direction index (engine/types DX, DY). */
export const SIDE = ['N', 'E', 'S', 'W'] as const;

/** One entry of a `[value, weight, ...]` table, by weight (one draw). */
export function pick<T>(r: Rand, table: ReadonlyArray<readonly [T, number, ...unknown[]]>): T {
  let roll = r() * table.reduce((t, row) => t + row[1], 0);
  for (const row of table) {
    roll -= row[1];
    if (roll < 0) return row[0];
  }
  return table[table.length - 1][0];
}

/** Shuffles `a` in place (Fisher-Yates, one draw per element but the first) and returns it. */
export function shuffle<T>(r: Rand, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Steps from tile `from` to every tile a walk reaches over a `W`-wide grid of `n` tiles, moving
 * from tile i to its neighbour j (direction d) when `open(i, d, j)` (-1: not reached).
 */
export function stepsFrom(W: number, n: number, from: number, open: (i: number, d: number, j: number) => boolean): Int32Array {
  const dist = new Int32Array(n).fill(-1);
  dist[from] = 0;
  const queue = [from];
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (let d = 0; d < 4; d++) {
      const j = i + DY[d] * W + DX[d];
      if (dist[j] >= 0 || !open(i, d, j)) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  return dist;
}

/**
 * Whether the free tiles of a room (`tiles`, on a `W`-wide grid) stay in one piece with `extra`
 * filled too, and every solid tile of it keeps a free neighbour (a chest, a brazier or the prisoner
 * stays within reach, nothing walls off a door).
 */
export function roomStaysOpen(tiles: readonly number[], W: number, solid: Uint8Array, extra: readonly number[]): boolean {
  const block = new Set(extra);
  const filled = (i: number) => solid[i] === 1 || block.has(i);
  const free = new Set(tiles.filter((i) => !filled(i)));
  if (!free.size) return false;
  const first = free.values().next().value!;
  const seen = new Set([first]);
  const queue = [first];
  while (queue.length) {
    const cur = queue.pop()!;
    for (let d = 0; d < 4; d++) {
      const j = cur + DY[d] * W + DX[d];
      if (free.has(j) && !seen.has(j)) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  if (seen.size !== free.size) return false;
  return tiles.every((i) => !filled(i) || [0, 1, 2, 3].some((d) => free.has(i + DY[d] * W + DX[d])));
}

/** What stands on each tile of a floor. */
export interface Occupancy {
  /** Something stands or lies there (figures, objects, traps, terrain, pieces, the start, the stair, the prisoner). */
  taken: Uint8Array;
  /** Nobody stands there (furniture, chests, props, solid pieces, chasms). */
  solid: Uint8Array;
  /** Either side of a door. */
  doorway: Uint8Array;
}

/** Whether something may be put on tile i: nothing is there, and no door opens on it. */
export const isClear = (o: Occupancy, i: number): boolean => !o.taken[i] && !o.doorway[i];

/** What stands where on floor `q` (`W`×`H`). */
export function occupancy(q: QuestDef, W: number, H: number): Occupancy {
  const o: Occupancy = { taken: new Uint8Array(W * H), solid: new Uint8Array(W * H), doorway: new Uint8Array(W * H) };
  const put = (x: number, y: number, solid = false) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    o.taken[y * W + x] = 1;
    if (solid) o.solid[y * W + x] = 1;
  };
  for (const [x, y] of q.start) put(x, y);
  if (q.exit) put(q.exit[0], q.exit[1]);
  for (const f of q.furniture) for (const [x, y] of furnitureTiles(f)) put(x, y, true);
  for (const c of q.chests) put(c.x, c.y, true);
  for (const p of q.props ?? []) put(p.x, p.y, true);
  for (const m of q.monsters) put(m.x, m.y);
  for (const t of q.traps) put(t.x, t.y);
  for (const t of q.terrain ?? []) for (const [x, y] of furnitureTiles(t)) put(x, y, t.type === 'chasm');
  for (const p of q.pieces ?? []) for (const [x, y] of pieceTiles(p)) put(x, y, SOLID_PIECE[p.type] || p.type === 'bridge');
  if (q.companion) put(q.companion.x, q.companion.y);
  for (const d of q.doors) for (const i of doorTiles(d, W)) o.doorway[i] = 1;
  return o;
}

/** A door's two tiles (indices on a `W`-wide grid): its own, and the one across its side. */
export function doorTiles(d: DoorDef, W: number): [number, number] {
  const k = DIR_OF[d.d];
  return [d.y * W + d.x, (d.y + DY[k]) * W + d.x + DX[k]];
}
