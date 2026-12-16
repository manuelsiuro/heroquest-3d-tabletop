import { Board, EDGE_OPEN, EDGE_WALL, inside } from './board';
import { DoorState, GameState } from './types';

/** Can something pass (or see) from (x,y) towards direction d, given the doors? */
export function passable(b: Board, doors: DoorState[], x: number, y: number, d: number): boolean {
  if (!inside(b, x, y)) return false;
  const e = b.edge[(y * b.w + x) * 4 + d];
  if (e === EDGE_OPEN) return true;
  if (e === EDGE_WALL) return false;
  return doors[e]?.open ?? false;
}

/**
 * Line of sight between tile centres, walking the grid (Amanatides–Woo).
 * Walls and closed doors block. Passing exactly through a corner is allowed
 * when either way round the corner is open. Figures do not block sight.
 */
export function lineOfSight(
  b: Board,
  doors: DoorState[],
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean {
  if (x0 === x1 && y0 === y1) return true;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const dirX = sx > 0 ? 1 : 3;
  const dirY = sy > 0 ? 2 : 0;
  const tdx = dx !== 0 ? 1 / Math.abs(dx) : Infinity;
  const tdy = dy !== 0 ? 1 / Math.abs(dy) : Infinity;
  let tmx = dx !== 0 ? 0.5 / Math.abs(dx) : Infinity;
  let tmy = dy !== 0 ? 0.5 / Math.abs(dy) : Infinity;
  let x = x0;
  let y = y0;
  let guard = 0;
  while ((x !== x1 || y !== y1) && guard++ < 256) {
    if (Math.abs(tmx - tmy) < 1e-9) {
      const viaX = passable(b, doors, x, y, dirX) && passable(b, doors, x + sx, y, dirY);
      const viaY = passable(b, doors, x, y, dirY) && passable(b, doors, x, y + sy, dirX);
      if (!viaX && !viaY) return false;
      x += sx;
      y += sy;
      tmx += tdx;
      tmy += tdy;
    } else if (tmx < tmy) {
      if (!passable(b, doors, x, y, dirX)) return false;
      x += sx;
      tmx += tdx;
    } else {
      if (!passable(b, doors, x, y, dirY)) return false;
      y += sy;
      tmy += tdy;
    }
  }
  return true;
}

/**
 * Tiles the party sees right now: line of sight from every hero on the board,
 * and rooms are lit, so a room with one visible tile is visible whole.
 */
export function computeVisible(b: Board, s: GameState): Uint8Array {
  const vis = new Uint8Array(b.w * b.h);
  const eyes = s.heroes.filter((h) => h.alive && !h.escaped);
  for (const h of eyes) {
    for (let i = 0; i < vis.length; i++) {
      if (vis[i] || b.region[i] < 0) continue;
      if (lineOfSight(b, s.doors, h.x, h.y, i % b.w, Math.floor(i / b.w))) vis[i] = 1;
    }
  }
  const lit = new Set<number>();
  for (let i = 0; i < vis.length; i++) if (vis[i] && b.region[i] > 0) lit.add(b.region[i]);
  lit.forEach((r) => b.roomTiles[r].forEach((i) => (vis[i] = 1)));
  return vis;
}
