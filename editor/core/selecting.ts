// Several objects, or a piece of the map, handled as one: picked, moved, turned, deleted, renamed.

import type { QuestDef } from '../../src/engine/types';
import { clearRect, dropLostDoors, doorFits, regionAt, setTiles } from './digging';
import { isRoomChar, mapSize, nextFreeRoomLetter } from './grid';
import { ALL_ROWS, boxOf, idOf, inArea, isObject, KINDS, nameOf, objectOf, OBJECT_KINDS, rebuild, refKey, refTo, standing, tilesOf, trimmed, type Tile, type Turn } from './objects';
import { openPlots, seatScenery } from './places';
import { clearTerrainOnTiles, compressTerrainRects, terrainMapFromQuest } from './terrain';
import type { Area, ObjectKind, ObjectRef, Selection } from './types';
import type { ScenarioChapter } from '../../src/scenario/pack';

// ---------------------------------------------------------------- picking

/** Every object that lies whole on tiles that pass. A door is among them when both its sides are. */
export function objectsWhere(q: QuestDef, inside: (x: number, y: number) => boolean, skip: (k: ObjectKind) => boolean = () => false): ObjectRef[] {
  return OBJECT_KINDS.filter((k) => !skip(k)).flatMap((kind) =>
    KINDS[kind].list(q).flatMap((o, i) => {
      const tiles = KINDS[kind].tiles(o);
      return tiles.length && tiles.every(([x, y]) => inside(x, y)) ? [refTo(kind, i)] : [];
    })
  );
}
export const objectsIn = (q: QuestDef, a: Area, skip?: (k: ObjectKind) => boolean) => objectsWhere(q, (x, y) => inArea(a, x, y), skip);
export const objectsInRoom = (q: QuestDef, letter: string, skip?: (k: ObjectKind) => boolean) => objectsWhere(q, (x, y) => q.map[y]?.[x] === letter, skip);
const allOfKind = (q: QuestDef, kind: ObjectKind): ObjectRef[] => KINDS[kind].list(q).map((_, i) => refTo(kind, i));
/** Everything that is the same thing: all goblins, all tables. */
export const allAlike = (q: QuestDef, ref: ObjectRef): ObjectRef[] => {
  const type = (r: ObjectRef) => (objectOf(q, r) as { type?: string } | undefined)?.type;
  const name = nameOf(q, ref);
  return allOfKind(q, ref.kind).filter((r) => (type(ref) ? type(r) === type(ref) : nameOf(q, r) === name));
};

/** A list of objects as a selection: none, the one, or many. */
export function selectionOf(items: readonly ObjectRef[]): Selection {
  const once = [...new Map(items.map((r) => [refKey(r), r])).values()];
  return once.length === 0 ? { kind: 'none' } : once.length === 1 ? once[0] : { kind: 'many', items: once };
}

/** The objects a selection stands for: those of an area or a room too. */
export function objectsOf(q: QuestDef, sel: Selection): ObjectRef[] {
  if (sel.kind === 'many') return sel.items;
  if (sel.kind === 'area') return objectsIn(q, sel);
  if (sel.kind === 'room') return objectsInRoom(q, sel.letter);
  return isObject(sel) ? [sel] : [];
}

/** Adds an object to what is selected, or takes it out. */
export function toggled(q: QuestDef, sel: Selection, ref: ObjectRef): Selection {
  const now = sel.kind === 'many' || isObject(sel) ? objectsOf(q, sel) : [];
  const rest = now.filter((r) => refKey(r) !== refKey(ref));
  return selectionOf(rest.length < now.length ? rest : [...now, ref]);
}

/** The rectangle a selection takes on the map, or null. */
export function boundsOf(q: QuestDef, sel: Selection): Area | null {
  if (sel.kind === 'area') return { x: sel.x, y: sel.y, w: sel.w, h: sel.h };
  if (sel.kind === 'tile') return { x: sel.x, y: sel.y, w: 1, h: 1 };
  if (sel.kind === 'room') return boxOf(q.map.flatMap((row, y) => [...row].flatMap((c, x): Tile[] => (c === sel.letter ? [[x, y]] : []))));
  return boxOf(objectsOf(q, sel).flatMap((r) => tilesOf(q, r)));
}

// ---------------------------------------------------------------- moving

export type Outcome = { quest: QuestDef; reason?: undefined } | { quest?: undefined; reason: string };

/**
 * Moves (or turns) objects, all or none. Each needs floor under it; scenery makes its own rock of free ground.
 * Doors belong to their walls: they stay when other things move, and move only on their own.
 */
export function moveObjects(q: QuestDef, items: readonly ObjectRef[], t: Turn): Outcome {
  const moving = items.every((r) => r.kind === 'door') ? items : items.filter((r) => r.kind !== 'door');
  const keys = new Set(moving.map(refKey));
  const plots = plotsAmong(moving);
  const ground = openPlots(q, plots);
  for (const ref of moving) {
    const row = KINDS[ref.kind];
    const o = objectOf(q, ref);
    if (o === undefined) return { reason: 'It is no longer there.' };
    const next = row.turned(o, t);
    if (ref.kind === 'door' && !doorFits(q, next as { x: number; y: number; d: 'N' })) return { reason: `${nameOf(q, ref)} would stand in no wall.` };
    if (row.ground(o) === 'rock') continue;
    const bad = row.tiles(next).find(([x, y]) => regionAt(ground, x, y) === '#');
    if (bad) return { reason: `${nameOf(q, ref)} would stand ${q.map[bad[1]]?.[bad[0]] === undefined ? 'off the map' : 'in rock'} at (${bad}).` };
  }
  const seated = seatScenery(rebuild(ground, (kind, o, i, row) => (keys.has(`${kind}:${i}`) ? row.turned(o, t) : o)), plots);
  return seated.quest ? { quest: spanChasms(seated.quest) } : seated;
}

const plotsAmong = (items: readonly ObjectRef[]): number[] => items.flatMap((r) => (r.kind === 'scenery' ? [r.index] : []));

/** A bridge laid over a chasm is what is walked on there. */
export function spanChasms(q: QuestDef): QuestDef {
  const chasm = terrainMapFromQuest(q);
  const under = (q.pieces ?? []).filter((p) => p.type === 'bridge').flatMap((p) => KINDS.piece.tiles(p)).filter(([x, y]) => chasm.get(`${x},${y}`) === 'chasm');
  return under.length ? clearTerrainOnTiles(q, under) : q;
}

/** Deletes objects; the heroes' starts stay, for a quest needs its four. */
export function removeObjects(q: QuestDef, items: readonly ObjectRef[]): QuestDef {
  const keys = new Set(items.filter((r) => r.kind !== 'start').map(refKey));
  return keys.size ? rebuild(openPlots(q, plotsAmong(items)), (kind, o, i) => (keys.has(`${kind}:${i}`) ? null : o)) : q;
}

/** Where a turned rectangle comes to lie. */
export function turnedArea(a: Area, t: Turn): Area {
  return boxOf([t.at(a.x, a.y), t.at(a.x + a.w - 1, a.y + a.h - 1)])!;
}

/**
 * Moves (or turns, or mirrors) a piece of the map with its tiles, rooms, doors, terrain and objects. Every
 * link to what stays outside is kept. It must land on rock, or corridor on corridor; the rooms cut in two
 * give the piece moved a letter of its own.
 */
export function turnArea(q: QuestDef, a: Area, t: Turn): Outcome {
  const { w, h } = mapSize(q);
  const inside = (x: number, y: number) => inArea(a, x, y);
  // what stands across the edge can neither come nor stay
  for (const [kind, row] of ALL_ROWS) {
    if (kind === 'door' || kind === 'trigger') continue;
    const across = row.list(q).findIndex((o) => {
      const n = row.tiles(o).filter(([x, y]) => inside(x, y)).length;
      return n > 0 && n < row.tiles(o).length;
    });
    if (across >= 0) return { reason: `${row.name(row.list(q)[across], across)} stands across the edge of the area.` };
  }
  const lifted: Array<[number, number, string]> = [];
  const letters = new Map<string, string>();
  const put: Array<[number, number, string]> = [];
  let named = q;
  for (let y = a.y; y < a.y + a.h; y++)
    for (let x = a.x; x < a.x + a.w; x++) {
      const r = regionAt(q, x, y);
      if (r === '#') continue;
      const c = q.map[y][x];
      lifted.push([x, y, '#']);
      const [nx, ny] = t.at(x, y);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) return { reason: 'It would fall off the map.' };
      const there = inside(nx, ny) ? '#' : regionAt(q, nx, ny);
      if (there !== '#' && !(there === '.' && r === '.')) return { reason: `It would cover ${there === '.' ? 'a corridor' : `room ${there}`} at (${nx}, ${ny}).` };
      if (there === '#' && !inside(nx, ny) && standing(q).rock.has(`${nx},${ny}`)) return { reason: `Something is built at (${nx}, ${ny}).` };
      if (isRoomChar(c) && !letters.has(c)) {
        const cut = q.map.some((row, ry) => [...row].some((o, rx) => o === c && !inside(rx, ry)));
        const to = cut ? nextFreeRoomLetter(named) : c;
        // a letter given out is taken at once
        if (cut) named = { ...named, map: [...named.map, to], themes: { ...named.themes, [to]: q.themes[c] ?? 'hall' }, ...(named.roomShapes ? { roomShapes: { ...named.roomShapes, [to]: 'rect' as const } } : {}) };
        letters.set(c, to);
      }
      put.push([nx, ny, letters.get(c) ?? c]);
    }
  const landing = new Set(put.map(([x, y]) => `${x},${y}`));
  for (const [at, ref] of standing(q).floor) {
    const [x, y] = at.split(',').map(Number);
    if (!inside(x, y) && landing.has(at)) return { reason: `${nameOf(q, ref)} stands at (${x}, ${y}).` };
  }
  const ground = new Map<string, NonNullable<ReturnType<ReturnType<typeof terrainMapFromQuest>['get']>>>();
  const terrain = [...terrainMapFromQuest(q)].map(([k, type]) => ({ at: k.split(',').map(Number) as Tile, type }));
  for (const { at, type } of terrain) if (!inside(...at)) ground.set(`${at}`, type);
  for (const { at, type } of terrain) if (inside(...at)) ground.set(`${t.at(...at)}`, type);
  const rects = compressTerrainRects(ground, w, h);
  const laid = setTiles(setTiles({ ...named, map: q.map, terrain: rects.length ? rects : undefined }, lifted), put);
  const part: Turn = { at: (x, y) => (inside(x, y) ? t.at(x, y) : [x, y]), facing: t.facing };
  const next = rebuild(laid, (kind, o, _, row) => {
    if (kind === 'trigger') return row.turned(o, part);
    const tiles = row.tiles(o);
    return tiles.length && tiles.every(([x, y]) => inside(x, y)) ? row.turned(o, t) : o;
  });
  const seated = seatScenery(next, plotsAmong(objectsIn(q, a)));
  return seated.quest ? { quest: dropMovedDoors(seated.quest, q, a) } : seated;
}

/** After an area moved: the doors that led out of it have lost their wall. */
function dropMovedDoors(q: QuestDef, before: QuestDef, a: Area): QuestDef {
  const lost = new Set(before.doors.flatMap((d, i) => {
    const sides = KINDS.door.tiles(d).filter(([x, y]) => inArea(a, x, y)).length;
    return sides === 1 && !doorFits(q, q.doors[i]) ? [i] : [];
  }));
  return dropLostDoors(lost.size ? rebuild(q, (kind, o, i) => (kind === 'door' && lost.has(i) ? null : o)) : q, before);
}

/** Takes away what is selected: objects, or an area or a room with its tiles. */
export function removeSelected(q: QuestDef, sel: Selection): QuestDef {
  if (sel.kind === 'area') return clearRect(q, sel);
  return removeObjects(q, objectsOf(q, sel));
}

/** An area's objects and terrain gone, its floor left bare. */
export function clearObjects(q: QuestDef, a: Area): QuestDef {
  const tiles = Array.from({ length: a.w * a.h }, (_, i): Tile => [a.x + (i % a.w), a.y + Math.floor(i / a.w)]);
  return rebuild(clearTerrainOnTiles(openPlots(q, plotsAmong(objectsIn(q, a))), tiles), (kind, o, _, row) => (kind === 'door' || kind === 'start' ? o : trimmed(row, o, (x, y) => !inArea(a, x, y))));
}

// ---------------------------------------------------------------- ids

/** Gives an object another id, and says so to all that name it: the objective, side quests, a champion's text. */
export function renameObject(c: ScenarioChapter, ref: ObjectRef, id: string): { chapter: ScenarioChapter; reason?: undefined } | { chapter?: undefined; reason: string } {
  const q = c.quest;
  const row = KINDS[ref.kind];
  const o = objectOf(q, ref);
  const was = idOf(q, ref);
  if (!row.id || o === undefined) return { reason: 'It has no id.' };
  if (id === was) return { chapter: c };
  if (!/^[\w-]+$/.test(id)) return { reason: 'An id is made of letters, digits, - and _.' };
  if (row.list(q).some((other) => row.id!.of(other) === id)) return { reason: `"${id}" is taken.` };
  let quest = rebuild(q, (kind, other) => (kind === ref.kind && other === o ? row.id!.set(other, id) : other));
  let i18n = c.i18n;
  if (ref.kind === 'monster' && was) {
    if ('target' in quest.objective && quest.objective.target === was) quest = { ...quest, objective: { ...quest.objective, target: id } };
    if (quest.sidequests?.some((sq) => sq.target === was)) {
      quest = { ...quest, sidequests: quest.sidequests.map((sq) => (sq.target === was ? { ...sq, target: id } : sq)) };
      if (i18n.champions?.[was]) {
        const { [was]: text, ...rest } = i18n.champions;
        i18n = { ...i18n, champions: { ...rest, [id]: text } };
      }
    }
  }
  return { chapter: { ...c, quest, i18n } };
}
