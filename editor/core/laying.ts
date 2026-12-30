// A piece laid down on a map: whether it fits there, what gives way, and what of it comes along.

import { KEY_COLORS, type QuestDef } from '../../src/engine/types';
import type { ScenarioChapter } from '../../src/scenario/pack';
import { clearArea, doorFits, edgeKey, regionAt, setTiles } from './digging';
import { copyOf, OUTSIDE, talksAmong, type Fragment } from './fragment';
import { freeNames } from './freeNames';
import { isRoomChar, mapSize, nextFreeRoomLetter, pruneUnusedThemes } from './grid';
import { joinUp } from './joining';
import { ALL_ROWS, boxOf, KINDS, lairsMoved, nameOf, rebuild, refTo, relink, shiftBy, standing, type Tile } from './objects';
import { boundsOf, selectionOf, spanChasms } from './selecting';
import { clearTerrainOnTiles, terrainMapFromQuest, tileOf, withTerrain } from './terrain';
import type { ObjectRef, Selection } from './types';

export interface LayOptions {
  /** What is there gives way; else the piece must land on rock (or corridor on corridor). */
  over: boolean;
  /** A corridor is dug from it to the rest of the map when nothing leads there. */
  join: boolean;
}
export type Laid = { chapter: ScenarioChapter; selection: Selection; notes: string[]; reason?: undefined } | { chapter?: undefined; selection?: undefined; notes?: undefined; reason: string };

/** Tiles of a piece that are part of it, with where they come to lie. */
function footprint(f: QuestDef, ox: number, oy: number): Array<{ x: number; y: number; region: string }> {
  return f.map.flatMap((row, y) => [...row].flatMap((c, x) => (c === OUTSIDE ? [] : [{ x: x + ox, y: y + oy, region: regionAt(f, x, y) }])));
}

const doorsideCache = new WeakMap<QuestDef['doors'], Set<string>>();
/** The tiles on both sides of every door. */
function doorsides(q: QuestDef): ReadonlySet<string> {
  let c = doorsideCache.get(q.doors);
  if (!c) doorsideCache.set(q.doors, (c = new Set(q.doors.flatMap((d) => KINDS.door.tiles(d).map(([x, y]) => `${x},${y}`)))));
  return c;
}

/** Why a piece cannot be laid at (ox, oy), or null when it can. Quick enough to ask at every move of the pointer. */
export function misfit(q: QuestDef, f: Fragment, ox: number, oy: number, over: boolean): string | null {
  const { w, h } = mapSize(q);
  const there = standing(q);
  const own = new Set<string>();
  for (const { x, y, region } of footprint(f.quest, ox, oy)) {
    const out = x < 0 || y < 0 || x >= w || y >= h;
    if (region === '#') {
      if (out || !over) continue;
    } else if (out) return 'Part of it would lie off the map.';
    own.add(`${x},${y}`);
    const r = regionAt(q, x, y);
    if (!over && r !== '#' && !(r === '.' && region === '.')) return `It would cover ${r === '.' ? 'a corridor' : `room ${r}`} at (${x}, ${y}).`;
    const who = there.floor.get(`${x},${y}`);
    if (who && (!over || who.kind === 'start' || who.kind === 'exit')) return `${nameOf(q, who)} stands at (${x}, ${y}).`;
    if (!over && there.rock.has(`${x},${y}`)) return `Something is built at (${x}, ${y}).`;
  }
  const mine = standing(f.quest);
  // scenery makes rock of free ground, so that a house can be laid on a meadow
  for (const at of mine.rock.keys()) {
    const [x, y] = tileOf(at);
    const [tx, ty] = [x + ox, y + oy];
    if (q.map[ty]?.[tx] === undefined) return `${nameOf(f.quest, mine.rock.get(at)!)} would stand off the map.`;
    const who = there.rock.get(`${tx},${ty}`) ?? there.floor.get(`${tx},${ty}`) ?? there.over.get(`${tx},${ty}`);
    if (who && (!over || who.kind === 'start' || who.kind === 'exit')) return `${nameOf(q, who)} stands at (${tx}, ${ty}).`;
    if (!over && doorsides(q).has(`${tx},${ty}`)) return `A door opens on (${tx}, ${ty}).`;
  }
  for (const layer of ['floor', 'over'] as const)
    for (const [at, ref] of mine[layer]) {
      const [x, y] = tileOf(at);
      if (f.quest.map[y]?.[x] !== undefined && f.quest.map[y][x] !== OUTSIDE) continue;
      // it brings no tile of its own here: the map must have what it needs
      const [tx, ty] = [x + ox, y + oy];
      const name = nameOf(f.quest, ref);
      if (q.map[ty]?.[tx] === undefined) return `${name} would stand off the map.`;
      if (regionAt(q, tx, ty) === '#') return `${name} would stand in rock at (${tx}, ${ty}).`;
      const who = there[layer].get(`${tx},${ty}`);
      if (who !== undefined && (!over || who?.kind === 'start' || who?.kind === 'exit')) return `${nameOf(q, who)} stands at (${tx}, ${ty}).`;
    }
  const locks = new Set(q.doors.flatMap((d) => (d.lock ? [d.lock] : [])));
  const bring = new Set(f.quest.doors.flatMap((d) => (d.lock ? [d.lock] : [])));
  // (with `over`, a lock under the piece may go: the laying itself finds out)
  if (!over && bring.size && locks.size + bring.size > KEY_COLORS.length) return `It brings ${bring.size} locked door${bring.size > 1 ? 's' : ''}, and only ${KEY_COLORS.length - locks.size} key colour${KEY_COLORS.length - locks.size === 1 ? ' is' : 's are'} free.`;
  return null;
}

/** Lays a piece on a chapter's map at (ox, oy): rooms, ids, keys and texts take names that are free there. */
export function lay(c: ScenarioChapter, f: Fragment, ox: number, oy: number, opts: LayOptions): Laid {
  const bad = misfit(c.quest, f, ox, oy, opts.over);
  if (bad) return { reason: bad };
  const notes: string[] = [];
  const { w, h } = mapSize(c.quest);
  const print = footprint(f.quest, ox, oy).filter((t) => t.region !== '#' || (opts.over && t.x >= 0 && t.y >= 0 && t.x < w && t.y < h));
  const covered = new Set(print.map((t) => `${t.x},${t.y}`));
  const before = opts.over ? givenWay(c.quest, f.quest, covered, ox, oy) : c.quest;
  const named = freeNames(before, c.i18n, f, notes);
  if (typeof named === 'string') return { reason: named };

  const { quest: floored, floor } = layTiles(before, named.quest, covered, ox, oy);
  // its objects, in the map's own coordinates
  const shift = shiftBy(ox, oy);
  const piece = rebuild(lairsMoved(named.quest, shift.at), (_, o, __, row) => row.turned(o, shift));
  const plots = [...standing(piece).rock.keys()].map(tileOf);
  let q = clearTerrainOnTiles(setTiles(floored, plots.map(([x, y]) => [x, y, '#'] as const)), plots);
  if (opts.join && floor.length) {
    const mine = new Set(floor.map(([x, y]) => `${x},${y}`));
    const dug = joinUp(q, piece, (x, y) => mine.has(`${x},${y}`));
    if (dug === 'none') notes.push('no way to the rest of the map could be dug');
    else if (dug) {
      q = dug;
      notes.push('a corridor was dug to it');
    }
  }
  const { quest, items } = putTogether(q, whatComes(q, piece, notes));
  const box = boxOf(floor);
  return {
    chapter: { ...c, quest: pruneUnusedThemes(spanChasms(opts.over ? dropCovered(quest, before) : quest)), i18n: { ...c.i18n, ...named.texts } },
    selection: box ? { kind: 'area', ...box } : selectionOf(items),
    notes,
  };
}

/** The map without what the piece takes the place of. */
function givenWay(q: QuestDef, f: QuestDef, covered: ReadonlySet<string>, ox: number, oy: number): QuestDef {
  const { floor, over, rock } = standing(f);
  const under = new Set([...floor.keys(), ...over.keys(), ...rock.keys()].map(tileOf).map(([x, y]) => `${x + ox},${y + oy}`));
  return rebuild(clearArea(q, (x, y) => covered.has(`${x},${y}`)), (kind, o, _, row) =>
    kind === 'door' || kind === 'trigger' || kind === 'sidequest' || !row.tiles(o).some(([x, y]) => under.has(`${x},${y}`)) ? o : null
  );
}

/** The piece's rooms, under letters free on the map, with their themes and terrain; and where its floor lies. */
function layTiles(q: QuestDef, piece: QuestDef, covered: ReadonlySet<string>, ox: number, oy: number): { quest: QuestDef; floor: Tile[] } {
  const letters = new Map<string, string>();
  let taken = q;
  for (const letter of new Set([...piece.map.join('')].filter(isRoomChar))) {
    const free = taken.map.some((r) => r.includes(letter)) ? nextFreeRoomLetter({ ...taken, map: [...taken.map, piece.map.join('')] }) : letter;
    letters.set(letter, free);
    taken = { ...taken, map: [...taken.map, free] };
  }
  const put = piece.map.flatMap((row, y) => [...row].flatMap((ch, x): Array<[number, number, string]> => (covered.has(`${x + ox},${y + oy}`) && ch !== OUTSIDE ? [[x + ox, y + oy, letters.get(ch) ?? ch]] : [])));
  const themes = { ...q.themes };
  const shapes = q.roomShapes && { ...q.roomShapes };
  for (const [from, to] of letters) {
    themes[to] = piece.themes[from] ?? 'hall';
    if (shapes) shapes[to] = piece.roomShapes?.[from] ?? 'rect';
  }
  const ground = terrainMapFromQuest(q);
  for (const [k, type] of terrainMapFromQuest(piece)) {
    const [x, y] = tileOf(k);
    ground.set(`${x + ox},${y + oy}`, type);
  }
  const { w, h } = mapSize(q);
  return {
    quest: withTerrain({ ...setTiles(q, put), themes, ...(shapes ? { roomShapes: shapes } : {}) }, ground, w, h),
    floor: put.flatMap(([x, y, ch]): Tile[] => (ch !== '#' ? [[x, y]] : [])),
  };
}

/** The piece without what has no place on this map: doors to nowhere, a second exit or companion, a fifth start. */
function whatComes(q: QuestDef, piece: QuestDef, notes: string[]): QuestDef {
  const edges = new Set(q.doors.map((d) => edgeKey(d.x, d.y, d.d)));
  let starts = q.start.length;
  let idle = 0;
  let left = 0;
  const come = rebuild(piece, (kind, o) => {
    if (kind === 'door') {
      const d = o as QuestDef['doors'][number];
      if (doorFits(q, d) && !edges.has(edgeKey(d.x, d.y, d.d))) return o;
      idle++;
      return null;
    }
    if ((kind === 'exit' && q.exit) || (kind === 'companion' && q.companion) || (kind === 'start' && starts++ >= 4)) {
      left++;
      return null;
    }
    return o;
  });
  if (idle) notes.push(`${idle} door${idle > 1 ? 's' : ''} led nowhere and stayed behind`);
  if (left) notes.push('the map already has its heroes’ starts, exit or companion');
  // a rescue is about the prisoner who came along
  return q.companion ? rebuild(come, (kind, o) => (kind === 'sidequest' && (o as { kind: string }).kind === 'rescue' ? null : o)) : come;
}

/** Both lists of each kind put together, the piece's own references renumbered; and which objects are the piece's. */
function putTogether(q: QuestDef, piece: QuestDef): { quest: QuestDef; items: ObjectRef[] } {
  const [doors, furniture] = [q.doors.length, q.furniture.length];
  const linked = relink(piece, (i) => (i < piece.doors.length ? i + doors : undefined), (i) => (i < piece.furniture.length ? i + furniture : undefined));
  const items: ObjectRef[] = [];
  let quest = q;
  for (const [kind, row] of ALL_ROWS) {
    const [old, added] = [row.list(q), row.list(linked)];
    if (!added.length) continue;
    added.forEach((_, i) => items.push(refTo(kind, old.length + i)));
    quest = row.put(quest, [...old, ...added]);
  }
  // they say what they said where they come from, unless this map has words for them
  const talks = { ...talksAmong(piece, piece.folk).talks, ...q.talks };
  return { quest: Object.keys(talks).length ? { ...quest, talks } : quest, items };
}

/** Doors of the map whose wall the piece took away. */
function dropCovered(q: QuestDef, before: QuestDef): QuestDef {
  const n = before.doors.length;
  return rebuild(q, (kind, o, i) => (kind === 'door' && i < n && !doorFits(q, o as QuestDef['doors'][number]) && doorFits(before, o as QuestDef['doors'][number]) ? null : o));
}

/** Copies what is selected to the nearest place it fits, beside itself. */
export function duplicate(c: ScenarioChapter, sel: Selection): Laid {
  const f = copyOf(c, sel);
  const box = f && boundsOf(c.quest, sel);
  if (!f || !box) return { reason: 'Select something first.' };
  if (!f.quest.map.some((r) => /[^ ]/.test(r)) && !ALL_ROWS.some(([kind, row]) => kind !== 'door' && row.list(f.quest).length)) return { reason: 'A door cannot be copied without its walls.' };
  const { w, h } = mapSize(c.quest);
  for (let r = 1; r < Math.min(64, Math.max(w, h)); r++)
    for (const [dx, dy] of ring(r))
      if (misfit(c.quest, f, box.x + dx, box.y + dy, false) === null) return lay(c, f, box.x + dx, box.y + dy, { over: false, join: false });
  return { reason: 'There is no free place for a copy.' };
}

/** The offsets at king's-move distance r, the straight ones first. */
const ring = (r: number): Tile[] => {
  const out: Tile[] = [];
  for (let d = -r; d <= r; d++) out.push([r, d], [-r, d], ...(Math.abs(d) < r ? ([[d, r], [d, -r]] as Tile[]) : []));
  return out.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
};
