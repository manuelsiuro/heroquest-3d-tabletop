// Pure terrain tile map <-> compact rectangle list helpers.

import { furnitureTiles } from '../../src/engine/board';
import type { QuestDef, Terrain } from '../../src/engine/types';

function terrainBounds(q: QuestDef): { w: number; h: number } {
  const h = q.map.length;
  const w = h > 0 ? Math.max(...q.map.map((r) => r.length)) : 0;
  return { w, h };
}

export type PaintableTerrain = Exclude<Terrain, 'bridge'>;

const tileKey = (x: number, y: number) => `${x},${y}`;
/** The tile a key of the terrain's map names. */
export const tileOf = (key: string) => key.split(',').map(Number) as [number, number];

export function terrainMapFromQuest(q: QuestDef): Map<string, PaintableTerrain> {
  const out = new Map<string, PaintableTerrain>();
  for (const t of q.terrain ?? []) {
    if (t.type === 'bridge') continue;
    for (const [x, y] of furnitureTiles(t)) {
      out.set(tileKey(x, y), t.type);
    }
  }
  return out;
}

/**
 * Compresses a per-tile terrain map into compact non-overlapping rectangles
 * using a greedy row-run + vertical merge pass.
 */
export function compressTerrainRects(
  tiles: Map<string, PaintableTerrain>,
  w: number,
  h: number
): NonNullable<QuestDef['terrain']> {
  const seen = new Set<string>();
  const out: NonNullable<QuestDef['terrain']> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = tileKey(x, y);
      if (seen.has(k)) continue;
      const type = tiles.get(k);
      if (!type) continue;
      // Extend horizontally
      let rw = 1;
      while (x + rw < w && !seen.has(tileKey(x + rw, y)) && tiles.get(tileKey(x + rw, y)) === type) {
        rw++;
      }
      // Extend vertically while every tile in the run matches
      let rh = 1;
      outer: while (y + rh < h) {
        for (let dx = 0; dx < rw; dx++) {
          const nk = tileKey(x + dx, y + rh);
          if (seen.has(nk) || tiles.get(nk) !== type) break outer;
        }
        rh++;
      }
      for (let dy = 0; dy < rh; dy++) {
        for (let dx = 0; dx < rw; dx++) {
          seen.add(tileKey(x + dx, y + dy));
        }
      }
      const entry: { type: Terrain; x: number; y: number; w?: number; h?: number } = { type, x, y };
      if (rw > 1) entry.w = rw;
      if (rh > 1) entry.h = rh;
      out.push(entry);
    }
  }
  return out;
}

/** The quest with this terrain, on w×h tiles, and no other. */
export function withTerrain(q: QuestDef, tiles: Map<string, PaintableTerrain>, w: number, h: number): QuestDef {
  const rects = compressTerrainRects(tiles, w, h);
  return { ...q, terrain: rects.length ? rects : undefined };
}

export function paintTerrainTile(
  q: QuestDef,
  x: number,
  y: number,
  type: PaintableTerrain | null,
  brushSize: 1 | 2 | 3 = 1
): QuestDef {
  const { w, h } = terrainBounds(q);
  const map = terrainMapFromQuest(q);
  const startOff = -Math.floor((brushSize - 1) / 2);
  let changed = false;
  for (let dy = 0; dy < brushSize; dy++) {
    for (let dx = 0; dx < brushSize; dx++) {
      const tx = x + startOff + dx;
      const ty = y + startOff + dy;
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const c = q.map[ty][tx] ?? '#';
      if (type !== null && (c === '#' || c === ' ')) continue;
      const k = tileKey(tx, ty);
      const prev = map.get(k) ?? null;
      if (prev === type) continue;
      changed = true;
      if (type === null) map.delete(k);
      else map.set(k, type);
    }
  }
  return changed ? withTerrain(q, map, w, h) : q;
}

export function clearTerrainOnTiles(q: QuestDef, coords: Array<[number, number]>): QuestDef {
  const { w, h } = terrainBounds(q);
  const map = terrainMapFromQuest(q);
  let changed = false;
  for (const [x, y] of coords) {
    if (map.delete(tileKey(x, y))) changed = true;
  }
  return changed ? withTerrain(q, map, w, h) : q;
}

/** Clears the chasms among some tiles: a bridge laid over one is what is walked on there. */
export function clearChasms(q: QuestDef, coords: Array<[number, number]>): QuestDef {
  const map = terrainMapFromQuest(q);
  const under = coords.filter(([x, y]) => map.get(tileKey(x, y)) === 'chasm');
  return under.length ? clearTerrainOnTiles(q, under) : q;
}
