// The doors and secrets of a delve floor, laid over a floor already built: small secret rooms
// holding a cache (behind a secret door, an illusory wall, or a hidden passage that a sconce in
// the next room opens), locked doors with their key (on the floor, in a chest or carried by a
// monster, always somewhere the company reaches without passing that door), rune-sealed doors
// with the rune stone that opens them, stuck doors to break down, and faint signs (a draught,
// cracks) on some secret doors. Its own random stream, so the rest of the floor is the same with
// or without it.

import { buildBoard, EDGE_OPEN, EDGE_WALL, type Board } from '../../engine/board';
import { progressReach, questGround } from '../../engine/validate';
import { DX, DY, KEY_COLORS, type ChestDef, type ConsumableId, type DoorDef, type KeyColor, type KeyDef, type PieceDef, type QuestDef, type Theme } from '../../engine/types';
import { rng } from '../../lib/math';
import { DELVE_SIZES, type DelveSize, type DelveSpec } from './spec';

type Rand = () => number;

/** How many of each a floor tries for, by size. */
const DOOR_WORKS: Record<DelveSize, { secretRooms: number; locks: number; seals: number; stuck: number }> = {
  long: { secretRooms: 2, locks: 1, seals: 1, stuck: 1 },
  vast: { secretRooms: 3, locks: 2, seals: 1, stuck: 2 },
  huge: { secretRooms: 5, locks: 3, seals: 2, stuck: 3 },
  stress: { secretRooms: 6, locks: 3, seals: 3, stuck: 3 },
  colossal: { secretRooms: 12, locks: 3, seals: 4, stuck: 6 },
  shapes: { secretRooms: 3, locks: 2, seals: 1, stuck: 2 },
};

/** Chances: a secret room's way in is an illusory wall, or a hidden passage (its switch a sconce); a secret door shows a sign. */
const CHANCE = { illusory: 0.3, passage: 0.3, hint: 0.5, loopIllusory: 0.35, keyOnFloor: 0.45, keyInChest: 0.3 };

/** Secret room themes. */
const CACHE_THEMES: Theme[] = ['crypt', 'cell', 'library', 'shrine'];
const CACHE_ITEMS: ConsumableId[] = ['draught', 'holy_water', 'fire_flask', 'smoke_bomb', 'ember_scroll', 'lantern_oil'];
const SIDE = ['N', 'E', 'S', 'W'] as const;
/** Ordinary doors looked at for locks, seals or swelling. */
const TRIES = 40;

/**
 * One floor's doors and secrets, laid over the floor `q` (which it leaves alone). `vaults`: the
 * letters of the floor's treasure vaults (loot.ts); a vault's one door is the first a lock is tried on.
 */
export function withDoorWorks(q: QuestDef, spec: DelveSpec, attempt: number, vaults: string[] = []): QuestDef {
  const r = rng(spec.seed * 7919 + spec.floor * 104729 + attempt * 31 + 6007);
  const want = DOOR_WORKS[spec.size];
  const depth = spec.floor + DELVE_SIZES[spec.size].depthBonus;
  const out: QuestDef = {
    ...q,
    map: q.map.slice(),
    themes: { ...q.themes },
    ...(q.roomShapes ? { roomShapes: { ...q.roomShapes } } : {}),
    doors: q.doors.map((d) => ({ ...d })),
    chests: q.chests.map((c) => ({ ...c })),
    monsters: q.monsters.map((m) => ({ ...m })),
    pieces: (q.pieces ?? []).map((p) => ({ ...p })),
  };
  const keys: KeyDef[] = [];
  const W = q.map[0].length;
  const H = q.map.length;
  const occ = occupancy(out, W, H);

  addSecretRooms(out, r, want.secretRooms, depth, occ);
  const b = buildBoard(out);

  // the loops' secret doors: some are illusory walls; some secret doors show a sign
  for (const d of out.doors) {
    if (!d.secret || d.rune) continue;
    if (!d.illusory && r() < CHANCE.loopIllusory) d.illusory = true;
    if (r() < CHANCE.hint) d.hint = r() < 0.5 ? 'draught' : 'cracks';
  }

  const goal = goalTile(out, W);
  // a lock or a seal across the way on (or, now and then, guarding a side passage); on the last
  // floor the way to the warden stays clear, the fight there is enough
  const last = spec.floor === spec.floors - 1 && spec.floors > 1;
  const across = (reach: Uint8Array, side: number) => (last ? reach[goal] === 1 && r() < 0.5 : !reach[goal] || r() < side);
  // ordinary doors in a random order (a few dozen looked at, at most: each look is a walk over the floor)
  const plain = () =>
    shuffle(
      r,
      out.doors.map((_, i) => i).filter((i) => isPlain(out.doors[i])),
    ).slice(0, TRIES);
  const reachNow = () => progressReach({ ...out, keys }, b, questGround(out, b), false, true);
  const startRoom = b.region[out.start[0][1] * W + out.start[0][0]];

  // a treasure vault's door (either of its tiles in a vault room): locked whenever its key can lie outside
  const vaultDoor = (i: number) => {
    const d = out.doors[i];
    const k = SIDE.indexOf(d.d);
    return vaults.includes(q.map[d.y][d.x]) || vaults.includes(q.map[d.y + DY[k]]?.[d.x + DX[k]] ?? '#');
  };
  const vaultFirst = out.doors.map((_, i) => i).filter((i) => isPlain(out.doors[i]) && vaultDoor(i));

  // locked doors, one key colour each; the key on the side the company comes from
  let locks = 0;
  for (const i of [...vaultFirst, ...plain().filter((j) => !vaultFirst.includes(j))]) {
    if (locks >= Math.min(want.locks, KEY_COLORS.length)) break;
    const d = out.doors[i];
    const color = KEY_COLORS[locks];
    d.lock = color;
    const reach = reachNow().reach;
    const side = sideReached(d, reach, W);
    if (side !== 1 || !(vaultDoor(i) || across(reach, 0.3)) || !placeKey(out, keys, color, reach, b, occ, r, startRoom, nearSide(d, reach, W))) {
      delete d.lock;
      continue;
    }
    const after = reachNow();
    if (!after.reach[goal] || !after.keys.has(color)) {
      delete d.lock;
      takeKeyBack(out, keys, color);
      continue;
    }
    locks++;
  }

  // rune seals, each with its rune stone somewhere the company reaches first
  let seals = 0;
  for (const i of plain()) {
    if (seals >= want.seals) break;
    const d = out.doors[i];
    d.rune = true;
    const reach = reachNow().reach;
    const spot =
      sideReached(d, reach, W) === 1 && across(reach, 0.4) ? runestoneSpot(b, reach, occ, r, startRoom, out.start[0][1] * W + out.start[0][0], nearSide(d, reach, W)) : -1;
    if (spot < 0) {
      delete d.rune;
      continue;
    }
    const stone: PieceDef = { type: 'runestone', x: spot % W, y: Math.floor(spot / W), door: `d${i + 1}` };
    out.pieces!.push(stone);
    if (!reachNow().reach[goal]) {
      out.pieces!.pop();
      delete d.rune;
      continue;
    }
    occ.taken[spot] = 1;
    occ.solid[spot] = 1;
    seals++;
  }

  // swollen doors to break down
  let stuck = 0;
  for (const i of plain()) {
    if (stuck >= want.stuck) break;
    out.doors[i].stuck = true;
    stuck++;
  }

  if (keys.length) out.keys = keys;
  return out;
}

// ---------------------------------------------------------------- what stands where

interface Occupancy {
  /** Something stands or lies there (figures, objects, traps, terrain, the start, the stair). */
  taken: Uint8Array;
  /** Nobody stands there (furniture, chests, altars, solid pieces). */
  solid: Uint8Array;
  /** Either side of a door. */
  doorway: Uint8Array;
}

function occupancy(q: QuestDef, W: number, H: number): Occupancy {
  const o: Occupancy = { taken: new Uint8Array(W * H), solid: new Uint8Array(W * H), doorway: new Uint8Array(W * H) };
  const put = (x: number, y: number, solid = false) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    o.taken[y * W + x] = 1;
    if (solid) o.solid[y * W + x] = 1;
  };
  for (const [x, y] of q.start) put(x, y);
  if (q.exit) put(q.exit[0], q.exit[1]);
  for (const f of q.furniture) for (let dy = 0; dy < (f.h ?? 1); dy++) for (let dx = 0; dx < (f.w ?? 1); dx++) put(f.x + dx, f.y + dy, true);
  for (const c of q.chests) put(c.x, c.y, true);
  for (const p of q.props ?? []) put(p.x, p.y, true);
  for (const m of q.monsters) put(m.x, m.y);
  for (const t of q.traps) put(t.x, t.y);
  for (const t of q.terrain ?? []) for (let dy = 0; dy < (t.h ?? 1); dy++) for (let dx = 0; dx < (t.w ?? 1); dx++) put(t.x + dx, t.y + dy);
  for (const p of q.pieces ?? []) {
    for (const [x, y] of p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]) : [[p.x, p.y]]) put(x, y, p.type !== 'chandelier' && p.type !== 'bridge' && p.type !== 'sconce');
  }
  if (q.companion) put(q.companion.x, q.companion.y);
  for (const d of q.doors) markDoorway(o, d, W);
  return o;
}

function markDoorway(o: Occupancy, d: DoorDef, W: number) {
  const k = SIDE.indexOf(d.d);
  o.doorway[d.y * W + d.x] = 1;
  o.doorway[(d.y + DY[k]) * W + d.x + DX[k]] = 1;
}

/** An ordinary door: not secret, not a portcullis, nothing of this module's yet. */
const isPlain = (d: DoorDef) => !d.secret && !d.portcullis && d.lock === undefined && !d.stuck && !d.rune;

/** The tile the floor's goal stands on: the stair down, or the warden. */
function goalTile(q: QuestDef, W: number): number {
  if (q.exit) return q.exit[1] * W + q.exit[0];
  const o = q.objective;
  const m = o.kind === 'slay' ? q.monsters.find((mm) => mm.id === o.target) : undefined;
  return m ? m.y * W + m.x : q.start[0][1] * W + q.start[0][0];
}

/** The tile of a door's two that lies in `reach`. */
function nearSide(d: DoorDef, reach: Uint8Array, W: number): number {
  const k = SIDE.indexOf(d.d);
  return reach[d.y * W + d.x] ? d.y * W + d.x : (d.y + DY[k]) * W + d.x + DX[k];
}

/** How many of a door's two tiles lie in `reach` (1: the door stands between reached and not). */
function sideReached(d: DoorDef, reach: Uint8Array, W: number): number {
  const k = SIDE.indexOf(d.d);
  return reach[d.y * W + d.x] + reach[(d.y + DY[k]) * W + d.x + DX[k]];
}

function shuffle<T>(r: Rand, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Steps from the start to each reached tile (-1: not reached). */
function stepsIn(b: Board, reach: Uint8Array, from: number): Int32Array {
  const dist = new Int32Array(b.w * b.h).fill(-1);
  dist[from] = 0;
  const queue = [from];
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (let d = 0; d < 4; d++) {
      if (b.edge[i * 4 + d] === EDGE_WALL) continue;
      const j = i + DY[d] * b.w + DX[d];
      if (!reach[j] || dist[j] >= 0) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  return dist;
}

/** A key or a rune stone is this many steps out of the way from the start to its door, at least and at most. */
const DETOUR = [4, 20];

/** Steps out of the way a tile is, between the start and the door's reached tile `near` (-1: not reached). */
function detourOf(b: Board, reach: Uint8Array, start: number, near: number): (i: number) => number {
  const fromStart = stepsIn(b, reach, start);
  const fromDoor = stepsIn(b, reach, near);
  return (i) => (fromStart[i] < 0 || fromDoor[i] < 0 ? -1 : fromStart[i] + fromDoor[i] - fromStart[near]);
}

/**
 * Room tiles in `reach`, out of the start room, free for something to lie on, a side trip off the
 * way from the start to the door (`near`: its reached tile): a detour, not a trek back.
 */
function spotTiles(b: Board, reach: Uint8Array, occ: Occupancy, startRoom: number, detour: (i: number) => number, ok: (i: number) => boolean): number[] {
  const tiles: number[] = [];
  for (let i = 0; i < reach.length; i++) {
    if (!reach[i] || b.region[i] <= 0 || b.region[i] === startRoom || occ.taken[i] || occ.solid[i] || occ.doorway[i] || detour(i) < 0 || !ok(i)) continue;
    tiles.push(i);
  }
  const fair = tiles.filter((i) => detour(i) >= DETOUR[0] && detour(i) <= DETOUR[1]);
  if (fair.length) return fair;
  tiles.sort((a, c) => detour(a) - detour(c));
  return tiles.slice(0, Math.ceil(tiles.length / 3));
}

// ---------------------------------------------------------------- keys

/** Puts the key of `color` where `reach` (what the company reaches with the door locked) holds it. */
function placeKey(q: QuestDef, keys: KeyDef[], color: KeyColor, reach: Uint8Array, b: Board, occ: Occupancy, r: Rand, startRoom: number, near: number): boolean {
  const W = b.w;
  const start = q.start[0][1] * W + q.start[0][0];
  const roll = r();
  const detour = detourOf(b, reach, start, near);
  const aside = (i: number) => detour(i) >= 0 && detour(i) <= DETOUR[1];
  // a chest is opened from a reached tile next to it
  const touches = (i: number) => [0, 1, 2, 3].some((d) => b.edge[i * 4 + d] === EDGE_OPEN && aside(i + DY[d] * W + DX[d]));
  if (roll >= CHANCE.keyOnFloor && roll < CHANCE.keyOnFloor + CHANCE.keyInChest) {
    const chests = q.chests.filter((c) => !c.key && !c.relic && b.region[c.y * W + c.x] > 0 && b.region[c.y * W + c.x] !== startRoom && touches(c.y * W + c.x));
    if (chests.length) {
      chests[Math.floor(r() * chests.length)].key = color;
      return true;
    }
  }
  if (roll >= CHANCE.keyOnFloor + CHANCE.keyInChest) {
    const holders = q.monsters.filter((m) => !m.key && !m.boss && aside(m.y * W + m.x) && b.region[m.y * W + m.x] > 0 && b.region[m.y * W + m.x] !== startRoom);
    if (holders.length) {
      holders[Math.floor(r() * holders.length)].key = color;
      return true;
    }
  }
  const spots = spotTiles(b, reach, occ, startRoom, detour, () => true);
  if (!spots.length) return false;
  const i = spots[Math.floor(r() * spots.length)];
  keys.push({ key: color, x: i % W, y: Math.floor(i / W) });
  occ.taken[i] = 1;
  return true;
}

function takeKeyBack(q: QuestDef, keys: KeyDef[], color: KeyColor) {
  const k = keys.findIndex((kk) => kk.key === color);
  if (k >= 0) keys.splice(k, 1);
  for (const c of q.chests) if (c.key === color) delete c.key;
  for (const m of q.monsters) if (m.key === color) delete m.key;
}

// ---------------------------------------------------------------- rune stones

/** A tile for a rune stone: in a reached room, against nothing in the way, leaving the room in one piece. */
function runestoneSpot(b: Board, reach: Uint8Array, occ: Occupancy, r: Rand, startRoom: number, start: number, near: number): number {
  const tiles = spotTiles(b, reach, occ, startRoom, detourOf(b, reach, start, near), (i) => roomStaysOpen(b, occ, i));
  return tiles.length ? tiles[Math.floor(r() * tiles.length)] : -1;
}

/** Whether a room's free tiles stay one piece with tile `extra` filled, every solid tile keeping a free neighbour. */
function roomStaysOpen(b: Board, occ: Occupancy, extra: number): boolean {
  const room = b.roomTiles[b.region[extra]];
  const free = new Set(room.filter((i) => i !== extra && !occ.solid[i]));
  if (!free.size) return false;
  const first = free.values().next().value!;
  const seen = new Set([first]);
  const queue = [first];
  while (queue.length) {
    const cur = queue.pop()!;
    for (let d = 0; d < 4; d++) {
      const j = cur + DY[d] * b.w + DX[d];
      if (b.edge[cur * 4 + d] !== EDGE_WALL && free.has(j) && !seen.has(j)) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  if (seen.size !== free.size) return false;
  for (const i of room) {
    if (i !== extra && !occ.solid[i]) continue;
    if (![0, 1, 2, 3].some((d) => b.edge[i * 4 + d] !== EDGE_WALL && free.has(i + DY[d] * b.w + DX[d]))) return false;
  }
  return true;
}

// ---------------------------------------------------------------- secret rooms

/** A room letter no room of the map uses yet (well past the generator's own). */
function freshLetter(map: string[], used: Set<string>): string {
  if (!used.size) for (const row of map) for (const c of row) used.add(c);
  for (let k = 0x3400; ; k++) {
    const c = String.fromCharCode(k);
    if (!used.has(c)) {
      used.add(c);
      return c;
    }
  }
}

/**
 * Small rooms carved into the rock beside a room, reached only through a secret way: a secret
 * door, an illusory wall, or a hidden passage opened by a sconce in the room next to it. Each holds
 * a chest.
 */
function addSecretRooms(q: QuestDef, r: Rand, want: number, depth: number, occ: Occupancy) {
  const W = q.map[0].length;
  const H = q.map.length;
  const rows = q.map.map((row) => [...row]);
  const used = new Set<string>();
  let b = buildBoard(q);
  const startRoom = b.region[q.start[0][1] * W + q.start[0][0]];
  const rock = (x: number, y: number) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1 && rows[y][x] === '#';
  let made = 0;
  for (let tries = 0; tries < want * 30 && made < want; tries++) {
    const room = 1 + Math.floor(r() * (b.letters.length - 1));
    if (room === startRoom || !b.roomTiles[room]?.length) continue;
    const tiles = b.roomTiles[room];
    const t = tiles[Math.floor(r() * tiles.length)];
    const tx = t % W;
    const ty = Math.floor(t / W);
    const d = Math.floor(r() * 4);
    const nx = tx + DX[d];
    const ny = ty + DY[d];
    if (!rock(nx, ny) || occ.solid[t] || occ.taken[t] || occ.doorway[t]) continue;
    const w = 2 + Math.floor(r() * 2);
    const h = 2 + Math.floor(r() * 2);
    // the new room's rectangle, the tile behind the wall on its near side
    const x0 = d === 1 ? nx : d === 3 ? nx - w + 1 : nx - Math.floor(r() * w);
    const y0 = d === 2 ? ny : d === 0 ? ny - h + 1 : ny - Math.floor(r() * h);
    let fits = true;
    for (let y = y0 - 1; y <= y0 + h && fits; y++)
      for (let x = x0 - 1; x <= x0 + w && fits; x++) {
        const inRect = x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
        if (inRect) fits = rock(x, y);
        // around it only rock or the room it hides beside (never a corridor or another room)
        else if (x >= 0 && y >= 0 && x < W && y < H && rows[y][x] !== '#' && b.region[y * W + x] !== room) fits = false;
      }
    if (!fits) continue;
    const ch = freshLetter(q.map, used);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) rows[y][x] = ch;
    q.themes[ch] = CACHE_THEMES[Math.floor(r() * CACHE_THEMES.length)];
    // a secret room is a plain box (room shapes: roomShapes.ts)
    if (q.roomShapes) q.roomShapes[ch] = 'rect';
    const door: DoorDef = { x: tx, y: ty, d: SIDE[d], secret: true };
    const kind = r();
    if (kind < CHANCE.illusory) door.illusory = true;
    else if (kind < CHANCE.illusory + CHANCE.passage) {
      const spot = sconceSpot(b, room, t, occ, r);
      if (spot >= 0) {
        door.rune = true;
        q.pieces!.push({ type: 'sconce', x: spot % W, y: Math.floor(spot / W), door: `d${q.doors.length + 1}`, hidden: true });
        occ.taken[spot] = 1;
      }
    }
    if (!door.rune && r() < CHANCE.hint) door.hint = r() < 0.5 ? 'draught' : 'cracks';
    q.doors.push(door);
    markDoorway(occ, door, W);
    // the cache, on the tile farthest from the way in
    let far = -1;
    let farD = -1;
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        const dd = Math.abs(x - nx) + Math.abs(y - ny);
        if (dd > farD) {
          farD = dd;
          far = y * W + x;
        }
      }
    // an ornate chest (the loot track's kinds, content/delveLoot.ts) holding the cache
    const chest: ChestDef = { x: far % W, y: Math.floor(far / W), gold: 50 + depth * 20 + Math.floor(r() * 40), kind: 'ornate' };
    if (r() < 0.6) chest.items = [CACHE_ITEMS[Math.floor(r() * CACHE_ITEMS.length)]];
    q.chests.push(chest);
    occ.taken[far] = 1;
    occ.solid[far] = 1;
    q.map = rows.map((row) => row.join(''));
    b = buildBoard(q);
    made++;
  }
}

/** A wall tile of `room` (not the secret door's) for a sconce to hang over, free of anything else. */
function sconceSpot(b: Board, room: number, not: number, occ: Occupancy, r: Rand): number {
  const tiles = b.roomTiles[room].filter((i) => i !== not && !occ.taken[i] && !occ.solid[i] && !occ.doorway[i] && [0, 1, 2, 3].some((d) => b.edge[i * 4 + d] === EDGE_WALL));
  return tiles.length ? tiles[Math.floor(r() * tiles.length)] : -1;
}
