// A piece of a map cut out to be laid elsewhere: what the clipboard and the library of ready pieces hold.
// It is a small quest of its own (' ' is a tile that is not part of it), so that all that turns, checks and
// draws a quest works on it, with the texts its things need.

import { DIR_OF } from '../../src/engine/board';
import { DX, DY, type QuestDef } from '../../src/engine/types';
import { bossLines } from '../../src/scenario/chapterTexts';
import type { LocaleText, ScenarioChapter } from '../../src/scenario/pack';
import { isRaw, readQuest } from '../../src/scenario/questSchema';
import { regionAt } from './digging';
import { mapSize } from './grid';
import { ALL_ROWS, inArea, mirrored, quarterTurn, rebuild, refKey, shiftBy, trimmed, turnMap } from './objects';
import { boundsOf, objectsOf } from './selecting';
import { terrainMapFromQuest, tileOf, withTerrain } from './terrain';
import type { DoorSide, Selection } from './types';

const TEXTS = ['bosses', 'relics', 'messages', 'captives', 'champions', 'talks'] as const;
export type TextTable = (typeof TEXTS)[number];

export interface Fragment {
  quest: QuestDef;
  /** The words of what it holds, by the same keys as a chapter's. */
  texts: Partial<Record<TextTable, Record<string, LocaleText>>>;
}

/** A tile that is not part of the piece. */
export const OUTSIDE = ' ';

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
  const terrain = tiles ? [...terrainMapFromQuest(q)].filter(([k]) => inside(...tileOf(k))) : [];
  const cut = turnMap(withTerrain(kept, new Map(terrain), box.x + box.w, box.y + box.h), shiftBy(-box.x, -box.y), box.w, box.h, true);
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
export function talksAmong(q: QuestDef, folk: QuestDef['folk']): Pick<QuestDef, 'talks'> {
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
  for (const { name } of quest.monsters) if (name) for (const line of Object.values(bossLines(name))) words.add(line);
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
  for (const key of ['start', 'exit', 'companion', 'doors', 'monsters', 'chests', 'furniture', 'traps', 'props', 'pieces', 'keys', 'triggers', 'sidequests', 'traders', 'folk', 'scenery', 'decor', 'talks']) plain[key] = raw.quest[key];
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

/** How many tiles and things a piece has, to say what was copied. */
export function pieceSummary(f: Fragment): string {
  const tiles = f.quest.map.reduce((n, _, y) => n + [...f.quest.map[y]].filter((c, x) => c !== OUTSIDE && regionAt(f.quest, x, y) !== '#').length, 0);
  const objects = ALL_ROWS.reduce((n, [, row]) => n + row.list(f.quest).length, 0);
  return [tiles ? `${tiles} floor tile${tiles > 1 ? 's' : ''}` : '', objects ? `${objects} object${objects > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ') || 'nothing';
}
