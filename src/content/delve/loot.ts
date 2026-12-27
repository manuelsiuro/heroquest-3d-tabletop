// The treasure of a delve floor: gives each chest the generator placed a kind (by its room's theme
// and the depth) and fills it from the depth's loot tables, adds heaps of loot and weapon racks to
// search, and now and then a treasure vault (a room behind a single door holding several chests).
// It reads the finished floor (map letters, furniture, doors…), so it works whatever shape the rooms
// have, and draws from its own random stream, so the rest of the floor stays as it was.

import { CHEST_DEPTH_SHIFT, CHEST_KINDS_OF, CHEST_LOOT, DELVE_TREASURE, RACK_ITEMS, consumableTable, valuableTable } from '../chests';
import { DX, DY, type ChestDef, type ChestKind, type ConsumableId, type QuestDef, type Theme, type ValuableId } from '../../engine/types';
import { rng } from '../../lib/math';
import { doorTiles, occupancy, roomStaysOpen } from './grid';
import { floorRand, STREAM, type DelveSpec } from './spec';
import { pick, type Rand } from '../../lib/draw';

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
 * Dresses floor `q` (in place) with its treasure. Returns the room letters of its vaults: the
 * doors (./doors.ts, which runs next) try their first lock on a vault's one door.
 */
export function dressLoot(q: QuestDef, spec: DelveSpec, attempt: number, depth: number): string[] {
  const r = floorRand(spec, attempt, STREAM.loot);
  const H = q.map.length;
  const W = q.map[0].length;
  const roomOf = (i: number) => q.map[Math.floor(i / W)][i % W];
  const isRoom = (c: string) => c !== '#' && c !== '.';

  // what stands where: `taken` holds anything (both sides of every door too), `solid` what nobody can stand on
  const { taken, solid, doorway } = occupancy(q, W, H);
  for (let i = 0; i < W * H; i++) taken[i] |= doorway[i];
  // how many doors open into each room
  const doorsOf = new Map<string, number>();
  for (const d of q.doors)
    for (const i of doorTiles(d, W)) {
      const c = q.map[Math.floor(i / W)]?.[i % W];
      if (c && isRoom(c)) doorsOf.set(c, (doorsOf.get(c) ?? 0) + 1);
    }

  // the rooms, by letter
  const rooms = new Map<string, number[]>();
  for (let i = 0; i < W * H; i++) {
    const c = roomOf(i);
    if (isRoom(c)) (rooms.get(c) ?? rooms.set(c, []).get(c)!).push(i);
  }
  const onWall = (i: number) => {
    const x = i % W;
    const y = (i - x) / W;
    return [0, 1, 2, 3].some((d) => q.map[y + DY[d]]?.[x + DX[d]] !== roomOf(i));
  };
  /** Whether room c's free tiles stay in one piece with `i` filled, and every solid tile keeps a free neighbour. */
  const staysOpen = (c: string, i: number) => roomStaysOpen(rooms.get(c)!, W, solid, [i]);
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

  // the company's room and the stair's (or the master's) room hold no extra treasure (on a throne
  // floor many rooms are throne rooms: the master's is the one it stands in)
  const startRoom = roomOf(q.start[0][1] * W + q.start[0][0]);
  const boss = q.monsters.find((m) => m.boss);
  const exitRoom = q.exit ? roomOf(q.exit[1] * W + q.exit[0]) : boss ? roomOf(boss.y * W + boss.x) : '';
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
