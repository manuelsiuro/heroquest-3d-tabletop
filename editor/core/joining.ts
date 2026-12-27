// The way dug from a piece just laid to the rest of the map.

import { buildBoard } from '../../src/engine/board';
import { progressReach, questGround } from '../../src/engine/reach';
import { DX, DY, type QuestDef } from '../../src/engine/types';
import { cheapestWay, digWay, doorFits, regionAt } from './digging';
import { mapSize } from './grid';
import { KINDS, standing, type Tile } from './objects';

/**
 * Digs from a piece just laid to the nearest place of the map around it, unless a door or a corridor joins
 * them already. The way starts at a door of its own that leads into rock, at a corridor cut at its edge, or
 * else at any wall of its rooms. Null: nothing to do; 'none': no way was found.
 */
export function joinUp(q: QuestDef, piece: QuestDef, mine: (x: number, y: number) => boolean): QuestDef | 'none' | null {
  const { w, h } = mapSize(q);
  const floor = (x: number, y: number) => regionAt(q, x, y) !== '#';
  const other = (x: number, y: number) => !mine(x, y) && floor(x, y);
  if (!q.map.some((row, y) => [...row].some((_, x) => other(x, y)))) return null;
  const open: number[] = [];
  const cut: number[] = [];
  const sides: number[] = [];
  const walls: number[] = [];
  for (const d of piece.doors) {
    const outer = KINDS.door.tiles(d).filter(([x, y]) => !mine(x, y));
    if (outer.length !== 1) continue;
    const [x, y] = outer[0];
    if (other(x, y) && doorFits(q, d)) return null;
    if (x >= 0 && y >= 0 && x < w && y < h && !floor(x, y)) open.push(y * w + x);
  }
  const blocked = standing(piece).floor;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mine(x, y) || !floor(x, y)) continue;
      const corridor = regionAt(q, x, y) === '.';
      for (let d = 0; d < 4; d++) {
        const [nx, ny] = [x + DX[d], y + DY[d]];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || mine(nx, ny)) continue;
        if (corridor && regionAt(q, nx, ny) === '.') return null;
        if (floor(nx, ny) || blocked.has(`${x},${y}`)) continue;
        // a corridor goes on at its end sooner than from its side
        const goesOn = regionAt(q, x - DX[d], y - DY[d]) === '.' && ![1, 3].some((k) => floor(x + DX[(d + k) % 4], y + DY[(d + k) % 4]));
        (corridor ? (goesOn ? cut : sides) : walls).push(ny * w + nx);
      }
    }
  // it opens where the heroes can come, on a free tile: never behind a chest, nor into a corridor they cannot reach
  const crowd = standing(q).floor;
  const reach = reachOf(q);
  const reached = (x: number, y: number) => !reach || reach[y * w + x] === 1;
  const welcome = (x: number, y: number) => other(x, y) && reached(x, y) && !crowd.has(`${x},${y}`);
  const starts = [open, cut, sides, walls].find((list) => list.length) ?? [];
  const begin = new Set(starts);
  const near = (i: number, is: (x: number, y: number) => boolean) => [0, 1, 2, 3].find((d) => is((i % w) + DX[d], Math.floor(i / w) + DY[d]));
  const built = standing(q).rock;
  const cost = (to: number) => {
    const [x, y] = [to % w, Math.floor(to / w)];
    if (floor(x, y) || mine(x, y) || built.has(`${x},${y}`)) return Infinity;
    if (near(to, (nx, ny) => other(nx, ny) && regionAt(q, nx, ny) === '.' && !reached(nx, ny)) !== undefined) return Infinity;
    // never along a corridor of its own: that would open a way round its doors
    if (!begin.has(to) && near(to, (nx, ny) => mine(nx, ny) && regionAt(q, nx, ny) === '.') !== undefined) return Infinity;
    return x === 0 || y === 0 || x === w - 1 || y === h - 1 ? 5 : 1;
  };
  const way = cheapestWay(w, h, starts.filter((i) => cost(i) < Infinity), (i) => near(i, welcome) !== undefined, cost);
  if (!way) return 'none';
  const path = way.map((i): Tile => [i % w, Math.floor(i / w)]);
  const last = way[way.length - 1];
  const out = near(last, welcome)!;
  path.push([(last % w) + DX[out], Math.floor(last / w) + DY[out]]);
  // its own door is there already; from a bare wall the way needs one
  if (!open.length) {
    const back = near(way[0], (x, y) => mine(x, y) && floor(x, y) && !blocked.has(`${x},${y}`));
    if (back !== undefined) path.unshift([(way[0] % w) + DX[back], Math.floor(way[0] / w) + DY[back]]);
  }
  return digWay(q, path);
}

/** Where the heroes come in the end, with the keys and levers they find; null without a start to begin from. */
function reachOf(q: QuestDef): Uint8Array | null {
  if (!q.start[0] || regionAt(q, ...q.start[0]) === '#') return null;
  const b = buildBoard(q);
  return progressReach(q, b, questGround(q, b), false, true).reach;
}
