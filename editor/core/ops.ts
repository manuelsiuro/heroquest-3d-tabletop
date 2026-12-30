// Pure immutable CRUD & hit-testing operations for all quest entities.

import type { HabitatId } from '../../src/content/bestiary/habitats';
import type { TraderId } from '../../src/content/traders';
import { furnitureTiles } from '../../src/engine/board';
import {
  type ChestDef,
  type ChestKind,
  type DoorDef,
  type FurnitureDef,
  type FurnitureType,
  type KeyColor,
  type KeyDef,
  type MonsterPlacement,
  type MonsterType,
  type PieceDef,
  type PieceType,
  type PropDef,
  type PropType,
  type QuestDef,
  type SidequestDef,
  type SidequestKind,
  type TraderDef,
  type TrapDef,
  type TrapType,
  type TriggerDef,
} from '../../src/engine/types';
import { FURNITURE_CATALOG } from './catalog';
import { edgeKey } from './digging';
import { ensureUniqueId, isValidFloorTile, mapSize } from './grid';
import { bridgeTiles, KINDS, refTo, relink, type Tile } from './objects';
import { moveFolk, moveScenery, removeScenery } from './places';
import { clearChasms, clearTerrainOnTiles } from './terrain';
import type { DoorPreset, DoorSide, ObjectKind, ObjectRef, Selection } from './types';

/** The quest with an object placed, and its number in its list. */
export interface Placed {
  quest: QuestDef;
  index: number;
}

/** Puts an object in its kind's list, in place of the one at `at` (-1: at the end). */
export function putObject(q: QuestDef, kind: ObjectKind, at: number, o: object): Placed {
  const list = [...KINDS[kind].list(q)];
  const index = at < 0 ? list.length : at;
  list[index] = o;
  return { quest: KINDS[kind].put(q, list), index };
}

function removeAt(q: QuestDef, kind: ObjectKind, index: number): QuestDef {
  const list = KINDS[kind].list(q);
  return list[index] === undefined ? q : KINDS[kind].put(q, list.filter((_, i) => i !== index));
}

const isAt = (x: number, y: number) => (o: { x: number; y: number }) => o.x === x && o.y === y;

/** Takes the fields that say nothing out of an object: `flags` when off or empty, `numbers` when unset. */
function tidy<T extends object>(o: T, flags: ReadonlyArray<keyof T>, numbers: ReadonlyArray<keyof T> = []): T {
  const loose: Partial<T> = o;
  for (const k of flags) if (!o[k] || (Array.isArray(o[k]) && !o[k].length)) delete loose[k];
  for (const k of numbers) if (o[k] === undefined) delete loose[k];
  return o;
}

// ---------------------------------------------------------------- doors

export function doorAtEdge(q: QuestDef, x: number, y: number, d: DoorSide): number {
  const k = edgeKey(x, y, d);
  return q.doors.findIndex((door) => edgeKey(door.x, door.y, door.d) === k);
}

function doorDefFromPreset(x: number, y: number, d: DoorSide, preset: DoorPreset, lockColor: KeyColor = 'iron'): DoorDef {
  switch (preset) {
    case 'wood':
      return { x, y, d };
    case 'secret':
      return { x, y, d, secret: true };
    case 'illusory':
      return { x, y, d, secret: true, illusory: true };
    case 'portcullis':
      return { x, y, d, portcullis: true };
    case 'locked':
      return { x, y, d, lock: lockColor };
    case 'stuck':
      return { x, y, d, stuck: true };
    case 'rune':
      return { x, y, d, rune: true };
    case 'runeSecret':
      return { x, y, d, rune: true, secret: true };
  }
}

/** Whether a door is just what the door tool would place: a click then removes it. */
export function doorIsPreset(d: DoorDef, preset: DoorPreset, lockColor: KeyColor, look?: string): boolean {
  const n = doorDefFromPreset(d.x, d.y, d.d, preset, lockColor);
  return d.lock === n.lock && d.look === look && (['secret', 'illusory', 'portcullis', 'stuck', 'rune'] as const).every((k) => Boolean(d[k]) === Boolean(n[k]));
}

/** Puts a door in the list. One that nothing opens from afar loses its lever, rune stone, sconce or vault. */
function setDoor(q: QuestDef, index: number, door: DoorDef): QuestDef {
  const { quest } = putObject(q, 'door', index, door);
  return door.portcullis || door.rune ? quest : relink(quest, (i) => (i === index ? undefined : i), (i) => i);
}

export function toggleOrPlaceDoor(
  q: QuestDef,
  x: number,
  y: number,
  d: DoorSide,
  preset: DoorPreset,
  lockColor: KeyColor = 'iron',
  look?: string
): { quest: QuestDef; index: number | null } {
  const existing = doorAtEdge(q, x, y, d);
  const door: DoorDef = { ...doorDefFromPreset(x, y, d, preset, lockColor), ...(look && { look }) };
  if (existing < 0) return { quest: { ...q, doors: [...q.doors, door] }, index: q.doors.length };
  if (doorIsPreset(q.doors[existing], preset, lockColor, look)) return { quest: removeDoor(q, existing), index: null };
  return { quest: setDoor(q, existing, door), index: existing };
}

export function updateDoor(q: QuestDef, index: number, patch: Partial<DoorDef>): QuestDef {
  if (!q.doors[index]) return q;
  const merged: DoorDef = { ...q.doors[index], ...patch };
  return setDoor(q, index, tidy(merged, ['secret', 'portcullis', 'lock', 'stuck', 'rune', 'illusory', 'hint', 'look'], ['toughness']));
}

/** Moves a door to another edge of the map, if there is none there. */
export function moveDoor(q: QuestDef, index: number, x: number, y: number, d: DoorSide): QuestDef {
  const { w, h } = mapSize(q);
  const at = doorAtEdge(q, x, y, d);
  if (x < 0 || y < 0 || x >= w || y >= h || (at >= 0 && at !== index)) return q;
  return updateDoor(q, index, { x, y, d });
}

/** Removes a door; what points at the others follows their new numbers. */
export function removeDoor(q: QuestDef, index: number): QuestDef {
  if (!q.doors[index]) return q;
  return relink(removeAt(q, 'door', index), (i) => renumbered(i, index), (i) => i);
}

/** The number an object has once the one at `gone` has left the list. */
const renumbered = (i: number, gone: number) => (i === gone ? undefined : i > gone ? i - 1 : i);

// ---------------------------------------------------------------- monsters

export function placeMonster(
  q: QuestDef,
  x: number,
  y: number,
  type: MonsterType,
  opts: { boss?: boolean; key?: KeyColor; fixed?: boolean; band?: string } = {}
): Placed {
  const entry: MonsterPlacement = { type, x, y };
  if (opts.boss) {
    entry.boss = true;
    entry.id = ensureUniqueId(`boss_${type}`, q.monsters.map((m) => m.id ?? '').filter(Boolean));
  }
  if (opts.key) entry.key = opts.key;
  if (opts.fixed) entry.fixed = true;
  if (opts.band) entry.band = opts.band;
  return putObject(q, 'monster', q.monsters.findIndex(isAt(x, y)), entry);
}

export function updateMonster(q: QuestDef, index: number, patch: Partial<MonsterPlacement>): QuestDef {
  if (!q.monsters[index]) return q;
  const next = tidy({ ...q.monsters[index], ...patch }, ['id', 'name', 'boss', 'phase2Summon', 'move', 'move2', 'key', 'fixed', 'awake', 'band'], ['body', 'atk', 'def', 'phase2At', 'lair']);
  return putObject(q, 'monster', index, next).quest;
}

export const removeMonster = (q: QuestDef, index: number): QuestDef => removeAt(q, 'monster', index);

export function moveMonster(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateMonster(q, index, { x, y });
}

// ---------------------------------------------------------------- chests

export function placeChest(
  q: QuestDef,
  x: number,
  y: number,
  opts: { gold?: number; kind?: ChestKind; bounty?: boolean } = {}
): Placed {
  const entry: ChestDef = { x, y, gold: opts.gold ?? 50 };
  if (opts.kind) {
    entry.kind = opts.kind;
    if (opts.kind === 'strongbox') entry.locked = true;
    if (opts.kind === 'rack') entry.gear = true;
  }
  if (opts.bounty) entry.bounty = true;
  return putObject(q, 'chest', q.chests.findIndex(isAt(x, y)), entry);
}

export function updateChest(q: QuestDef, index: number, patch: Partial<ChestDef>): QuestDef {
  if (!q.chests[index]) return q;
  const next: ChestDef = tidy({ ...q.chests[index], ...patch }, ['id', 'items', 'relic', 'trap', 'key', 'valuables', 'finds', 'bounty']);
  // chosen finds are always there, so nothing is drawn
  if (next.finds) delete next.bounty;
  if (!next.kind) {
    delete next.kind;
    delete next.locked;
    delete next.gear;
    delete next.trinket;
  } else {
    if (next.kind === 'strongbox') next.locked = true;
    else delete next.locked;
    // a rack is made with gear on it
    if (next.kind === 'rack' && patch.kind === 'rack' && patch.gear === undefined) next.gear = true;
    if (next.kind !== 'rack' || next.gear === false) delete next.gear;
    if (!next.trinket) delete next.trinket;
  }
  return putObject(q, 'chest', index, next).quest;
}

export function moveChest(q: QuestDef, index: number, x: number, y: number): QuestDef {
  const old = q.chests[index];
  if (!old || !isValidFloorTile(q, x, y)) return q;
  const next = updateChest(q, index, { x, y });
  if (!q.sidequests?.length) return next;
  const sidequests = q.sidequests.map((sq) =>
    (sq.kind === 'relic' || sq.kind === 'braziers') && sq.x === old.x && sq.y === old.y ? { ...sq, x, y } : sq
  );
  return { ...next, sidequests };
}

// ---------------------------------------------------------------- traders

export const placeTrader = (q: QuestDef, x: number, y: number, trader: TraderId): Placed =>
  putObject(q, 'trader', q.traders?.findIndex(isAt(x, y)) ?? -1, { trader, x, y } satisfies TraderDef);

export const updateTrader = (q: QuestDef, index: number, patch: Partial<TraderDef>): QuestDef =>
  q.traders?.[index] ? putObject(q, 'trader', index, { ...q.traders[index], ...patch }).quest : q;

export function moveTrader(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateTrader(q, index, { x, y });
}

// ---------------------------------------------------------------- quest settings

type QuestSettings = Pick<QuestDef, 'habitats' | 'depth' | 'prize' | 'wanderer'>;

/** Sets what each game draws from; what is empty or automatic is left out of the quest. */
export function updateQuestSettings(q: QuestDef, patch: Partial<QuestSettings>): QuestDef {
  return tidy({ ...q, ...patch }, ['habitats', 'prize'], ['depth']);
}

export const toggleHabitat = (q: QuestDef, id: HabitatId): QuestDef => {
  const cur = q.habitats ?? [];
  return updateQuestSettings(q, { habitats: cur.includes(id) ? cur.filter((h) => h !== id) : [...cur, id] });
};

// ---------------------------------------------------------------- furniture

export function placeFurniture(
  q: QuestDef,
  x: number,
  y: number,
  type: FurnitureType,
  opts: { w?: number; h?: number; rot?: 0 | 1 | 2 | 3; look?: string } = {}
): Placed {
  const meta = FURNITURE_CATALOG[type];
  const entry: FurnitureDef = { type, x, y };
  const w = opts.w ?? meta.defaultW;
  const h = opts.h ?? meta.defaultH;
  if (w > 1) entry.w = w;
  if (h > 1) entry.h = h;
  if (opts.rot) entry.rot = opts.rot;
  if (opts.look) entry.look = opts.look;
  const footprint = furnitureTiles(entry);
  const under = q.furniture.findIndex((f) => furnitureTiles(f).some(([fx, fy]) => footprint.some(([ex, ey]) => fx === ex && fy === ey)));
  return putObject(q, 'furniture', under, entry);
}

export function updateFurniture(q: QuestDef, index: number, patch: Partial<FurnitureDef>): QuestDef {
  if (!q.furniture[index]) return q;
  const next: FurnitureDef = tidy({ ...q.furniture[index], ...patch }, ['rot', 'look']);
  if (next.w !== undefined && next.w <= 1) delete next.w;
  if (next.h !== undefined && next.h <= 1) delete next.h;
  return putObject(q, 'furniture', index, next).quest;
}

export function rotateFurniture(q: QuestDef, index: number): QuestDef {
  const f = q.furniture[index];
  if (!f) return q;
  return updateFurniture(q, index, { w: f.h ?? 1, h: f.w ?? 1, rot: (((f.rot ?? 0) + 1) % 4) as 0 | 1 | 2 | 3 });
}

/** Removes a piece of furniture; the side quests' braziers follow their new numbers. */
export function removeFurniture(q: QuestDef, index: number): QuestDef {
  if (!q.furniture[index]) return q;
  return relink(removeAt(q, 'furniture', index), (i) => i, (i) => renumbered(i, index));
}

export function moveFurniture(q: QuestDef, index: number, x: number, y: number): QuestDef {
  const f = q.furniture[index];
  if (!f || !furnitureTiles({ ...f, x, y }).every(([tx, ty]) => isValidFloorTile(q, tx, ty))) return q;
  return updateFurniture(q, index, { x, y });
}

// ---------------------------------------------------------------- traps

export const placeTrap = (q: QuestDef, x: number, y: number, type: TrapType, look?: string): Placed => putObject(q, 'trap', q.traps.findIndex(isAt(x, y)), { x, y, type, ...(look && { look }) } satisfies TrapDef);

export const updateTrap = (q: QuestDef, index: number, patch: Partial<TrapDef>): QuestDef => (q.traps[index] ? putObject(q, 'trap', index, tidy({ ...q.traps[index], ...patch }, ['look'])).quest : q);

export const moveTrap = (q: QuestDef, index: number, x: number, y: number): QuestDef => (isValidFloorTile(q, x, y) ? updateTrap(q, index, { x, y }) : q);

// ---------------------------------------------------------------- props

export function placeProp(q: QuestDef, x: number, y: number, type: PropType): Placed {
  const props = q.props ?? [];
  const existing = props.findIndex(isAt(x, y));
  // one that stood there leaves its id, which the objective may name
  const id = props[existing]?.id ?? ensureUniqueId(type === 'ward_altar' ? 'altar' : 'shrine', props.map((p) => p.id));
  return putObject(q, 'prop', existing, { id, type, x, y } satisfies PropDef);
}

export const updateProp = (q: QuestDef, index: number, patch: Partial<PropDef>): QuestDef =>
  q.props?.[index] ? putObject(q, 'prop', index, { ...q.props[index], ...patch }).quest : q;

export const moveProp = (q: QuestDef, index: number, x: number, y: number): QuestDef => (isValidFloorTile(q, x, y) ? updateProp(q, index, { x, y }) : q);

// ---------------------------------------------------------------- pieces

export function placePiece(
  q: QuestDef,
  x: number,
  y: number,
  type: PieceType,
  opts: { door?: string; hidden?: boolean } = {}
): Placed {
  const existing = q.pieces?.findIndex((p) => bridgeTiles(p).some(([tx, ty]) => tx === x && ty === y)) ?? -1;
  const entry: PieceDef = { type, x, y };
  if (type === 'bridge') entry.tiles = [[x, y]];
  if (opts.door && (type === 'lever' || type === 'runestone' || type === 'sconce')) entry.door = opts.door;
  if (opts.hidden && type === 'sconce') entry.hidden = true;
  const placed = putObject(q, 'piece', existing, entry);
  return type === 'bridge' ? { ...placed, quest: clearChasms(placed.quest, [[x, y]]) } : placed;
}

export function updatePiece(q: QuestDef, index: number, patch: Partial<PieceDef>): QuestDef {
  if (!q.pieces?.[index]) return q;
  const next: PieceDef = tidy({ ...q.pieces[index], ...patch }, ['door', 'hidden']);
  if (next.type !== 'bridge') delete next.tiles;
  return putObject(q, 'piece', index, next).quest;
}

/** A bridge over these tiles: it stands at the first, and is what is walked on where there was a chasm. */
const layBridge = (q: QuestDef, index: number, tiles: Tile[]): QuestDef => clearChasms(updatePiece(q, index, { x: tiles[0][0], y: tiles[0][1], tiles }), tiles);

/** Adds a tile to a bridge or takes it out; the last one takes the bridge along. */
export function toggleBridgeTile(q: QuestDef, index: number, x: number, y: number): QuestDef {
  const p = q.pieces?.[index];
  if (p?.type !== 'bridge') return q;
  const tiles = bridgeTiles(p);
  const rest = tiles.filter(([tx, ty]) => tx !== x || ty !== y);
  if (!rest.length) return removeAt(q, 'piece', index);
  return layBridge(q, index, rest.length < tiles.length ? rest : [...tiles, [x, y]]);
}

export function movePiece(q: QuestDef, index: number, x: number, y: number): QuestDef {
  const p = q.pieces?.[index];
  if (!p || (p.x === x && p.y === y)) return q;
  const tiles = bridgeTiles(p).map(([tx, ty]): Tile => [tx + x - p.x, ty + y - p.y]);
  if (!tiles.every(([tx, ty]) => isValidFloorTile(q, tx, ty))) return q;
  return p.type === 'bridge' ? layBridge(q, index, tiles) : updatePiece(q, index, { x, y });
}

// ---------------------------------------------------------------- keys & markers

export const placeKey = (q: QuestDef, x: number, y: number, key: KeyColor): Placed => putObject(q, 'key', q.keys?.findIndex(isAt(x, y)) ?? -1, { key, x, y } satisfies KeyDef);

export const updateKey = (q: QuestDef, index: number, patch: Partial<KeyDef>): QuestDef => (q.keys?.[index] ? putObject(q, 'key', index, { ...q.keys[index], ...patch }).quest : q);

export const moveKey = (q: QuestDef, index: number, x: number, y: number): QuestDef => (isValidFloorTile(q, x, y) ? updateKey(q, index, { x, y }) : q);

export function setStartTile(q: QuestDef, slot: 0 | 1 | 2 | 3, x: number, y: number): QuestDef {
  const start = q.start.slice();
  while (start.length <= slot) start.push([x, y]);
  start[slot] = [x, y];
  return { ...q, start };
}

export function moveStart(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!q.start[index] || !isValidFloorTile(q, x, y)) return q;
  return { ...q, start: q.start.map((at, i) => (i === index ? [x, y] : at)) };
}

export const moveExit = (q: QuestDef, x: number, y: number): QuestDef => (isValidFloorTile(q, x, y) ? { ...q, exit: [x, y] } : q);

/** Moves the companion; a rescue side quest is about the same prisoner. */
export function moveCompanion(q: QuestDef, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  const sidequests = q.sidequests?.map((sq) => (sq.kind === 'rescue' ? { ...sq, x, y } : sq));
  return { ...q, companion: { ...q.companion, x, y }, ...(sidequests ? { sidequests } : {}) };
}

/** Whom the companion looks like; undefined: the usual one. */
export function setCompanionFigure(q: QuestDef, figure: NonNullable<QuestDef['companion']>['figure']): QuestDef {
  return q.companion ? { ...q, companion: { x: q.companion.x, y: q.companion.y, ...(figure && { figure }) } } : q;
}

/** Places the exit, or removes it when it is there already. */
export function setExitTile(q: QuestDef, x: number, y: number): QuestDef {
  if (q.exit && q.exit[0] === x && q.exit[1] === y) return { ...q, exit: undefined };
  return { ...q, exit: [x, y] };
}

/** Places the companion, or removes them when they are there already. */
export const setCompanionTile = (q: QuestDef, x: number, y: number): QuestDef =>
  q.companion?.x === x && q.companion.y === y ? { ...q, companion: undefined } : moveCompanion(q, x, y);

// ---------------------------------------------------------------- triggers & sidequests

export function addTrigger(q: QuestDef, preset?: Partial<TriggerDef>): Placed {
  const triggers = q.triggers ?? [];
  const id = ensureUniqueId(preset?.id ?? 'wave', triggers.map((t) => t.id));
  const tr: TriggerDef = {
    id,
    when: preset?.when ?? { kind: 'round', n: 4 },
    spawn: preset?.spawn ?? [],
    ...(preset?.flood ? { flood: preset.flood } : {}),
    ...(preset?.message ? { message: preset.message } : {}),
  };
  return putObject(q, 'trigger', -1, tr);
}

export function updateTrigger(q: QuestDef, index: number, patch: Partial<TriggerDef>): QuestDef {
  if (!q.triggers?.[index]) return q;
  return putObject(q, 'trigger', index, tidy({ ...q.triggers[index], ...patch }, ['message', 'flood'])).quest;
}

export const removeTrigger = (q: QuestDef, index: number): QuestDef => removeAt(q, 'trigger', index);

export function addTriggerSpawn(q: QuestDef, triggerId: string, type: MonsterType, x: number, y: number): QuestDef {
  const triggers = q.triggers ?? [];
  const idx = triggers.findIndex((t) => t.id === triggerId);
  if (idx < 0) return q;
  return updateTrigger(q, idx, { spawn: [...triggers[idx].spawn, { type, x, y }] });
}

export function updateTriggerSpawn(q: QuestDef, triggerIndex: number, spawnIndex: number, patch: Partial<TriggerDef['spawn'][number]>): QuestDef {
  const cur = q.triggers?.[triggerIndex]?.spawn;
  if (!cur?.[spawnIndex]) return q;
  const next = tidy({ ...cur[spawnIndex], ...patch }, [], ['body', 'atk']);
  return updateTrigger(q, triggerIndex, { spawn: cur.map((sp, i) => (i === spawnIndex ? next : sp)) });
}

export function moveTriggerSpawn(q: QuestDef, triggerIndex: number, spawnIndex: number, x: number, y: number): QuestDef {
  return isValidFloorTile(q, x, y) ? updateTriggerSpawn(q, triggerIndex, spawnIndex, { x, y }) : q;
}

export function removeTriggerSpawn(q: QuestDef, triggerIndex: number, spawnIndex: number): QuestDef {
  const spawn = q.triggers?.[triggerIndex]?.spawn;
  return spawn ? updateTrigger(q, triggerIndex, { spawn: spawn.filter((_, i) => i !== spawnIndex) }) : q;
}

export function addSidequest(q: QuestDef, kind: SidequestKind): Placed {
  const sidequests = q.sidequests ?? [];
  const id = ensureUniqueId(`q${sidequests.length + 1}`, sidequests.map((s) => s.id));
  const [sx, sy] = q.start[0] ?? [1, 1];
  const entry: SidequestDef = { id, kind, x: sx, y: sy, gold: 40 };
  return putObject(q, 'sidequest', -1, entry);
}

export function updateSidequest(q: QuestDef, index: number, patch: Partial<SidequestDef>): QuestDef {
  if (!q.sidequests?.[index]) return q;
  return putObject(q, 'sidequest', index, tidy({ ...q.sidequests[index], ...patch }, ['captive', 'relic', 'target', 'trait', 'braziers', 'vault', 'items'])).quest;
}

export function moveSidequest(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateSidequest(q, index, { x, y });
}

export const removeSidequest = (q: QuestDef, index: number): QuestDef => removeAt(q, 'sidequest', index);

// ---------------------------------------------------------------- what is on a tile

/** The kinds a tile may hold, the topmost first (a door stands between two tiles: doorAtEdge). */
const TOP_DOWN: readonly ObjectKind[] = ['start', 'exit', 'companion', 'monster', 'chest', 'trader', 'folk', 'key', 'prop', 'piece', 'trap', 'furniture', 'decor', 'sidequest', 'trigger', 'scenery'];

/** Everything on a tile, the topmost first (of heroes who start there together, the first alone). */
export function entitiesAtTile(q: QuestDef, x: number, y: number): ObjectRef[] {
  return TOP_DOWN.flatMap((kind) => {
    const { list, tiles } = KINDS[kind];
    const here = list(q).flatMap((o, i) => (tiles(o).some(([tx, ty]) => tx === x && ty === y) ? [refTo(kind, i)] : []));
    return kind === 'start' ? here.slice(0, 1) : here;
  });
}

export function entityAtTile(q: QuestDef, x: number, y: number): Selection {
  const [top] = entitiesAtTile(q, x, y);
  if (top) return top;
  const { w, h } = mapSize(q);
  return x >= 0 && y >= 0 && x < w && y < h ? { kind: 'tile', x, y } : { kind: 'none' };
}

/** Takes away the topmost thing on a tile, or else its terrain. `keep` names what is locked against erasing. */
export function eraseAtTile(q: QuestDef, x: number, y: number, keep: (what: ObjectKind | 'terrain') => boolean = () => false): QuestDef {
  // the heroes' starts stay, and what lies under one can still be erased
  const hit = entitiesAtTile(q, x, y).find((o) => o.kind !== 'start' && !keep(o.kind));
  if (!hit) return keep('terrain') ? q : clearTerrainOnTiles(q, [[x, y]]);
  switch (hit.kind) {
    case 'scenery':
      return removeScenery(q, hit.index);
    case 'furniture':
      return removeFurniture(q, hit.index);
    case 'trigger':
      return removeTriggerSpawn(q, hit.index, q.triggers![hit.index].spawn.findIndex(isAt(x, y)));
    case 'piece':
      if (q.pieces![hit.index].type === 'bridge') return toggleBridgeTile(q, hit.index, x, y);
  }
  return removeAt(q, hit.kind, 'index' in hit ? hit.index : 0);
}

/** Moves one object to a tile, when it can stand there. */
export function moveEntity(q: QuestDef, sel: Selection, x: number, y: number): QuestDef {
  switch (sel.kind) {
    case 'monster':
      return moveMonster(q, sel.index, x, y);
    case 'chest':
      return moveChest(q, sel.index, x, y);
    case 'trader':
      return moveTrader(q, sel.index, x, y);
    case 'folk':
      return moveFolk(q, sel.index, x, y);
    case 'scenery':
      return moveScenery(q, sel.index, x, y);
    case 'furniture':
      return moveFurniture(q, sel.index, x, y);
    case 'decor':
      return isValidFloorTile(q, x, y) && q.decor?.[sel.index] ? putObject(q, 'decor', sel.index, { ...q.decor[sel.index], x, y }).quest : q;
    case 'trap':
      return moveTrap(q, sel.index, x, y);
    case 'prop':
      return moveProp(q, sel.index, x, y);
    case 'piece':
      return movePiece(q, sel.index, x, y);
    case 'key':
      return moveKey(q, sel.index, x, y);
    case 'sidequest':
      return moveSidequest(q, sel.index, x, y);
    case 'start':
      return moveStart(q, sel.index, x, y);
    case 'exit':
      return moveExit(q, x, y);
    case 'companion':
      return moveCompanion(q, x, y);
    default:
      return q;
  }
}
