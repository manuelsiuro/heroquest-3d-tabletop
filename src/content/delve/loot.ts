// The treasure of a delve floor: gives each chest the generator placed a kind (by its room's theme
// and the depth) and fills it from the depth's loot tables, adds heaps of loot and weapon racks to
// search, and now and then a treasure vault (a room behind a single door holding several chests).
// It reads the finished floor (map letters, furniture, doors…), so it works whatever shape the rooms
// have, and draws from its own random stream, so the rest of the floor stays as it was.

import { CHEST_DEPTH_SHIFT, CHEST_KINDS_OF, CHEST_LOOT, DELVE_TREASURE, RACK_ITEMS, consumableTable, valuableTable } from '../delveLoot';
import { SOLID_PIECE } from '../pieces';
import type { ChestDef, ChestKind, ConsumableId, QuestDef, Theme, ValuableId } from '../../engine/types';
import { rng } from '../../lib/math';
import type { DelveSpec } from './spec';

type Rand = () => number;

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const SIDE = { N: 0, E: 1, S: 2, W: 3 } as const;

const pick = <T>(r: Rand, table: ReadonlyArray<readonly [T, number]>): T => {
  let roll = r() * table.reduce((t, row) => t + row[1], 0);
  for (const row of table) {
    roll -= row[1];
    if (roll < 0) return row[0];
  }
  return table[table.length - 1][0];
};

/** The kind of chest a room of this theme holds at this depth. */
function chestKindFor(theme: Theme, depth: number, r: Rand): ChestKind {
  return pick(
    r,
    CHEST_KINDS_OF[theme].map(([k, w]) => [k, Math.max(0.2, w + (CHEST_DEPTH_SHIFT[k] ?? 0) * depth)] as [ChestKind, number]),
  );
}

/** A chest of a kind at (x, y), filled from the depth's tables. `vault`: one more valuable. */
export function fillChest(kind: ChestKind, x: number, y: number, depth: number, r: Rand, vault = false): ChestDef {
  const L = CHEST_LOOT[kind];
  const gold = L.gold[1] > 0 ? Math.round(L.gold[0] + r() * (L.gold[1] - L.gold[0])) + L.goldDepth * depth : 0;
  const items: ConsumableId[] = [];
  const table = kind === 'rack' ? RACK_ITEMS : consumableTable(depth);
  if (r() < L.item) items.push(pick(r, table));
  if (L.item2 && r() < L.item2) items.push(pick(r, table));
  const valuables: ValuableId[] = [];
  if (r() < L.gem) valuables.push(pick(r, valuableTable(depth)));
  if (L.gem2 && r() < L.gem2) valuables.push(pick(r, valuableTable(depth)));
  if (vault) valuables.push(pick(r, valuableTable(depth + 1)));
  const trap = L.trap ? L.trap + (depth >= (L.trapDeeper ?? 99) ? 1 : 0) : 0;
  const trinket = vault ? kind === 'ornate' : L.trinket !== undefined && r() < L.trinket + (L.trinketDepth ?? 0) * depth;
  return {
    x,
    y,
    gold,
    kind,
    ...(items.length ? { items } : {}),
    ...(valuables.length ? { valuables } : {}),
    ...(trap ? { trap } : {}),
    ...(kind === 'strongbox' ? { locked: true } : {}),
    ...(kind === 'rack' ? { gear: true } : {}),
    ...(trinket ? { trinket: true } : {}),
  };
}

/**
 * Dresses floor `q` (in place) with its treasure. Returns the room letters of its vaults.
 * TODO(integrate): the doors track may lock a vault's one door (its key elsewhere on the floor).
 */
export function dressLoot(q: QuestDef, spec: DelveSpec, attempt: number, depth: number): string[] {
  const r = rng(spec.seed * 7919 + spec.floor * 104729 + attempt * 31 + 5003);
  const H = q.map.length;
  const W = q.map[0].length;
  const ch = (i: number) => q.map[Math.floor(i / W)][i % W];
  const isRoom = (c: string) => c !== '#' && c !== '.';

  // what stands where: `taken` holds anything, `solid` what nobody can stand on
  const taken = new Uint8Array(W * H);
  const solid = new Uint8Array(W * H);
  const take = (x: number, y: number, isSolid = false) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    taken[y * W + x] = 1;
    if (isSolid) solid[y * W + x] = 1;
  };
  for (const f of q.furniture) for (let dy = 0; dy < (f.h ?? 1); dy++) for (let dx = 0; dx < (f.w ?? 1); dx++) take(f.x + dx, f.y + dy, true);
  for (const c of q.chests) take(c.x, c.y, true);
  for (const p of q.pieces ?? []) for (const [x, y] of p.tiles ?? [[p.x, p.y]]) take(x, y, SOLID_PIECE[p.type]);
  for (const p of q.props ?? []) take(p.x, p.y, true);
  for (const t of q.terrain ?? []) for (let dy = 0; dy < (t.h ?? 1); dy++) for (let dx = 0; dx < (t.w ?? 1); dx++) take(t.x + dx, t.y + dy, t.type === 'chasm');
  for (const m of q.monsters) take(m.x, m.y);
  for (const t of q.traps) take(t.x, t.y);
  for (const [x, y] of q.start) take(x, y);
  if (q.exit) take(q.exit[0], q.exit[1]);
  if (q.companion) take(q.companion.x, q.companion.y);
  // both sides of every door stay clear
  const doorsOf = new Map<string, number>();
  for (const d of q.doors) {
    const k = SIDE[d.d];
    for (const [x, y] of [
      [d.x, d.y],
      [d.x + DX[k], d.y + DY[k]],
    ]) {
      take(x, y);
      const c = q.map[y]?.[x];
      if (c && isRoom(c)) doorsOf.set(c, (doorsOf.get(c) ?? 0) + 1);
    }
  }

  // the rooms, by letter
  const rooms = new Map<string, number[]>();
  for (let i = 0; i < W * H; i++) {
    const c = ch(i);
    if (isRoom(c)) (rooms.get(c) ?? rooms.set(c, []).get(c)!).push(i);
  }
  const roomOf = (i: number) => ch(i);
  const onWall = (i: number) => {
    const x = i % W;
    const y = (i - x) / W;
    return [0, 1, 2, 3].some((d) => q.map[y + DY[d]]?.[x + DX[d]] !== ch(i));
  };
  /** Whether room c's free tiles stay in one piece with `i` filled, and every solid tile keeps a free neighbour. */
  const staysOpen = (c: string, i: number) => {
    const tiles = rooms.get(c)!;
    const free = new Set(tiles.filter((k) => !solid[k] && k !== i));
    if (!free.size) return false;
    const first = free.values().next().value!;
    const seen = new Set([first]);
    const queue = [first];
    while (queue.length) {
      const cur = queue.pop()!;
      for (let d = 0; d < 4; d++) {
        const n = cur + DY[d] * W + DX[d];
        if (free.has(n) && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (seen.size !== free.size) return false;
    return tiles.every((k) => (!solid[k] && k !== i) || [0, 1, 2, 3].some((d) => free.has(k + DY[d] * W + DX[d])));
  };
  /** A free wall tile of room c a chest may stand on (-1: none after a few tries). */
  const wallSpot = (c: string) => {
    const tiles = rooms.get(c)!;
    for (let tries = 0; tries < 24; tries++) {
      const i = tiles[Math.floor(r() * tiles.length)];
      if (taken[i] || !onWall(i) || !staysOpen(c, i)) continue;
      return i;
    }
    return -1;
  };
  const put = (kind: ChestKind, c: string, vault = false) => {
    const i = wallSpot(c);
    if (i < 0) return false;
    q.chests.push(fillChest(kind, i % W, Math.floor(i / W), depth, r, vault));
    taken[i] = 1;
    solid[i] = 1;
    return true;
  };

  // the generator's chests take the kind their room favours, and their loot from the depth
  // (a relic stays as it is; a side quest's vault chest keeps its reward, as an ornate chest)
  const sideVault = new Set((q.sidequests ?? []).filter((sq) => sq.kind === 'braziers').map((sq) => `${sq.x},${sq.y}`));
  q.chests = q.chests.map((c) =>
    c.relic ? c : sideVault.has(`${c.x},${c.y}`) ? { ...c, kind: 'ornate' } : fillChest(chestKindFor(q.themes[roomOf(c.y * W + c.x)] ?? 'hall', depth, r), c.x, c.y, depth, r),
  );

  // the company's room and the stair's (or the master's) room hold no extra treasure
  const startRoom = roomOf(q.start[0][1] * W + q.start[0][0]);
  const exitRoom = q.exit ? roomOf(q.exit[1] * W + q.exit[0]) : (Object.keys(q.themes).find((c) => q.themes[c] === 'throne') ?? '');
  const letters = [...rooms.keys()].filter((c) => c !== startRoom && c !== exitRoom);

  // heaps of loot and weapon racks to search
  for (const c of letters) {
    if (r() > DELVE_TREASURE.extra) continue;
    const theme = q.themes[c];
    put(theme === 'hall' || theme === 'forge' || theme === 'throne' ? 'rack' : 'pile', c);
  }

  // now and then a vault: a room behind one door, holding several chests (an ornate one offers a trinket)
  const vaults: string[] = [];
  let want = 0;
  const chance = DELVE_TREASURE.vault + DELVE_TREASURE.vaultPerRooms * Math.max(0, rooms.size - 16);
  for (let k = 0; k < DELVE_TREASURE.vaultsMax; k++) if (r() < chance - k) want++;
  const candidates = letters.filter((c) => doorsOf.get(c) === 1 && rooms.get(c)!.length >= 9);
  while (want-- > 0 && candidates.length) {
    const c = candidates.splice(Math.floor(r() * candidates.length), 1)[0];
    const [lo, hi] = DELVE_TREASURE.vaultChests;
    const n = lo + Math.floor(r() * (hi - lo + 1));
    const kinds: ChestKind[] = ['ornate', 'strongbox', 'pile', 'ornate', 'small'];
    let placed = 0;
    for (let j = 0; j < n; j++) if (put(kinds[j], c, true)) placed++;
    if (placed) vaults.push(c);
  }
  return vaults;
}

/** What `n` chests of a kind (or `drop`: a slain foe's consumable) at a depth hold, added up (the developer tool's table roll). */
export function rollLootTable(kind: ChestKind | 'drop', depth: number, n: number, seed = 1) {
  const r = rng(seed * 104729 + depth * 31 + n);
  const out = { gold: 0, items: {} as Partial<Record<ConsumableId, number>>, valuables: {} as Partial<Record<ValuableId, number>>, traps: 0, trinkets: 0 };
  for (let i = 0; i < n; i++) {
    if (kind === 'drop') {
      const it = pick(r, consumableTable(depth));
      out.items[it] = (out.items[it] ?? 0) + 1;
      continue;
    }
    const c = fillChest(kind, 0, 0, depth, r);
    out.gold += c.gold;
    for (const it of c.items ?? []) out.items[it] = (out.items[it] ?? 0) + 1;
    for (const v of c.valuables ?? []) out.valuables[v] = (out.valuables[v] ?? 0) + 1;
    if (c.trap) out.traps++;
    if (c.trinket) out.trinkets++;
  }
  return out;
}
