// The ground plan of a delve floor: rooms scattered over a big grid, corridors that join them (a spanning
// tree plus a few loops, some through secret doors), and which room the stair (or the master) is in.

import { DX, DY, type DoorDef, type RoomShape, type Theme, type VaultBiome } from '../../engine/types';
import { CORRIDOR, dig, ROCK } from './dig';
import { SIDE, stepsFrom } from './grid';
import { shapeRoom, sideTiles } from './roomShapes';
import { DELVE_SIZES, floorRand, STREAM, type DelveSpec } from './spec';
import { pick, type Rand } from '../../lib/draw';

/** A room: its bounding box, and the tiles of its shape inside it (the rest of the box is rock). */
export interface Room {
  /** Its index: what the grid holds on its tiles. */
  k: number;
  x: number;
  y: number;
  w: number;
  h: number;
  ch: string;
  theme: Theme;
  shape: RoomShape;
  /** 1 for a floor tile, row by row over the box. */
  mask: Uint8Array;
  /** Its floor tiles (board indices), row by row. */
  tiles: number[];
  /** The size drawn for it before its shape asked for a bigger box: it sets how many foes it holds. */
  drawn: number;
  /** A way leads to it from the first room (a link that found no path may leave a room out). */
  live: boolean;
}

export interface Layout {
  W: number;
  H: number;
  /** By tile: a room's index, ROCK or CORRIDOR. */
  grid: number[];
  /** The company sets out in the first. */
  rooms: Room[];
  doors: DoorDef[];
  /** Both tiles of every door. */
  doorTiles: Set<number>;
  /** 1 where the company can get at all, through any door. */
  reach: Uint8Array;
  /** Steps from the first room through ordinary doors (secret ones are only shortcuts), -1 where they do not lead. */
  walk: Int32Array;
  exitRoom: Room;
}

/** Lays out a floor. `r` is the floor's own stream; room shapes draw from another, so they never shift what the rest draws. */
export function layOut(spec: DelveSpec, attempt: number, r: Rand, biome: VaultBiome, themes: ReadonlyArray<readonly [Theme, number]>): Layout {
  const { w: W, h: H, exitWalk } = DELVE_SIZES[spec.size];
  const grid: number[] = new Array(W * H).fill(ROCK);
  const rooms = scatterRooms(spec, grid, r, floorRand(spec, attempt, STREAM.shapes), biome, themes);
  const { doors, doorTiles } = joinRooms(rooms, grid, W, H, r);
  const from = rooms[0].tiles[0];
  const reach = Uint8Array.from(stepsThrough(doors, grid, W, from), (steps) => (steps >= 0 ? 1 : 0));
  for (const m of rooms) m.live = reach[m.tiles[0]] === 1;
  const walk = stepsThrough(doors.filter((d) => !d.secret), grid, W, from);
  return { W, H, grid, rooms, doors, doorTiles, reach, walk, exitRoom: farRoom(rooms, walk, exitWalk) };
}

/** Room letters: plain letters first, then characters well past ASCII (a map may hold hundreds of rooms). */
const roomChar = (k: number) => (k < 26 ? String.fromCharCode(65 + k) : k < 52 ? String.fromCharCode(97 + k - 26) : String.fromCharCode(0x100 + k));

/** Draws the rooms, two tiles of rock between any two, and marks their tiles on the grid. */
function scatterRooms(spec: DelveSpec, grid: number[], r: Rand, rShape: Rand, biome: VaultBiome, themes: ReadonlyArray<readonly [Theme, number]>): Room[] {
  const { w: W, h: H, rooms: want } = DELVE_SIZES[spec.size];
  const rooms: Room[] = [];
  const free = (x: number, y: number, w: number, h: number) => {
    for (let yy = y - 2; yy < y + h + 2; yy++) for (let xx = x - 2; xx < x + w + 2; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && grid[yy * W + xx] >= 0) return false;
    return true;
  };
  // (shaped rooms need bigger boxes than plain ones: more tries keep the room count up)
  for (let tries = 0; tries < want * 80 && rooms.length < want; tries++) {
    const k = rooms.length;
    // the first room holds the company: big enough for four and a little furniture
    const first = k === 0;
    const w0 = first ? 5 : 3 + Math.floor(r() * 6);
    const h0 = first ? 4 : 3 + Math.floor(r() * 5);
    const x = first ? 2 + Math.floor(r() * 4) : 1 + Math.floor(r() * (W - w0 - 2));
    const y = first ? 2 + Math.floor(r() * 4) : 1 + Math.floor(r() * (H - h0 - 2));
    const theme = first ? 'hall' : pick(r, themes);
    const { shape, w, h, mask } = shapeRoom(rShape, biome, theme, w0, h0, { first, showcase: spec.size === 'shapes' ? k : undefined });
    if (x + w > W - 1 || y + h > H - 1 || !free(x, y, w, h)) continue;
    const tiles: number[] = [];
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (mask[yy * w + xx]) tiles.push((y + yy) * W + x + xx);
    rooms.push({ k, x, y, w, h, ch: roomChar(k), theme, shape, mask, tiles, drawn: w0 * h0, live: false });
    for (const i of tiles) grid[i] = k;
  }
  return rooms;
}

/** Steps from tile `from` to every tile, through rooms, corridors and `doors`. */
function stepsThrough(doors: readonly DoorDef[], grid: readonly number[], W: number, from: number): Int32Array {
  const passEdge = new Set(doors.map((d) => `${d.x},${d.y},${SIDE.indexOf(d.d)}`));
  return stepsFrom(W, grid.length, from, (i, d, j) => {
    if (grid[j] === ROCK) return false;
    if (grid[i] === grid[j]) return true;
    return passEdge.has(`${i % W},${Math.floor(i / W)},${d}`) || passEdge.has(`${j % W},${Math.floor(j / W)},${(d + 2) % 4}`);
  });
}

/**
 * The room farthest from the start by walking, or on a floor bigger than a company can cross before the
 * tide rises too high, the room nearest the size's walk (the rest of the floor is there for its treasure).
 */
function farRoom(rooms: readonly Room[], walk: Int32Array, exitWalk = Infinity): Room {
  const others = rooms.filter((m) => m.k > 0 && m.live);
  const steps = (m: Room) => walk[m.tiles[0]];
  const aim = Math.min(exitWalk, Math.max(0, ...others.map(steps)));
  const off = (m: Room) => Math.abs(steps(m) - aim);
  return others.reduce((best, m) => (off(m) < off(best) ? m : best), others[0] ?? rooms[1]);
}

// ---------------------------------------------------------------- corridors

/** A way out of a room: the room tile, the rock tile outside it, and the side of the rock tile the door is on. */
interface Doorway {
  inside: number;
  outside: number;
  d: number;
}

/** Digs the corridors, from a doorway of one room to a doorway of the other, and hangs their doors. */
function joinRooms(rooms: Room[], grid: number[], W: number, H: number, r: Rand): Pick<Layout, 'doors' | 'doorTiles'> {
  const doors: DoorDef[] = [];
  const doorTiles = new Set<number>();
  const hung = new Set<string>();
  /**
   * A doorway on the side of `m` facing (tx, ty): the room tile is the outermost of its shape on that
   * side, from the middle outwards; a straight stretch of wall first (never a corner of a plain room),
   * then a step of a shaped one.
   */
  const doorway = (m: Room, tx: number, ty: number): Doorway | null => {
    const dx = tx - cx(m);
    const dy = ty - cy(m);
    const order = Math.abs(dx) > Math.abs(dy) ? [dx > 0 ? 1 : 3, dy > 0 ? 2 : 0] : [dy > 0 ? 2 : 0, dx > 0 ? 1 : 3];
    for (const need of [2, 1, 0])
      for (const d of [...order, (order[0] + 2) % 4]) {
        for (const t of sideTiles(m.mask, m.w, m.h, d)) {
          if (t.sides < need) continue;
          const ix = m.x + t.x;
          const iy = m.y + t.y;
          const ox = ix + DX[d];
          const oy = iy + DY[d];
          if (ox < 1 || oy < 1 || ox >= W - 1 || oy >= H - 1 || grid[oy * W + ox] >= 0) continue;
          const way = { inside: iy * W + ix, outside: oy * W + ox, d: (d + 2) % 4 };
          if (!hung.has(`${way.outside},${way.d}`)) return way;
        }
      }
    return null;
  };
  const hang = ({ inside, outside, d }: Doorway, secret: boolean) => {
    const x = outside % W;
    hung.add(`${outside},${d}`);
    doors.push({ x, y: (outside - x) / W, d: SIDE[d], ...(secret ? { secret: true } : {}) });
    doorTiles.add(outside);
    doorTiles.add(inside);
  };
  for (const [a, b, secret] of linksOf(rooms, r)) {
    const wa = doorway(rooms[a], cx(rooms[b]), cy(rooms[b]));
    const wb = doorway(rooms[b], cx(rooms[a]), cy(rooms[a]));
    const path = wa && wb && dig(grid, W, H, wa.outside, wb.outside, r);
    if (!path) continue;
    for (const i of path) grid[i] = CORRIDOR;
    hang(wa, secret);
    hang(wb, false);
  }
  return { doors, doorTiles };
}

const cx = (m: Room) => m.x + (m.w - 1) / 2;
const cy = (m: Room) => m.y + (m.h - 1) / 2;
const dist2 = (a: Room, b: Room) => (cx(a) - cx(b)) ** 2 + (cy(a) - cy(b)) ** 2;

/** Which rooms a corridor joins, and whether a secret door hides it: a spanning tree over the room centres, then a few loops. */
function linksOf(rooms: Room[], r: Rand): Array<[number, number, boolean]> {
  const links: Array<[number, number, boolean]> = [];
  const inTree = new Uint8Array(rooms.length);
  const best = rooms.map((m) => dist2(m, rooms[0]));
  const from = new Int32Array(rooms.length);
  inTree[0] = 1;
  for (let n = 1; n < rooms.length; n++) {
    let k = -1;
    for (let i = 0; i < rooms.length; i++) if (!inTree[i] && (k < 0 || best[i] < best[k])) k = i;
    inTree[k] = 1;
    links.push([from[k], k, false]);
    for (let i = 0; i < rooms.length; i++) {
      if (inTree[i]) continue;
      const d = dist2(rooms[i], rooms[k]);
      if (d < best[i]) {
        best[i] = d;
        from[i] = k;
      }
    }
  }
  const linked = new Set(links.map(([a, b]) => `${Math.min(a, b)},${Math.max(a, b)}`));
  rooms.forEach((m, i) => {
    if (r() > 0.3) return;
    const near = rooms.map((o, j) => [j, dist2(m, o)] as const).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]);
    const j = near[1 + Math.floor(r() * 2)]?.[0];
    if (j === undefined) return;
    const key = `${Math.min(i, j)},${Math.max(i, j)}`;
    if (linked.has(key)) return;
    linked.add(key);
    // a loop: now and then behind a secret door (an ordinary door always joins the tree)
    links.push([i, j, r() < 0.35]);
  });
  return links;
}
