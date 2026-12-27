import { folkHere } from './folk';
import { DX, DY, Dir, PieceDef, QuestDef, Theme } from './types';

/**
 * A quest map is ASCII:
 *   '#' or ' '  solid rock (no tile)
 *   '.'         corridor (open ground, in the vale)
 *   ','         the same ground, a trodden path (for the eye only)
 *   letters     a room (all tiles with the same letter form one room)
 * Walls are thin: they sit on the edge between two tiles of different regions.
 * Doors are listed in the quest data on an edge (x, y, side).
 */

export const EDGE_WALL = -1;
export const EDGE_OPEN = -2;

/** Chebyshev distance: the king's-move steps between two tiles. */
export const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export interface Board {
  w: number;
  h: number;
  /** -1 rock, 0 corridor, 1.. room index */
  region: Int16Array;
  /** region index → letter ('' for corridor) */
  letters: string[];
  themes: Array<Theme | 'corridor'>;
  /** per tile*4+dir: EDGE_WALL, EDGE_OPEN or a door index */
  edge: Int16Array;
  roomTiles: number[][];
  /** furniture, chests and props: tiles nobody can stand on */
  solid: Uint8Array;
  /** furniture only (for rendering / LoS-free blocking) */
  furnitureAt: Int16Array;
  /** A peaceful place hides nothing: all of it is in sight from the first step. */
  open?: true;
}

export const DIR_OF: Record<'N' | 'E' | 'S' | 'W', Dir> = { N: 0, E: 1, S: 2, W: 3 };

export function inside(b: { w: number; h: number }, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < b.w && y < b.h;
}

/** Whether (x, y) is a tile of the board that is no rock. */
export const onFloor = (b: Board, x: number, y: number): boolean => inside(b, x, y) && b.region[y * b.w + x] >= 0;

const cache = new WeakMap<QuestDef, Board>();

export function boardOf(q: QuestDef): Board {
  let b = cache.get(q);
  if (!b) {
    b = buildBoard(q);
    cache.set(q, b);
  }
  return b;
}

const peopled = new WeakMap<QuestDef, Map<string, Board>>();

/** The same for a company that has come this far: a villager who is not there yet leaves their tile free. */
export function boardFor(q: QuestDef, facts?: readonly string[]): Board {
  if (!q.folk?.some((f) => f.when)) return boardOf(q);
  const folk = folkHere(q, facts);
  const key = folk.map((f) => f.id).join();
  const boards = peopled.get(q) ?? new Map<string, Board>();
  peopled.set(q, boards);
  let b = boards.get(key);
  if (!b) boards.set(key, (b = buildBoard({ ...q, folk })));
  return b;
}

export function buildBoard(q: QuestDef): Board {
  const h = q.map.length;
  const w = Math.max(...q.map.map((r) => r.length));
  const region = new Int16Array(w * h).fill(-1);
  const letters: string[] = [''];
  const themes: Array<Theme | 'corridor'> = ['corridor'];
  const letterIdx = new Map<string, number>();

  for (let y = 0; y < h; y++) {
    const row = q.map[y];
    for (let x = 0; x < w; x++) {
      const c = row[x] ?? '#';
      if (c === '#' || c === ' ') continue;
      if (c === '.' || c === ',') {
        region[y * w + x] = 0;
        continue;
      }
      let idx = letterIdx.get(c);
      if (idx === undefined) {
        idx = letters.length;
        letterIdx.set(c, idx);
        letters.push(c);
        themes.push(q.themes[c] ?? 'hall');
      }
      region[y * w + x] = idx;
    }
  }

  const edge = new Int16Array(w * h * 4).fill(EDGE_WALL);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = region[y * w + x];
      if (r < 0) continue;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (!inside({ w, h }, nx, ny)) continue;
        const r2 = region[ny * w + nx];
        if (r2 >= 0 && r2 === r) edge[(y * w + x) * 4 + d] = EDGE_OPEN;
      }
    }
  }
  q.doors.forEach((door, i) => {
    const d = DIR_OF[door.d];
    const nx = door.x + DX[d];
    const ny = door.y + DY[d];
    if (!inside({ w, h }, door.x, door.y) || !inside({ w, h }, nx, ny)) return;
    edge[(door.y * w + door.x) * 4 + d] = i;
    edge[(ny * w + nx) * 4 + ((d + 2) % 4)] = i;
  });

  const roomTiles: number[][] = letters.map(() => []);
  for (let i = 0; i < w * h; i++) if (region[i] > 0) roomTiles[region[i]].push(i);

  const solid = new Uint8Array(w * h);
  const furnitureAt = new Int16Array(w * h).fill(-1);
  q.furniture.forEach((f, fi) => {
    for (const [x, y] of furnitureTiles(f)) {
      if (!inside({ w, h }, x, y)) continue;
      solid[y * w + x] = 1;
      furnitureAt[y * w + x] = fi;
    }
  });
  for (const c of q.chests) solid[c.y * w + c.x] = 1;
  for (const p of q.props ?? []) solid[p.y * w + p.x] = 1;
  for (const t of [...(q.traders ?? []), ...(q.folk ?? [])]) solid[t.y * w + t.x] = 1;

  return { w, h, region, letters, themes, edge, roomTiles, solid, furnitureAt, ...(q.peaceful && { open: true as const }) };
}

export function furnitureTiles(f: { x: number; y: number; w?: number; h?: number }): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let dy = 0; dy < (f.h ?? 1); dy++) for (let dx = 0; dx < (f.w ?? 1); dx++) out.push([f.x + dx, f.y + dy]);
  return out;
}

/** The tiles a piece takes: a bridge may span several. */
export const pieceTiles = (p: PieceDef): Array<[number, number]> => (p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]) : [[p.x, p.y]]);

/** Direction from a to an orthogonally adjacent b, or -1. */
export function dirBetween(ax: number, ay: number, bx: number, by: number): number {
  for (let d = 0; d < 4; d++) if (ax + DX[d] === bx && ay + DY[d] === by) return d;
  return -1;
}
