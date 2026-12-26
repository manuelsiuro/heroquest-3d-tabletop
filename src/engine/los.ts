import { hasMutator, MUTATOR_DEFS } from '../content/difficulty';
import { Board, EDGE_OPEN, EDGE_WALL, inside } from './board';
import { DoorState, GameState } from './types';

/**
 * Can something pass from (x,y) towards direction d, given the doors? With `sight`, can it be
 * seen through (a closed portcullis is a grille: sight, arrows and spells pass it, figures do not).
 */
export function passable(b: Board, doors: DoorState[], x: number, y: number, d: number, sight = false): boolean {
  if (!inside(b, x, y)) return false;
  const e = b.edge[(y * b.w + x) * 4 + d];
  if (e === EDGE_OPEN) return true;
  if (e === EDGE_WALL) return false;
  const door = doors[e];
  if (!door) return false;
  return door.open || (sight && Boolean(door.portcullis));
}

/**
 * Line of sight between tile centres, walking the grid (Amanatides–Woo).
 * Walls and closed doors block (a portcullis does not). Passing exactly through a corner is allowed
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
  // a ray crosses at most |dx| + |dy| tile edges: the guard only stops a numeric runaway
  // (it used to stop at 256 and answer "seen", which a big map could reach)
  const limit = Math.abs(dx) + Math.abs(dy) + 2;
  let guard = 0;
  while ((x !== x1 || y !== y1) && guard++ < limit) {
    if (Math.abs(tmx - tmy) < 1e-9) {
      const viaX = passable(b, doors, x, y, dirX, true) && passable(b, doors, x + sx, y, dirY, true);
      const viaY = passable(b, doors, x, y, dirY, true) && passable(b, doors, x, y + sy, dirX, true);
      if (!viaX && !viaY) return false;
      x += sx;
      y += sy;
      tmx += tdx;
      tmy += tdy;
    } else if (tmx < tmy) {
      if (!passable(b, doors, x, y, dirX, true)) return false;
      x += sx;
      tmx += tdx;
    } else {
      if (!passable(b, doors, x, y, dirY, true)) return false;
      y += sy;
      tmy += tdy;
    }
  }
  return x === x1 && y === y1;
}

/**
 * Tiles the party sees right now: line of sight from every hero on the board,
 * and rooms are lit, so a room with one visible tile is visible whole.
 */
export function computeVisible(b: Board, s: GameState): Uint8Array {
  const vis = new Uint8Array(b.w * b.h);
  if (b.open) return vis.map((_, i) => Number(b.region[i] >= 0));
  const dark = hasMutator(s.mutators, 'darker_vaults');
  const maxDist = dark ? (MUTATOR_DEFS.darker_vaults.visionRange ?? 5) : Infinity;
  const eyes = s.heroes.filter((h) => h.alive && !h.escaped);
  // a ray crosses only edges sight passes, so whatever a hero sees joins the hero's tile through
  // such edges: only the tiles of that patch need a ray, not the whole board. Heroes in the same
  // patch share it (sight through an edge is the same both ways).
  const patch = new Int32Array(b.w * b.h);
  let stamp = 0;
  const queue: number[] = [];
  for (const h of eyes) {
    if (!inside(b, h.x, h.y)) continue;
    const start = h.y * b.w + h.x;
    if (patch[start] === 0) {
      stamp++;
      patch[start] = stamp;
      queue.length = 0;
      queue.push(start);
      for (let k = 0; k < queue.length; k++) {
        const i = queue[k];
        for (let d = 0; d < 4; d++) {
          // passable(…, sight) without its bounds check: the board's outer edges are walls
          const e = b.edge[i * 4 + d];
          if (e === EDGE_WALL) continue;
          if (e !== EDGE_OPEN) {
            const door = s.doors[e];
            if (!door || !(door.open || door.portcullis)) continue;
          }
          const j = d === 0 ? i - b.w : d === 1 ? i + 1 : d === 2 ? i + b.w : i - 1;
          if (patch[j] === stamp) continue;
          patch[j] = stamp;
          queue.push(j);
        }
      }
    }
    const mine = patch[start];
    for (let i = 0; i < vis.length; i++) {
      if (patch[i] !== mine || vis[i] || b.region[i] < 0) continue;
      const tx = i % b.w;
      const ty = Math.floor(i / b.w);
      if (dark && Math.max(Math.abs(tx - h.x), Math.abs(ty - h.y)) > maxDist) continue;
      if (lineOfSight(b, s.doors, h.x, h.y, tx, ty)) vis[i] = 1;
    }
  }
  if (!dark) {
    const lit = new Set<number>();
    for (let i = 0; i < vis.length; i++) if (vis[i] && b.region[i] > 0) lit.add(b.region[i]);
    lit.forEach((r) => b.roomTiles[r].forEach((i) => (vis[i] = 1)));
  }
  return vis;
}
