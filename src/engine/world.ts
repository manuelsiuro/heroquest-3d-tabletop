// What the party sees, the Ash Tide's value, the ground under the board, and the distances the
// tide, its events and its wanderers measure from the party.

import { DREAD, dreadLevelOf } from '../content/dread';
import type { Board } from './board';
import type { Ctx } from './ctx';
import { computeVisible, passable } from './los';
import { monsterVisible, onBoard, standable, terrainCode, terrainOf } from './queries';
import { DX, DY, DreadCause, GameState, QuestDef, Terrain } from './types';

// ---------------------------------------------------------------- vision

/** Marks what the party sees as explored and wakes monsters that come into view. */
export function updateVision(ctx: Ctx): string[] {
  const { s, b } = ctx;
  const vis = computeVisible(b, s);
  for (let i = 0; i < vis.length; i++) if (vis[i]) s.explored[i] = 1;
  const spotted: string[] = [];
  for (const m of s.monsters) {
    if (!m.aware && monsterVisible(s, vis, m)) {
      m.aware = true;
      spotted.push(m.id);
    }
  }
  if (spotted.length) ctx.ev.push({ t: 'spotted', ids: spotted });
  return spotted;
}

// ---------------------------------------------------------------- dread

/** Raises (delta > 0) or lowers the tide, between 0 and the maximum, with its events. */
export function changeDread(ctx: Ctx, delta: number, cause: DreadCause) {
  const { s } = ctx;
  const before = s.dread;
  const value = Math.max(0, Math.min(DREAD.max, before + delta));
  if (value === before) return;
  s.dread = value;
  const level = dreadLevelOf(value);
  const was = dreadLevelOf(before);
  ctx.ev.push({ t: 'dread', value, delta: value - before, level, cause });
  if (level !== was) ctx.ev.push({ t: 'dreadLevel', level, rising: level > was });
}

/** Sets the tide to n (developer tool), with the same events as a change. */
export function setDreadValue(ctx: Ctx, n: number) {
  changeDread(ctx, Math.round(n) - ctx.s.dread, 'event');
}

// ---------------------------------------------------------------- terrain

/** Changes the terrain of some tiles (one `terrain` event). */
export function setTerrainTiles(ctx: Ctx, tiles: number[], terrain: Terrain | null) {
  if (!tiles.length) return;
  const code = terrainCode(terrain);
  for (const i of tiles) ctx.s.terrain[i] = code;
  ctx.ev.push({ t: 'terrain', tiles: tiles.slice(), terrain });
}

/** The quest's starting terrain, one code per tile (a bridge piece's tiles are bridge). */
export function questTerrain(q: QuestDef, w: number, h: number): number[] {
  const out = new Array<number>(w * h).fill(0);
  const put = (x: number, y: number, t: Terrain) => {
    if (x >= 0 && y >= 0 && x < w && y < h) out[y * w + x] = terrainCode(t);
  };
  for (const t of q.terrain ?? []) {
    for (let dy = 0; dy < (t.h ?? 1); dy++) {
      for (let dx = 0; dx < (t.w ?? 1); dx++) put(t.x + dx, t.y + dy, t.type);
    }
  }
  for (const p of q.pieces ?? []) if (p.type === 'bridge') for (const [x, y] of p.tiles ?? [[p.x, p.y]]) put(x, y, 'bridge');
  return out;
}

// ---------------------------------------------------------------- places near the party

/**
 * Steps from the nearest of `from` (default: every hero on the board) to each tile, walking
 * standable tiles through open edges (`doorsToo`: ordinary closed doors as well). -1: not reached.
 */
export function stepsFrom(ctx: Ctx, from?: Array<{ x: number; y: number }>, doorsToo = false): Int16Array {
  const { s, b } = ctx;
  const sources = (from ?? s.heroes.filter(onBoard)).map((h) => h.y * b.w + h.x);
  return stepsOver(s, b, sources, (x, y, d) => {
    if (passable(b, s.doors, x, y, d)) return true;
    const e = b.edge[(y * b.w + x) * 4 + d];
    const door = e >= 0 ? s.doors[e] : undefined;
    return doorsToo && door !== undefined && !door.portcullis && !(door.secret && !door.found);
  });
}

/**
 * Steps from the nearest of the `sources` tiles to each tile, walking standable tiles (figures
 * ignored) across the edges `through` allows, breadth first (north, east, south, west). -1: not reached.
 */
export function stepsOver(s: GameState, b: Board, sources: number[], through: (x: number, y: number, d: number) => boolean): Int16Array {
  const dist = new Int16Array(b.w * b.h).fill(-1);
  const queue: number[] = [];
  for (const i of sources) {
    if (dist[i] === 0) continue;
    dist[i] = 0;
    queue.push(i);
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const x = cur % b.w;
    const y = (cur - x) / b.w;
    for (let d = 0; d < 4; d++) {
      if (!through(x, y, d)) continue;
      const ni = (y + DY[d]) * b.w + x + DX[d];
      if (dist[ni] !== -1 || !standable(s, b, ni)) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

/** The quest's exit tile, or -1. */
export const exitTile = (ctx: Ctx) => (ctx.q.exit ? ctx.q.exit[1] * ctx.b.w + ctx.q.exit[0] : -1);

/** Where rising water may spread: plain floor next to water, through open ways; never the exit. */
export function shoreTiles(ctx: Ctx): number[] {
  const { s, b } = ctx;
  const out: number[] = [];
  for (let i = 0; i < b.w * b.h; i++) {
    if (!standable(s, b, i) || terrainOf(s, i) !== null || i === exitTile(ctx)) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    if ([0, 1, 2, 3].some((d) => passable(b, s.doors, x, y, d) && terrainOf(s, (y + DY[d]) * b.w + x + DX[d]) === 'water')) out.push(i);
  }
  return out;
}
