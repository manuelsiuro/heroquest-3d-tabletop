// The ground of an ambush: a strip of road from the west side of the board to the east, laid out by the
// land it runs through. Woods have a ford, a clearing or a thicket; the peaks a ledge road over a drop, a
// cleft with a rope bridge or a field of scree; the dead city its streets of broken houses; the lands
// beyond the vale each three of their own.

import type { FurnitureDef, PieceDef, SceneryDef, SceneryKind, Terrain } from '../../engine/types';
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
  /** What stands on the rock. */
  scenery: SceneryDef[];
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
  scenery: SceneryDef[] = [];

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

  /** An oval of ground, or of rock, round (cx, cy). */
  oval(cx: number, cy: number, rx: number, ry: number, put: (x: number, y: number) => void) {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(x, y);
  }

  /** Something great standing there, on rock of its own (left out where the road or the clearing round it turns out to need the room: `layGround`). */
  stand(kind: SceneryKind, x: number, y: number, w = 1, h = 1) {
    this.fill('#', x, y, w, h);
    this.scenery.push({ kind, x, y, ...(w > 1 ? { w } : {}), ...(h > 1 ? { h } : {}) });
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

// ---- the drowned coast

/** Sand, and the pools the tide has left in it. */
const tidePools: Layout = (s) => {
  s.rim(2);
  s.clumps(5, [2, 3]);
  s.wind(4, 10);
  for (const x of [5, 9, 13]) s.oval(x + s.int(0, 2), s.int(3, H - 4), s.int(14, 24) / 10, s.int(11, 17) / 10, (px, py) => s.lay('water', px, py));
  s.heart = s.at(9);
};

/** A ship lies where the last storm set her down, and what she carried lies about. */
const wreck: Layout = (s) => {
  s.rim(3);
  s.clumps(5, [2, 4]);
  s.wind(6, 8);
  const x = s.int(7, 9);
  const [, y] = s.at(x + 2);
  const up = s.int(0, 1) ? -1 : 1;
  s.fill('.', x - 1, up < 0 ? y - 5 : y + 1, 7, 5);
  s.stand('hull', x, up < 0 ? y - 4 : y + 3, 5, 2);
  for (const [dx, dy] of [[-1, 2], [3, 2], [6, 3]]) s.furniture.push({ type: 'crate_stack', x: x + dx, y: y - up * dy });
  s.lay('water', 3, up < 0 ? H - 4 : 2, W - 7, 2);
  s.heart = [x + 5, y];
};

/** The tide is in over the low side of the beach: the dry way is narrow, and overlooked from the dunes. */
const surf: Layout = (s) => {
  s.rim(1);
  s.wind(5, 8);
  for (let x = 1; x < W - 1; x++) {
    const [, y] = s.at(x);
    s.lay('water', x, y + 2 + (x % 5 ? 0 : 1), 1, H);
    if (x % 4) s.fill('#', x, 1, 1, Math.max(1, y - 3 - s.int(0, 2)));
  }
  for (const x of [5, 13]) s.fill('#', x + s.int(0, 2), 11, 2, 2);
  s.heart = s.at(10);
};

/** Black rock split by the sea: planks over the deep places, and a wade far from them. */
const channels: Layout = (s) => {
  s.rim(2);
  s.clumps(6, [2, 4]);
  s.wind(6, 8);
  const [, y] = s.at(6);
  s.road = s.road.filter(([x]) => x < 7);
  s.to(W - 2, y);
  for (const x of [7, 13]) {
    s.fill('.', x - 1, 1, 4, H - 2);
    s.lay('chasm', x, 1, 2, H - 2);
    const wade = s.int(0, 1) ? 2 : H - 4;
    s.lay('water', x, wade, 2, 2);
    for (const px of [x, x + 1]) s.ground.delete(key(px, y));
    s.pieces.push({ type: 'bridge', x, y, tiles: [[x, y], [x + 1, y]] });
  }
  s.heart = [11, y];
};

/** Stacks of rock at every other step, water standing between them. */
const stacks: Layout = (s) => {
  s.rim(1);
  s.wind(5, 9);
  for (let y = 2; y < H - 2; y += 3) for (let x = 4 + (y % 2) * 2; x < W - 4; x += 4) if (s.int(0, 5)) s.fill('#', x + s.int(0, 1), y, s.int(1, 2), s.int(1, 2));
  for (let k = 0; k < 7; k++) s.lay('water', s.int(4, W - 6), s.int(2, H - 4), s.int(1, 3), s.int(1, 2));
  s.heart = s.at(8);
};

/** The road goes down a gut the swell runs through, ledges on either hand. */
const gut: Layout = (s) => {
  s.rim(1);
  s.wind(6, 8);
  for (let x = 5; x < W - 5; x++) {
    const [, y] = s.at(x);
    s.lay('water', x, y - 1, 1, 3);
    // (the ledges are climbed where the rock is broken)
    if (x % 5 > 1) for (const yy of [y - 3, y + 3]) s.fill('#', x, yy);
  }
  s.heart = s.at(4);
};

// ---- the glass waste

/** Long dunes one behind the other, each passed at another place. */
const crests: Layout = (s) => {
  s.rim(1);
  let y = s.int(4, 10);
  s.to(3, y);
  for (const x of [5, 9, 13]) {
    const gap = y < 7 ? s.int(8, 11) : s.int(3, 6);
    for (let yy = 1; yy < H - 1; yy++) s.fill('#', x + Math.floor(yy / 6), yy, 2);
    for (const g of [gap, (gap + 5) % (H - 4)]) s.fill('.', x, g, 5, 3);
    s.to(x - 1, y);
    s.to(x - 1, gap + 1);
    y = gap + 1;
    s.to(x + 3, y);
  }
  s.to(W - 2, y);
  s.heart = s.road[Math.floor(s.road.length / 2)];
};

/** What is left of a colonnade: columns two by two, some of them down. */
const colonnade: Layout = (s) => {
  s.rim(2);
  s.wind(7, 7);
  for (let x = 4; x < W - 4; x += 3)
    for (const y of [3, 5, 9, 11]) {
      if (!s.int(0, 5)) continue;
      if (s.int(0, 3)) s.fill('#', x, y);
      else s.lay('rubble', x, y, s.int(1, 2));
    }
  if (s.int(0, 1)) s.stand('obelisk', 10, 5);
  s.heart = [s.int(8, 9), 7];
};

/** Water in the sand, and green round it: whoever holds it lies in the grass. */
const oasis: Layout = (s) => {
  s.rim(3);
  s.clumps(5, [2, 4]);
  s.wind(4, 5);
  const [cx, cy] = [s.int(8, 11), 9];
  s.oval(cx, cy, 5, 3.4, (x, y) => s.fill('.', x, y));
  s.oval(cx, cy, 4, 2.6, (x, y) => s.lay('grass', x, y));
  s.oval(cx, cy, 2.4, 1.5, (x, y) => s.lay('water', x, y));
  for (const [x, y] of s.road) s.ground.delete(key(x, y));
  s.heart = s.at(6);
};

/** A canyon no wider than a cart, and a ledge along it that others know. */
const slot: Layout = (s) => {
  const top = s.int(0, 1) === 1;
  const [road, shelf] = top ? [9, 4] : [5, 10];
  s.fill('#', 1, 1, W - 2, H - 2);
  for (let x = 1; x < W - 1; x++) {
    s.fill('.', x, road - 1 - s.int(0, 1), 1, 3 + s.int(0, 1));
    s.fill('.', x, shelf - 1, 1, 3);
  }
  // ways down from the ledge
  for (const x of [s.int(3, 5), s.int(9, 10), s.int(14, 15)]) {
    s.fill('.', x, Math.min(road, shelf), 2, Math.abs(road - shelf));
    s.lay('rubble', x, 7, 2);
  }
  s.to(W - 2, road);
  s.heart = [10, road];
};

/** The road keeps to a rib of rock; to one side a drop, and the ground breathes fire in places. */
const vents: Layout = (s) => {
  s.rim(3);
  s.clumps(6, [2, 5]);
  s.wind(5, 9);
  for (let k = 0; k < 4; k++) s.lay('embers', s.int(5, W - 7), s.int(2, H - 4), s.int(1, 2), s.int(1, 2));
  const [, y] = s.at(11);
  s.lay('chasm', s.int(8, 10), y > 7 ? 2 : 10, 5, 2);
  for (const [x, yy] of s.road) s.ground.delete(key(x, yy));
  s.heart = s.at(7);
};

/** The bed of a river long gone, boulders where it left them, and cut banks on both sides. */
const dryRiver: Layout = (s) => {
  s.wind(5, 9);
  for (let x = 1; x < W - 1; x++) {
    const [, y] = s.at(x);
    s.fill('#', x, 1, 1, Math.max(0, y - 4 - (x % 3 ? 0 : 1)));
    const low = y + 4 + (x % 4 ? 0 : 1);
    s.fill('#', x, low, 1, H - low);
  }
  for (let k = 0; k < 7; k++) s.fill('#', s.int(4, W - 5), s.int(3, H - 4), s.int(1, 2));
  for (let k = 0; k < 6; k++) s.lay('rubble', s.int(4, W - 6), s.int(3, H - 4), s.int(1, 2));
  s.heart = s.at(9);
};

// ---- the frost marches

/** Stones stood up in a ring, long ago; the road goes through the middle. */
const stoneRing: Layout = (s) => {
  s.rim(2);
  s.clumps(8, [2, 4]);
  s.wind(6, 8);
  const [cx, cy] = s.at(10);
  s.oval(cx, cy, 6, 4.6, (x, y) => s.fill('.', x, y));
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    s.stand('menhir', cx + Math.round(Math.cos(a) * 4.4), cy + Math.round(Math.sin(a) * 3.2));
  }
  s.heart = [cx, cy];
};

/** The road goes over a lake: nobody can tell where the ice begins until he is down. */
const frozenLake: Layout = (s) => {
  s.rim(3);
  s.clumps(7, [2, 4]);
  s.wind(6, 8);
  const [cx, cy] = s.at(11);
  s.oval(cx, cy, 5.4, 4.6, (x, y) => s.fill('.', x, y));
  s.oval(cx, cy, 4.6, 3.8, (x, y) => s.lay('ice', x, y));
  if (s.int(0, 1)) s.fill('#', cx + s.int(-1, 1), cy - 3);
  s.heart = s.at(5);
};

/** Pines and drifts: the road has been kept open, and beside it one sinks in. */
const drifts: Layout = (s) => {
  s.rim(3);
  s.clumps(11, [2, 4]);
  s.wind(5, 9);
  for (let k = 0; k < 9; k++) s.lay('rubble', s.int(4, W - 6), s.int(2, H - 4), s.int(2, 3), s.int(1, 2));
  for (const [x, y] of s.road) s.ground.delete(key(x, y));
  s.heart = s.at(9);
};

/** A crevasse from side to side: one bridge of old snow over it, and a place far off where it closes. */
const crevasse: Layout = (s) => {
  s.rim(2);
  s.clumps(6, [2, 5]);
  s.wind(6, 8);
  let x = s.int(8, 10);
  const [, y] = s.at(x);
  s.road = s.road.filter(([rx]) => rx < x - 1);
  s.to(x + 4, y);
  s.to(W - 2, y);
  const end = s.int(0, 1) ? 3 : H - 4;
  for (let yy = 1; yy < H - 1; yy++) {
    s.fill('.', x - 1, yy, 4);
    if (yy !== y && yy !== y + 1 && yy !== end) s.lay('chasm', x, yy, 2);
    if (yy % 3 === 0) x = Math.max(8, Math.min(11, x + s.int(-1, 1)));
  }
  s.heart = [x + 4, y];
};

/** Towers of ice the glacier has pushed up, bare ice between them. */
const icefall: Layout = (s) => {
  s.rim(3);
  s.clumps(12, [2, 5]);
  s.wind(4, 10);
  for (let k = 0; k < 7; k++) s.lay('ice', s.int(4, W - 7), s.int(2, H - 4), s.int(2, 3), s.int(1, 2));
  s.heart = s.at(9);
};

/** A ship the ice has taken, far from any sea. */
const iceShip: Layout = (s) => {
  s.rim(2);
  s.clumps(5, [2, 4]);
  s.wind(4, 4);
  const x = s.int(7, 9);
  s.fill('.', x - 2, 5, 9, 8);
  s.oval(x + 2.5, 9, 5.2, 3.6, (px, py) => s.lay('ice', px, py));
  s.stand('frozenship', x, 8, 5, 3);
  s.heart = s.at(6);
};

// ---- the great wood

/** Trunks as wide as houses; under them it is never day. */
const underGiants: Layout = (s) => {
  s.rim(2);
  s.wind(5, 9);
  for (const [x, y] of [[5, 2], [10, 1], [14, 3], [4, 10], [9, 11], [13, 10]]) s.fill('#', x + s.int(0, 1), y + s.int(0, 1), s.int(2, 3), s.int(2, 3));
  for (const x of [7, 12]) {
    const [, y] = s.at(x);
    s.lay('dark', x, y - 4, 3, 2);
    s.lay('dark', x, y + 3, 3, 2);
  }
  s.heart = s.at(9);
};

/** The ground falls away between the roots, and the roots are the only bridges. */
const rootBridges: Layout = (s) => {
  s.rim(2);
  s.clumps(7, [2, 4]);
  s.wind(6, 8);
  const x = s.int(8, 10);
  const [, y] = s.at(x - 1);
  s.road = s.road.filter(([rx]) => rx < x);
  s.to(W - 2, y);
  s.fill('.', x - 1, 1, 5, H - 2);
  s.lay('chasm', x, 1, 3, H - 2);
  for (const by of [y, y > 7 ? 3 : 11]) {
    const tiles = [x, x + 1, x + 2].map((bx): At => [bx, by]);
    for (const [bx] of tiles) s.ground.delete(key(bx, by));
    s.pieces.push({ type: 'bridge', x, y: by, tiles });
  }
  s.heart = [x + 5, y];
};

/** A court of the people who were here first; one of their faces still looks on, out of the thorns. */
const oldCourt: Layout = (s) => {
  s.rim(3);
  s.clumps(9, [2, 5]);
  s.wind(7, 8);
  const [cx, cy] = s.at(10);
  s.fill('.', cx - 4, cy - 4, 9, 9);
  s.stand('idol', cx - 1, cy - 4, 2, 2);
  for (const [dx, dy] of [[-4, -2], [3, -2], [-4, 2], [3, 2]]) s.fill('#', cx + dx, cy + dy);
  s.lay('brambles', cx - 3, cy + 3, 6);
  s.lay('grass', cx - 3, cy - 2, 2, 2);
  s.lay('grass', cx + 2, cy - 2, 2, 2);
  s.heart = [cx, cy];
};

/** Black water on all sides of the log road, knee-deep, and humps of ground that something sits on. */
const logRoad: Layout = (s) => {
  s.rim(2);
  s.wind(5, 9);
  s.clumps(6, [2, 3]);
  const { road } = s;
  s.oval(9.5, 7, 7, 5.6, (x, y) => {
    if (!road.some(([rx, ry]) => rx === x && Math.abs(ry - y) < 2)) s.lay('water', x, y);
  });
  for (const x of [7, 12]) for (const y of [3, 11]) s.oval(x + s.int(-1, 1), y, 1.6, 1.1, (px, py) => s.ground.delete(key(px, py)));
  s.heart = s.at(9);
};

/** Mud that holds on to a boot, and caps as tall as trees over it. */
const capRing: Layout = (s) => {
  s.rim(3);
  s.clumps(6, [2, 4]);
  s.wind(5, 9);
  const [cx, cy] = s.at(10);
  s.oval(cx, cy, 5.4, 4.2, (x, y) => s.fill('.', x, y));
  for (const [dx, dy] of [[-4, -3], [3, -3], [-4, 2], [3, 2]]) s.stand('giantcap', cx + dx, cy + dy, 2, 2);
  for (let k = 0; k < 7; k++) s.lay('mud', s.int(4, W - 7), s.int(3, H - 5), s.int(2, 3), s.int(1, 2));
  s.heart = [cx, cy];
};

/** Reeds over a man's head on both sides of a slow stream. */
const reedBed: Layout = (s) => {
  ford(s);
  for (const x of [3, 14]) for (const y of [2, 9]) s.lay('grass', x + s.int(0, 1), y, 4, 3);
  for (const [x, y] of s.road) if (s.ground.get(key(x, y)) === 'grass') s.ground.delete(key(x, y));
};

const LAYOUTS: Record<Wild, Layout[]> = {
  forest: [ford, clearing, thicket],
  peaks: [ledge, cleft, scree],
  streets: [crossroads, square, blocked],
  shore: [tidePools, wreck, surf],
  skerries: [channels, stacks, gut],
  dunes: [crests, colonnade, oasis],
  canyon: [slot, vents, dryRiver],
  tundra: [stoneRing, frozenLake, drifts],
  glacier: [crevasse, icefall, iceShip],
  greendeep: [underGiants, rootBridges, oldCourt],
  mire: [logRoad, capRing, reedBed],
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
  // no great thing on ground somebody needs, nor on another; no crate in a rock or on the road
  const whole = ({ x, y, w = 1, h = 1 }: SceneryDef) => x > 0 && y > 0 && x + w < W && y + h < H && s.g.slice(y, y + h).every((row) => row.slice(x, x + w).every((c) => c === '#'));
  s.scenery = s.scenery.filter(whole);
  s.furniture = s.furniture.filter((f) => s.g[f.y]?.[f.x] === '.' && !s.ground.has(key(f.x, f.y)));
  return s;
}
