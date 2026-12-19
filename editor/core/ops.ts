// Pure immutable CRUD & hit-testing operations for all quest entities.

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
  type TrapDef,
  type TrapType,
  type TriggerDef,
} from '../../src/engine/types';
import { FURNITURE_CATALOG } from './catalog';
import { ensureUniqueId, mapSize } from './grid';
import { clearTerrainOnTiles, paintTerrainTile } from './terrain';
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

export function doorDefFromPreset(x: number, y: number, d: DoorSide, preset: DoorPreset, lockColor: KeyColor = 'iron'): DoorDef {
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

export function toggleOrPlaceDoor(
  q: QuestDef,
  x: number,
  y: number,
  d: DoorSide,
  preset: DoorPreset,
  lockColor: KeyColor = 'iron'
): { quest: QuestDef; index: number | null } {
  const existing = doorAtEdge(q, x, y, d);
  const nextDef = doorDefFromPreset(x, y, d, preset, lockColor);
  if (existing >= 0) {
    const cur = q.doors[existing];
    const sameKind =
      Boolean(cur.secret) === Boolean(nextDef.secret) &&
      Boolean(cur.illusory) === Boolean(nextDef.illusory) &&
      Boolean(cur.portcullis) === Boolean(nextDef.portcullis) &&
      cur.lock === nextDef.lock &&
      Boolean(cur.stuck) === Boolean(nextDef.stuck) &&
      Boolean(cur.rune) === Boolean(nextDef.rune);
    if (sameKind) {
      return { quest: removeDoor(q, existing), index: null };
    }
    const doors = q.doors.slice();
    doors[existing] = nextDef;
    return { quest: { ...q, doors }, index: existing };
  }
  return { quest: { ...q, doors: [...q.doors, nextDef] }, index: q.doors.length };
}

export function updateDoor(q: QuestDef, index: number, patch: Partial<DoorDef>): QuestDef {
  if (index < 0 || index >= q.doors.length) return q;
  const doors = q.doors.slice();
  const merged: DoorDef = { ...doors[index], ...patch };
  // Clean undefined / false optional flags for tidy TS output
  if (!merged.secret) delete merged.secret;
  if (!merged.portcullis) delete merged.portcullis;
  if (!merged.lock) delete merged.lock;
  if (!merged.stuck) delete merged.stuck;
  if (merged.toughness === undefined) delete merged.toughness;
  if (!merged.rune) delete merged.rune;
  if (!merged.illusory) delete merged.illusory;
  if (!merged.hint) delete merged.hint;
  doors[index] = merged;
  return { ...q, doors };
}

/** Removes a door and shifts `d<n>` references in pieces & sidequests so links stay accurate. */
export function removeDoor(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.doors.length) return q;
  const doors = q.doors.filter((_, i) => i !== index);
  const removedId = `d${index + 1}`;
  const remapDoor = (ref?: string): string | undefined => {
    if (!ref || !/^d\d+$/.test(ref)) return ref;
    if (ref === removedId) return undefined;
    const n = Number(ref.slice(1));
    return n > index + 1 ? `d${n - 1}` : ref;
  };
  const pieces = q.pieces?.map((p) => (p.door ? { ...p, door: remapDoor(p.door) } : p));
  const sidequests = q.sidequests?.map((sq) => (sq.vault ? { ...sq, vault: remapDoor(sq.vault) } : sq));
  return {
    ...q,
    doors,
    ...(pieces ? { pieces } : {}),
    ...(sidequests ? { sidequests } : {}),
  };
}

// ---------------------------------------------------------------- monsters

export function placeMonster(
  q: QuestDef,
  x: number,
  y: number,
  type: MonsterType,
  opts: { boss?: boolean; key?: KeyColor } = {}
): { quest: QuestDef; index: number } {
  const existing = q.monsters.findIndex((m) => m.x === x && m.y === y);
  const entry: MonsterPlacement = { type, x, y };
  if (opts.boss) {
    entry.boss = true;
    entry.id = ensureUniqueId(`boss_${type}`, q.monsters.map((m) => m.id ?? '').filter(Boolean));
  }
  if (opts.key) entry.key = opts.key;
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
  monsters[index] = next;
  return { ...q, monsters };
}

export function removeMonster(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.monsters.length) return q;
  return { ...q, monsters: q.monsters.filter((_, i) => i !== index) };
}

export function moveMonster(q: QuestDef, index: number, x: number, y: number): QuestDef {
  return updateMonster(q, index, { x, y });
}

// ---------------------------------------------------------------- chests

export function placeChest(
  q: QuestDef,
  x: number,
  y: number,
  opts: { gold?: number; kind?: ChestKind } = {}
): { quest: QuestDef; index: number } {
  const existing = q.chests.findIndex((c) => c.x === x && c.y === y);
  const entry: ChestDef = { x, y, gold: opts.gold ?? 50 };
  if (opts.kind) {
    entry.kind = opts.kind;
    if (opts.kind === 'strongbox') entry.locked = true;
    if (opts.kind === 'rack') entry.gear = true;
  }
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
  if (!next.kind) {
    delete next.kind;
    delete next.valuables;
    delete next.locked;
    delete next.gear;
    delete next.trinket;
  } else {
    next.locked = next.kind === 'strongbox' ? true : undefined;
    if (!next.locked) delete next.locked;
    if (next.kind !== 'rack') delete next.gear;
    if (!next.valuables?.length) delete next.valuables;
    if (!next.trinket) delete next.trinket;
  }
  chests[index] = next;
  return { ...q, chests };
}

export function removeChest(q: QuestDef, index: number): QuestDef {
  if (index < 0 || index >= q.chests.length) return q;
  return { ...q, chests: q.chests.filter((_, i) => i !== index) };
}

export function moveChest(q: QuestDef, index: number, x: number, y: number): QuestDef {
  return updateChest(q, index, { x, y });
}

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
  const existing = q.furniture.findIndex((f) => furnitureTiles(f).some(([fx, fy]) => fx === x && fy === y));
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
  const sidequests = q.sidequests?.map((sq) =>
    sq.braziers ? { ...sq, braziers: sq.braziers.filter((b) => b !== removedRef).map(remap) } : sq
  );
  return { ...q, furniture, ...(sidequests ? { sidequests } : {}) };
}

export function moveFurniture(q: QuestDef, index: number, x: number, y: number): QuestDef {
  return updateFurniture(q, index, { x, y });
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

export function removeTrap(q: QuestDef, index: number): QuestDef {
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

export function removeProp(q: QuestDef, index: number): QuestDef {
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
  if (existing >= 0) {
    const next = pieces.slice();
    next[existing] = entry;
    return { quest: { ...q, pieces: next }, index: existing };
  }
  return { quest: { ...q, pieces: [...pieces, entry] }, index: pieces.length };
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
  return updatePiece(q, index, { x: hx, y: hy, tiles });
}

export function removePiece(q: QuestDef, index: number): QuestDef {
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

export function removeKey(q: QuestDef, index: number): QuestDef {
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

export function setExitTile(q: QuestDef, x: number, y: number): QuestDef {
  if (q.exit && q.exit[0] === x && q.exit[1] === y) return { ...q, exit: undefined };
  return { ...q, exit: [x, y] };
}

export function setCompanionTile(q: QuestDef, x: number, y: number): QuestDef {
  if (q.companion && q.companion.x === x && q.companion.y === y) return { ...q, companion: undefined };
  return { ...q, companion: { x, y } };
}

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

export function removeSidequest(q: QuestDef, index: number): QuestDef {
  const sidequests = q.sidequests ?? [];
  if (index < 0 || index >= sidequests.length) return q;
  const next = sidequests.filter((_, i) => i !== index);
  return { ...q, sidequests: next.length ? next : undefined };
}

// ---------------------------------------------------------------- hit-testing & erase

export function entityAtTile(q: QuestDef, x: number, y: number): Selection {
  const startIdx = q.start.findIndex(([sx, sy]) => sx === x && sy === y);
  if (startIdx >= 0) return { kind: 'start', index: startIdx };
  if (q.exit && q.exit[0] === x && q.exit[1] === y) return { kind: 'exit' };
  if (q.companion && q.companion.x === x && q.companion.y === y) return { kind: 'companion' };

  const mIdx = q.monsters.findIndex((m) => m.x === x && m.y === y);
  if (mIdx >= 0) return { kind: 'monster', index: mIdx };

  const cIdx = q.chests.findIndex((c) => c.x === x && c.y === y);
  if (cIdx >= 0) return { kind: 'chest', index: cIdx };

  const kIdx = (q.keys ?? []).findIndex((k) => k.x === x && k.y === y);
  if (kIdx >= 0) return { kind: 'key', index: kIdx };

  const pIdx = (q.props ?? []).findIndex((p) => p.x === x && p.y === y);
  if (pIdx >= 0) return { kind: 'prop', index: pIdx };

  const pcIdx = (q.pieces ?? []).findIndex((p) =>
    p.type === 'bridge' ? (p.tiles ?? [[p.x, p.y]]).some(([tx, ty]) => tx === x && ty === y) : p.x === x && p.y === y
  );
  if (pcIdx >= 0) return { kind: 'piece', index: pcIdx };

  const tIdx = q.traps.findIndex((t) => t.x === x && t.y === y);
  if (tIdx >= 0) return { kind: 'trap', index: tIdx };

  const fIdx = q.furniture.findIndex((f) => furnitureTiles(f).some(([fx, fy]) => fx === x && fy === y));
  if (fIdx >= 0) return { kind: 'furniture', index: fIdx };

  const { w, h } = mapSize(q);
  if (x >= 0 && y >= 0 && x < w && y < h) return { kind: 'tile', x, y };
  return { kind: 'none' };
}

export function eraseAtTile(q: QuestDef, x: number, y: number): QuestDef {
  const hit = entityAtTile(q, x, y);
  switch (hit.kind) {
    case 'monster':
      return removeMonster(q, hit.index);
    case 'chest':
      return removeChest(q, hit.index);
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
    default: {
      // Fall back to clearing terrain on the tile
      const next = clearTerrainOnTiles(q, [[x, y]]);
      if (next !== q) return next;
      return paintTerrainTile(q, x, y, null);
    }
  }
}

export function removeSelection(q: QuestDef, sel: Selection): QuestDef {
  switch (sel.kind) {
    case 'door':
      return removeDoor(q, sel.index);
    case 'monster':
      return removeMonster(q, sel.index);
    case 'chest':
      return removeChest(q, sel.index);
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
