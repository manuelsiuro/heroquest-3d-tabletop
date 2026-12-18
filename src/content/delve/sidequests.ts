// A delve floor's side quests: after the floor is built, none, one or two are placed on it (more
// on deeper and bigger floors), each in rooms of its own, never in the way of the main goal:
// - rescue: a prisoner (the quest's companion) in a far room, guarded;
// - relic: a relic chest in one of the farthest rooms, guarded, now and then behind a secret door;
// - champion: a named elite in a room of its own;
// - braziers: three or four braziers spread over the floor, and a vault (a dead-end room whose only
//   door becomes a portcullis with no lever) holding a chest; lighting them all raises it.
// The side quests draw from their own random stream, so the rest of the floor stays as it was.

import { buildBoard, EDGE_WALL, furnitureTiles, type Board } from '../../engine/board';
import { DX, DY, SIDEQUEST_KINDS, type ChestDef, type MonsterPlacement, type QuestDef, type SidequestDef, type SidequestKind } from '../../engine/types';
import { hashStr, rng } from '../../lib/math';
import { MONSTERS } from '../monsters';
import { CAPTIVES, CHAMPION_TRAITS, CHAMPIONS, championTypes, guardType, SIDE_RELICS, SIDEQUEST, SIDEQUEST_REWARD, SIDEQUEST_SIZE_BONUS, SIDEQUEST_WEIGHT } from '../sidequests';
import { DELVE_SIZES, delveId, type DelveSpec } from './spec';

type Rand = () => number;

/** Side quests the developer tool asks for on a floor not made yet (its id), in place of the random draw. */
const FORCED = new Map<string, SidequestKind[]>();

/** The floor `id`, when it is first made, carries exactly these side quests (developer tool, tests). */
export function forceSidequests(id: string, kinds: SidequestKind[]) {
  FORCED.set(id, kinds.slice());
}

/** How many side quests a floor tries for: deeper and bigger floors more. */
export function sidequestCount(spec: DelveSpec, roll: number): number {
  const depth = spec.floor + DELVE_SIZES[spec.size].depthBonus;
  const expected = SIDEQUEST.countBase + SIDEQUEST.countPerDepth * depth + SIDEQUEST_SIZE_BONUS[spec.size];
  return Math.max(0, Math.min(SIDEQUEST.countMax, Math.floor(expected + roll)));
}

/** A room as the side quests see it: its tiles, its doors (indices in q.doors) and its walk from the start. */
interface RoomInfo {
  region: number;
  tiles: number[];
  doors: number[];
  dist: number;
}

/** What the placing shares: the board, what each tile holds, the rooms. */
interface Site {
  q: QuestDef;
  b: Board;
  r: Rand;
  depth: number;
  /** Something stands or lies there (figures, objects, terrain, the stair, a door's tiles). */
  taken: Uint8Array;
  /** Nobody can stand there (furniture, chests, solid pieces, the prisoner). */
  solid: Uint8Array;
  rooms: RoomInfo[];
  /** How far from the start (steps) a side quest's room may lie. */
  reach: number;
  /** Rooms a side quest already holds, and rooms closed off (the vault, a secret relic room). */
  used: Set<number>;
  sealed: Set<number>;
  /** The start's room and the stair's (or the warden's) room: never a side quest's. */
  avoid: Set<number>;
}

/** Adds side quests to a freshly built floor (changes `q`). `attempt` is the generator's retry. */
export function addSidequests(q: QuestDef, spec: DelveSpec, attempt: number) {
  const r = rng(spec.seed * 7919 + spec.floor * 104729 + attempt * 31 + 8209);
  const forced = FORCED.get(delveId(spec));
  const count = forced ? forced.length : sidequestCount(spec, r());
  if (!count) return;
  // the vault needs a dead-end room: the braziers choose first
  const kinds = (forced ?? drawKinds(r, count)).slice().sort((a, c) => Number(c === 'braziers') - Number(a === 'braziers'));
  const exitWalk = DELVE_SIZES[spec.size].exitWalk;
  const site = survey(q, r, spec.floor + DELVE_SIZES[spec.size].depthBonus, exitWalk ? exitWalk * SIDEQUEST.exitWalkReach : Infinity);
  const out: SidequestDef[] = [];
  for (const kind of kinds) {
    const def = PLACE[kind](site, `q${out.length + 1}`);
    if (def) out.push(def);
  }
  if (out.length) q.sidequests = out;
}

/** `n` different kinds, by weight. */
function drawKinds(r: Rand, n: number): SidequestKind[] {
  const left: SidequestKind[] = [...SIDEQUEST_KINDS];
  const out: SidequestKind[] = [];
  while (out.length < n && left.length) {
    let roll = r() * left.reduce((t, k) => t + SIDEQUEST_WEIGHT[k], 0);
    let k = left.length - 1;
    for (let i = 0; i < left.length; i++) {
      roll -= SIDEQUEST_WEIGHT[left[i]];
      if (roll < 0) {
        k = i;
        break;
      }
    }
    out.push(left.splice(k, 1)[0]);
  }
  return out;
}

function survey(q: QuestDef, r: Rand, depth: number, reach: number): Site {
  const b = buildBoard(q);
  const n = b.w * b.h;
  const taken = new Uint8Array(n);
  const solid = new Uint8Array(n);
  const at = (x: number, y: number) => y * b.w + x;
  for (const [x, y] of q.start) taken[at(x, y)] = 1;
  if (q.exit) taken[at(q.exit[0], q.exit[1])] = 1;
  for (const m of q.monsters) taken[at(m.x, m.y)] = 1;
  for (const t of q.traps) taken[at(t.x, t.y)] = 1;
  for (const t of q.terrain ?? []) for (const [x, y] of furnitureTiles(t)) taken[at(x, y)] = 1;
  for (const f of q.furniture)
    for (const [x, y] of furnitureTiles(f)) {
      taken[at(x, y)] = 1;
      solid[at(x, y)] = 1;
    }
  for (const c of q.chests) taken[at(c.x, c.y)] = solid[at(c.x, c.y)] = 1;
  for (const p of q.props ?? []) taken[at(p.x, p.y)] = solid[at(p.x, p.y)] = 1;
  for (const p of q.pieces ?? []) {
    taken[at(p.x, p.y)] = 1;
    if (p.type !== 'chandelier' && p.type !== 'bridge') solid[at(p.x, p.y)] = 1;
  }
  // a doorway's two tiles stay clear
  q.doors.forEach((d) => {
    const dir = 'NESW'.indexOf(d.d);
    taken[at(d.x, d.y)] = 1;
    taken[at(d.x + DX[dir], d.y + DY[dir])] = 1;
  });

  // steps from the start through ordinary doors (secret ones are only shortcuts)
  const walk = new Int32Array(n).fill(-1);
  const start = at(q.start[0][0], q.start[0][1]);
  const queue = [start];
  walk[start] = 0;
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (let d = 0; d < 4; d++) {
      const e = b.edge[i * 4 + d];
      if (e === EDGE_WALL || (e >= 0 && (q.doors[e].secret || q.doors[e].portcullis))) continue;
      const j = i + DY[d] * b.w + DX[d];
      if (walk[j] >= 0) continue;
      walk[j] = walk[i] + 1;
      queue.push(j);
    }
  }
  const rooms: RoomInfo[] = [];
  for (let reg = 1; reg < b.letters.length; reg++) {
    const tiles = b.roomTiles[reg];
    const dist = tiles.reduce((m, i) => (walk[i] >= 0 && (m < 0 || walk[i] < m) ? walk[i] : m), -1);
    rooms.push({ region: reg, tiles, doors: [], dist });
  }
  q.doors.forEach((d, i) => {
    const dir = 'NESW'.indexOf(d.d);
    for (const reg of [b.region[at(d.x, d.y)], b.region[at(d.x + DX[dir], d.y + DY[dir])]]) if (reg > 0) rooms[reg - 1].doors.push(i);
  });
  const avoid = new Set<number>([b.region[start]]);
  if (q.exit) avoid.add(b.region[at(q.exit[0], q.exit[1])]);
  for (const m of q.monsters) if (m.boss) avoid.add(b.region[at(m.x, m.y)]);
  return { q, b, r, depth, taken, solid, rooms, reach, used: new Set(), sealed: new Set(), avoid };
}

/** Rooms a side quest may take, the farthest from the start first. */
const freeRooms = (site: Site) =>
  site.rooms
    .filter((m) => m.dist >= 0 && m.dist <= site.reach && !site.avoid.has(m.region) && !site.used.has(m.region) && !site.sealed.has(m.region))
    .sort((a, c) => c.dist - a.dist || a.region - c.region);

/** One of the farthest `share` of the rooms (at least one), at random. */
function farRoom(site: Site, list: RoomInfo[], share: number): RoomInfo | undefined {
  if (!list.length) return undefined;
  const top = Math.max(1, Math.ceil(list.length * share));
  return list[Math.floor(site.r() * top)];
}

const onWall = (site: Site, i: number) => {
  const { b } = site;
  return [0, 1, 2, 3].some((d) => b.edge[i * 4 + d] === EDGE_WALL);
};

/**
 * Whether room `m` stays in one piece with `extra` made solid, and every solid tile in it keeps a
 * free neighbour (a chest, a brazier or the prisoner stays within reach).
 */
function staysOpen(site: Site, m: RoomInfo, extra: number[]): boolean {
  const { b, solid } = site;
  const block = new Set(extra);
  const free = m.tiles.filter((i) => !solid[i] && !block.has(i));
  if (!free.length) return false;
  const set = new Set(free);
  const seen = new Set([free[0]]);
  const queue = [free[0]];
  while (queue.length) {
    const cur = queue.pop()!;
    const x = cur % b.w;
    const y = (cur - x) / b.w;
    for (let d = 0; d < 4; d++) {
      const ni = (y + DY[d]) * b.w + x + DX[d];
      if (set.has(ni) && !seen.has(ni)) {
        seen.add(ni);
        queue.push(ni);
      }
    }
  }
  if (seen.size !== set.size) return false;
  return m.tiles.every((i) => {
    if (!solid[i] && !block.has(i)) return true;
    const x = i % b.w;
    const y = (i - x) / b.w;
    return [0, 1, 2, 3].some((d) => set.has((y + DY[d]) * b.w + x + DX[d]));
  });
}

/** A free tile against a wall of room m where something solid can stand, or -1. */
function wallSpot(site: Site, m: RoomInfo): number {
  const options = m.tiles.filter((i) => !site.taken[i] && onWall(site, i));
  for (let tries = 0; tries < options.length; tries++) {
    const i = options[Math.floor(site.r() * options.length)];
    if (staysOpen(site, m, [i])) return i;
  }
  return options.find((i) => staysOpen(site, m, [i])) ?? -1;
}

/** A free tile of room m a figure can stand on, or -1. */
function standSpot(site: Site, m: RoomInfo): number {
  const options = m.tiles.filter((i) => !site.taken[i] && !site.solid[i]);
  return options.length ? options[Math.floor(site.r() * options.length)] : -1;
}

const xy = (site: Site, i: number) => ({ x: i % site.b.w, y: Math.floor(i / site.b.w) });

/** Puts a guard in room m when no foe waits there. */
function guard(site: Site, m: RoomInfo) {
  const { q, b } = site;
  if (q.monsters.some((mm) => b.region[mm.y * b.w + mm.x] === m.region)) return;
  const i = standSpot(site, m);
  if (i < 0) return;
  q.monsters.push({ type: guardType(site.depth), ...xy(site, i) });
  site.taken[i] = 1;
}

const reward = (site: Site, kind: SidequestKind) => {
  const r = SIDEQUEST_REWARD[kind];
  return { gold: r.gold + r.perDepth * site.depth, ...(r.items.length ? { items: r.items.slice() } : {}) };
};

const PLACE: Record<SidequestKind, (site: Site, id: string) => SidequestDef | null> = {
  // a prisoner in a far room (a cell if there is one), against a wall, with a guard
  rescue: (site, id) => {
    if (site.q.companion) return null;
    const list = freeRooms(site).slice(0, Math.max(1, Math.ceil(freeRooms(site).length / 2)));
    const cells = list.filter((m) => site.q.themes[site.b.letters[m.region]] === 'cell');
    const first = farRoom(site, cells.length ? cells : list, cells.length ? 1 : 0.6);
    if (!first) return null;
    // the room drawn, or (no free tile against its wall) the next of the far rooms that has one
    let m = first;
    let i = wallSpot(site, m);
    for (const other of list) {
      if (i >= 0) break;
      m = other;
      i = wallSpot(site, m);
    }
    if (i < 0) return null;
    site.q.companion = xy(site, i);
    site.taken[i] = site.solid[i] = 1;
    site.used.add(m.region);
    guard(site, m);
    // the captive's name comes from the floor's id, not the random stream: the rest of the floor stays as it was
    const captive = CAPTIVES[hashStr(`${site.q.id}:captive`) % CAPTIVES.length];
    return { id, kind: 'rescue', ...xy(site, i), captive, ...reward(site, 'rescue') };
  },
  // a relic chest in one of the farthest rooms; a dead end is now and then shut by a secret door
  relic: (site, id) => {
    const m = farRoom(site, freeRooms(site), 0.25);
    if (!m) return null;
    const i = wallSpot(site, m);
    if (i < 0) return null;
    const relic = SIDE_RELICS[Math.floor(site.r() * SIDE_RELICS.length)];
    const chest: ChestDef = { ...xy(site, i), gold: 10 + site.depth * 5, relic };
    site.q.chests.push(chest);
    site.taken[i] = site.solid[i] = 1;
    site.used.add(m.region);
    if (m.doors.length === 1 && !site.q.doors[m.doors[0]].portcullis && site.r() < 0.5) {
      site.q.doors[m.doors[0]].secret = true;
      site.sealed.add(m.region);
    }
    guard(site, m);
    return { id, kind: 'relic', ...xy(site, i), relic, ...reward(site, 'relic') };
  },
  // a named elite, a little tougher than its kind, waiting in a room of its own
  champion: (site, id) => {
    const list = freeRooms(site);
    const m = farRoom(site, list.slice(0, Math.max(1, Math.ceil(list.length * 0.7))), 1);
    if (!m) return null;
    const i = standSpot(site, m);
    if (i < 0) return null;
    const table = championTypes(site.depth);
    let roll = site.r() * table.reduce((t, [, w]) => t + w, 0);
    let type = table[0][0];
    for (const [k, w] of table) {
      roll -= w;
      if (roll < 0) {
        type = k;
        break;
      }
    }
    const name = CHAMPIONS[Math.floor(site.r() * CHAMPIONS.length)];
    const trait = CHAMPION_TRAITS[Math.floor(site.r() * CHAMPION_TRAITS.length)];
    const target = 'champion';
    const champ: MonsterPlacement = { id: target, type, ...xy(site, i), name: `champion.${name}`, body: MONSTERS[type].body + SIDEQUEST.championBody };
    site.q.monsters.push(champ);
    site.taken[i] = 1;
    site.used.add(m.region);
    return { id, kind: 'champion', ...xy(site, i), target, trait, ...reward(site, 'champion') };
  },
  // a vault behind a portcullis with no lever, and braziers spread over the floor that raise it
  braziers: (site, id) => {
    const { q, b, r } = site;
    const vaults = freeRooms(site).filter((m) => m.doors.length === 1 && !q.doors[m.doors[0]].secret && !q.doors[m.doors[0]].portcullis);
    const vault = farRoom(site, vaults, 0.5);
    if (!vault) return null;
    const chestAt = wallSpot(site, vault);
    if (chestAt < 0) return null;
    // the braziers first, in rooms spread from near to far (the vault and closed rooms aside)
    site.taken[chestAt] = site.solid[chestAt] = 1;
    const want = SIDEQUEST.braziersMin + Math.floor(r() * (SIDEQUEST.braziersMax - SIDEQUEST.braziersMin + 1));
    const open = site.rooms
      .filter((m) => m.dist >= 0 && m.dist <= site.reach && m !== vault && !site.sealed.has(m.region) && m.region !== b.region[q.start[0][1] * b.w + q.start[0][0]])
      .sort((a, c) => a.dist - c.dist || a.region - c.region);
    const spots: number[] = [];
    const taken = new Set<number>();
    for (let k = 0; k < want && open.length; k++) {
      // aim at an even share of the walk, then take the nearest room to it still free
      const aim = Math.floor(((k + 0.3 + r() * 0.4) / want) * open.length);
      for (let off = 0; off < open.length; off++) {
        const m = open[(aim + off) % open.length];
        if (taken.has(m.region)) continue;
        const i = wallSpot(site, m);
        if (i < 0) continue;
        spots.push(i);
        taken.add(m.region);
        // no later side quest shuts a brazier's room behind a secret door
        site.used.add(m.region);
        site.taken[i] = site.solid[i] = 1;
        break;
      }
    }
    if (spots.length < SIDEQUEST.braziersMin) {
      for (const i of [chestAt, ...spots]) site.taken[i] = site.solid[i] = 0;
      return null;
    }
    const door = vault.doors[0];
    q.doors[door].portcullis = true;
    site.sealed.add(vault.region);
    site.used.add(vault.region);
    // the vault holds treasure, not foes that could never get out
    q.monsters = q.monsters.filter((mm) => b.region[mm.y * b.w + mm.x] !== vault.region);
    const rw = reward(site, 'braziers');
    q.chests.push({ ...xy(site, chestAt), gold: rw.gold, items: rw.items ?? [] });
    const braziers = spots.map((i) => {
      q.furniture.push({ type: 'brazier', ...xy(site, i), rot: 0 });
      return `f${q.furniture.length - 1}`;
    });
    return { id, kind: 'braziers', ...xy(site, chestAt), braziers, vault: `d${door + 1}`, gold: 0 };
  },
};
