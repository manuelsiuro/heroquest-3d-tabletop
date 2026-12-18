// Builds one floor of a delve from a seed: rooms scattered over a big grid, joined by
// corridors (a spanning tree plus a few loops, some through secret doors), dressed with
// furniture by room theme, then filled with monsters, chests, traps, terrain and pieces.
// The result is an ordinary QuestDef: the rules, the renderer and the validator treat it
// like a written quest. The same id always gives the same floor.

import type { Biome, ChestDef, ConsumableId, DoorDef, FurnitureDef, FurnitureType, MonsterPlacement, MonsterType, PieceDef, QuestDef, Terrain, Theme, TrapDef } from '../../engine/types';
import { rng } from '../../lib/math';
import { dressLoot } from './loot';
import { DELVE_SIZES, delveId, type DelveSpec } from './spec';

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  ch: string;
  theme: Theme;
}

type Rand = () => number;

/** The settings floors are drawn from, from the first floor down (the last floor is always a throne hall). */
const DEPTHS: Biome[] = ['gate', 'catacomb', 'mine', 'forge', 'cavern', 'flooded'];

/** Room themes each setting uses, with weights. */
const THEMES_OF: Record<Biome, Array<[Theme, number]>> = {
  gate: [['hall', 3], ['cell', 2], ['crypt', 2], ['library', 1]],
  catacomb: [['crypt', 4], ['shrine', 2], ['cell', 1], ['hall', 1]],
  mine: [['forge', 2], ['cell', 2], ['hall', 2], ['crypt', 1]],
  forge: [['forge', 4], ['hall', 2], ['library', 1], ['cell', 1]],
  cavern: [['hall', 3], ['crypt', 2], ['flooded', 1], ['shrine', 1]],
  flooded: [['flooded', 4], ['crypt', 2], ['shrine', 1], ['hall', 1]],
  throne: [['throne', 1], ['hall', 3], ['library', 2], ['shrine', 2], ['crypt', 1]],
  graveyard: [['crypt', 1]],
  sunken: [['flooded', 1]],
  ruin: [['hall', 1]],
};

/** Furniture by room theme: [type, weight, length (1 or 2)]. */
const FURNITURE_OF: Record<Theme, Array<[FurnitureType, number, 1 | 2]>> = {
  crypt: [['sarcophagus', 4, 2], ['altar', 1, 1], ['brazier', 1, 1], ['pillar', 1, 1]],
  hall: [['table', 3, 2], ['pillar', 2, 1], ['brazier', 1, 1], ['weapon_rack', 2, 2]],
  library: [['bookcase', 5, 2], ['table', 2, 2], ['alchemy_bench', 1, 1]],
  forge: [['weapon_rack', 2, 2], ['alchemy_bench', 2, 1], ['brazier', 2, 1], ['table', 1, 2]],
  flooded: [['well', 1, 1], ['rubble', 2, 1], ['pillar', 2, 1]],
  shrine: [['altar', 3, 1], ['brazier', 2, 1], ['pillar', 1, 1]],
  cell: [['cage', 3, 1], ['rubble', 2, 1], ['table', 1, 2]],
  throne: [['pillar', 3, 1], ['brazier', 2, 1]],
};

/** Monster weights by depth (0: the first floor, then deeper). */
function monsterTable(depth: number): Array<[MonsterType, number]> {
  const d = Math.min(depth, 4);
  return [
    ['goblin', Math.max(0, 6 - d * 1.5)],
    ['orc', 3 + d * 0.5],
    ['skeleton', 3],
    ['hound', 1 + d * 0.5],
    ['cultist', d >= 1 ? 1 + d * 0.5 : 0],
    ['ghoul', d >= 1 ? 1 + d * 0.3 : 0],
    ['revenant', d >= 2 ? 0.6 + d * 0.3 : 0],
    ['sentinel', d >= 3 ? 0.4 : 0],
  ];
}

const pick = <T>(r: Rand, table: ReadonlyArray<readonly [T, number, ...unknown[]]>): T => {
  let roll = r() * table.reduce((t, row) => t + row[1], 0);
  for (const row of table) {
    roll -= row[1];
    if (roll < 0) return row[0];
  }
  return table[table.length - 1][0];
};

/** Room letters: plain letters first, then characters well past ASCII (a map may hold hundreds of rooms). */
const roomChar = (k: number) => (k < 26 ? String.fromCharCode(65 + k) : k < 52 ? String.fromCharCode(97 + k - 26) : String.fromCharCode(0x100 + k));

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const SIDE = ['N', 'E', 'S', 'W'] as const;

/** The setting of floor `floor` (0-based) of a delve. */
function delveBiome(spec: DelveSpec): Biome {
  if (spec.floor === spec.floors - 1 && spec.floors > 1) return 'throne';
  return DEPTHS[(spec.seed + spec.floor) % DEPTHS.length];
}

/** One floor of a delve. Throws if no valid floor came out of a few tries (a bug, caught by the tests). */
export function generateFloor(spec: DelveSpec, validate?: (q: QuestDef) => string[]): QuestDef {
  let last: string[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const q = build(spec, attempt);
    last = validate ? validate(q) : [];
    if (!last.length) return q;
  }
  throw new Error(`delve ${delveId(spec)}: no valid floor (${last.slice(0, 3).join('; ')})`);
}

function build(spec: DelveSpec, attempt: number): QuestDef {
  const size = DELVE_SIZES[spec.size];
  const W = size.w;
  const H = size.h;
  const r = rng(spec.seed * 7919 + spec.floor * 104729 + attempt * 31 + 17);
  const depth = spec.floor + size.depthBonus;
  const last = spec.floor === spec.floors - 1;
  const biome = delveBiome(spec);

  // ---- rooms
  const rooms: Room[] = [];
  const grid: number[] = new Array(W * H).fill(-1); // -1 rock, -2 corridor, k room
  const free = (x: number, y: number, w: number, h: number) => {
    for (let yy = y - 2; yy < y + h + 2; yy++) for (let xx = x - 2; xx < x + w + 2; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && grid[yy * W + xx] >= 0) return false;
    return true;
  };
  for (let tries = 0; tries < size.rooms * 40 && rooms.length < size.rooms; tries++) {
    // the first room holds the company: big enough for four and a little furniture
    const w = rooms.length === 0 ? 5 : 3 + Math.floor(r() * 6);
    const h = rooms.length === 0 ? 4 : 3 + Math.floor(r() * 5);
    const x = rooms.length === 0 ? 2 + Math.floor(r() * 4) : 1 + Math.floor(r() * (W - w - 2));
    const y = rooms.length === 0 ? 2 + Math.floor(r() * 4) : 1 + Math.floor(r() * (H - h - 2));
    if (!free(x, y, w, h)) continue;
    const k = rooms.length;
    const theme = k === 0 ? 'hall' : pick(r, THEMES_OF[biome]);
    rooms.push({ x, y, w, h, ch: roomChar(k), theme });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) grid[yy * W + xx] = k;
  }

  // ---- links: a spanning tree over the room centres, then a few loops
  const cx = (m: Room) => m.x + (m.w - 1) / 2;
  const cy = (m: Room) => m.y + (m.h - 1) / 2;
  const dist2 = (a: Room, b: Room) => (cx(a) - cx(b)) ** 2 + (cy(a) - cy(b)) ** 2;
  const links: Array<[number, number, boolean]> = [];
  {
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
  }

  // ---- corridors: from a doorway of one room to a doorway of the other through the rock
  const doors: DoorDef[] = [];
  const doorEdges = new Set<string>();
  const doorTiles = new Set<number>(); // corridor tiles that hold a door, and the room tiles behind them
  /** A doorway on the side of `m` facing (tx, ty): the room tile and the rock tile outside it. */
  const doorway = (m: Room, tx: number, ty: number): { inside: number; outside: number; d: number } | null => {
    const dx = tx - cx(m);
    const dy = ty - cy(m);
    const order = Math.abs(dx) > Math.abs(dy) ? [dx > 0 ? 1 : 3, dy > 0 ? 2 : 0] : [dy > 0 ? 2 : 0, dx > 0 ? 1 : 3];
    for (const d of [...order, (order[0] + 2) % 4]) {
      const along = d === 0 || d === 2 ? m.w : m.h;
      for (let n = 0; n < along; n++) {
        // from the middle of the side outwards, never a corner
        const off = Math.floor(along / 2) + (n % 2 ? -1 : 1) * Math.ceil(n / 2);
        if (off <= 0 || off >= along - 1) continue;
        const ix = d === 1 ? m.x + m.w - 1 : d === 3 ? m.x : m.x + off;
        const iy = d === 2 ? m.y + m.h - 1 : d === 0 ? m.y : m.y + off;
        const ox = ix + DX[d];
        const oy = iy + DY[d];
        if (ox < 1 || oy < 1 || ox >= W - 1 || oy >= H - 1 || grid[oy * W + ox] >= 0) continue;
        if (doorEdges.has(`${ox},${oy},${(d + 2) % 4}`)) continue;
        return { inside: iy * W + ix, outside: oy * W + ox, d: (d + 2) % 4 };
      }
    }
    return null;
  };
  const carve = (a: number, b: number): number[] | null => {
    // A* over rock and corridor (rooms are walls), corridors cheaper so paths merge
    const N = W * H;
    const g = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const bx = b % W;
    const by = (b - bx) / W;
    const heap = new MinHeap();
    g[a] = 0;
    heap.push(a, Math.abs((a % W) - bx) + Math.abs(Math.floor(a / W) - by));
    while (heap.size) {
      const cur = heap.pop();
      if (cur === b) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const x = cur % W;
      const y = (cur - x) / W;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
        const ni = ny * W + nx;
        if (grid[ni] >= 0 || closed[ni]) continue;
        // corridors already dug are cheaper (paths merge), turns dearer (straight runs)
        const turn = prev[cur] >= 0 && prev[cur] !== cur - DX[d] - DY[d] * W ? 0.4 : 0;
        const c = g[cur] + (grid[ni] === -2 ? 0.6 : 1) + turn + r() * 0.05;
        if (c >= g[ni]) continue;
        g[ni] = c;
        prev[ni] = cur;
        heap.push(ni, c + Math.abs(nx - bx) + Math.abs(ny - by));
      }
    }
    if (prev[b] < 0 && a !== b) return null;
    const path: number[] = [];
    for (let cur = b; cur !== -1; cur = prev[cur]) path.push(cur);
    return path;
  };
  const addDoor = (way: { inside: number; outside: number; d: number }, secret: boolean) => {
    const x = way.outside % W;
    const y = (way.outside - x) / W;
    doorEdges.add(`${x},${y},${way.d}`);
    doors.push({ x, y, d: SIDE[way.d], ...(secret ? { secret: true } : {}) });
    doorTiles.add(way.outside);
    doorTiles.add(way.inside);
  };
  for (const [ai, bi, secret] of links) {
    const A = rooms[ai];
    const B = rooms[bi];
    const wa = doorway(A, cx(B), cy(B));
    const wb = doorway(B, cx(A), cy(A));
    if (!wa || !wb) continue;
    const path = carve(wa.outside, wb.outside);
    if (!path) continue;
    for (const i of path) grid[i] = -2;
    addDoor(wa, secret);
    addDoor(wb, false);
  }

  // ---- the map, and what can be reached from the first room (a link that found no path leaves a room out)
  const region = (i: number) => grid[i];
  const reach = new Uint8Array(W * H);
  {
    const passEdge = new Set(doors.map((d) => `${d.x},${d.y},${SIDE.indexOf(d.d)}`));
    const crosses = (x: number, y: number, d: number) => {
      const nx = x + DX[d];
      const ny = y + DY[d];
      const a = region(y * W + x);
      const b = region(ny * W + nx);
      if (b === -1) return false;
      if (a === b) return true;
      return passEdge.has(`${x},${y},${d}`) || passEdge.has(`${nx},${ny},${(d + 2) % 4}`);
    };
    const start = rooms[0].y * W + rooms[0].x;
    const queue = [start];
    reach[start] = 1;
    while (queue.length) {
      const cur = queue.pop()!;
      const x = cur % W;
      const y = (cur - x) / W;
      for (let d = 0; d < 4; d++) {
        const ni = (y + DY[d]) * W + x + DX[d];
        if (reach[ni] || !crosses(x, y, d)) continue;
        reach[ni] = 1;
        queue.push(ni);
      }
    }
  }
  const live = rooms.map((m, k) => k === 0 || reach[m.y * W + m.x] === 1);

  // ---- the exit room: the room farthest from the start by walking
  const walk = new Int32Array(W * H).fill(-1);
  {
    const passEdge = new Set(doors.filter((d) => !d.secret).map((d) => `${d.x},${d.y},${SIDE.indexOf(d.d)}`));
    const start = rooms[0].y * W + rooms[0].x;
    const queue = [start];
    walk[start] = 0;
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      const x = cur % W;
      const y = (cur - x) / W;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        const ni = ny * W + nx;
        if (walk[ni] >= 0 || region(ni) === -1) continue;
        const same = region(cur) === region(ni);
        if (!same && !passEdge.has(`${x},${y},${d}`) && !passEdge.has(`${nx},${ny},${(d + 2) % 4}`)) continue;
        walk[ni] = walk[cur] + 1;
        queue.push(ni);
      }
    }
  }
  // the farthest room, or on a floor bigger than a company can cross before the tide rises too
  // high, the room nearest the size's walk (the rest of the floor is there for its treasure)
  let far = 0;
  rooms.forEach((m, k) => {
    if (k > 0 && live[k]) far = Math.max(far, walk[m.y * W + m.x]);
  });
  const aim = Math.min(far, size.exitWalk ?? far);
  let exitRoom = -1;
  rooms.forEach((m, k) => {
    if (k === 0 || !live[k]) return;
    const off = Math.abs(walk[m.y * W + m.x] - aim);
    if (exitRoom < 0 || off < Math.abs(walk[rooms[exitRoom].y * W + rooms[exitRoom].x] - aim)) exitRoom = k;
  });
  if (exitRoom < 0) exitRoom = 1;
  if (last) rooms[exitRoom].theme = 'throne';

  // ---- what stands on each tile
  const taken = new Uint8Array(W * H);
  const solid = new Uint8Array(W * H);
  const furniture: FurnitureDef[] = [];
  const chests: ChestDef[] = [];
  const monsters: MonsterPlacement[] = [];
  const traps: TrapDef[] = [];
  const terrain: NonNullable<QuestDef['terrain']> = [];
  const pieces: PieceDef[] = [];
  const roomTiles = (m: Room) => {
    const out: number[] = [];
    for (let yy = m.y; yy < m.y + m.h; yy++) for (let xx = m.x; xx < m.x + m.w; xx++) out.push(yy * W + xx);
    return out;
  };
  /** Whether the free tiles of room m stay in one piece with `extra` filled (so nothing walls off a door). */
  const staysOpen = (m: Room, extra: number[]) => {
    const block = new Set(extra);
    const tiles = roomTiles(m).filter((i) => !solid[i] && !block.has(i));
    if (!tiles.length) return false;
    const set = new Set(tiles);
    const seen = new Set([tiles[0]]);
    const queue = [tiles[0]];
    while (queue.length) {
      const cur = queue.pop()!;
      const x = cur % W;
      const y = (cur - x) / W;
      for (let d = 0; d < 4; d++) {
        const ni = (y + DY[d]) * W + x + DX[d];
        if (set.has(ni) && !seen.has(ni)) {
          seen.add(ni);
          queue.push(ni);
        }
      }
    }
    if (seen.size !== set.size) return false;
    // every solid tile of the room keeps a free neighbour (a brazier or a chest stays usable)
    for (const i of roomTiles(m)) {
      if (!solid[i] && !block.has(i)) continue;
      const x = i % W;
      const y = (i - x) / W;
      if (![0, 1, 2, 3].some((d) => set.has((y + DY[d]) * W + x + DX[d]))) return false;
    }
    return true;
  };
  const onWall = (m: Room, x: number, y: number) => x === m.x || y === m.y || x === m.x + m.w - 1 || y === m.y + m.h - 1;

  // the company's start: a 2×2 block in the first room
  const s0 = rooms[0];
  const sx = s0.x + 1 + Math.floor(r() * (s0.w - 3));
  const sy = s0.y + 1 + Math.floor(r() * (s0.h - 3));
  const start: Array<[number, number]> = [
    [sx, sy],
    [sx + 1, sy],
    [sx, sy + 1],
    [sx + 1, sy + 1],
  ];
  for (const [x, y] of start) taken[y * W + x] = 1;

  // the exit: a stair against the far wall of the exit room, away from its doors
  const E = rooms[exitRoom];
  let exit: [number, number] | undefined;
  {
    const options = roomTiles(E).filter((i) => !doorTiles.has(i) && onWall(E, i % W, Math.floor(i / W)));
    options.sort((a, b) => walk[b] - walk[a]);
    const i = options[0] ?? E.y * W + E.x + 1;
    exit = [i % W, Math.floor(i / W)];
    taken[i] = 1;
  }

  // furniture against the walls, never in a doorway, never cutting the room in two
  rooms.forEach((m, k) => {
    if (!live[k]) return;
    const want = Math.max(k === 0 ? 1 : 0, Math.round((m.w * m.h) / 11 + r() * 1.5));
    const table = FURNITURE_OF[m.theme];
    for (let n = 0, tries = 0; n < want && tries < want * 12; tries++) {
      const choice = pick(r, table);
      const [type, , len] = table.find((row) => row[0] === choice)!;
      const x = m.x + Math.floor(r() * m.w);
      const y = m.y + Math.floor(r() * m.h);
      if (!onWall(m, x, y)) continue;
      // a long piece runs along the wall it stands against
      const along = y === m.y || y === m.y + m.h - 1;
      const tiles = len === 2 ? [y * W + x, along ? y * W + x + 1 : (y + 1) * W + x] : [y * W + x];
      if (len === 2 && (along ? x + 1 >= m.x + m.w : y + 1 >= m.y + m.h)) continue;
      if (tiles.some((i) => taken[i] || doorTiles.has(i) || grid[i] !== k)) continue;
      if (!staysOpen(m, tiles)) continue;
      const rot: 0 | 1 | 2 | 3 = along ? (y === m.y ? 0 : 2) : x === m.x ? 1 : 3;
      furniture.push(len === 2 ? (along ? { type, x, y, w: 2, rot } : { type, x, y, h: 2, rot: 1 }) : { type, x, y, rot });
      for (const i of tiles) {
        taken[i] = 1;
        solid[i] = 1;
      }
      n++;
    }
  });

  // chests: about one room in three, against a wall
  const consumables: ConsumableId[] = ['draught', 'draught', 'holy_water', 'fire_flask', 'smoke_bomb', 'trap_kit', 'lantern_oil'];
  rooms.forEach((m, k) => {
    if (k === 0 || !live[k] || r() > 0.35) return;
    for (let tries = 0; tries < 20; tries++) {
      const x = m.x + Math.floor(r() * m.w);
      const y = m.y + Math.floor(r() * m.h);
      const i = y * W + x;
      if (!onWall(m, x, y) || taken[i] || doorTiles.has(i) || !staysOpen(m, [i])) continue;
      const gold = 20 + Math.floor(r() * 40) + depth * 15;
      chests.push({ x, y, gold, ...(r() < 0.4 ? { items: [consumables[Math.floor(r() * consumables.length)]] } : {}), ...(r() < 0.2 ? { trap: 1 + Math.floor(r() * 2) } : {}) });
      taken[i] = 1;
      solid[i] = 1;
      break;
    }
  });

  // terrain: water in flooded rooms, embers in forges, rubble here and there
  const ground = (m: Room, type: Terrain, n: number) => {
    for (let c = 0, tries = 0; c < n && tries < n * 8; tries++) {
      const x = m.x + Math.floor(r() * m.w);
      const y = m.y + Math.floor(r() * m.h);
      const i = y * W + x;
      if (taken[i] || doorTiles.has(i)) continue;
      terrain.push({ type, x, y });
      taken[i] = 1;
      c++;
    }
  };
  rooms.forEach((m, k) => {
    if (k === 0 || !live[k]) return;
    const area = m.w * m.h;
    if (m.theme === 'flooded') ground(m, 'water', Math.round(area * 0.3));
    else if (m.theme === 'forge' && r() < 0.6) ground(m, 'embers', 1 + Math.floor(r() * 2));
    else if (r() < 0.25) ground(m, 'rubble', 1 + Math.floor(r() * 3));
    if (depth >= 2 && r() < 0.12) ground(m, 'dark', 2 + Math.floor(r() * 3));
  });

  // pieces: powder barrels in forges and halls, a chandelier over the middle of a big hall
  rooms.forEach((m, k) => {
    if (k === 0 || !live[k]) return;
    if ((m.theme === 'forge' || m.theme === 'hall') && r() < 0.3) {
      for (let tries = 0; tries < 10; tries++) {
        const x = m.x + Math.floor(r() * m.w);
        const y = m.y + Math.floor(r() * m.h);
        const i = y * W + x;
        if (taken[i] || doorTiles.has(i) || !staysOpen(m, [i])) continue;
        pieces.push({ type: 'barrel', x, y });
        taken[i] = 1;
        solid[i] = 1;
        break;
      }
    }
    if ((m.theme === 'hall' || m.theme === 'throne') && m.w >= 5 && m.h >= 5 && r() < 0.4) {
      const x = m.x + Math.floor(m.w / 2);
      const y = m.y + Math.floor(m.h / 2);
      const i = y * W + x;
      if (!taken[i]) {
        pieces.push({ type: 'chandelier', x, y });
        taken[i] = 1;
      }
    }
  });

  // monsters: a band in every room but the first, more the deeper; a few in the corridors
  const table = monsterTable(depth);
  const spot = (m: Room | null, tries = 20): number => {
    for (let t = 0; t < tries; t++) {
      const i = m ? (m.y + Math.floor(r() * m.h)) * W + m.x + Math.floor(r() * m.w) : Math.floor(r() * W * H);
      if (m ? grid[i] !== rooms.indexOf(m) : grid[i] !== -2) continue;
      if (taken[i]) continue;
      return i;
    }
    return -1;
  };
  rooms.forEach((m, k) => {
    if (k === 0 || !live[k]) return;
    const area = m.w * m.h;
    const n = Math.max(1, Math.min(5, Math.round((area / 12) * (0.6 + depth * 0.12) + r() * 0.6)));
    for (let c = 0; c < n; c++) {
      const i = spot(m);
      if (i < 0) break;
      monsters.push({ type: pick(r, table), x: i % W, y: Math.floor(i / W) });
      taken[i] = 1;
    }
  });
  let corridor = 0;
  for (let i = 0; i < W * H; i++) if (grid[i] === -2 && reach[i]) corridor++;
  for (let c = Math.round(corridor / 60); c > 0; c--) {
    const i = spot(null, 60);
    if (i < 0 || !reach[i]) continue;
    monsters.push({ type: r() < 0.5 ? 'hound' : 'goblin', x: i % W, y: Math.floor(i / W) });
    taken[i] = 1;
  }
  // the last floor's master waits by the far wall of the throne hall
  if (last) {
    const i = spot(E, 60);
    if (i >= 0) {
      monsters.push({ id: 'deep_warden', type: 'revenant', x: i % W, y: Math.floor(i / W), name: 'boss.deepWarden', boss: true, body: 5, atk: 4, def: 3, phase2At: 2, phase2Summon: ['skeleton'] });
      taken[i] = 1;
    }
  }

  // traps in the corridors and a few rooms
  const trapTypes: TrapDef['type'][] = ['pit', 'spear', 'glyph'];
  for (let c = Math.round(corridor / 30) + Math.round(rooms.length / 5); c > 0; c--) {
    const i = r() < 0.6 ? spot(null, 60) : spot(rooms[1 + Math.floor(r() * (rooms.length - 1))] ?? null);
    if (i < 0 || doorTiles.has(i) || !reach[i]) continue;
    traps.push({ x: i % W, y: Math.floor(i / W), type: trapTypes[Math.floor(r() * 3)] });
    taken[i] = 1;
  }

  // ---- out: rooms left without a way in are filled back with rock
  const map: string[] = [];
  const themes: Record<string, Theme> = {};
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const g = grid[y * W + x];
      row += g === -2 ? (reach[y * W + x] ? '.' : '#') : g >= 0 && live[g] ? rooms[g].ch : '#';
    }
    map.push(row);
  }
  rooms.forEach((m, k) => {
    if (live[k]) themes[m.ch] = m.theme;
  });
  const reached = (x: number, y: number) => reach[y * W + x] === 1;
  const quest: QuestDef = {
    id: delveId(spec),
    order: Math.min(8, 1 + depth * 2),
    map,
    themes,
    biome,
    start,
    exit: last ? undefined : exit,
    doors: doors.filter((d) => reached(d.x, d.y)),
    monsters: monsters.filter((m) => reached(m.x, m.y)),
    chests: chests.filter((c) => reached(c.x, c.y)),
    furniture: furniture.filter((f) => reached(f.x, f.y)),
    traps,
    terrain: terrain.filter((t) => reached(t.x, t.y)),
    pieces: pieces.filter((p) => reached(p.x, p.y)),
    objective: last ? { kind: 'slay', target: 'deep_warden' } : { kind: 'escape' },
    wanderer: depth >= 2 ? 'orc' : 'goblin',
    reward: last ? 150 + 60 * spec.floors : 60 + 30 * depth,
  };
  // ---- treasure: chest kinds and their loot by depth, heaps, weapon racks, vaults (./loot.ts, its own random stream)
  dressLoot(quest, spec, attempt, depth);
  return quest;
}

/** A binary heap of tile indices by priority (the corridor search on big maps). */
class MinHeap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, key: number) {
    const it = this.items;
    const ks = this.keys;
    let i = it.length;
    it.push(item);
    ks.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (ks[p] <= key) break;
      it[i] = it[p];
      ks[i] = ks[p];
      i = p;
    }
    it[i] = item;
    ks[i] = key;
  }
  pop(): number {
    const it = this.items;
    const ks = this.keys;
    const top = it[0];
    const item = it.pop()!;
    const key = ks.pop()!;
    const n = it.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && ks[c + 1] < ks[c]) c++;
        if (ks[c] >= key) break;
        it[i] = it[c];
        ks[i] = ks[c];
        i = c;
      }
      it[i] = item;
      ks[i] = key;
    }
    return top;
  }
}
