// Everything that lies on a map, one row a kind: where its list is, the tiles it takes, how it turns with
// the map, what it is called. Moving, copying, cropping, turning, counting and listing all read this table,
// so a new kind of object is one row here.

import { DIR_OF, furnitureTiles } from '../../src/engine/board';
import {
  DX,
  DY,
  type ChestDef,
  type DecorDef,
  type DoorDef,
  type FolkDef,
  type FurnitureDef,
  type KeyDef,
  type MonsterPlacement,
  type PieceDef,
  type PropDef,
  type QuestDef,
  type SceneryDef,
  type SidequestDef,
  type TraderDef,
  type TrapDef,
  type TriggerDef,
} from '../../src/engine/types';
import { sceneryPiece } from '../../src/content/scenery';
import { SOLID_PIECE } from '../../src/content/pieces';
import { CHEST_KIND_LABELS, DOOR_PRESET_CATALOG, FOLK_CATALOG, FURNITURE_CATALOG, KEY_CATALOG, MONSTER_CATALOG, PIECE_CATALOG, PROP_CATALOG, SCENERY_CATALOG, SIDEQUEST_LABELS, TRADER_CATALOG, TRAP_CATALOG } from './catalog';
import { terrainMapFromQuest, tileOf, withTerrain } from './terrain';
import type { Area, DoorPreset, DoorSide, LayerFlags, ObjectKind, ObjectRef, Selection } from './types';

export type Tile = [number, number];
type Quarter = 0 | 1 | 2 | 3;

/** A way to lay the map's tiles elsewhere: moved, turned or mirrored. */
export interface Turn {
  at(x: number, y: number): Tile;
  /** Where a direction (0 N, 1 E, 2 S, 3 W) points afterwards. */
  facing(d: Quarter): Quarter;
}

export const shiftBy = (dx: number, dy: number): Turn => ({ at: (x, y) => [x + dx, y + dy], facing: (d) => d });
/** A quarter turn to the right of something `h` tiles high. */
export const quarterTurn = (h: number): Turn => ({ at: (x, y) => [h - 1 - y, x], facing: (d) => ((d + 1) % 4) as Quarter });
/** East and west of something `w` tiles wide change places. */
export const mirrored = (w: number): Turn => ({ at: (x, y) => [w - 1 - x, y], facing: (d) => ((4 - d) % 4) as Quarter });
export const inTurn = (...turns: Turn[]): Turn => ({
  at: (x, y) => turns.reduce<Tile>((p, t) => t.at(...p), [x, y]),
  facing: (d) => turns.reduce((f, t) => t.facing(f), d),
});

const SIDES: readonly DoorSide[] = ['N', 'E', 'S', 'W'];
const turnedSide = (d: DoorSide, t: Turn): DoorSide => SIDES[t.facing(DIR_OF[d])];

/**
 * What an object shares its tile with: `floor` none other of its sort, `over` hangs above or spans them,
 * `mark` is only a note on the map, `edge` stands between two tiles, `rock` is built where nobody walks.
 */
type Ground = 'floor' | 'over' | 'mark' | 'edge' | 'rock';

interface KindRow<T> {
  label: string;
  plural: string;
  /** The switch of the Layers menu that shows it. */
  layer: keyof LayerFlags;
  list(q: QuestDef): readonly T[];
  put(q: QuestDef, list: T[]): QuestDef;
  /** Every tile it takes (a door: the two it stands between). */
  tiles(o: T): Tile[];
  turned(o: T, t: Turn): T;
  /** What is left of it on the tiles that stay; null when it goes. Default: it stays only whole. */
  trim?(o: T, stays: (x: number, y: number) => boolean): T | null;
  ground(o: T): Ground;
  name(o: T, index: number): string;
  /** Its colour and letters on a small plan. */
  mark(o: T): { color: string; short: string };
  /** Kinds whose id the author may change. */
  id?: { of(o: T): string | undefined; set(o: T, id: string): T };
}

type ListKey = 'doors' | 'monsters' | 'chests' | 'furniture' | 'traps' | 'props' | 'pieces' | 'keys' | 'triggers' | 'sidequests' | 'traders' | 'folk' | 'scenery' | 'decor';
const NEEDED: ReadonlySet<ListKey> = new Set(['doors', 'monsters', 'chests', 'furniture', 'traps']);

/** Where a kind's list is; an optional list left empty goes. */
const listOf = <K extends ListKey>(key: K) => {
  type T = NonNullable<QuestDef[K]>[number];
  return {
    list: (q: QuestDef) => (q[key] ?? []) as readonly T[],
    put: (q: QuestDef, list: T[]): QuestDef => (list.length || NEEDED.has(key) ? { ...q, [key]: list } : q[key] ? { ...q, [key]: undefined } : q),
  };
};

/** The rows of what stands on one tile. */
const onTile = <T extends { x: number; y: number }>() => ({
  tiles: (o: T): Tile[] => [[o.x, o.y]],
  turned: (o: T, t: Turn): T => {
    const [x, y] = t.at(o.x, o.y);
    return { ...o, x, y };
  },
});
const ownId = <T extends { id?: string }>() => ({ of: (o: T) => o.id, set: (o: T, id: string): T => ({ ...o, id }) });

/** A footprint turned: its new corner, and its sides exchanged on a quarter turn. */
function turnedBox<T extends { x: number; y: number; w?: number; h?: number }>(o: T, t: Turn): T {
  const [ax, ay] = t.at(o.x, o.y);
  const [bx, by] = t.at(o.x + (o.w ?? 1) - 1, o.y + (o.h ?? 1) - 1);
  const next = { ...o, x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx) + 1, h: Math.abs(ay - by) + 1 };
  if (next.w === 1) delete (next as { w?: number }).w;
  if (next.h === 1) delete (next as { h?: number }).h;
  return next;
}

const doorTiles = (d: DoorDef): Tile[] => {
  const dir = DIR_OF[d.d];
  return [[d.x, d.y], [d.x + DX[dir], d.y + DY[dir]]];
};
/** The tiles of a room piece: a bridge may have many. */
export const bridgeTiles = (p: PieceDef): Tile[] => (p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]) : [[p.x, p.y]]);

const doorPreset = (d: DoorDef): DoorPreset =>
  d.rune ? (d.secret ? 'runeSecret' : 'rune') : d.illusory ? 'illusory' : d.portcullis ? 'portcullis' : d.lock ? 'locked' : d.stuck ? 'stuck' : d.secret ? 'secret' : 'wood';

const door: KindRow<DoorDef> = {
  label: 'Door', plural: 'Doors', layer: 'doors', ...listOf('doors'),
  tiles: doorTiles,
  turned: (o, t) => {
    const [x, y] = t.at(o.x, o.y);
    return { ...o, x, y, d: turnedSide(o.d, t) };
  },
  ground: () => 'edge',
  name: (o, i) => `d${i + 1} ${DOOR_PRESET_CATALOG[doorPreset(o)].label}`,
  mark: (o) => ({ color: DOOR_PRESET_CATALOG[doorPreset(o)].color, short: '' }),
};
const monster: KindRow<MonsterPlacement> = {
  label: 'Monster', plural: 'Monsters', layer: 'entities', ...listOf('monsters'), ...onTile<MonsterPlacement>(), id: ownId(),
  ground: () => 'floor',
  name: (o) => MONSTER_CATALOG[o.type].label,
  mark: (o) => MONSTER_CATALOG[o.type],
};
const chest: KindRow<ChestDef> = {
  label: 'Chest', plural: 'Chests', layer: 'entities', ...listOf('chests'), ...onTile<ChestDef>(), id: ownId(),
  ground: () => 'floor',
  name: (o) => (o.relic ? 'Relic Chest' : o.kind ? CHEST_KIND_LABELS[o.kind] : 'Chest'),
  mark: (o) => (o.relic ? { color: '#ffbf47', short: '★' } : { color: '#d49d46', short: '¢' }),
};
const trader: KindRow<TraderDef> = {
  label: 'Trader', plural: 'Traders', layer: 'entities', ...listOf('traders'), ...onTile<TraderDef>(),
  ground: () => 'floor',
  name: (o) => TRADER_CATALOG[o.trader].label,
  mark: (o) => TRADER_CATALOG[o.trader],
};
const furniture: KindRow<FurnitureDef> = {
  label: 'Furniture', plural: 'Furniture', layer: 'furniture', ...listOf('furniture'),
  tiles: furnitureTiles,
  turned: (o, t) => {
    const next = { ...turnedBox(o, t), rot: t.facing(o.rot ?? 0) };
    if (!next.rot) delete (next as FurnitureDef).rot;
    return next;
  },
  ground: () => 'floor',
  name: (o) => sceneryPiece(o.look)?.name ?? FURNITURE_CATALOG[o.type].label,
  mark: (o) => FURNITURE_CATALOG[o.type],
};
const decor: KindRow<DecorDef> = {
  label: 'Decor', plural: 'Decor', layer: 'furniture', ...listOf('decor'),
  tiles: (o) => [[o.x, o.y]],
  turned: (o, t) => {
    const [x, y] = t.at(o.x, o.y);
    const next = { ...o, x, y, rot: t.facing(o.rot ?? 0) };
    if (!next.rot) delete (next as DecorDef).rot;
    return next;
  },
  ground: () => 'mark',
  name: (o) => sceneryPiece(o.look)?.name ?? o.look,
  mark: () => ({ color: '#7f8f68', short: '' }),
};
const trap: KindRow<TrapDef> = {
  label: 'Trap', plural: 'Traps', layer: 'traps', ...listOf('traps'), ...onTile<TrapDef>(),
  ground: () => 'floor',
  name: (o) => sceneryPiece(o.look)?.name ?? TRAP_CATALOG[o.type].label,
  mark: (o) => TRAP_CATALOG[o.type],
};
const prop: KindRow<PropDef> = {
  label: 'Altar', plural: 'Altars & Shrines', layer: 'entities', ...listOf('props'), ...onTile<PropDef>(), id: ownId(),
  ground: () => 'floor',
  name: (o) => PROP_CATALOG[o.type].label,
  mark: (o) => PROP_CATALOG[o.type],
};
const piece: KindRow<PieceDef> = {
  label: 'Room Piece', plural: 'Room Pieces', layer: 'furniture', ...listOf('pieces'),
  tiles: bridgeTiles,
  turned: (o, t) => {
    const tiles = bridgeTiles(o).map(([x, y]) => t.at(x, y));
    return { ...o, x: tiles[0][0], y: tiles[0][1], ...(o.type === 'bridge' ? { tiles } : {}) };
  },
  trim: (o, stays) => {
    const tiles = bridgeTiles(o).filter(([x, y]) => stays(x, y));
    return tiles.length ? { ...o, x: tiles[0][0], y: tiles[0][1], ...(o.type === 'bridge' ? { tiles } : {}) } : null;
  },
  ground: (o) => (SOLID_PIECE[o.type] ? 'floor' : 'over'),
  name: (o) => PIECE_CATALOG[o.type].label,
  mark: (o) => PIECE_CATALOG[o.type],
};
const key: KindRow<KeyDef> = {
  label: 'Floor Key', plural: 'Floor Keys', layer: 'entities', ...listOf('keys'), ...onTile<KeyDef>(),
  ground: () => 'floor',
  name: (o) => KEY_CATALOG[o.key].label,
  mark: (o) => ({ color: KEY_CATALOG[o.key].color, short: 'K' }),
};
const trigger: KindRow<TriggerDef> = {
  label: 'Trigger', plural: 'Triggers', layer: 'triggers', ...listOf('triggers'), id: ownId(),
  tiles: (o) => o.spawn.map((s): Tile => [s.x, s.y]),
  turned: (o, t) => ({ ...o, spawn: o.spawn.map((s) => onTile<typeof s>().turned(s, t)) }),
  // a trigger is more than who it brings: it stays when they go
  trim: (o, stays) => ({ ...o, spawn: o.spawn.filter((s) => stays(s.x, s.y)) }),
  ground: () => 'mark',
  name: (o) => `Trigger, ${o.spawn.length} foe${o.spawn.length === 1 ? '' : 's'}`,
  mark: () => ({ color: '#ff8250', short: '+' }),
};
const sidequest: KindRow<SidequestDef> = {
  label: 'Side Quest', plural: 'Side Quests', layer: 'entities', ...listOf('sidequests'), ...onTile<SidequestDef>(), id: ownId(),
  ground: () => 'mark',
  name: (o) => SIDEQUEST_LABELS[o.kind],
  mark: () => ({ color: '#ffcf56', short: '★' }),
};
const start: KindRow<Tile> = {
  label: 'Hero Start', plural: 'Hero Starts', layer: 'entities',
  list: (q) => q.start,
  put: (q, list) => ({ ...q, start: list.slice(0, 4) }),
  tiles: (o) => [o],
  turned: (o, t) => t.at(...o),
  ground: () => 'floor',
  name: (_, i) => `Hero ${i + 1}`,
  mark: () => ({ color: '#72c483', short: 'H' }),
};
const exit: KindRow<Tile> = {
  label: 'Exit Stair', plural: 'Exit Stair', layer: 'entities',
  list: (q) => (q.exit ? [q.exit] : []),
  put: (q, list) => ({ ...q, exit: list[0] }),
  tiles: (o) => [o],
  turned: (o, t) => t.at(...o),
  ground: () => 'floor',
  name: () => 'Exit Stair',
  mark: () => ({ color: '#e8cf9f', short: 'X' }),
};
const companion: KindRow<{ x: number; y: number }> = {
  label: 'Companion', plural: 'Companion', layer: 'entities', ...onTile<{ x: number; y: number }>(),
  list: (q) => (q.companion ? [q.companion] : []),
  put: (q, list) => ({ ...q, companion: list[0] }),
  ground: () => 'floor',
  name: () => 'Companion',
  mark: () => ({ color: '#7fb0ea', short: '@' }),
};

const folk: KindRow<FolkDef> = {
  label: 'Villager', plural: 'Villagers', layer: 'entities', ...listOf('folk'), ...onTile<FolkDef>(),
  ground: () => 'floor',
  name: (o) => FOLK_CATALOG[o.id].label,
  mark: (o) => FOLK_CATALOG[o.id],
};
const scenery: KindRow<SceneryDef> = {
  label: 'Scenery', plural: 'Scenery', layer: 'furniture', ...listOf('scenery'),
  tiles: furnitureTiles,
  turned: (o, t) => {
    const face = turnedSide(o.face ?? 'S', t);
    return { ...turnedBox(o, t), ...(o.face || face !== 'S' ? { face } : {}) };
  },
  ground: () => 'rock',
  name: (o) => SCENERY_CATALOG[o.kind].label,
  mark: (o) => ({ color: SCENERY_CATALOG[o.kind].color, short: '' }),
};

/** The kinds that can be selected, in the order the outliner lists them. */
export const KINDS: Record<ObjectKind, KindRow<unknown>> = { start, exit, companion, monster, chest, trader, folk, furniture, decor, prop, piece, trap, key, scenery, door, trigger, sidequest };
export const ALL_ROWS = Object.entries(KINDS) as Array<[ObjectKind, KindRow<unknown>]>;
export const OBJECT_KINDS = Object.keys(KINDS) as ObjectKind[];

// ---------------------------------------------------------------- one object

export const refTo = (kind: ObjectKind, index: number): ObjectRef => (kind === 'exit' || kind === 'companion' ? { kind } : { kind, index });
const indexOf = (ref: ObjectRef): number => ('index' in ref ? ref.index : 0);
export const refKey = (ref: ObjectRef): string => `${ref.kind}:${indexOf(ref)}`;
export const isObject = (sel: Selection): sel is ObjectRef => sel.kind in KINDS;

export function objectOf(q: QuestDef, ref: ObjectRef): unknown {
  return KINDS[ref.kind].list(q)[indexOf(ref)];
}
export function tilesOf(q: QuestDef, ref: ObjectRef): Tile[] {
  const o = objectOf(q, ref);
  return o === undefined ? [] : KINDS[ref.kind].tiles(o);
}
export function nameOf(q: QuestDef, ref: ObjectRef): string {
  const o = objectOf(q, ref);
  return o === undefined ? KINDS[ref.kind].label : KINDS[ref.kind].name(o, indexOf(ref));
}
export function idOf(q: QuestDef, ref: ObjectRef): string | undefined {
  const o = objectOf(q, ref);
  return o === undefined ? undefined : KINDS[ref.kind].id?.of(o);
}

/** What can be locked: a kind of object, the floors with their walls, the terrain. */
export type LockId = ObjectKind | 'tiles' | 'terrain';
const LOCK_IDS: ReadonlySet<string> = new Set([...ALL_ROWS.map(([kind]) => kind), 'tiles', 'terrain']);
/** The names of a list kept by the browser that are still kinds. */
export const lockIds = (v: unknown): ReadonlySet<LockId> => new Set(Array.isArray(v) ? v.filter((k): k is LockId => LOCK_IDS.has(k as string)) : []);

/** Whether what is selected is still there. */
export function selectionStands(q: QuestDef, sel: Selection): boolean {
  if (sel.kind === 'many') return sel.items.length > 0 && sel.items.every((r) => objectOf(q, r) !== undefined);
  return !isObject(sel) || objectOf(q, sel) !== undefined;
}

// ---------------------------------------------------------------- the whole list, references kept

/** Renumbers what pieces and side quests say of doors (`d<n>`, from 1) and furniture (`f<n>`, from 0); undefined unlinks. */
export function relink(q: QuestDef, doorAt: (i: number) => number | undefined, furnitureAt: (i: number) => number | undefined): QuestDef {
  const doorRef = (ref: string | undefined): string | undefined => {
    if (!ref || !/^d\d+$/.test(ref)) return ref;
    const to = doorAt(Number(ref.slice(1)) - 1);
    return to === undefined ? undefined : `d${to + 1}`;
  };
  const pieces = q.pieces?.map((p) => {
    const next = { ...p, door: doorRef(p.door) };
    if (next.door === p.door) return p;
    if (!next.door) delete next.door;
    return next;
  });
  const sidequests = q.sidequests?.map((sq) => {
    if (!sq.vault && !sq.braziers) return sq;
    const next = { ...sq, vault: doorRef(sq.vault) };
    if (!next.vault) delete next.vault;
    if (next.braziers) {
      next.braziers = next.braziers.flatMap((b) => {
        if (!/^f\d+$/.test(b)) return [b];
        const to = furnitureAt(Number(b.slice(1)));
        return to === undefined ? [] : [`f${to}`];
      });
      if (!next.braziers.length) delete next.braziers;
    }
    return next;
  });
  return { ...q, ...(pieces ? { pieces } : {}), ...(sidequests ? { sidequests } : {}) };
}

/** What a side quest's marker stands on: the chest, the prisoner or the champion it is about. */
function anchorOf(q: QuestDef, sq: SidequestDef): ObjectRef | null {
  const at = (list: readonly { x: number; y: number }[]) => list.findIndex((o) => o.x === sq.x && o.y === sq.y);
  if (sq.kind === 'rescue') return q.companion && at([q.companion]) === 0 ? { kind: 'companion' } : null;
  const index = sq.kind === 'champion' ? q.monsters.findIndex((m) => m.id && m.id === sq.target) : at(q.chests);
  return index < 0 ? null : { kind: sq.kind === 'champion' ? 'monster' : 'chest', index };
}

/**
 * The quest with each object changed, or dropped where `change` gives null. Doors and furniture keep
 * their levers, switches, vaults and braziers under their new numbers, and a side quest's marker
 * follows the chest, prisoner or champion it is about.
 */
export function rebuild(q: QuestDef, change: (kind: ObjectKind, o: unknown, index: number, row: KindRow<unknown>) => unknown): QuestDef {
  const places = new Map<ObjectKind, Map<number, number>>();
  const results = new Map<string, unknown>();
  let next = q;
  for (const [kind, row] of ALL_ROWS) {
    const kept: unknown[] = [];
    const to = new Map<number, number>();
    let same = true;
    row.list(q).forEach((o, i) => {
      const changed = change(kind, o, i, row);
      if (changed !== o) same = false;
      if (changed === null) return;
      to.set(i, kept.length);
      kept.push(changed);
      results.set(`${kind}:${i}`, changed);
    });
    places.set(kind, to);
    if (!same) next = row.put(next, kept);
  }
  if (next === q) return q;
  const markers = q.sidequests?.map((sq) => anchorOf(q, sq));
  if (markers && next.sidequests) {
    const moved = next.sidequests.slice();
    markers.forEach((ref, i) => {
      const at = places.get('sidequest')!.get(i);
      const now = ref && (results.get(refKey(ref)) as { x: number; y: number } | undefined);
      const was = ref && (objectOf(q, ref) as { x: number; y: number });
      if (at !== undefined && now && was && (now.x !== was.x || now.y !== was.y)) moved[at] = { ...moved[at], x: now.x, y: now.y };
    });
    next = { ...next, sidequests: moved };
  }
  return relink(next, (i) => places.get('door')!.get(i), (i) => places.get('furniture')!.get(i));
}

/** An object kept on the tiles that stay, or null. */
export const trimmed = (row: KindRow<unknown>, o: unknown, stays: (x: number, y: number) => boolean): unknown =>
  row.trim ? row.trim(o, stays) : row.tiles(o).every(([x, y]) => stays(x, y)) ? o : null;

/** The bosses' lairs, which go with the tiles under them and not with the boss; one that `at` gives no place is gone. */
export function lairsMoved(q: QuestDef, at: (x: number, y: number) => Tile | null): QuestDef {
  if (!q.monsters.some((m) => m.lair)) return q;
  const monsters = q.monsters.map((m) => {
    if (!m.lair) return m;
    const { lair, ...rest } = m;
    const to = at(...lair);
    return to ? { ...rest, lair: to } : rest;
  });
  return { ...q, monsters };
}

/**
 * The whole map laid out anew on w×h tiles: rows, terrain and objects; what falls off the edge is lost.
 * `piece`: a piece cut out of a map, whose doors may lead out of it.
 */
export function turnMap(q: QuestDef, t: Turn, w: number, h: number, piece = false): QuestDef {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const rows = Array.from({ length: h }, () => new Array<string>(w).fill(piece ? ' ' : '#'));
  q.map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const [nx, ny] = t.at(x, y);
      if (inside(nx, ny)) rows[ny][nx] = row[x];
    }
  });
  const ground: ReturnType<typeof terrainMapFromQuest> = new Map();
  for (const [k, type] of terrainMapFromQuest(q)) {
    const [nx, ny] = t.at(...tileOf(k));
    if (inside(nx, ny)) ground.set(`${nx},${ny}`, type);
  }
  const laid = withTerrain({ ...q, map: rows.map((r) => r.join('')) }, ground, w, h);
  const moved = rebuild(laid, (kind, o, _, row) => {
    const next = row.turned(o, t);
    return piece && kind === 'door' ? (row.tiles(next).some(([x, y]) => inside(x, y)) ? next : null) : trimmed(row, next, inside);
  });
  return lairsMoved(moved, (x, y) => {
    const to = t.at(x, y);
    return inside(...to) && laid.map[to[1]][to[0]] !== ' ' ? to : null;
  });
}

/** How many things a quest holds, to say what a resize or a crop would lose (the heroes' starts are filled again). */
export const countObjects = (q: QuestDef): number =>
  ALL_ROWS.reduce((n, [kind, row]) => (kind === 'start' ? n : n + row.list(q).reduce<number>((m, o) => m + (row.trim ? row.tiles(o).length : 1), 0)), 0);

// ---------------------------------------------------------------- where things stand

export const inArea = (a: Area, x: number, y: number) => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h;

export const areaOf = (x0: number, y0: number, x1: number, y1: number): Area => ({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x0 - x1) + 1, h: Math.abs(y0 - y1) + 1 });

/** The smallest rectangle round some tiles, or null. */
export function boxOf(tiles: readonly Tile[]): Area | null {
  if (!tiles.length) return null;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of tiles) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return areaOf(x0, y0, x1, y1);
}

const crowds = new WeakMap<QuestDef, Record<'floor' | 'over' | 'rock', Map<string, ObjectRef>>>();

/** Who takes each tile, by the ground they need. */
export function standing(q: QuestDef) {
  let c = crowds.get(q);
  if (!c) {
    c = { floor: new Map(), over: new Map(), rock: new Map() };
    for (const [kind, row] of ALL_ROWS)
      row.list(q).forEach((o, i) => {
        const g = row.ground(o);
        if (g === 'mark' || g === 'edge') return;
        for (const [x, y] of row.tiles(o)) c![g].set(`${x},${y}`, refTo(kind, i));
      });
    crowds.set(q, c);
  }
  return c;
}
