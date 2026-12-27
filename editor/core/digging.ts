// Walls, doors and ways: lines of tiles, corridors dug from room to room, rooms walled off or thrown together.

import { DIR_OF } from '../../src/engine/board';
import { DX, DY, type QuestDef, type Theme } from '../../src/engine/types';
import { isRoomChar, mapSize, nextFreeRoomLetter, paintTile, pruneUnusedThemes } from './grid';
import { inArea, rebuild, standing, trimmed, type Tile } from './objects';
import { clearTerrainOnTiles } from './terrain';
import type { Area, DoorSide } from './types';

const SIDES: readonly DoorSide[] = ['N', 'E', 'S', 'W'];

/** What a tile belongs to: '#' rock, '.' open corridor (a path too), or its room's letter. */
export function regionAt(q: QuestDef, x: number, y: number): string {
  const c = q.map[y]?.[x] ?? '#';
  return c === ' ' ? '#' : c === ',' ? '.' : c;
}

/** Whether a door has a wall to stand in: floor on both sides, of two different places. */
export function doorFits(q: QuestDef, d: { x: number; y: number; d: DoorSide }): boolean {
  const dir = DIR_OF[d.d];
  const a = regionAt(q, d.x, d.y);
  const b = regionAt(q, d.x + DX[dir], d.y + DY[dir]);
  return a !== '#' && b !== '#' && a !== b;
}

/** Takes out the doors an edit of the tiles left without a wall (those that had none before stay, for the checks to name). */
export function dropLostDoors(q: QuestDef, before: QuestDef): QuestDef {
  const lost = new Set(q.doors.flatMap((d, i) => (doorFits(before, d) && !doorFits(q, d) ? [i] : [])));
  return lost.size ? rebuild(q, (kind, o, i) => (kind === 'door' && lost.has(i) ? null : o)) : q;
}

/** Some tiles given another character, row by row. */
export function setTiles(q: QuestDef, tiles: Iterable<readonly [number, number, string]>): QuestDef {
  const rows = new Map<number, string[]>();
  for (const [x, y, ch] of tiles) {
    if (q.map[y]?.[x] === undefined || q.map[y][x] === ch) continue;
    const row = rows.get(y) ?? q.map[y].split('');
    row[x] = ch;
    rows.set(y, row);
  }
  return rows.size ? { ...q, map: q.map.map((r, y) => rows.get(y)?.join('') ?? r) } : q;
}

// ---------------------------------------------------------------- lines

/** The tiles of a line from a to b, each next to the one before (never by a corner). */
export function lineTiles(x0: number, y0: number, x1: number, y1: number): Tile[] {
  const [dx, dy] = [Math.abs(x1 - x0), Math.abs(y1 - y0)];
  const [sx, sy] = [Math.sign(x1 - x0), Math.sign(y1 - y0)];
  const out: Tile[] = [[x0, y0]];
  let [x, y] = [x0, y0];
  for (let i = 0, j = 0; i < dx || j < dy; ) {
    if ((1 + 2 * i) * dy < (1 + 2 * j) * dx) {
      x += sx;
      i++;
    } else {
      y += sy;
      j++;
    }
    out.push([x, y]);
  }
  return out;
}

export const paintLine = (q: QuestDef, x0: number, y0: number, x1: number, y1: number, ch: string, brush: 1 | 2 | 3, theme?: Theme): QuestDef =>
  lineTiles(x0, y0, x1, y1).reduce((n, [x, y]) => paintTile(n, x, y, ch, brush, theme), q);

// ---------------------------------------------------------------- the cheapest way through

/**
 * The cheapest way over the map from any of `starts` to a tile that is a `goal`: entering a tile costs
 * `cost(to, from)` (Infinity: never), a bend half a tile more. A binary heap over (tile, direction).
 */
export function cheapestWay(w: number, h: number, starts: readonly number[], goal: (i: number) => boolean, cost: (to: number, from: number) => number): number[] | null {
  const best = new Float64Array(w * h * 4).fill(Infinity);
  const prev = new Int32Array(w * h * 4).fill(-1);
  const heap: Array<[number, number]> = [];
  const push = (d: number, s: number) => {
    let i = heap.push([d, s]) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const m = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l;
        if (m >= heap.length || heap[m][0] >= heap[i][0]) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  for (const s of starts)
    for (let d = 0; d < 4; d++) {
      best[s * 4 + d] = 0;
      push(0, s * 4 + d);
    }
  while (heap.length) {
    const [dist, state] = pop();
    if (dist > best[state]) continue;
    const tile = state >> 2;
    if (goal(tile)) {
      const out: number[] = [];
      for (let s = state; s >= 0; s = prev[s]) out.push(s >> 2);
      return out.reverse();
    }
    const x = tile % w;
    const y = (tile - x) / w;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const to = ny * w + nx;
      const next = dist + cost(to, tile) + (d === (state & 3) ? 0 : 0.5);
      if (next >= best[to * 4 + d]) continue;
      best[to * 4 + d] = next;
      prev[to * 4 + d] = state;
      push(next, to * 4 + d);
    }
  }
  return null;
}

/** Rock at the map's edge is dug only when there is no other way: a map is neater with a border. */
const rim = (w: number, h: number, x: number, y: number) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 ? 4 : 0);

// ---------------------------------------------------------------- corridors

export type Way = { path: Tile[]; reason?: undefined } | { path?: undefined; reason: string };

/** The way a corridor dragged from a to b would take: through rock and corridors, never through another room. */
export function corridorWay(q: QuestDef, a: Tile, b: Tile): Way {
  const { w, h } = mapSize(q);
  if (a[0] === b[0] && a[1] === b[1]) return { reason: 'Drag from one place to another.' };
  const [ra, rb] = [regionAt(q, ...a), regionAt(q, ...b)];
  if (ra === rb && isRoomChar(ra)) return { reason: `Both ends are in room ${ra}.` };
  const built = standing(q).rock;
  const path = cheapestWay(w, h, [a[1] * w + a[0]], (i) => i === b[1] * w + b[0], (to, from) => {
    const [x, y] = [to % w, Math.floor(to / w)];
    const r = regionAt(q, x, y);
    // the ends' own rooms are crossed almost for free, and never entered again once left
    if (r === rb && r !== '#' && r !== '.') return 0.1;
    if (r === ra && r !== '#' && r !== '.') return regionAt(q, from % w, Math.floor(from / w)) === ra ? 0.1 : Infinity;
    if (r === '.') return 1;
    return r === '#' && !built.has(`${x},${y}`) ? 1 + rim(w, h, x, y) : Infinity;
  });
  return path ? { path: path.map((i): Tile => [i % w, Math.floor(i / w)]) } : { reason: 'No way through: other rooms are in between.' };
}

/** Digs along a way, and puts a door wherever it passes a wall that has none. */
export function digWay(q: QuestDef, path: readonly Tile[]): QuestDef {
  const dug = setTiles(q, path.flatMap(([x, y]) => (regionAt(q, x, y) === '#' ? [[x, y, '.'] as const] : [])));
  const has = new Set(dug.doors.map((d) => edgeKey(d.x, d.y, d.d)));
  const doors = dug.doors.slice();
  path.slice(1).forEach(([x, y], i) => {
    const [px, py] = path[i];
    const d = SIDES.find((s) => px + DX[DIR_OF[s]] === x && py + DY[DIR_OF[s]] === y);
    // a door is listed from the room it opens
    if (!d || has.has(edgeKey(px, py, d)) || !doorFits(dug, { x: px, y: py, d })) return;
    doors.push(isRoomChar(regionAt(dug, px, py)) ? { x: px, y: py, d } : { x, y, d: SIDES[(DIR_OF[d] + 2) % 4] });
  });
  return doors.length === dug.doors.length ? dug : { ...dug, doors };
}

/** The same edge by whichever of its two sides it is named. */
export function edgeKey(x: number, y: number, d: DoorSide): string {
  if (d === 'S') return `${x},${y + 1},N`;
  if (d === 'E') return `${x + 1},${y},W`;
  return `${x},${y},${d}`;
}

// ---------------------------------------------------------------- walls

/** The floor of an area becomes a room of its own: walls stand round it. */
export function wallOff(q: QuestDef, a: Area): { quest: QuestDef; letter: string } | { reason: string } {
  const tiles: Array<[number, number, string]> = [];
  const letter = nextFreeRoomLetter(q);
  const themes = new Map<string, number>();
  for (let y = a.y; y < a.y + a.h; y++)
    for (let x = a.x; x < a.x + a.w; x++) {
      const r = regionAt(q, x, y);
      if (r === '#') continue;
      tiles.push([x, y, letter]);
      if (r !== '.') themes.set(r, (themes.get(r) ?? 0) + 1);
    }
  if (!tiles.length) return { reason: 'There is no floor here to wall off.' };
  const from = [...themes].sort((p, r) => r[1] - p[1])[0]?.[0];
  const next = setTiles(q, tiles);
  return {
    letter,
    quest: pruneUnusedThemes(dropLostDoors({
      ...next,
      themes: { ...q.themes, [letter]: (from && q.themes[from]) || 'hall' },
      ...(q.roomShapes ? { roomShapes: { ...q.roomShapes, [letter]: 'rect' as const } } : {}),
    }, q)),
  };
}

/** The walls of a room, by the place on the other side. */
export function neighbours(q: QuestDef, letter: string): Map<string, Array<{ x: number; y: number; d: DoorSide }>> {
  const out = new Map<string, Array<{ x: number; y: number; d: DoorSide }>>();
  q.map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== letter) continue;
      for (const d of SIDES) {
        const r = regionAt(q, x + DX[DIR_OF[d]], y + DY[DIR_OF[d]]);
        if (r === '#' || r === letter) continue;
        const list = out.get(r) ?? [];
        list.push({ x, y, d });
        out.set(r, list);
      }
    }
  });
  return out;
}

/** A wooden door in the middle of each wall a room shares with a place it has no door to. */
export function doorsToNeighbours(q: QuestDef, letter: string): QuestDef {
  const has = new Set(q.doors.map((d) => edgeKey(d.x, d.y, d.d)));
  const taken = standing(q).floor;
  const added = [...neighbours(q, letter).values()].flatMap((edges) => {
    if (edges.some((e) => has.has(edgeKey(e.x, e.y, e.d)))) return [];
    const free = edges.filter((e) => !taken.has(`${e.x},${e.y}`) && !taken.has(`${e.x + DX[DIR_OF[e.d]]},${e.y + DY[DIR_OF[e.d]]}`));
    const list = free.length ? free : edges;
    return [list[Math.floor(list.length / 2)]];
  });
  return added.length ? { ...q, doors: [...q.doors, ...added] } : q;
}

/** Room `from` becomes part of room `into`; the doors between them go. */
export function joinRooms(q: QuestDef, from: string, into: string): QuestDef {
  if (from === into || !isRoomChar(into)) return q;
  const next = { ...q, map: q.map.map((r) => r.replaceAll(from, into)) };
  return pruneUnusedThemes(dropLostDoors(next, q));
}

// ---------------------------------------------------------------- tiles cleared

/** An area emptied: solid rock, with nothing left on it. */
export function clearArea(q: QuestDef, inside: (x: number, y: number) => boolean): QuestDef {
  const tiles: Tile[] = [];
  q.map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (inside(x, y)) tiles.push([x, y]);
  });
  const emptied = clearTerrainOnTiles(setTiles(q, tiles.map(([x, y]) => [x, y, '#'] as const)), tiles);
  const bare = rebuild(emptied, (kind, o, _, row) => (kind === 'door' ? o : trimmed(row, o, (x, y) => !inside(x, y))));
  return pruneUnusedThemes(dropLostDoors(bare, q));
}

export const clearRect = (q: QuestDef, a: Area): QuestDef => clearArea(q, (x, y) => inArea(a, x, y));
