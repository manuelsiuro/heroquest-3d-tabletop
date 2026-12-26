// The ground of an ambush: a strip of road from the west side of the board to the east, laid out by the
// land it runs through. Woods have a ford, a clearing or a thicket; the peaks a ledge road over a drop, a
// cleft with a rope bridge or a field of scree; the dead city its streets of broken houses.

import type { FurnitureDef, PieceDef, Terrain } from '../../engine/types';
import type { Wild } from './ids';

const W = 20;
const H = 15;

export type At = [number, number];
export type Dice = (a: number, b: number) => number;

export interface Ground {
  /** `#` rock (trees, cliffs, walls), `.` open ground, `,` the road. */
  g: string[][];
  /** The road's tiles, from the west end to the east. */
  road: At[];
  /** An open place about halfway, on the road. */
  heart: At;
  /** What lies on a tile, by `x,y`. */
  ground: Map<string, Terrain>;
  pieces: PieceDef[];
  furniture: FurnitureDef[];
}

const key = (x: number, y: number) => `${x},${y}`;
const inner = (x: number, y: number) => x > 0 && y > 0 && x < W - 1 && y < H - 1;

/** A board under way: open ground at first, and the strokes the layouts draw with. */
class Sheet implements Ground {
  g: string[][];
  road: At[] = [];
  heart: At = [W / 2, 7];
  ground = new Map<string, Terrain>();
  pieces: PieceDef[] = [];
  furniture: FurnitureDef[] = [];

  constructor(readonly int: Dice) {
    this.g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (inner(x, y) ? '.' : '#')));
  }

  fill(ch: string, x: number, y: number, w = 1, h = 1) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (inner(xx, yy)) this.g[yy][xx] = ch;
  }

  /** Trees or rocks along the rim, so that it is no straight wall. */
  rim(depth: number) {
    for (let x = 1; x < W - 1; x++) {
      this.fill('#', x, 1, 1, this.int(0, depth));
      const n = this.int(0, depth);
      this.fill('#', x, H - 1 - n, 1, n);
    }
  }

  /** `n` clumps of `size` tiles or so. */
  clumps(n: number, size: At) {
    for (let k = 0; k < n; k++) {
      let [x, y] = [this.int(4, W - 5), this.int(2, H - 3)];
      for (let i = this.int(...size); i > 0; i--) {
        this.fill('#', x, y);
        if (this.int(0, 1)) x += this.int(0, 1) ? 1 : -1;
        else y += this.int(0, 1) ? 1 : -1;
      }
    }
  }

  lay(t: Terrain, x: number, y: number, w = 1, h = 1) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (inner(xx, yy) && this.g[yy][xx] !== '#') this.ground.set(key(xx, yy), t);
  }

  /** Walks the road on to (x, y): along first, then up or down. */
  to(x: number, y: number) {
    let [cx, cy] = this.road.at(-1) ?? [0, y];
    while (cx !== x) this.road.push([(cx += Math.sign(x - cx)), cy]);
    while (cy !== y) this.road.push([cx, (cy += Math.sign(y - cy))]);
  }

  /** The road from side to side, straying up and down between two rows. */
  wind(lo: number, hi: number) {
    let y = this.int(lo + 1, hi - 1);
    this.to(4, y);
    while (this.road.at(-1)![0] < W - 5) {
      y = Math.max(lo, Math.min(hi, y + this.int(-1, 1)));
      this.to(this.road.at(-1)![0] + this.int(1, 3), y);
    }
    this.to(W - 2, y);
  }

  /** The road's tile in column x. */
  at = (x: number): At => this.road.find(([rx]) => rx === x)!;
}

type Layout = (s: Sheet) => void;

/** A stream runs down across the road, shallow all along: who fights in it fights slowly. */
const ford: Layout = (s) => {
  s.rim(2);
  s.clumps(9, [2, 4]);
  s.wind(4, 10);
  let x = s.int(8, 11);
  for (let y = 1; y < H - 1; y++) {
    s.fill('.', x - 1, y, 4);
    s.lay('water', x, y, 2);
    if (s.int(0, 2) === 0) x = Math.max(7, Math.min(12, x + (s.int(0, 1) ? 1 : -1)));
  }
  s.heart = s.at(6);
};

/** Close trees, and one wide clearing in the middle of them. */
const clearing: Layout = (s) => {
  s.rim(3);
  s.clumps(16, [3, 5]);
  s.wind(5, 9);
  const [cx, cy] = s.at(10);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (((x - cx) / 5.5) ** 2 + ((y - cy) / 4.2) ** 2 <= 1) s.fill('.', x, y);
  s.heart = [cx, cy];
};

/** Undergrowth on both sides, too dark to see who stands in it. */
const thicket: Layout = (s) => {
  s.rim(2);
  s.clumps(13, [2, 4]);
  s.wind(4, 10);
  for (const x of [7, 12]) {
    const [, y] = s.at(x);
    s.lay('dark', x - 1, y - 4, 4, 2);
    s.lay('dark', x - 1, y + 3, 4, 2);
  }
  s.heart = s.at(10);
};

/** Two ledges with a drop between them, joined by slopes of loose stone: arrows cross where nobody can walk. */
const ledge: Layout = (s) => {
  const [top, low] = [3, 11];
  const down = s.int(0, 1) ? 6 : 13;
  for (let x = 1; x < W - 1; x++) {
    s.fill('.', x, top - 1 - s.int(0, 1), 1, low + 3);
    s.lay(x === 6 || x === 7 || x === 13 || x === 14 ? 'rubble' : 'chasm', x, top + 3, 1, low - top - 4);
  }
  for (let k = 0; k < 5; k++) s.fill('#', s.int(8, 13), s.int(0, 1) ? top - 1 : low + 2, s.int(1, 2));
  s.to(down, top + 1);
  s.to(down, low);
  s.to(W - 2, low);
  s.heart = down === 6 ? s.at(10) : [9, top + 1];
};

/** A cleft across the whole pass: a rope bridge, and a goat track of loose stone far from it. */
const cleft: Layout = (s) => {
  s.rim(2);
  s.clumps(7, [3, 6]);
  s.wind(5, 9);
  const x = s.int(8, 11);
  const [, y] = s.at(x - 1);
  // straight over the bridge
  s.road = s.road.filter(([rx]) => rx < x);
  s.to(x + 3, y);
  s.to(W - 2, y + s.int(-1, 1));
  const goat = y > 7 ? 3 : H - 4;
  s.fill('.', x - 1, 1, 4, H - 2);
  s.lay('chasm', x, 1, 2, H - 2);
  s.lay('rubble', x, goat, 2);
  for (const xx of [x, x + 1]) s.ground.delete(key(xx, y));
  s.pieces.push({ type: 'bridge', x, y, tiles: [[x, y], [x + 1, y]] });
  s.heart = [x + 4, y];
};

/** Boulders and loose stone, and one narrow saddle to pass. */
const scree: Layout = (s) => {
  s.rim(3);
  s.clumps(7, [3, 6]);
  s.wind(4, 10);
  const x = s.int(11, 13);
  const [, y] = s.at(x);
  s.fill('#', x, 1, 2, H - 2);
  s.fill('.', x, y - 1, 2, 3);
  for (let k = 0; k < 9; k++) s.lay('rubble', s.int(4, W - 6), s.int(2, H - 4), s.int(1, 2), s.int(1, 2));
  s.heart = s.at(8);
};

/** Houses along x0..x1, y0..y1, with alleys between: some a heap of stone, some four walls with a breach to the street (row `front`). */
function houses(s: Sheet, x0: number, x1: number, y0: number, y1: number, front: number) {
  const h = y1 - y0 + 1;
  for (let x = x0; x <= x1; ) {
    const w = Math.min(s.int(3, 6), x1 - x + 1);
    if (w >= 2) s.fill('#', x, y0, w, h);
    if (w >= 4 && h >= 3 && s.int(0, 3)) {
      s.fill('.', x + 1, y0 + 1, w - 2, h - 2);
      const gap = x + s.int(1, w - 3);
      const wall = front > y1 ? y1 : y0;
      s.fill('.', gap, wall, 2);
      s.lay('rubble', gap, wall, s.int(1, 2));
      // a back way out
      if (s.int(0, 1)) s.fill('.', x + s.int(1, w - 2), front > y1 ? y0 : y1);
    }
    x += w + 1;
  }
}

/** A street with houses on both sides and lanes behind them, crossed by another. */
function street(s: Sheet, cross: number, jog: number) {
  const west = s.int(6, 8);
  const east = Math.max(6, Math.min(8, west + jog));
  for (const [x0, x1, y] of [[4, cross - 2, west], [cross + 2, W - 5, east]]) {
    houses(s, x0, x1, 2, y - 2, y);
    houses(s, x0, x1, y + 2, H - 3, y);
  }
  s.to(cross, west);
  s.to(cross, east);
  s.to(W - 2, east);
  s.heart = [cross, east];
}

/** Two streets meet; what fell from the houses lies across one of them. */
const crossroads: Layout = (s) => {
  const x = s.int(8, 11);
  street(s, x, s.int(-1, 1));
  const [, y] = s.at(x + 4);
  s.lay('rubble', x + 4, y - 1, 2, 3);
};

/** The houses stand back round a square with its old well. */
const square: Layout = (s) => {
  street(s, 10, 0);
  const [x, y] = s.heart;
  s.fill('.', x - 4, y - 3, 9, 7);
  s.furniture.push({ type: 'well', x: x - 1, y: y - 2 });
  for (const dx of [-4, 4]) s.lay('rubble', x + dx, y + s.int(1, 2));
};

/** A house has come down across the street: over the heap, or round by the lanes. */
const blocked: Layout = (s) => {
  const x = s.int(7, 8);
  street(s, x, s.int(-1, 1));
  const [hx, hy] = s.at(x + 5);
  s.fill('#', hx, hy - 1);
  s.fill('#', hx + 1, hy + 1);
  s.lay('rubble', hx, hy, 2);
  s.lay('rubble', hx, hy + 1);
  s.lay('rubble', hx + 1, hy - 1);
};

const LAYOUTS: Record<Wild, Layout[]> = {
  forest: [ford, clearing, thicket],
  peaks: [ledge, cleft, scree],
  streets: [crossroads, square, blocked],
};

/** Lays out one of the land's grounds: the road trodden, both its ends clear, and no pocket nobody can reach. */
export function layGround(land: Wild, int: Dice): Ground {
  const s = new Sheet(int);
  LAYOUTS[land][int(0, LAYOUTS[land].length - 1)](s);
  const [, y0] = s.road[0];
  const [ex, ey] = s.road.at(-1)!;
  s.fill('.', 1, y0 - 1, 3, 3);
  s.fill('.', ex - 2, ey - 1, 3, 3);
  s.fill('.', s.heart[0] - 1, s.heart[1] - 1, 3, 3);
  for (const [x, y] of s.road) s.fill(',', x, y);
  for (const [x, y] of [...s.road.slice(0, 3), ...s.road.slice(-2)]) s.ground.delete(key(x, y));
  // what no road leads to is rock
  const seen = new Set([key(1, y0)]);
  const todo: At[] = [[1, y0]];
  for (const [x, y] of todo)
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as At[]) {
      const k = key(nx, ny);
      if (seen.has(k) || s.g[ny][nx] === '#' || s.ground.get(k) === 'chasm' || s.furniture.some((f) => f.x === nx && f.y === ny)) continue;
      seen.add(k);
      todo.push([nx, ny]);
    }
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) if (s.g[y][x] === '.' && !seen.has(key(x, y)) && s.ground.get(key(x, y)) !== 'chasm' && !s.furniture.some((f) => f.x === x && f.y === y)) s.g[y][x] = '#';
  for (const k of s.ground.keys()) {
    const [x, y] = k.split(',').map(Number);
    if (s.g[y][x] === '#') s.ground.delete(k);
  }
  return s;
}
