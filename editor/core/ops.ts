// Pure immutable CRUD & hit-testing operations for all quest entities.

import type { HabitatId } from '../../src/content/bestiary/habitats';
import type { TraderId } from '../../src/content/traders';
import { DIR_OF, furnitureTiles } from '../../src/engine/board';
import {
  DX,
  DY,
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
import { ensureUniqueId, isValidFloorTile, mapSize } from './grid';
import { duplicateFolk, duplicateScenery, removeFolk, removeScenery } from './places';
import { clearTerrainOnTiles, terrainMapFromQuest } from './terrain';
import type { DoorPreset, DoorSide, Selection } from './types';

function edgeKey(x: number, y: number, d: DoorSide): string {
  const dir = DIR_OF[d];
  const a = `${x},${y}`;
  const b = `${x + DX[dir]},${y + DY[dir]}`;
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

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
export function doorIsPreset(d: DoorDef, preset: DoorPreset, lockColor: KeyColor): boolean {
  const n = doorDefFromPreset(d.x, d.y, d.d, preset, lockColor);
  return d.lock === n.lock && (['secret', 'illusory', 'portcullis', 'stuck', 'rune'] as const).every((k) => Boolean(d[k]) === Boolean(n[k]));
}

/** Puts a door in the list. One that nothing opens from afar loses its lever, rune stone, sconce or vault. */
function setDoor(q: QuestDef, index: number, door: DoorDef): QuestDef {
  const doors = q.doors.slice();
  doors[index] = door;
  const next = { ...q, doors };
  return door.portcullis || door.rune ? next : relinkDoors(next, (ref) => (ref === `d${index + 1}` ? undefined : ref));
}

/** Renames the doors the pieces and side quests point at; `undefined` unlinks. */
function relinkDoors(q: QuestDef, rename: (ref: string) => string | undefined): QuestDef {
  const relink = <K extends string, T extends { [k in K]?: string }>(list: T[] | undefined, key: K): T[] | undefined =>
    list?.map((o) => {
      const ref: string | undefined = o[key];
      const to = ref && rename(ref);
      if (to === ref) return o;
      const copy = { ...o, [key]: to };
      if (!to) delete copy[key];
      return copy;
    });
  const pieces = relink(q.pieces, 'door');
  const sidequests = relink(q.sidequests, 'vault');
  return { ...q, ...(pieces ? { pieces } : {}), ...(sidequests ? { sidequests } : {}) };
}

export function toggleOrPlaceDoor(
  q: QuestDef,
  x: number,
  y: number,
  d: DoorSide,
  preset: DoorPreset,
  lockColor: KeyColor = 'iron'
): { quest: QuestDef; index: number | null } {
  const existing = doorAtEdge(q, x, y, d);
  if (existing < 0) return { quest: { ...q, doors: [...q.doors, doorDefFromPreset(x, y, d, preset, lockColor)] }, index: q.doors.length };
  if (doorIsPreset(q.doors[existing], preset, lockColor)) return { quest: removeDoor(q, existing), index: null };
  return { quest: setDoor(q, existing, doorDefFromPreset(x, y, d, preset, lockColor)), index: existing };
}

export function updateDoor(q: QuestDef, index: number, patch: Partial<DoorDef>): QuestDef {
  if (index < 0 || index >= q.doors.length) return q;
  const merged: DoorDef = { ...q.doors[index], ...patch };
  // Clean undefined / false optional flags for tidy TS output
  if (!merged.secret) delete merged.secret;
  if (!merged.portcullis) delete merged.portcullis;
  if (!merged.lock) delete merged.lock;
  if (!merged.stuck) delete merged.stuck;
  if (merged.toughness === undefined) delete merged.toughness;
  if (!merged.rune) delete merged.rune;
  if (!merged.illusory) delete merged.illusory;
  if (!merged.hint) delete merged.hint;
  return setDoor(q, index, merged);
}

/** Moves a door to another edge of the map, if there is none there. */
export function moveDoor(q: QuestDef, index: number, x: number, y: number, d: DoorSide): QuestDef {
  const { w, h } = mapSize(q);
  const at = doorAtEdge(q, x, y, d);
  if (x < 0 || y < 0 || x >= w || y >= h || (at >= 0 && at !== index)) return q;
  return updateDoor(q, index, { x, y, d });
}

/** Removes a door and shifts `d<n>` references in pieces & sidequests so links stay accurate. */
export function removeDoor(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.doors.length) return q;
  return relinkDoors({ ...q, doors: q.doors.filter((_, i) => i !== index) }, (ref) => {
    const n = /^d\d+$/.test(ref) ? Number(ref.slice(1)) - 1 : -1;
    return n === index ? undefined : n > index ? `d${n}` : ref;
  });
}

// ---------------------------------------------------------------- monsters

export function placeMonster(
  q: QuestDef,
  x: number,
  y: number,
  type: MonsterType,
  opts: { boss?: boolean; key?: KeyColor; fixed?: boolean; band?: string } = {}
): { quest: QuestDef; index: number } {
  const existing = q.monsters.findIndex((m) => m.x === x && m.y === y);
  const entry: MonsterPlacement = { type, x, y };
  if (opts.boss) {
    entry.boss = true;
    entry.id = ensureUniqueId(`boss_${type}`, q.monsters.map((m) => m.id ?? '').filter(Boolean));
  }
  if (opts.key) entry.key = opts.key;
  if (opts.fixed) entry.fixed = true;
  if (opts.band) entry.band = opts.band;
  if (existing >= 0) {
    const monsters = q.monsters.slice();
    monsters[existing] = entry;
    return { quest: { ...q, monsters }, index: existing };
  }
  return { quest: { ...q, monsters: [...q.monsters, entry] }, index: q.monsters.length };
}

export function updateMonster(q: QuestDef, index: number, patch: Partial<MonsterPlacement>): QuestDef {
  if (index < 0 || index >= q.monsters.length) return q;
  const monsters = q.monsters.slice();
  const next: MonsterPlacement = { ...monsters[index], ...patch };
  if (!next.id) delete next.id;
  if (!next.name) delete next.name;
  if (!next.boss) delete next.boss;
  if (next.body === undefined) delete next.body;
  if (next.atk === undefined) delete next.atk;
  if (next.def === undefined) delete next.def;
  if (next.phase2At === undefined) delete next.phase2At;
  if (!next.phase2Summon?.length) delete next.phase2Summon;
  if (!next.key) delete next.key;
  if (!next.fixed) delete next.fixed;
  if (!next.awake) delete next.awake;
  if (!next.band) delete next.band;
  monsters[index] = next;
  return { ...q, monsters };
}

export function removeMonster(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.monsters.length) return q;
  return { ...q, monsters: q.monsters.filter((_, i) => i !== index) };
}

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
): { quest: QuestDef; index: number } {
  const existing = q.chests.findIndex((c) => c.x === x && c.y === y);
  const entry: ChestDef = { x, y, gold: opts.gold ?? 50 };
  if (opts.kind) {
    entry.kind = opts.kind;
    if (opts.kind === 'strongbox') entry.locked = true;
    if (opts.kind === 'rack') entry.gear = true;
  }
  if (opts.bounty) entry.bounty = true;
  if (existing >= 0) {
    const chests = q.chests.slice();
    chests[existing] = entry;
    return { quest: { ...q, chests }, index: existing };
  }
  return { quest: { ...q, chests: [...q.chests, entry] }, index: q.chests.length };
}

export function updateChest(q: QuestDef, index: number, patch: Partial<ChestDef>): QuestDef {
  if (index < 0 || index >= q.chests.length) return q;
  const chests = q.chests.slice();
  const next: ChestDef = { ...chests[index], ...patch };
  if (!next.id) delete next.id;
  if (!next.items?.length) delete next.items;
  if (!next.relic) delete next.relic;
  if (!next.trap) delete next.trap;
  if (!next.key) delete next.key;
  if (!next.valuables?.length) delete next.valuables;
  // chosen finds are always there, so nothing is drawn
  if (!next.finds?.length) delete next.finds;
  else delete next.bounty;
  if (!next.bounty) delete next.bounty;
  if (!next.kind) {
    delete next.kind;
    delete next.locked;
    delete next.gear;
    delete next.trinket;
  } else {
    next.locked = next.kind === 'strongbox' ? true : undefined;
    if (!next.locked) delete next.locked;
    if (next.kind === 'rack') {
      if (patch.kind === 'rack' && patch.gear === undefined) next.gear = true;
      if (next.gear === false) delete next.gear;
    } else {
      delete next.gear;
    }
    if (!next.trinket) delete next.trinket;
  }
  chests[index] = next;
  return { ...q, chests };
}

function removeChest(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.chests.length) return q;
  return { ...q, chests: q.chests.filter((_, i) => i !== index) };
}

export function moveChest(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (index < 0 || index >= q.chests.length) return q;
  if (!isValidFloorTile(q, x, y)) return q;
  const old = q.chests[index];
  const next = updateChest(q, index, { x, y });
  if (!q.sidequests?.length) return next;
  const sidequests = q.sidequests.map((sq) =>
    (sq.kind === 'relic' || sq.kind === 'braziers') && sq.x === old.x && sq.y === old.y ? { ...sq, x, y } : sq
  );
  return { ...next, sidequests };
}

// ---------------------------------------------------------------- traders

export function placeTrader(q: QuestDef, x: number, y: number, trader: TraderId): { quest: QuestDef; index: number } {
  const traders = q.traders ?? [];
  const existing = traders.findIndex((t) => t.x === x && t.y === y);
  const entry: TraderDef = { trader, x, y };
  if (existing >= 0) return { quest: updateTrader(q, existing, entry), index: existing };
  return { quest: { ...q, traders: [...traders, entry] }, index: traders.length };
}

export function updateTrader(q: QuestDef, index: number, patch: Partial<TraderDef>): QuestDef {
  const traders = q.traders ?? [];
  if (index < 0 || index >= traders.length) return q;
  const next = traders.slice();
  next[index] = { ...next[index], ...patch };
  return { ...q, traders: next };
}

export function moveTrader(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateTrader(q, index, { x, y });
}

function removeTrader(q: QuestDef, index: number): QuestDef {
  const traders = q.traders ?? [];
  if (index < 0 || index >= traders.length) return q;
  const next = traders.filter((_, i) => i !== index);
  return { ...q, traders: next.length ? next : undefined };
}

// ---------------------------------------------------------------- quest settings

type QuestSettings = Pick<QuestDef, 'habitats' | 'depth' | 'prize' | 'wanderer'>;

/** Sets what each game draws from; what is empty or automatic is left out of the quest. */
export function updateQuestSettings(q: QuestDef, patch: Partial<QuestSettings>): QuestDef {
  const next: QuestDef = { ...q, ...patch };
  if (!next.habitats?.length) delete next.habitats;
  if (next.depth === undefined) delete next.depth;
  if (!next.prize) delete next.prize;
  return next;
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
  opts: { w?: number; h?: number; rot?: 0 | 1 | 2 | 3 } = {}
): { quest: QuestDef; index: number } {
  const meta = FURNITURE_CATALOG[type];
  const entry: FurnitureDef = { type, x, y };
  const w = opts.w ?? meta.defaultW;
  const h = opts.h ?? meta.defaultH;
  if (w > 1) entry.w = w;
  if (h > 1) entry.h = h;
  if (opts.rot) entry.rot = opts.rot;
  const footprint = furnitureTiles(entry);
  const existing = q.furniture.findIndex((f) => {
    const fTiles = furnitureTiles(f);
    return fTiles.some(([fx, fy]) => footprint.some(([ex, ey]) => fx === ex && fy === ey));
  });
  if (existing >= 0) {
    const furniture = q.furniture.slice();
    furniture[existing] = entry;
    return { quest: { ...q, furniture }, index: existing };
  }
  return { quest: { ...q, furniture: [...q.furniture, entry] }, index: q.furniture.length };
}

export function updateFurniture(q: QuestDef, index: number, patch: Partial<FurnitureDef>): QuestDef {
  if (index < 0 || index >= q.furniture.length) return q;
  const furniture = q.furniture.slice();
  const next: FurnitureDef = { ...furniture[index], ...patch };
  if (next.w !== undefined && next.w <= 1) delete next.w;
  if (next.h !== undefined && next.h <= 1) delete next.h;
  if (!next.rot) delete next.rot;
  furniture[index] = next;
  return { ...q, furniture };
}

export function rotateFurniture(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.furniture.length) return q;
  const f = q.furniture[index];
  const w = f.w ?? 1;
  const h = f.h ?? 1;
  const rot = (((f.rot ?? 0) + 1) % 4) as 0 | 1 | 2 | 3;
  return updateFurniture(q, index, {
    w: h > 1 ? h : undefined,
    h: w > 1 ? w : undefined,
    rot: rot || undefined,
  });
}

export function removeFurniture(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.furniture.length) return q;
  const furniture = q.furniture.filter((_, i) => i !== index);
  const removedRef = `f${index}`;
  const remap = (b: string) => {
    const n = Number(b.slice(1));
    return n > index ? `f${n - 1}` : b;
  };
  const sidequests = q.sidequests?.map((sq) => {
    if (!sq.braziers) return sq;
    const copy: SidequestDef = { ...sq, braziers: sq.braziers.filter((b) => b !== removedRef).map(remap) };
    if (!copy.braziers?.length) delete copy.braziers;
    return copy;
  });
  return { ...q, furniture, ...(sidequests ? { sidequests } : {}) };
}

export function moveFurniture(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (index < 0 || index >= q.furniture.length) return q;
  const f = q.furniture[index];
  const candidate = { ...f, x, y };
  if (!furnitureTiles(candidate).every(([tx, ty]) => isValidFloorTile(q, tx, ty))) return q;
  return updateFurniture(q, index, { x, y });
}

export function moveTrap(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateTrap(q, index, { x, y });
}

export function moveProp(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateProp(q, index, { x, y });
}

// ---------------------------------------------------------------- traps

export function placeTrap(q: QuestDef, x: number, y: number, type: TrapType): { quest: QuestDef; index: number } {
  const existing = q.traps.findIndex((t) => t.x === x && t.y === y);
  const entry: TrapDef = { x, y, type };
  if (existing >= 0) {
    const traps = q.traps.slice();
    traps[existing] = entry;
    return { quest: { ...q, traps }, index: existing };
  }
  return { quest: { ...q, traps: [...q.traps, entry] }, index: q.traps.length };
}

export function updateTrap(q: QuestDef, index: number, patch: Partial<TrapDef>): QuestDef {
  if (index < 0 || index >= q.traps.length) return q;
  const traps = q.traps.slice();
  traps[index] = { ...traps[index], ...patch };
  return { ...q, traps };
}

function removeTrap(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.traps.length) return q;
  return { ...q, traps: q.traps.filter((_, i) => i !== index) };
}

// ---------------------------------------------------------------- props

export function placeProp(q: QuestDef, x: number, y: number, type: PropType): { quest: QuestDef; index: number } {
  const props = q.props ?? [];
  const existing = props.findIndex((p) => p.x === x && p.y === y);
  const id = ensureUniqueId(type === 'ward_altar' ? 'altar' : 'shrine', props.map((p) => p.id));
  const entry: PropDef = { id, type, x, y };
  if (existing >= 0) {
    const next = props.slice();
    next[existing] = { ...entry, id: props[existing].id };
    return { quest: { ...q, props: next }, index: existing };
  }
  return { quest: { ...q, props: [...props, entry] }, index: props.length };
}

export function updateProp(q: QuestDef, index: number, patch: Partial<PropDef>): QuestDef {
  const props = q.props ?? [];
  if (index < 0 || index >= props.length) return q;
  const next = props.slice();
  next[index] = { ...next[index], ...patch };
  return { ...q, props: next };
}

function removeProp(q: QuestDef, index: number): QuestDef {
  const props = q.props ?? [];
  if (index < 0 || index >= props.length) return q;
  const next = props.filter((_, i) => i !== index);
  return { ...q, props: next.length ? next : undefined };
}

// ---------------------------------------------------------------- pieces

export function placePiece(
  q: QuestDef,
  x: number,
  y: number,
  type: PieceType,
  opts: { door?: string; hidden?: boolean } = {}
): { quest: QuestDef; index: number } {
  const pieces = q.pieces ?? [];
  const existing = pieces.findIndex((p) =>
    p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]).some(([tx, ty]) => tx === x && ty === y) : p.x === x && p.y === y
  );
  const entry: PieceDef = { type, x, y };
  if (type === 'bridge') entry.tiles = [[x, y]];
  if (opts.door && (type === 'lever' || type === 'runestone' || type === 'sconce')) entry.door = opts.door;
  if (opts.hidden && type === 'sconce') entry.hidden = true;
  const base = existing >= 0
    ? { ...q, pieces: pieces.map((pc, i) => (i === existing ? entry : pc)) }
    : { ...q, pieces: [...pieces, entry] };
  const idx = existing >= 0 ? existing : pieces.length;
  if (type === 'bridge') {
    const tMap = terrainMapFromQuest(base);
    if (tMap.get(`${x},${y}`) === 'chasm') {
      return { quest: clearTerrainOnTiles(base, [[x, y]]), index: idx };
    }
  }
  return { quest: base, index: idx };
}

export function updatePiece(q: QuestDef, index: number, patch: Partial<PieceDef>): QuestDef {
  const pieces = q.pieces ?? [];
  if (index < 0 || index >= pieces.length) return q;
  const next = pieces.slice();
  const merged: PieceDef = { ...next[index], ...patch };
  if (!merged.door) delete merged.door;
  if (!merged.hidden) delete merged.hidden;
  if (merged.type !== 'bridge') delete merged.tiles;
  next[index] = merged;
  return { ...q, pieces: next };
}

export function toggleBridgeTile(q: QuestDef, index: number, x: number, y: number): QuestDef {
  const pieces = q.pieces ?? [];
  if (index < 0 || index >= pieces.length) return q;
  const p = pieces[index];
  if (p.type !== 'bridge') return q;
  const tiles = (p.tiles ?? [[p.x, p.y]]).slice();
  const found = tiles.findIndex(([tx, ty]) => tx === x && ty === y);
  if (found >= 0) {
    if (tiles.length === 1) return removePiece(q, index);
    tiles.splice(found, 1);
  } else {
    tiles.push([x, y]);
  }
  const [hx, hy] = tiles[0];
  let next = updatePiece(q, index, { x: hx, y: hy, tiles });
  const tMap = terrainMapFromQuest(next);
  const chasmTiles = tiles.filter(([tx, ty]) => tMap.get(`${tx},${ty}`) === 'chasm');
  if (chasmTiles.length) next = clearTerrainOnTiles(next, chasmTiles);
  return next;
}

export function movePiece(q: QuestDef, index: number, x: number, y: number): QuestDef {
  const pieces = q.pieces ?? [];
  if (index < 0 || index >= pieces.length) return q;
  const p = pieces[index];
  if (p.type === 'bridge') {
    const dx = x - p.x;
    const dy = y - p.y;
    if (dx === 0 && dy === 0) return q;
    const curTiles = p.tiles ?? [[p.x, p.y]];
    const shifted = curTiles.map(([tx, ty]): [number, number] => [tx + dx, ty + dy]);
    if (!shifted.every(([tx, ty]) => isValidFloorTile(q, tx, ty))) return q;
    let next = updatePiece(q, index, { x: shifted[0][0], y: shifted[0][1], tiles: shifted });
    const tMap = terrainMapFromQuest(next);
    const chasmTiles = shifted.filter(([tx, ty]) => tMap.get(`${tx},${ty}`) === 'chasm');
    if (chasmTiles.length) next = clearTerrainOnTiles(next, chasmTiles);
    return next;
  }
  if (!isValidFloorTile(q, x, y)) return q;
  return updatePiece(q, index, { x, y });
}

function removePiece(q: QuestDef, index: number): QuestDef {
  const pieces = q.pieces ?? [];
  if (index < 0 || index >= pieces.length) return q;
  const next = pieces.filter((_, i) => i !== index);
  return { ...q, pieces: next.length ? next : undefined };
}

// ---------------------------------------------------------------- keys & markers

export function placeKey(q: QuestDef, x: number, y: number, key: KeyColor): { quest: QuestDef; index: number } {
  const keys = q.keys ?? [];
  const existing = keys.findIndex((k) => k.x === x && k.y === y);
  const entry: KeyDef = { key, x, y };
  if (existing >= 0) {
    const next = keys.slice();
    next[existing] = entry;
    return { quest: { ...q, keys: next }, index: existing };
  }
  return { quest: { ...q, keys: [...keys, entry] }, index: keys.length };
}

export function updateKey(q: QuestDef, index: number, patch: Partial<KeyDef>): QuestDef {
  const keys = q.keys ?? [];
  if (index < 0 || index >= keys.length) return q;
  const next = keys.slice();
  next[index] = { ...next[index], ...patch };
  return { ...q, keys: next };
}

export function moveKey(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateKey(q, index, { x, y });
}

function removeKey(q: QuestDef, index: number): QuestDef {
  const keys = q.keys ?? [];
  if (index < 0 || index >= keys.length) return q;
  const next = keys.filter((_, i) => i !== index);
  return { ...q, keys: next.length ? next : undefined };
}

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
  return { ...q, companion: { x, y }, ...(sidequests ? { sidequests } : {}) };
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

export function addTrigger(q: QuestDef, preset?: Partial<TriggerDef>): { quest: QuestDef; index: number } {
  const triggers = q.triggers ?? [];
  const id = ensureUniqueId(preset?.id ?? 'wave', triggers.map((t) => t.id));
  const tr: TriggerDef = {
    id,
    when: preset?.when ?? { kind: 'round', n: 4 },
    spawn: preset?.spawn ?? [],
    ...(preset?.flood ? { flood: preset.flood } : {}),
    ...(preset?.message ? { message: preset.message } : {}),
  };
  return { quest: { ...q, triggers: [...triggers, tr] }, index: triggers.length };
}

export function updateTrigger(q: QuestDef, index: number, patch: Partial<TriggerDef>): QuestDef {
  const triggers = q.triggers ?? [];
  if (index < 0 || index >= triggers.length) return q;
  const next = triggers.slice();
  const merged: TriggerDef = { ...next[index], ...patch };
  if (!merged.message) delete merged.message;
  if (!merged.flood) delete merged.flood;
  next[index] = merged;
  return { ...q, triggers: next };
}

export function removeTrigger(q: QuestDef, index: number): QuestDef {
  const triggers = q.triggers ?? [];
  if (index < 0 || index >= triggers.length) return q;
  const next = triggers.filter((_, i) => i !== index);
  return { ...q, triggers: next.length ? next : undefined };
}

export function addTriggerSpawn(q: QuestDef, triggerId: string, type: MonsterType, x: number, y: number): QuestDef {
  const triggers = q.triggers ?? [];
  const idx = triggers.findIndex((t) => t.id === triggerId);
  if (idx < 0) return q;
  return updateTrigger(q, idx, { spawn: [...triggers[idx].spawn, { type, x, y }] });
}

export function updateTriggerSpawn(q: QuestDef, triggerIndex: number, spawnIndex: number, patch: Partial<TriggerDef['spawn'][number]>): QuestDef {
  const cur = q.triggers?.[triggerIndex]?.spawn;
  if (!cur?.[spawnIndex]) return q;
  const next = { ...cur[spawnIndex], ...patch };
  if (next.body === undefined) delete next.body;
  if (next.atk === undefined) delete next.atk;
  return updateTrigger(q, triggerIndex, { spawn: cur.map((sp, i) => (i === spawnIndex ? next : sp)) });
}

export function moveTriggerSpawn(q: QuestDef, triggerIndex: number, spawnIndex: number, x: number, y: number): QuestDef {
  return isValidFloorTile(q, x, y) ? updateTriggerSpawn(q, triggerIndex, spawnIndex, { x, y }) : q;
}

export function removeTriggerSpawn(q: QuestDef, triggerIndex: number, spawnIndex: number): QuestDef {
  const triggers = q.triggers ?? [];
  if (triggerIndex < 0 || triggerIndex >= triggers.length) return q;
  return updateTrigger(q, triggerIndex, { spawn: triggers[triggerIndex].spawn.filter((_, i) => i !== spawnIndex) });
}

export function addSidequest(q: QuestDef, kind: SidequestKind): { quest: QuestDef; index: number } {
  const sidequests = q.sidequests ?? [];
  const id = ensureUniqueId(`q${sidequests.length + 1}`, sidequests.map((s) => s.id));
  const [sx, sy] = q.start[0] ?? [1, 1];
  const entry: SidequestDef = { id, kind, x: sx, y: sy, gold: 40 };
  return { quest: { ...q, sidequests: [...sidequests, entry] }, index: sidequests.length };
}

export function updateSidequest(q: QuestDef, index: number, patch: Partial<SidequestDef>): QuestDef {
  const sidequests = q.sidequests ?? [];
  if (index < 0 || index >= sidequests.length) return q;
  const next = sidequests.slice();
  const merged: SidequestDef = { ...next[index], ...patch };
  if (!merged.captive) delete merged.captive;
  if (!merged.relic) delete merged.relic;
  if (!merged.target) delete merged.target;
  if (!merged.trait) delete merged.trait;
  if (!merged.braziers?.length) delete merged.braziers;
  if (!merged.vault) delete merged.vault;
  if (!merged.items?.length) delete merged.items;
  next[index] = merged;
  return { ...q, sidequests: next };
}

export function moveSidequest(q: QuestDef, index: number, x: number, y: number): QuestDef {
  if (!isValidFloorTile(q, x, y)) return q;
  return updateSidequest(q, index, { x, y });
}

export function removeSidequest(q: QuestDef, index: number): QuestDef {
  const sidequests = q.sidequests ?? [];
  if (index < 0 || index >= sidequests.length) return q;
  const next = sidequests.filter((_, i) => i !== index);
  return { ...q, sidequests: next.length ? next : undefined };
}

// ---------------------------------------------------------------- duplicate & hit-testing & erase

function findNearbyFreeTile(q: QuestDef, ox: number, oy: number, w = 1, h = 1): [number, number] | null {
  const { w: mw, h: mh } = mapSize(q);
  const fits = (x: number, y: number) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (!isValidFloorTile(q, x + dx, y + dy)) return false;
      }
    }
    return true;
  };
  const occupied = (x: number, y: number) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const hit = entityAtTile(q, x + dx, y + dy);
        if (hit.kind !== 'tile' && hit.kind !== 'none') return true;
      }
    }
    return false;
  };
  for (let r = 1; r <= Math.max(mw, mh); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = ox + dx;
        const ty = oy + dy;
        if (fits(tx, ty) && !occupied(tx, ty)) return [tx, ty];
      }
    }
  }
  return null;
}

export function duplicateSelection(q: QuestDef, sel: Selection): { quest: QuestDef; selection: Selection } {
  switch (sel.kind) {
    case 'monster': {
      const m = q.monsters[sel.index];
      if (!m) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, m.x, m.y) ?? [m.x, m.y];
      const copy: MonsterPlacement = { ...structuredClone(m), x: pos[0], y: pos[1] };
      if (copy.id) copy.id = ensureUniqueId(copy.id, q.monsters.map((x) => x.id ?? '').filter(Boolean));
      return {
        quest: { ...q, monsters: [...q.monsters, copy] },
        selection: { kind: 'monster', index: q.monsters.length },
      };
    }
    case 'chest': {
      const c = q.chests[sel.index];
      if (!c) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, c.x, c.y) ?? [c.x, c.y];
      const copy: ChestDef = { ...structuredClone(c), x: pos[0], y: pos[1] };
      if (copy.id) copy.id = ensureUniqueId(copy.id, q.chests.map((x) => x.id ?? '').filter(Boolean));
      return {
        quest: { ...q, chests: [...q.chests, copy] },
        selection: { kind: 'chest', index: q.chests.length },
      };
    }
    case 'trader': {
      const traders = q.traders ?? [];
      const t = traders[sel.index];
      if (!t) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, t.x, t.y) ?? [t.x, t.y];
      return {
        quest: { ...q, traders: [...traders, { ...t, x: pos[0], y: pos[1] }] },
        selection: { kind: 'trader', index: traders.length },
      };
    }
    case 'folk': {
      const f = q.folk?.[sel.index];
      const pos = f && findNearbyFreeTile(q, f.x, f.y);
      const done = pos && duplicateFolk(q, sel.index, pos[0], pos[1]);
      return done ? { quest: done.quest, selection: { kind: 'folk', index: done.index } } : { quest: q, selection: sel };
    }
    case 'scenery': {
      const done = duplicateScenery(q, sel.index);
      return done ? { quest: done.quest, selection: { kind: 'scenery', index: done.index } } : { quest: q, selection: sel };
    }
    case 'furniture': {
      const f = q.furniture[sel.index];
      if (!f) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, f.x, f.y, f.w ?? 1, f.h ?? 1) ?? [f.x, f.y];
      const copy: FurnitureDef = { ...structuredClone(f), x: pos[0], y: pos[1] };
      return {
        quest: { ...q, furniture: [...q.furniture, copy] },
        selection: { kind: 'furniture', index: q.furniture.length },
      };
    }
    case 'trap': {
      const t = q.traps[sel.index];
      if (!t) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, t.x, t.y) ?? [t.x, t.y];
      return {
        quest: { ...q, traps: [...q.traps, { ...t, x: pos[0], y: pos[1] }] },
        selection: { kind: 'trap', index: q.traps.length },
      };
    }
    case 'prop': {
      const props = q.props ?? [];
      const p = props[sel.index];
      if (!p) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, p.x, p.y) ?? [p.x, p.y];
      const copy: PropDef = { ...p, id: ensureUniqueId(p.id, props.map((x) => x.id)), x: pos[0], y: pos[1] };
      return {
        quest: { ...q, props: [...props, copy] },
        selection: { kind: 'prop', index: props.length },
      };
    }
    case 'piece': {
      const pieces = q.pieces ?? [];
      const p = pieces[sel.index];
      if (!p) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, p.x, p.y) ?? [p.x, p.y];
      const copy: PieceDef = { ...structuredClone(p), x: pos[0], y: pos[1] };
      if (copy.type === 'bridge') {
        const dx = pos[0] - p.x;
        const dy = pos[1] - p.y;
        copy.tiles = (p.tiles ?? [[p.x, p.y]]).map(([tx, ty]): [number, number] => [tx + dx, ty + dy]);
      }
      return {
        quest: { ...q, pieces: [...pieces, copy] },
        selection: { kind: 'piece', index: pieces.length },
      };
    }
    case 'key': {
      const keys = q.keys ?? [];
      const k = keys[sel.index];
      if (!k) return { quest: q, selection: sel };
      const pos = findNearbyFreeTile(q, k.x, k.y) ?? [k.x, k.y];
      return {
        quest: { ...q, keys: [...keys, { ...k, x: pos[0], y: pos[1] }] },
        selection: { kind: 'key', index: keys.length },
      };
    }
    default:
      return { quest: q, selection: sel };
  }
}

export function entitiesAtTile(q: QuestDef, x: number, y: number): Selection[] {
  const out: Selection[] = [];
  const startIdx = q.start.findIndex(([sx, sy]) => sx === x && sy === y);
  if (startIdx >= 0) out.push({ kind: 'start', index: startIdx });
  if (q.exit && q.exit[0] === x && q.exit[1] === y) out.push({ kind: 'exit' });
  if (q.companion && q.companion.x === x && q.companion.y === y) out.push({ kind: 'companion' });

  q.monsters.forEach((m, i) => {
    if (m.x === x && m.y === y) out.push({ kind: 'monster', index: i });
  });
  q.chests.forEach((c, i) => {
    if (c.x === x && c.y === y) out.push({ kind: 'chest', index: i });
  });
  (q.traders ?? []).forEach((t, i) => {
    if (t.x === x && t.y === y) out.push({ kind: 'trader', index: i });
  });
  (q.folk ?? []).forEach((f, i) => {
    if (f.x === x && f.y === y) out.push({ kind: 'folk', index: i });
  });
  (q.keys ?? []).forEach((k, i) => {
    if (k.x === x && k.y === y) out.push({ kind: 'key', index: i });
  });
  (q.props ?? []).forEach((p, i) => {
    if (p.x === x && p.y === y) out.push({ kind: 'prop', index: i });
  });
  (q.pieces ?? []).forEach((p, i) => {
    const match = p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]).some(([tx, ty]) => tx === x && ty === y) : p.x === x && p.y === y;
    if (match) out.push({ kind: 'piece', index: i });
  });
  q.traps.forEach((t, i) => {
    if (t.x === x && t.y === y) out.push({ kind: 'trap', index: i });
  });
  q.furniture.forEach((f, i) => {
    if (furnitureTiles(f).some(([fx, fy]) => fx === x && fy === y)) out.push({ kind: 'furniture', index: i });
  });
  (q.sidequests ?? []).forEach((sq, i) => {
    if (sq.x === x && sq.y === y) out.push({ kind: 'sidequest', index: i });
  });
  (q.triggers ?? []).forEach((tr, i) => {
    if (tr.spawn.some((sp) => sp.x === x && sp.y === y)) out.push({ kind: 'trigger', index: i });
  });
  (q.scenery ?? []).forEach((s, i) => {
    if (furnitureTiles(s).some(([sx, sy]) => sx === x && sy === y)) out.push({ kind: 'scenery', index: i });
  });
  return out;
}

export function entityAtTile(q: QuestDef, x: number, y: number): Selection {
  const hits = entitiesAtTile(q, x, y);
  if (hits.length > 0) return hits[0];
  const { w, h } = mapSize(q);
  if (x >= 0 && y >= 0 && x < w && y < h) return { kind: 'tile', x, y };
  return { kind: 'none' };
}

export function eraseAtTile(q: QuestDef, x: number, y: number): QuestDef {
  // Skip hero start tiles so entities stacked under a start can still be erased
  const hit = entitiesAtTile(q, x, y).find((s) => s.kind !== 'start');
  if (hit) {
    switch (hit.kind) {
      case 'monster':
        return removeMonster(q, hit.index);
      case 'chest':
        return removeChest(q, hit.index);
      case 'trader':
        return removeTrader(q, hit.index);
      case 'folk':
        return removeFolk(q, hit.index);
      case 'scenery':
        return removeScenery(q, hit.index);
      case 'key':
        return removeKey(q, hit.index);
      case 'prop':
        return removeProp(q, hit.index);
      case 'piece': {
        const p = q.pieces?.[hit.index];
        if (p?.type === 'bridge') return toggleBridgeTile(q, hit.index, x, y);
        return removePiece(q, hit.index);
      }
      case 'trap':
        return removeTrap(q, hit.index);
      case 'furniture':
        return removeFurniture(q, hit.index);
      case 'exit':
        return { ...q, exit: undefined };
      case 'companion':
        return { ...q, companion: undefined };
      case 'sidequest':
        return removeSidequest(q, hit.index);
      case 'trigger': {
        const tr = q.triggers?.[hit.index];
        if (!tr) return q;
        const spIdx = tr.spawn.findIndex((sp) => sp.x === x && sp.y === y);
        if (spIdx >= 0) return removeTriggerSpawn(q, hit.index, spIdx);
        return q;
      }
    }
  }
  return clearTerrainOnTiles(q, [[x, y]]);
}

export function removeSelection(q: QuestDef, sel: Selection): QuestDef {
  switch (sel.kind) {
    case 'door':
      return removeDoor(q, sel.index);
    case 'monster':
      return removeMonster(q, sel.index);
    case 'chest':
      return removeChest(q, sel.index);
    case 'trader':
      return removeTrader(q, sel.index);
    case 'folk':
      return removeFolk(q, sel.index);
    case 'scenery':
      return removeScenery(q, sel.index);
    case 'furniture':
      return removeFurniture(q, sel.index);
    case 'trap':
      return removeTrap(q, sel.index);
    case 'prop':
      return removeProp(q, sel.index);
    case 'piece':
      return removePiece(q, sel.index);
    case 'key':
      return removeKey(q, sel.index);
    case 'exit':
      return { ...q, exit: undefined };
    case 'companion':
      return { ...q, companion: undefined };
    case 'trigger':
      return removeTrigger(q, sel.index);
    case 'sidequest':
      return removeSidequest(q, sel.index);
    default:
      return q;
  }
}
