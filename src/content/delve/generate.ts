// Builds one floor of a delve from a seed: lays out its rooms and corridors (layout.ts), dresses them with
// furniture by room theme, then fills them with monsters, chests, traps, terrain and pieces.
// The result is an ordinary QuestDef: the rules, the renderer and the validator treat it
// like a written quest. The same id always gives the same floor.

import { DX, DY, type VaultBiome, type ChestDef, type FurnitureDef, type FurnitureType, type MonsterPlacement, type MonsterType, type PieceDef, type QuestDef, type RoomShape, type Terrain, type TerrainDef, type Theme, type TrapDef } from '../../engine/types';
import { CORRIDOR } from './dig';
import { roomStaysOpen } from './grid';
import { layOut, type Layout, type Room } from './layout';
import { startBlock } from './roomShapes';
import { withDoorWorks } from './doors';
import { dressLoot } from './loot';
import { deepenFoes } from './enemies';
import { addSidequests } from './sidequests';
import { hauntFloor } from '../bestiary/haunting';
import { placeFinds } from '../finds/placing';
import { DELVE, DELVE_SIZES, delveBossFor, delveId, delveObjective, depthOf, floorRand, isLastFloor, STREAM, type DelveSpec } from './spec';
import { pick, type Rand } from '../../lib/draw';

/** The settings floors are drawn from, from the first floor down (the last floor of a multi-floor delve is always a throne hall). */
const DEPTHS: VaultBiome[] = ['gate', 'catacomb', 'mine', 'forge', 'cavern', 'flooded', 'graveyard', 'sunken', 'ruin'];

/** Room themes each setting uses, with weights. */
const THEMES_OF: Record<VaultBiome, Array<[Theme, number]>> = {
  gate: [['hall', 3], ['cell', 2], ['crypt', 2], ['library', 1]],
  catacomb: [['crypt', 4], ['shrine', 2], ['cell', 1], ['hall', 1]],
  mine: [['forge', 2], ['cell', 2], ['hall', 2], ['crypt', 1]],
  forge: [['forge', 4], ['hall', 2], ['library', 1], ['cell', 1]],
  cavern: [['hall', 3], ['crypt', 2], ['flooded', 1], ['shrine', 1]],
  flooded: [['flooded', 4], ['crypt', 2], ['shrine', 1], ['hall', 1]],
  throne: [['throne', 1], ['hall', 3], ['library', 2], ['shrine', 2], ['crypt', 1]],
  graveyard: [['crypt', 4], ['shrine', 2], ['hall', 2], ['cell', 1]],
  sunken: [['flooded', 4], ['hall', 2], ['crypt', 2], ['cell', 1]],
  ruin: [['hall', 4], ['shrine', 2], ['library', 2], ['crypt', 1]],
};

/** Furniture by room theme: [type, weight, length (1 or 2)]. */
const FURNITURE_OF: Record<Theme, Array<[FurnitureType, number, 1 | 2]>> = {
  crypt: [['sarcophagus', 4, 2], ['altar', 1, 1], ['brazier', 1, 1], ['pillar', 1, 1], ['broken_statue', 1, 1], ['candelabrum', 1, 1]],
  hall: [['table', 3, 2], ['pillar', 2, 1], ['brazier', 1, 1], ['weapon_rack', 2, 2], ['crate_stack', 1, 2], ['broken_statue', 1, 1]],
  library: [['bookcase', 5, 2], ['table', 2, 2], ['alchemy_bench', 1, 1], ['candelabrum', 1, 1]],
  forge: [['weapon_rack', 2, 2], ['alchemy_bench', 2, 1], ['brazier', 2, 1], ['table', 1, 2], ['crate_stack', 2, 2]],
  flooded: [['well', 1, 1], ['rubble', 2, 1], ['pillar', 2, 1], ['fountain', 1, 1], ['broken_statue', 1, 1]],
  shrine: [['altar', 3, 1], ['brazier', 2, 1], ['pillar', 1, 1], ['fountain', 1, 1], ['candelabrum', 2, 1]],
  cell: [['cage', 3, 1], ['rubble', 2, 1], ['table', 1, 2], ['crate_stack', 1, 1]],
  throne: [['pillar', 3, 1], ['brazier', 2, 1], ['candelabrum', 1, 1], ['broken_statue', 1, 1], ['fountain', 1, 1]],
};

/** The last floor's bands of foes, beside the Deep Warden and its guards: this share of a floor's own (DELVE_SIZES' foes). */
const LAST_FLOOR_BANDS = 0.85;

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

/**
 * The setting of floor `floor` (0-based) of a delve. A delve of one floor is its last floor too
 * (the warden waits there, isLastFloor) but keeps a setting of the depths, not the throne hall:
 * a choice of looks, nothing more.
 */
function delveBiome(spec: DelveSpec): VaultBiome {
  if (isLastFloor(spec) && spec.floors > 1) return 'throne';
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

/** A floor being filled: its layout, and what its steps share. They draw from one stream, so their order matters. */
interface Site extends Layout {
  spec: DelveSpec;
  r: Rand;
  depth: number;
  last: boolean;
  /** Something stands or lies there. */
  taken: Uint8Array;
  /** Nobody can stand there. */
  solid: Uint8Array;
}

function build(spec: DelveSpec, attempt: number): QuestDef {
  const r = floorRand(spec, attempt, STREAM.floor);
  const biome = delveBiome(spec);
  const depth = depthOf(spec);
  const last = isLastFloor(spec);
  const layout = layOut(spec, attempt, r, biome, THEMES_OF[biome]);
  const { W, H, grid, rooms, reach } = layout;
  if (last) layout.exitRoom.theme = 'throne';
  const site: Site = { ...layout, spec, r, depth, last, taken: new Uint8Array(W * H), solid: new Uint8Array(W * H) };

  const start = placeStart(site);
  const stair = placeStair(site);
  const furniture = furnish(site);
  const chests = placeChests(site);
  const terrain: TerrainDef[] = [];
  const pieces: PieceDef[] = [];
  layTerrain(site, terrain, pieces);
  placePieces(site, pieces);
  const monsters = placeMonsters(site);
  // the depths' own monsters and variants, then the catalogue's creatures (each with dice of its own)
  deepenFoes(monsters, spec, attempt, depth);
  const habitats = hauntFloor(monsters, spec, attempt, depth, biome, (m) => rooms[grid[m.y * W + m.x]]?.ch ?? '.');
  const traps = placeTraps(site);
  const goal = placeGoal(site, stair, chests);

  const live = rooms.filter((m) => m.live);
  const quest: QuestDef = {
    id: delveId(spec),
    order: Math.min(DELVE.order.max, 1 + depth * DELVE.order.perDepth),
    map: drawMap(site),
    themes: Object.fromEntries(live.map((m) => [m.ch, m.theme])),
    biome,
    start,
    exit: goal.exit,
    doors: layout.doors.filter((d) => reach[d.y * W + d.x]),
    monsters,
    chests,
    furniture,
    traps,
    terrain,
    pieces,
    ...(goal.props ? { props: goal.props } : {}),
    ...(goal.companion ? { companion: goal.companion } : {}),
    objective: goal.objective,
    wanderer: depth >= 2 ? 'orc' : 'goblin',
    reward: last ? DELVE.reward.last + DELVE.reward.lastPerFloor * spec.floors : DELVE.reward.floor + DELVE.reward.floorPerDepth * depth,
    roomShapes: Object.fromEntries(live.map((m): [string, RoomShape] => [m.ch, m.shape])),
    ...(habitats.length ? { habitats } : {}),
  };
  // each of these draws from a stream of its own. The side quests come first: the treasure and the
  // doors only append chests, doors and pieces, so what a side quest refers to stays where it is
  addSidequests(quest, spec, attempt);
  const vaults = dressLoot(quest, spec, attempt, depth);
  placeFinds(quest, spec, attempt, depth);
  return withDoorWorks(quest, spec, attempt, vaults);
}

/** The map's rows: rooms and corridors left without a way in are filled back with rock. */
function drawMap({ W, H, grid, rooms, reach }: Site): string[] {
  return Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => {
      const i = y * W + x;
      if (!reach[i]) return '#';
      return grid[i] === CORRIDOR ? '.' : rooms[grid[i]].ch;
    }).join(''),
  );
}

// ---------------------------------------------------------------- the tiles of a room

const at = (site: Site, i: number) => ({ x: i % site.W, y: Math.floor(i / site.W) });

/** The rooms with a way in, but for the company's own. */
const others = (site: Site) => site.rooms.filter((m) => m.k > 0 && m.live);

/** A random floor tile of room m (one draw). */
const anyTile = (site: Site, m: Room) => m.tiles[Math.floor(site.r() * m.tiles.length)];

/** The first of up to `tries` random tiles of room m that will do, or -1. */
function drawTile(site: Site, m: Room, tries: number, ok: (i: number) => boolean): number {
  for (let t = 0; t < tries; t++) {
    const i = anyTile(site, m);
    if (ok(i)) return i;
  }
  return -1;
}

/** Nothing is on the tile, and no door opens on it. */
const isFree = (site: Site, i: number) => !site.taken[i] && !site.doorTiles.has(i);

/** Whether the free tiles of room m stay in one piece with `extra` filled (so nothing walls off a door). */
const staysOpen = (site: Site, m: Room, extra: number[]) => roomStaysOpen(m.tiles, site.W, site.solid, extra);

/** The side (N, S, W, E in that order of preference) where a tile of room m meets a wall, or -1. */
const wallSide = ({ grid, W }: Site, m: Room, i: number) => [0, 2, 3, 1].find((d) => grid[i + DY[d] * W + DX[d]] !== m.k) ?? -1;
const onWall = (site: Site, m: Room, i: number) => wallSide(site, m, i) >= 0;

function take(site: Site, i: number, solid = false) {
  site.taken[i] = 1;
  if (solid) site.solid[i] = 1;
}

// ---------------------------------------------------------------- what stands on the floor

/** The company's start: a 2×2 block in the first room. */
function placeStart(site: Site): Array<[number, number]> {
  const m = site.rooms[0];
  const [bx, by] = startBlock(m.mask, m.w, m.h, site.r());
  const x = m.x + bx;
  const y = m.y + by;
  const start: Array<[number, number]> = [
    [x, y],
    [x + 1, y],
    [x, y + 1],
    [x + 1, y + 1],
  ];
  for (const [sx, sy] of start) take(site, sy * site.W + sx);
  return start;
}

/** The stair's tile, against the far wall of the exit room, away from its doors (the last floor has none, but keeps the place clear). */
function placeStair(site: Site): [number, number] {
  const { tiles } = site.exitRoom;
  const open = tiles.filter((i) => !site.doorTiles.has(i));
  const far = open.filter((i) => onWall(site, site.exitRoom, i)).sort((a, b) => site.walk[b] - site.walk[a]);
  const i = far[0] ?? open[0] ?? tiles[0];
  take(site, i);
  const { x, y } = at(site, i);
  return [x, y];
}

/** Furniture against the walls, never in a doorway, never cutting the room in two. */
function furnish(site: Site): FurnitureDef[] {
  const { W, r, grid } = site;
  const furniture: FurnitureDef[] = [];
  for (const m of site.rooms) {
    if (!m.live) continue;
    const want = Math.max(m.k === 0 ? 1 : 0, Math.round(m.tiles.length / 11 + r() * 1.5));
    const table = FURNITURE_OF[m.theme];
    for (let n = 0, tries = 0; n < want && tries < want * 12; tries++) {
      const type = pick(r, table);
      const long = table.find((row) => row[0] === type)![2] === 2;
      const i = anyTile(site, m);
      const side = wallSide(site, m, i);
      if (side < 0) continue;
      // a long piece runs along the wall it stands against (both its tiles against that wall)
      const along = side === 0 || side === 2;
      const tiles = long ? [i, i + (along ? 1 : W)] : [i];
      if (tiles.some((t) => !isFree(site, t) || grid[t] !== m.k)) continue;
      if (long && grid[tiles[1] + DY[side] * W + DX[side]] === m.k) continue;
      if (!staysOpen(site, m, tiles)) continue;
      // (a piece along a side wall turns its back to that wall: rot 1 against the west wall, 3 the east)
      const rot = ([0, 3, 2, 1] as const)[side];
      furniture.push({ type, ...at(site, i), ...(long ? (along ? { w: 2 } : { h: 2 }) : {}), rot });
      for (const t of tiles) take(site, t, true);
      n++;
    }
  }
  return furniture;
}

/** Chests: about one room in three, against a wall (their kind and loot come from ./loot.ts). */
function placeChests(site: Site): ChestDef[] {
  const chests: ChestDef[] = [];
  for (const m of others(site)) {
    if (site.r() > 0.35) continue;
    const i = drawTile(site, m, 20, (t) => onWall(site, m, t) && isFree(site, t) && staysOpen(site, m, [t]));
    if (i < 0) continue;
    chests.push({ ...at(site, i), gold: 0 });
    take(site, i, true);
  }
  return chests;
}

/** Terrain: water in flooded rooms, embers in forges, rubble here and there, a chasm and its bridge in large rooms. */
function layTerrain(site: Site, terrain: TerrainDef[], pieces: PieceDef[]) {
  const { r } = site;
  const scatter = (m: Room, type: Terrain, n: number) => {
    for (let c = 0, tries = 0; c < n && tries < n * 8; tries++) {
      const i = anyTile(site, m);
      if (!isFree(site, i)) continue;
      terrain.push({ type, ...at(site, i) });
      take(site, i);
      c++;
    }
  };
  for (const m of others(site)) {
    const area = m.tiles.length;
    if (m.theme === 'flooded') scatter(m, 'water', Math.round(area * 0.3));
    else if (m.theme === 'forge' && r() < 0.6) scatter(m, 'embers', 1 + Math.floor(r() * 2));
    else if (r() < 0.25) scatter(m, 'rubble', 1 + Math.floor(r() * 3));
    if (site.depth >= 2 && r() < 0.12) scatter(m, 'dark', 2 + Math.floor(r() * 3));
    if (m !== site.exitRoom && m.w >= 5 && m.h >= 5 && area >= 20 && r() < 0.25) openChasm(site, m, terrain, pieces);
  }
}

/** A chasm in the middle of a large room with a bridge beside it. The room stays in one piece even with the bridge cut. */
function openChasm(site: Site, m: Room, terrain: TerrainDef[], pieces: PieceDef[]) {
  const { W } = site;
  const nextTo = (i: number) => [0, 1, 2, 3].map((d) => i + DY[d] * W + DX[d]);
  const inner = (i: number) => isFree(site, i) && !nextTo(i).some((j) => site.doorTiles.has(j)) && !onWall(site, m, i);
  const interior = m.tiles.filter(inner);
  if (!interior.length) return;
  const i = interior[Math.floor(site.r() * interior.length)];
  if (!staysOpen(site, m, [i])) return;
  terrain.push({ type: 'chasm', ...at(site, i) });
  take(site, i, true);
  const b = nextTo(i).find((j) => site.grid[j] === m.k && inner(j) && staysOpen(site, m, [j]));
  if (b === undefined) return;
  const { x, y } = at(site, b);
  pieces.push({ type: 'bridge', x, y, tiles: [[x, y]] });
  take(site, b, true);
}

/** Pieces: powder barrels in forges and halls, a chandelier over the middle of a big hall. */
function placePieces(site: Site, pieces: PieceDef[]) {
  const { r, W, grid } = site;
  for (const m of others(site)) {
    if ((m.theme === 'forge' || m.theme === 'hall') && r() < 0.3) {
      const i = drawTile(site, m, 10, (t) => isFree(site, t) && staysOpen(site, m, [t]));
      if (i >= 0) {
        pieces.push({ type: 'barrel', ...at(site, i) });
        take(site, i, true);
      }
    }
    if ((m.theme === 'hall' || m.theme === 'throne') && m.w >= 5 && m.h >= 5 && r() < 0.4) {
      const i = (m.y + Math.floor(m.h / 2)) * W + m.x + Math.floor(m.w / 2);
      // a ring's middle is its rock core: nothing hangs there
      if (site.taken[i] || grid[i] !== m.k) continue;
      pieces.push({ type: 'chandelier', ...at(site, i) });
      take(site, i);
    }
  }
}

/** A tile of room m with nothing on it, or -1 (a doorway will do: for figures and traps). */
const roomSpot = (site: Site, m: Room, tries = 20) => drawTile(site, m, tries, (i) => !site.taken[i]);

/** The same in the corridors; one that leads nowhere may come up. */
function corridorSpot({ W, H, r, grid, taken }: Site): number {
  for (let t = 0; t < 60; t++) {
    const i = Math.floor(r() * W * H);
    if (grid[i] === CORRIDOR && !taken[i]) return i;
  }
  return -1;
}

/** How many corridor tiles the company can walk. */
const corridorLength = ({ grid, reach }: Site) => grid.reduce((n, g, i) => n + (g === CORRIDOR ? reach[i] : 0), 0);

/** Monsters: a band in every room but the first, more the deeper; a few in the corridors; the last floor's master. */
function placeMonsters(site: Site): MonsterPlacement[] {
  const { r, depth, last, spec } = site;
  const monsters: MonsterPlacement[] = [];
  const table = monsterTable(depth);
  const bands = DELVE_SIZES[spec.size].foes * (last ? LAST_FLOOR_BANDS : 1);
  for (const m of others(site)) {
    // a shaped room holds the band of the plain room it was drawn as, not more
    const area = Math.min(m.tiles.length, m.drawn);
    const n = Math.max(1, Math.min(5, Math.round((area / 12) * (0.6 + depth * 0.12) * bands + r() * 0.6)));
    for (let c = 0; c < n; c++) {
      const i = roomSpot(site, m);
      if (i < 0) break;
      monsters.push({ type: pick(r, table), ...at(site, i) });
      take(site, i);
    }
  }
  for (let c = Math.round((corridorLength(site) / 60) * bands); c > 0; c--) {
    const i = corridorSpot(site);
    if (i < 0 || !site.reach[i]) continue;
    monsters.push({ type: r() < 0.5 ? 'hound' : 'goblin', ...at(site, i) });
    take(site, i);
  }
  if (last) {
    const i = roomSpot(site, site.exitRoom, 60);
    if (i >= 0) {
      const { name, type, body, atk, def, phase2At, phase2Summon } = delveBossFor(spec);
      monsters.push({ id: 'deep_warden', type, ...at(site, i), name, boss: true, body, atk, def, phase2At, phase2Summon: phase2Summon.slice() });
      take(site, i);
    }
  }
  return monsters;
}

const TRAP_TYPES: readonly TrapDef['type'][] = ['pit', 'spear', 'glyph'];

/** Traps in the corridors and a few rooms. */
function placeTraps(site: Site): TrapDef[] {
  const { r, rooms } = site;
  const traps: TrapDef[] = [];
  for (let c = Math.round(corridorLength(site) / 30) + Math.round(rooms.length / 5); c > 0; c--) {
    const i = r() < 0.6 ? corridorSpot(site) : roomSpot(site, rooms[1 + Math.floor(r() * (rooms.length - 1))]);
    if (i < 0 || !isFree(site, i) || !site.reach[i]) continue;
    traps.push({ ...at(site, i), type: TRAP_TYPES[Math.floor(r() * TRAP_TYPES.length)] });
    take(site, i);
  }
  return traps;
}

/**
 * What the floor asks for: its master slain on the last, or what delveObjective says, with the altars,
 * the relic's chest or the captive placed; the way down where there is no room for them.
 */
function placeGoal(site: Site, stair: [number, number], chests: ChestDef[]): Pick<QuestDef, 'objective' | 'exit' | 'props' | 'companion'> {
  if (site.last) return { objective: { kind: 'slay', target: 'deep_warden' } };
  const steps = (m: Room) => site.walk[m.tiles[0]];
  const far = others(site)
    .filter((m) => m !== site.exitRoom && steps(m) >= 0)
    .sort((a, b) => steps(b) - steps(a));
  // (rooms a little over halfway to the stair first)
  const offMiddle = (m: Room) => Math.abs(steps(m) - steps(site.exitRoom) * 0.55);
  const middle = [...far].sort((a, b) => offMiddle(a) - offMiddle(b));
  /** The first tile that will do of each of `rooms` that has one. */
  const spots = (rooms: Room[], ok: (m: Room, i: number) => boolean) =>
    rooms.flatMap((m) => {
      const i = m.tiles.find((t) => isFree(site, t) && ok(m, t));
      return i === undefined ? [] : [at(site, i)];
    });
  const kind = delveObjective(site.spec);
  if (kind === 'seal') {
    const altars = spots(far, (m, i) => staysOpen(site, m, [i])).slice(0, 2);
    if (altars.length === 2) return { objective: { kind }, props: altars.map((p, k) => ({ id: `a${k + 1}`, type: 'ward_altar', ...p })) };
  } else if (kind === 'retrieve') {
    const [spot] = spots(middle, (m, i) => onWall(site, m, i) && staysOpen(site, m, [i]));
    if (spot) {
      chests.push({ id: 'c_relic', ...spot, gold: 40 + site.depth * 20, relic: 'vault_relic' });
      return { objective: { kind, relic: 'vault_relic' }, exit: stair };
    }
  } else if (kind === 'rescue') {
    const [spot] = spots(middle, () => true);
    if (spot) return { objective: { kind }, exit: stair, companion: spot };
  }
  return { objective: { kind: 'escape' }, exit: stair };
}
