// A piece of a map cut out to be laid elsewhere: what the clipboard and the library of ready pieces hold.
// It is a small quest of its own (' ' is a tile that is not part of it), so that all that turns, checks and
// draws a quest works on it, with the texts its things need.

import { buildBoard, DIR_OF } from '../../src/engine/board';
import type { FolkId } from '../../src/content/world/folk';
import { DX, DY, KEY_COLORS, type FolkDef, type KeyColor, type QuestDef } from '../../src/engine/types';
import { progressReach, questGround } from '../../src/engine/validate';
import { cheapestWay, clearArea, digWay, doorFits, edgeKey, regionAt, setTiles } from './digging';
import { ensureUniqueId, isRoomChar, mapSize, nextFreeRoomLetter, pruneUnusedThemes } from './grid';
import { ALL_ROWS, boxOf, inArea, KINDS, mirrored, nameOf, quarterTurn, rebuild, refKey, refTo, relink, shiftBy, standing, trimmed, turnMap, type Tile } from './objects';
import { freeFolk } from './places';
import { isRaw, readQuest } from '../../src/scenario/questSchema';
import { boundsOf, objectsOf, selectionOf, spanChasms } from './selecting';
import { clearTerrainOnTiles, compressTerrainRects, terrainMapFromQuest } from './terrain';
import type { DoorSide, ObjectKind, ObjectRef, Selection } from './types';
import type { LocaleText, ScenarioChapter } from '../../src/scenario/pack';

const TEXTS = ['bosses', 'relics', 'messages', 'captives', 'champions', 'talks'] as const;
type TextTable = (typeof TEXTS)[number];

export interface Fragment {
  quest: QuestDef;
  /** The words of what it holds, by the same keys as a chapter's. */
  texts: Partial<Record<TextTable, Record<string, LocaleText>>>;
}

const OUTSIDE = ' ';

/** Every word some objects hold: a text goes along when one of them is its key. */
function wordsOf(v: unknown, out = new Set<string>()): Set<string> {
  if (typeof v === 'string') out.add(v);
  else if (v && typeof v === 'object') for (const o of Object.values(v)) wordsOf(o, out);
  return out;
}

// ---------------------------------------------------------------- copying

const fromInside = (d: { x: number; y: number; d: DoorSide }, inside: (x: number, y: number) => boolean) => {
  if (inside(d.x, d.y)) return d;
  const dir = DIR_OF[d.d];
  return { ...d, x: d.x + DX[dir], y: d.y + DY[dir], d: (['N', 'E', 'S', 'W'] as const)[(dir + 2) % 4] };
};

/** Copies what is selected: an area or a room with its tiles, or objects alone. Null when there is nothing to copy. */
export function copyOf(c: ScenarioChapter, sel: Selection): Fragment | null {
  const q = c.quest;
  const box = boundsOf(q, sel);
  if (!box || sel.kind === 'tile') return null;
  const tiles = sel.kind === 'area' || sel.kind === 'room';
  const inside = (x: number, y: number) => (sel.kind === 'room' ? q.map[y]?.[x] === sel.letter : inArea(box, x, y));
  const picked = tiles ? null : new Set(objectsOf(q, sel).map(refKey));
  const masked: QuestDef = {
    ...q,
    map: q.map.map((row, y) => [...row].map((ch, x) => (tiles && inside(x, y) ? ch : OUTSIDE)).join('')),
    terrain: undefined,
  };
  const kept = rebuild(masked, (kind, o, i, row) => {
    if (picked) return picked.has(`${kind}:${i}`) ? o : null;
    if (kind === 'door') return row.tiles(o).some(([x, y]) => inside(x, y)) ? fromInside(o as QuestDef['doors'][number], inside) : null;
    const rest = trimmed(row, o, inside);
    return rest && row.tiles(rest).length ? rest : null;
  });
  const terrain = tiles ? [...terrainMapFromQuest(q)].filter(([k]) => inside(...(k.split(',').map(Number) as Tile))) : [];
  const ground = compressTerrainRects(new Map(terrain), box.x + box.w, box.y + box.h);
  const cut = turnMap({ ...kept, ...(ground.length ? { terrain: ground } : {}) }, shiftBy(-box.x, -box.y), box.w, box.h, true);
  const letters = new Set(cut.map.join(''));
  const only = <T>(table: Record<string, T> | undefined) => table && Object.fromEntries(Object.entries(table).filter(([k]) => letters.has(k)));
  const quest: QuestDef = {
    ...emptyPiece(cut.map, q.biome),
    themes: only(q.themes)!,
    ...(q.roomShapes ? { roomShapes: only(q.roomShapes) } : {}),
    ...(cut.terrain ? { terrain: cut.terrain } : {}),
    ...talksAmong(q, cut.folk),
  };
  return withTexts(ALL_ROWS.reduce((n, [, row]) => row.put(n, [...row.list(cut)]), quest), c.i18n);
}

/** What these villagers say, as a part of a quest. */
function talksAmong(q: QuestDef, folk: QuestDef['folk']): Pick<QuestDef, 'talks'> {
  const said = (folk ?? []).flatMap((f) => (q.talks?.[f.id]?.length ? [[f.id, q.talks[f.id]!] as const] : []));
  return said.length ? { talks: Object.fromEntries(said) } : {};
}

/** A piece with nothing on it. */
export const emptyPiece = (map: string[], biome: QuestDef['biome']): QuestDef => ({
  id: 'piece', order: 0, map, themes: {}, biome, start: [], doors: [], monsters: [], chests: [], furniture: [], traps: [], objective: { kind: 'escape' }, wanderer: 'goblin', reward: 0,
});

/** Whether a text is a villager's name or title, or one of the lines and answers of the talks a piece brings. */
const spoken = (q: QuestDef, k: string): boolean =>
  (q.folk ?? []).some((f) => k === `${f.name}.title` || (q.talks?.[f.id] && k.startsWith(`talk.${f.id}.`))) ||
  Object.values(q.talks ?? {}).some((nodes) => nodes.some((n) => n.replies.some((r) => k === `talk.any.${r.id}`)));

function withTexts(quest: QuestDef, i18n: Fragment['texts']): Fragment {
  const words = wordsOf(ALL_ROWS.map(([, row]) => row.list(quest)));
  const texts: Fragment['texts'] = {};
  for (const table of TEXTS) {
    const used = Object.entries(i18n[table] ?? {}).filter(([k]) => words.has(k) || (table === 'talks' && spoken(quest, k)));
    if (used.length) texts[table] = Object.fromEntries(used);
  }
  return { quest, texts };
}

// ---------------------------------------------------------------- turning

export function turnedRight(f: Fragment): Fragment {
  const { w, h } = mapSize(f.quest);
  return { ...f, quest: turnMap(f.quest, quarterTurn(h), h, w, true) };
}
export function mirroredPiece(f: Fragment): Fragment {
  const { w, h } = mapSize(f.quest);
  return { ...f, quest: turnMap(f.quest, mirrored(w), w, h, true) };
}

// ---------------------------------------------------------------- reading one from a file

/** A piece read from JSON, or what is wrong with it. */
export function parseFragment(raw: unknown): { fragment: Fragment; error?: undefined } | { fragment?: undefined; error: string } {
  if (!isRaw(raw) || !isRaw(raw.quest)) return { error: 'a piece needs its map' };
  // only what a piece is made of: its rows may name nothing the checks do not know
  const { map, biome, themes, roomShapes, terrain, objective, wanderer } = raw.quest;
  const plain: Record<string, unknown> = { id: 'piece', order: 0, reward: 0, map, biome, themes, roomShapes, terrain, objective, wanderer };
  for (const key of ['start', 'exit', 'companion', 'doors', 'monsters', 'chests', 'furniture', 'traps', 'props', 'pieces', 'keys', 'triggers', 'sidequests', 'traders', 'folk', 'scenery', 'talks']) plain[key] = raw.quest[key];
  const read = readQuest(Object.fromEntries(Object.entries(plain).filter(([, v]) => v !== undefined)));
  if ('error' in read) return { error: read.error };
  const quest = read.quest as unknown as QuestDef;
  quest.objective ??= { kind: 'escape' };
  quest.wanderer ??= 'goblin';
  quest.themes ??= {};
  const texts: Fragment['texts'] = {};
  const given = isRaw(raw.texts) ? raw.texts : {};
  for (const table of TEXTS) {
    const from = given[table];
    if (!isRaw(from)) continue;
    texts[table] = Object.fromEntries(Object.entries(from).flatMap(([k, v]) => (isRaw(v) && typeof v.en === 'string' && typeof v.fr === 'string' ? [[k, { en: v.en, fr: v.fr }]] : [])));
  }
  return { fragment: { quest, texts } };
}

// ---------------------------------------------------------------- laying it down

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
    const [x, y] = at.split(',').map(Number);
    const [tx, ty] = [x + ox, y + oy];
    if (q.map[ty]?.[tx] === undefined) return `${nameOf(f.quest, mine.rock.get(at)!)} would stand off the map.`;
    const who = there.rock.get(`${tx},${ty}`) ?? there.floor.get(`${tx},${ty}`) ?? there.over.get(`${tx},${ty}`);
    if (who && (!over || who.kind === 'start' || who.kind === 'exit')) return `${nameOf(q, who)} stands at (${tx}, ${ty}).`;
    if (!over && doorsides(q).has(`${tx},${ty}`)) return `A door opens on (${tx}, ${ty}).`;
  }
  for (const layer of ['floor', 'over'] as const)
    for (const [at, ref] of mine[layer]) {
      const [x, y] = at.split(',').map(Number);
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
  const under = new Set([...standing(f.quest).floor.keys(), ...standing(f.quest).over.keys(), ...standing(f.quest).rock.keys()].map((k) => k.split(',').map(Number)).map(([x, y]) => `${x + ox},${y + oy}`));

  // 1. what gives way
  let q = c.quest;
  if (opts.over) {
    q = clearArea(q, (x, y) => covered.has(`${x},${y}`));
    q = rebuild(q, (kind, o, _, row) => (kind === 'door' || kind === 'trigger' || kind === 'sidequest' ? o : row.tiles(o).some(([x, y]) => under.has(`${x},${y}`)) ? null : o));
  }

  // 2. free names for what it brings
  const named = freeNames(q, c.i18n, f, notes);
  if (typeof named === 'string') return { reason: named };
  let piece = named.quest;

  // 3. its tiles
  const letters = new Map<string, string>();
  let taken = q;
  for (const letter of new Set([...piece.map.join('')].filter(isRoomChar))) {
    const free = taken.map.some((r) => r.includes(letter)) ? nextFreeRoomLetter({ ...taken, map: [...taken.map, piece.map.join('')] }) : letter;
    letters.set(letter, free);
    taken = { ...taken, map: [...taken.map, free] };
  }
  const put = piece.map.flatMap((row, y) => [...row].flatMap((ch, x): Array<[number, number, string]> => (covered.has(`${x + ox},${y + oy}`) && ch !== OUTSIDE ? [[x + ox, y + oy, letters.get(ch) ?? ch]] : [])));
  const before = q;
  q = setTiles(q, put);
  const themes = { ...q.themes };
  const shapes = q.roomShapes && { ...q.roomShapes };
  for (const [from, to] of letters) {
    themes[to] = piece.themes[from] ?? 'hall';
    if (shapes) shapes[to] = piece.roomShapes?.[from] ?? 'rect';
  }
  const ground = terrainMapFromQuest(q);
  for (const [k, type] of terrainMapFromQuest(piece)) {
    const [x, y] = k.split(',').map(Number);
    ground.set(`${x + ox},${y + oy}`, type);
  }
  const terrain = compressTerrainRects(ground, w, h);
  q = { ...q, themes, ...(shapes ? { roomShapes: shapes } : {}), terrain: terrain.length ? terrain : undefined };

  // 4. its objects, in the map's own coordinates
  piece = rebuild(piece, (_, o, __, row) => row.turned(o, shiftBy(ox, oy)));
  const plots = [...standing(piece).rock.keys()].map((k) => k.split(',').map(Number) as Tile);
  q = clearTerrainOnTiles(setTiles(q, plots.map(([x, y]) => [x, y, '#'] as const)), plots);
  const floor = new Set(put.filter(([, , ch]) => ch !== '#').map(([x, y]) => `${x},${y}`));
  if (opts.join && floor.size) {
    const dug = joinUp(q, piece, (x, y) => floor.has(`${x},${y}`));
    if (dug === 'none') notes.push('no way to the rest of the map could be dug');
    else if (dug) {
      q = dug;
      notes.push('a corridor was dug to it');
    }
  }
  const edges = new Set(q.doors.map((d) => edgeKey(d.x, d.y, d.d)));
  let idle = 0;
  const single: Partial<Record<ObjectKind, boolean>> = { exit: Boolean(q.exit), companion: Boolean(q.companion) };
  let starts = q.start.length;
  let left = 0;
  piece = rebuild(piece, (kind, o) => {
    if (kind === 'door') {
      const d = o as QuestDef['doors'][number];
      if (doorFits(q, d) && !edges.has(edgeKey(d.x, d.y, d.d))) return o;
      idle++;
      return null;
    }
    if (single[kind] || (kind === 'start' && starts++ >= 4)) {
      left++;
      return null;
    }
    return o;
  });
  // a rescue is about the prisoner who came along
  if (single.companion) piece = rebuild(piece, (kind, o) => (kind === 'sidequest' && (o as { kind: string }).kind === 'rescue' ? null : o));
  if (idle) notes.push(`${idle} door${idle > 1 ? 's' : ''} led nowhere and stayed behind`);
  if (left) notes.push('the map already has its heroes’ starts, exit or companion');

  // 5. both lists put together, the piece's own references renumbered
  const [doors, furniture] = [q.doors.length, q.furniture.length];
  piece = relink(piece, (i) => (i < piece.doors.length ? i + doors : undefined), (i) => (i < piece.furniture.length ? i + furniture : undefined));
  const items: ObjectRef[] = [];
  for (const [kind, row] of ALL_ROWS) {
    const [old, added] = [row.list(q), row.list(piece)];
    if (!added.length) continue;
    added.forEach((_, i) => items.push(refTo(kind, old.length + i)));
    q = row.put(q, [...old, ...added]);
  }
  // they say what they said where they come from, unless this map has words for them
  const talks = { ...talksAmong(piece, piece.folk).talks, ...q.talks };
  if (Object.keys(talks).length) q = { ...q, talks };
  q = pruneUnusedThemes(spanChasms(opts.over ? dropCovered(q, before) : q));
  const box = boxOf(put.filter(([, , ch]) => ch !== '#').map(([x, y]): Tile => [x, y]));
  return {
    chapter: { ...c, quest: q, i18n: { ...c.i18n, ...named.texts } },
    selection: box ? { kind: 'area', ...box } : selectionOf(items),
    notes,
  };
}

/** Doors of the map whose wall the piece took away. */
function dropCovered(q: QuestDef, before: QuestDef): QuestDef {
  const n = before.doors.length;
  return rebuild(q, (kind, o, i) => (kind === 'door' && i < n && !doorFits(q, o as QuestDef['doors'][number]) && doorFits(before, o as QuestDef['doors'][number]) ? null : o));
}

/** Ids, relics, texts and key colours that are free in the chapter; or why there are none. */
function freeNames(q: QuestDef, i18n: Fragment['texts'], f: Fragment, notes: string[]): { quest: QuestDef; texts: Fragment['texts'] } | string {
  const texts: Fragment['texts'] = {};
  const same = (a: LocaleText, b: LocaleText) => a.en === b.en && a.fr === b.fr;
  /** The key a text goes under: its own when it is free or says the same there. */
  const textKey = (table: TextTable, key: string): string => {
    const text = f.texts[table]?.[key];
    const there = { ...i18n[table], ...texts[table] };
    if (!text) return key;
    let to = key;
    for (let n = 2; there[to] && !same(there[to], text); n++) to = `${key}_${n}`;
    texts[table] = { ...there, [to]: text };
    return to;
  };
  /** Each id of a kind, and the free one it becomes. */
  const ids = (kind: ObjectKind) => {
    const used = new Set(KINDS[kind].list(q).map((o) => KINDS[kind].id!.of(o)));
    const map = new Map<string, string>();
    for (const o of KINDS[kind].list(f.quest)) {
      const id = KINDS[kind].id!.of(o);
      if (!id || map.has(id)) continue;
      const free = ensureUniqueId(id, [...used].filter((u): u is string => Boolean(u)));
      used.add(free);
      map.set(id, free);
    }
    return map;
  };
  const renamed = { monster: ids('monster'), chest: ids('chest'), prop: ids('prop'), trigger: ids('trigger'), sidequest: ids('sidequest') };
  // two chests may not hold one relic: the objective would take either
  const relics = new Map<string, string>();
  const usedRelics = q.chests.flatMap((ch) => (ch.relic ? [ch.relic] : []));
  for (const ch of f.quest.chests) {
    if (!ch.relic || relics.has(ch.relic)) continue;
    const free = ensureUniqueId(ch.relic, usedRelics);
    usedRelics.push(free);
    relics.set(ch.relic, free);
    const text = f.texts.relics?.[ch.relic];
    if (text) texts.relics = { ...i18n.relics, ...texts.relics, [free]: text };
  }

  // one door a colour: a lock whose colour is taken gets another, with its key
  const locks = new Set(q.doors.flatMap((d) => (d.lock ? [d.lock] : [])));
  const colours = new Map<KeyColor, KeyColor>();
  for (const { lock } of f.quest.doors) {
    if (!lock || colours.has(lock)) continue;
    const free = locks.has(lock) ? KEY_COLORS.find((k) => !locks.has(k) && !f.quest.doors.some((d) => d.lock === k)) ?? KEY_COLORS.find((k) => !locks.has(k)) : lock;
    if (!free) return `All ${KEY_COLORS.length} key colours are in use here: it brings one more locked door.`;
    locks.add(free);
    colours.set(lock, free);
  }
  const keyed = new Set([...(q.keys ?? []).map((k) => k.key), ...q.chests.map((ch) => ch.key), ...q.monsters.map((m) => m.key)]);
  let spare = 0;
  /** A key goes with its own door, or serves one here that has none. */
  const keyFor = (k: KeyColor): KeyColor | undefined => {
    const own = colours.get(k);
    if (own) return own;
    if (q.doors.some((d) => d.lock === k) && !keyed.has(k)) {
      keyed.add(k);
      return k;
    }
    spare++;
    return undefined;
  };
  const withKey = <T extends { key?: KeyColor }>(o: T): T => {
    if (!o.key) return o;
    const next = { ...o, key: keyFor(o.key) };
    if (!next.key) delete next.key;
    return next;
  };

  // everybody stands on a map once: for one who is there already somebody else comes, with nothing of theirs to say
  const people = new Map<FolkId, FolkId>();
  const free = freeFolk({ ...q, folk: [...(q.folk ?? []), ...(f.quest.folk ?? [])] });
  for (const { id } of f.quest.folk ?? []) {
    const who = q.folk?.some((o) => o.id === id) ? free.shift() : id;
    if (!who) return 'Every villager stands on this map already.';
    people.set(id, who);
  }

  const quest = rebuild(f.quest, (kind, o) => {
    switch (kind) {
      case 'folk': {
        const v = o as FolkDef;
        const who = people.get(v.id)!;
        const { name, ...rest } = v;
        if (who !== v.id) return { ...rest, id: who };
        if (!name) return v;
        const key = textKey('talks', name);
        const title = f.texts.talks?.[`${name}.title`];
        if (title && !i18n.talks?.[`${key}.title`]) texts.talks = { ...texts.talks, [`${key}.title`]: title };
        return { ...v, name: key };
      }
      case 'monster': {
        const m = withKey(o as QuestDef['monsters'][number]);
        const champion = m.id !== undefined && m.name === `champion.${m.id}`;
        const id = m.id && renamed.monster.get(m.id);
        return { ...m, ...(id ? { id } : {}), ...(m.name ? { name: champion ? `champion.${id}` : textKey('bosses', m.name) } : {}) };
      }
      case 'chest': {
        const ch = withKey(o as QuestDef['chests'][number]);
        return { ...ch, ...(ch.id ? { id: renamed.chest.get(ch.id) } : {}), ...(ch.relic ? { relic: relics.get(ch.relic) } : {}) };
      }
      case 'key': {
        const k = o as { key: KeyColor };
        const to = keyFor(k.key);
        return to ? { ...k, key: to } : null;
      }
      case 'door': {
        const d = o as QuestDef['doors'][number];
        return d.lock ? { ...d, lock: colours.get(d.lock) } : d;
      }
      case 'prop':
        return { ...(o as { id: string }), id: renamed.prop.get((o as { id: string }).id) };
      case 'trigger': {
        const tr = o as NonNullable<QuestDef['triggers']>[number];
        return { ...tr, id: renamed.trigger.get(tr.id), ...(tr.message ? { message: textKey('messages', tr.message) } : {}) };
      }
      case 'sidequest': {
        const sq = o as NonNullable<QuestDef['sidequests']>[number];
        return {
          ...sq,
          id: renamed.sidequest.get(sq.id),
          ...(sq.relic ? { relic: relics.get(sq.relic) ?? sq.relic } : {}),
          ...(sq.target ? { target: renamed.monster.get(sq.target) ?? sq.target } : {}),
          ...(sq.captive ? { captive: textKey('captives', sq.captive) } : {}),
        };
      }
      default:
        return o;
    }
  });
  for (const [was, now] of renamed.monster) {
    const text = f.texts.champions?.[was];
    if (text) texts.champions = { ...i18n.champions, ...texts.champions, [now]: text };
  }
  // names went under keys of their own above; what is said keeps its key, which holds who says it (one whose words stay behind brings none)
  const speakers = [...people].flatMap(([id, who]) => (who === id && !q.talks?.[id] ? [id] : []));
  const wanted = (key: string) => speakers.length > 0 && (key.startsWith('talk.any.') || speakers.some((id) => key.startsWith(`talk.${id}.`)));
  for (const key of Object.keys(f.texts.talks ?? {})) if (!i18n.talks?.[key] && wanted(key)) texts.talks = { ...i18n.talks, ...texts.talks, [key]: f.texts.talks![key] };
  if (spare) notes.push(`${spare} key${spare > 1 ? 's' : ''} without a door stayed behind`);
  return { quest, texts };
}

/**
 * Digs from a piece just laid to the nearest place of the map around it, unless a door or a corridor joins
 * them already. The way starts at a door of its own that leads into rock, at a corridor cut at its edge, or
 * else at any wall of its rooms. Null: nothing to do; 'none': no way was found.
 */
function joinUp(q: QuestDef, piece: QuestDef, mine: (x: number, y: number) => boolean): QuestDef | 'none' | null {
  const { w, h } = mapSize(q);
  const floor = (x: number, y: number) => regionAt(q, x, y) !== '#';
  const other = (x: number, y: number) => !mine(x, y) && floor(x, y);
  if (!q.map.some((row, y) => [...row].some((_, x) => other(x, y)))) return null;
  const open: number[] = [];
  const cut: number[] = [];
  const sides: number[] = [];
  const walls: number[] = [];
  for (const d of piece.doors) {
    const outer = KINDS.door.tiles(d).filter(([x, y]) => !mine(x, y));
    if (outer.length !== 1) continue;
    const [x, y] = outer[0];
    if (other(x, y) && doorFits(q, d)) return null;
    if (x >= 0 && y >= 0 && x < w && y < h && !floor(x, y)) open.push(y * w + x);
  }
  const blocked = standing(piece).floor;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mine(x, y) || !floor(x, y)) continue;
      const corridor = regionAt(q, x, y) === '.';
      for (let d = 0; d < 4; d++) {
        const [nx, ny] = [x + DX[d], y + DY[d]];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || mine(nx, ny)) continue;
        if (corridor && regionAt(q, nx, ny) === '.') return null;
        if (floor(nx, ny) || blocked.has(`${x},${y}`)) continue;
        // a corridor goes on at its end sooner than from its side
        const goesOn = regionAt(q, x - DX[d], y - DY[d]) === '.' && ![1, 3].some((k) => floor(x + DX[(d + k) % 4], y + DY[(d + k) % 4]));
        (corridor ? (goesOn ? cut : sides) : walls).push(ny * w + nx);
      }
    }
  // it opens where the heroes can come, on a free tile: never behind a chest, nor into a corridor they cannot reach
  const crowd = standing(q).floor;
  const reach = reachOf(q);
  const reached = (x: number, y: number) => !reach || reach[y * w + x] === 1;
  const welcome = (x: number, y: number) => other(x, y) && reached(x, y) && !crowd.has(`${x},${y}`);
  const starts = [open, cut, sides, walls].find((list) => list.length) ?? [];
  const begin = new Set(starts);
  const near = (i: number, is: (x: number, y: number) => boolean) => [0, 1, 2, 3].find((d) => is((i % w) + DX[d], Math.floor(i / w) + DY[d]));
  const built = standing(q).rock;
  const cost = (to: number) => {
    const [x, y] = [to % w, Math.floor(to / w)];
    if (floor(x, y) || mine(x, y) || built.has(`${x},${y}`)) return Infinity;
    if (near(to, (nx, ny) => other(nx, ny) && regionAt(q, nx, ny) === '.' && !reached(nx, ny)) !== undefined) return Infinity;
    // never along a corridor of its own: that would open a way round its doors
    if (!begin.has(to) && near(to, (nx, ny) => mine(nx, ny) && regionAt(q, nx, ny) === '.') !== undefined) return Infinity;
    return x === 0 || y === 0 || x === w - 1 || y === h - 1 ? 5 : 1;
  };
  const way = cheapestWay(w, h, starts.filter((i) => cost(i) < Infinity), (i) => near(i, welcome) !== undefined, cost);
  if (!way) return 'none';
  const path = way.map((i): Tile => [i % w, Math.floor(i / w)]);
  const last = way[way.length - 1];
  const out = near(last, welcome)!;
  path.push([(last % w) + DX[out], Math.floor(last / w) + DY[out]]);
  // its own door is there already; from a bare wall the way needs one
  if (!open.length) {
    const back = near(way[0], (x, y) => mine(x, y) && floor(x, y) && !blocked.has(`${x},${y}`));
    if (back !== undefined) path.unshift([(way[0] % w) + DX[back], Math.floor(way[0] / w) + DY[back]]);
  }
  return digWay(q, path);
}

/** Where the heroes come in the end, with the keys and levers they find; null without a start to begin from. */
function reachOf(q: QuestDef): Uint8Array | null {
  if (!q.start[0] || regionAt(q, ...q.start[0]) === '#') return null;
  const b = buildBoard(q);
  return progressReach(q, b, questGround(q, b), false, true).reach;
}

// ---------------------------------------------------------------- side by side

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

/** How many tiles and things a piece has, to say what was copied. */
export function pieceSummary(f: Fragment): string {
  const tiles = f.quest.map.reduce((n, _, y) => n + [...f.quest.map[y]].filter((c, x) => c !== OUTSIDE && regionAt(f.quest, x, y) !== '#').length, 0);
  const objects = ALL_ROWS.reduce((n, [, row]) => n + row.list(f.quest).length, 0);
  return [tiles ? `${tiles} floor tile${tiles > 1 ? 's' : ''}` : '', objects ? `${objects} object${objects > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ') || 'nothing';
}

