// Room outlines for the delve generator. A room is still placed by its bounding box, but only
// the tiles of its shape's mask become floor: the rest stays rock, so every wall steps along
// tile edges (walls, sight and movement already follow them). A pillared hall and a ring keep
// rock inside their box too: 1-tile columns, a solid core. Every mask is one 4-connected piece.

import { ROOM_SHAPES, type VaultBiome, type RoomShape, type Theme } from '../../engine/types';
import { pick, type Rand } from '../../lib/draw';

export interface ShapedRoom {
  shape: RoomShape;
  /** The bounding box's size (the shape may need more room than was drawn). */
  w: number;
  h: number;
  /** 1 for a floor tile, row by row over the box. */
  mask: Uint8Array;
}

/** Shape weights by setting: caves and mines are rounder and rougher, halls and thrones squarer. */
const SHAPES_OF: Record<VaultBiome, Partial<Record<RoomShape, number>>> = {
  gate: { rect: 4, octagon: 2, pillared: 2, ell: 2, cross: 1.5, hex: 1.5, circle: 1, triangle: 1, diamond: 1, ring: 1.5, oval: 1 },
  catacomb: { rect: 3, cross: 3, octagon: 2, ring: 3, ell: 2, circle: 1, triangle: 1, pillared: 1, diamond: 1.5, oval: 1 },
  mine: { rect: 3, ell: 3, triangle: 2.5, oval: 2, diamond: 1.5, hex: 1, circle: 1, cross: 1 },
  forge: { rect: 3.5, pillared: 2, hex: 2, ell: 2, ring: 2, octagon: 1.5, triangle: 1, cross: 1, diamond: 1 },
  cavern: { oval: 3, circle: 3, triangle: 2, diamond: 2, ell: 1, rect: 1, hex: 1, ring: 1.5 },
  flooded: { rect: 2.5, circle: 2, oval: 2, ring: 2.5, cross: 1, octagon: 1, diamond: 1.5, hex: 1, triangle: 1 },
  throne: { pillared: 2, rect: 3, octagon: 2, cross: 2, hex: 1, ring: 2, circle: 1, diamond: 1, triangle: 1, oval: 1 },
  // settings added to Deep Vaults in Wave 3B
  graveyard: { rect: 3, cross: 2.5, octagon: 2, ell: 2, circle: 1.5, ring: 1.5, diamond: 1 },
  sunken: { rect: 2.5, ell: 2.5, ring: 2, oval: 2, circle: 1.5, cross: 1.5, octagon: 1 },
  ruin: { pillared: 3, rect: 3, octagon: 2, cross: 2, ring: 2, ell: 1.5, hex: 1 },
};

/** What a room theme favours on top of its setting (bookcases want straight walls, shrines round rooms). */
const THEME_BIAS: Partial<Record<Theme, Partial<Record<RoomShape, number>>>> = {
  library: { rect: 1.5, pillared: 2, ell: 1.5 },
  cell: { rect: 1.5, ell: 2 },
  shrine: { circle: 2.5, hex: 2, octagon: 2, diamond: 1.5 },
  crypt: { cross: 2, ring: 1.5, octagon: 1.5 },
  hall: { pillared: 2, rect: 1.2 },
  throne: { pillared: 1.5, octagon: 1.5 },
  flooded: { circle: 1.5, oval: 1.5 },
};

/** The company's first room: a plain or rounded room with space for four (and a little furniture). */
const FIRST: Array<[RoomShape, number, number, number]> = [
  ['rect', 2, 5, 4],
  ['octagon', 1.5, 7, 6],
  ['circle', 1, 7, 7],
  ['hex', 1.5, 7, 5],
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const odd = (v: number) => v | 1;

/**
 * A shape for a room drawn `w0`×`h0` (3 to 8 tiles a side), weighted by its setting and theme,
 * and the box it needs (a circle at least 5 across, a ring 7). `showcase`: the room's index on
 * the developer's shape floor, which shows every shape in turn.
 */
export function shapeRoom(r: Rand, biome: VaultBiome, theme: Theme, w0: number, h0: number, opts: { first?: boolean; showcase?: number } = {}): ShapedRoom {
  if (opts.first) {
    const first = pick(r, FIRST);
    const [shape, , w, h] = FIRST.find((f) => f[0] === first)!;
    return { shape, w, h, mask: shapeMask(shape, w, h, 0) };
  }
  let shape: RoomShape;
  if (opts.showcase !== undefined) shape = ROOM_SHAPES[(opts.showcase - 1 + ROOM_SHAPES.length) % ROOM_SHAPES.length];
  else {
    const bias = THEME_BIAS[theme] ?? {};
    // a small room drawn stays a plain one more often (shapes need space)
    const small = Math.max(w0, h0) < 5 ? 2 : 1;
    const table = ROOM_SHAPES.map((s) => [s, (SHAPES_OF[biome][s] ?? 0) * (bias[s] ?? 1) * (s === 'rect' ? small : 1)] as const);
    shape = pick(r, table);
  }
  const [w, h, variant] = sizeFor(shape, w0, h0, r);
  return { shape, w, h, mask: shapeMask(shape, w, h, variant) };
}

/** The box a shape needs from the drawn size, and its variant (orientation, cut corner). */
function sizeFor(shape: RoomShape, w0: number, h0: number, r: Rand): [number, number, number] {
  const big = Math.max(w0, h0);
  const small = Math.min(w0, h0);
  switch (shape) {
    case 'rect':
      return [w0, h0, 0];
    case 'circle': {
      const n = clamp(big, 5, 8);
      return [n, n, 0];
    }
    case 'oval': {
      const a = clamp(big + 1, 7, 10);
      const b = clamp(small, 5, a - 2);
      return r() < 0.5 ? [a, b, 0] : [b, a, 0];
    }
    case 'hex': {
      // flat sides north and south (variant 0) or east and west (1)
      const a = odd(clamp(big, 6, 9));
      const b = a >= 9 ? 7 : 5;
      return r() < 0.5 ? [a, b, 0] : [b, a, 1];
    }
    case 'triangle': {
      // 0-3: a right angle in the NW, NE, SE or SW corner; 4-7: an apex pointing N, E, S or W
      const v = Math.floor(r() * 8);
      if (v < 4) {
        const n = clamp(big, 5, 8);
        return [n, n, v];
      }
      const hh = clamp(small + 1, 4, 6);
      const ww = 2 * hh - 1;
      return v % 2 === 0 ? [ww, hh, v] : [hh, ww, v];
    }
    case 'cross':
      return [odd(clamp(w0, 5, 9)), odd(clamp(h0, 5, 9)), 0];
    case 'ell':
      return [clamp(w0, 5, 8), clamp(h0, 5, 8), Math.floor(r() * 4)];
    case 'ring':
      return [clamp(w0 + 2, 7, 10), clamp(h0 + 2, 7, 9), r() < 0.5 ? 1 : 0];
    case 'pillared':
      return [clamp(w0 + 1, 7, 10), clamp(h0 + 1, 5, 8), 0];
    case 'octagon':
      return [clamp(w0, 5, 9), clamp(h0, 5, 9), 0];
    case 'diamond':
      return [odd(clamp(w0, 7, 9)), odd(clamp(h0, 7, 9)), 0];
  }
}

/** The floor tiles of a shape in a w×h box (1: floor). */
export function shapeMask(shape: RoomShape, w: number, h: number, variant: number): Uint8Array {
  const m = new Uint8Array(w * h);
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      let on = true;
      switch (shape) {
        case 'circle':
        case 'oval':
          on = (dx / (w / 2)) ** 2 + (dy / (h / 2)) ** 2 <= 1;
          break;
        case 'hex': {
          // the pointed ends step in by up to a quarter of the long side
          const [along, across, half, long] = variant === 0 ? [dx, dy, cy, w] : [dy, dx, cx, h];
          const inset = Math.round((Math.abs(across) / Math.max(half, 1)) * ((long - 1) / 4));
          on = Math.abs(along) <= (long - 1) / 2 - inset;
          break;
        }
        case 'triangle':
          on = inTriangle(x, y, w, h, variant);
          break;
        case 'cross': {
          const aw = w >= 9 ? 2 : 1;
          const ah = h >= 9 ? 2 : 1;
          on = Math.abs(dx) <= aw || Math.abs(dy) <= ah;
          break;
        }
        case 'ell': {
          // one quarter of the box cut away, leaving arms at least 3 tiles wide
          const cw = w - Math.max(3, Math.ceil(w / 2));
          const ch = h - Math.max(3, Math.ceil(h / 2));
          const left = variant === 0 || variant === 3;
          const top = variant === 0 || variant === 1;
          on = !((left ? x < cw : x >= w - cw) && (top ? y < ch : y >= h - ch));
          break;
        }
        case 'ring': {
          const core = x >= 2 && x <= w - 3 && y >= 2 && y <= h - 3;
          const corner = variant === 1 && (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
          on = !core && !corner;
          break;
        }
        case 'pillared':
          on = !(PILLAR(x, w) && PILLAR(y, h));
          break;
        case 'octagon': {
          const c = Math.max(1, Math.floor(Math.min(w, h) / 3));
          const ex = Math.min(x, w - 1 - x);
          const ey = Math.min(y, h - 1 - y);
          on = ex + ey >= c;
          break;
        }
        case 'diamond':
          on = Math.abs(dx) / (w / 2) + Math.abs(dy) / (h / 2) <= 1;
          break;
      }
      if (on) m[y * w + x] = 1;
    }
  return m;
}

/** Whether a row or column of a pillared hall holds columns: every other line from the third, one tile clear of the walls. */
function PILLAR(v: number, n: number): boolean {
  const last = 2 + 2 * Math.floor((n - 5) / 2);
  return v >= 2 && v <= last && v % 2 === 0;
}

function inTriangle(x: number, y: number, w: number, h: number, v: number): boolean {
  if (v < 4) {
    // a stepped diagonal, one tile a row, from the corner opposite the right angle (two tiles at the tip)
    const fx = v === 1 || v === 2 ? w - 1 - x : x;
    const fy = v === 2 || v === 3 ? h - 1 - y : y;
    return fx + fy <= w;
  }
  // an apex: lay it out pointing north in a (long × short) box, then turn it
  const point = v - 4;
  const long = point % 2 === 0 ? w : h;
  const short = point % 2 === 0 ? h : w;
  let a = point % 2 === 0 ? x : y; // across the apex
  let b = point % 2 === 0 ? y : x; // from the apex to the base
  if (point === 2 || point === 1) b = short - 1 - b;
  if (point === 1 || point === 3) a = long - 1 - a;
  const inset = Math.floor(((short - 1 - b) * (long - 1)) / (2 * short));
  return a >= inset && a <= long - 1 - inset;
}

/**
 * The tiles a door may stand on, on side d (0 N, 1 E, 2 S, 3 W) of a shape: the outermost floor
 * tile of each line across that side, from the middle of the side outwards, with how many of its
 * two neighbours along the wall are floor too (2: a straight stretch of wall, the best place).
 */
export function sideTiles(mask: Uint8Array, w: number, h: number, d: number): Array<{ x: number; y: number; sides: number }> {
  const across = d === 0 || d === 2 ? w : h;
  const out: Array<{ x: number; y: number; sides: number }> = [];
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  for (let n = 0; n < across; n++) {
    const lane = Math.floor(across / 2) + (n % 2 ? -1 : 1) * Math.ceil(n / 2);
    if (lane < 0 || lane >= across) continue;
    // walk in from the side until the first floor tile
    const deep = d === 0 || d === 2 ? h : w;
    for (let k = 0; k < deep; k++) {
      const x = d === 1 ? w - 1 - k : d === 3 ? k : lane;
      const y = d === 2 ? h - 1 - k : d === 0 ? k : lane;
      if (!at(x, y)) continue;
      const sides = d === 0 || d === 2 ? Number(at(x - 1, y)) + Number(at(x + 1, y)) : Number(at(x, y - 1)) + Number(at(x, y + 1));
      out.push({ x, y, sides });
      break;
    }
  }
  return out;
}

/** The company's four start tiles: a 2×2 block of floor, away from the walls if it can be (roll: 0 to 1). */
export function startBlock(mask: Uint8Array, w: number, h: number, roll: number): [number, number] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const inner = (x: number, y: number) => at(x, y) && at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1);
  const fits: Array<[number, number]> = [];
  const loose: Array<[number, number]> = [];
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const block: Array<[number, number]> = [
        [x, y],
        [x + 1, y],
        [x, y + 1],
        [x + 1, y + 1],
      ];
      if (block.every(([bx, by]) => inner(bx, by))) fits.push([x, y]);
      else if (block.every(([bx, by]) => at(bx, by))) loose.push([x, y]);
    }
  const list = fits.length ? fits : loose;
  return list[Math.min(list.length - 1, Math.floor(roll * list.length))] ?? [0, 0];
}
