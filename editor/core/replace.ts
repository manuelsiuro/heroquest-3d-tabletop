// The replace tool: every goblin becomes a skeleton, in what is selected or over the whole map.

import { FURNITURE_CATALOG, MONSTER_CATALOG, PIECE_CATALOG, TERRAIN_CATALOG, THEME_CATALOG, TRADER_CATALOG, TRAP_CATALOG } from './catalog';
import { mapSize } from './grid';
import { inArea, KINDS, rebuild, refKey } from './objects';
import { objectsOf } from './selecting';
import { terrainMapFromQuest, tileOf, withTerrain, type PaintableTerrain } from './terrain';
import { PAINTABLE_TERRAINS, type ObjectKind, type Selection } from './types';
import { ALL_FURNITURE, ALL_THEMES, ALL_TRAPS } from '../../src/scenario/pack';
import type { QuestDef, Theme } from '../../src/engine/types';

export const REPLACEABLE = ['monster', 'furniture', 'trap', 'trader', 'piece', 'terrain', 'theme'] as const;
export type Replaceable = (typeof REPLACEABLE)[number];
export interface Choice {
  id: string;
  label: string;
}

const labelled = (ids: readonly string[], table: Record<string, { label: string }>): Choice[] => ids.map((id) => ({ id, label: table[id]?.label ?? id }));
/** Pieces that stand alone: a lever or a rune stone is one with its door. */
const LOOSE_PIECES = ['barrel', 'statue', 'chandelier'];
const CHOICES: Record<Exclude<Replaceable, 'monster'>, Choice[]> = {
  furniture: labelled(ALL_FURNITURE.filter((id) => id !== 'fixture'), FURNITURE_CATALOG),
  trap: labelled(ALL_TRAPS, TRAP_CATALOG),
  trader: labelled(Object.keys(TRADER_CATALOG), TRADER_CATALOG),
  piece: labelled(LOOSE_PIECES, PIECE_CATALOG),
  terrain: labelled(PAINTABLE_TERRAINS, TERRAIN_CATALOG),
  theme: labelled(ALL_THEMES, THEME_CATALOG),
};
export const REPLACE_LABELS: Record<Replaceable, string> = { monster: 'Monsters', furniture: 'Furniture', trap: 'Traps', trader: 'Traders', piece: 'Room pieces', terrain: 'Terrain', theme: 'Room themes' };
export const choicesFor = (what: Replaceable): Choice[] => (what === 'monster' ? labelled(Object.keys(MONSTER_CATALOG), MONSTER_CATALOG) : CHOICES[what]);

/** Which objects, tiles and rooms a selection covers; the whole map when nothing that counts is selected. */
function scopeOf(q: QuestDef, sel: Selection | null) {
  if (!sel || sel.kind === 'none' || sel.kind === 'tile') return { all: true, object: () => true, tile: () => true, room: () => true };
  const keys = new Set(objectsOf(q, sel).map(refKey));
  const tile = (x: number, y: number) => (sel.kind === 'area' ? inArea(sel, x, y) : sel.kind === 'room' && q.map[y]?.[x] === sel.letter);
  const letters = new Set(q.map.flatMap((row, y) => [...row].filter((_, x) => tile(x, y))));
  return { all: false, object: (kind: string, i: number) => keys.has(`${kind}:${i}`), tile, room: (letter: string) => letters.has(letter) };
}

const typeKey = (what: Replaceable) => (what === 'trader' ? 'trader' : 'type');

/** What of a sort there is to replace, with how many of each. */
export function presentIn(q: QuestDef, what: Replaceable, sel: Selection | null): Array<Choice & { count: number }> {
  const scope = scopeOf(q, sel);
  const count = new Map<string, number>();
  const add = (id: string) => count.set(id, (count.get(id) ?? 0) + 1);
  if (what === 'terrain') {
    for (const [k, type] of terrainMapFromQuest(q)) if (scope.tile(...tileOf(k))) add(type);
  } else if (what === 'theme') {
    for (const letter of new Set(q.map.join(''))) if (q.themes[letter] && scope.room(letter)) add(q.themes[letter]);
  } else {
    KINDS[what as ObjectKind].list(q).forEach((o, i) => scope.object(what, i) && add((o as Record<string, string>)[typeKey(what)]));
    if (what === 'monster' && scope.all) for (const tr of q.triggers ?? []) for (const s of tr.spawn) add(s.type);
  }
  return choicesFor(what).flatMap((c) => (count.has(c.id) ? [{ ...c, count: count.get(c.id)! }] : []));
}

/** Everything of one type turned into another: each keeps its place, its id and what it carries. */
export function replaceType(q: QuestDef, what: Replaceable, from: string, to: string, sel: Selection | null): QuestDef {
  if (from === to || !choicesFor(what).some((c) => c.id === to)) return q;
  const scope = scopeOf(q, sel);
  if (what === 'theme') {
    const themes = Object.fromEntries(Object.entries(q.themes).map(([k, v]) => [k, v === from && scope.room(k) ? (to as Theme) : v]));
    return { ...q, themes };
  }
  if (what === 'terrain') {
    const { w, h } = mapSize(q);
    const ground = terrainMapFromQuest(q);
    for (const [k, type] of ground) if (type === from && scope.tile(...tileOf(k))) ground.set(k, to as PaintableTerrain);
    return withTerrain(q, ground, w, h);
  }
  const key = typeKey(what);
  return rebuild(q, (kind, o, i) => {
    if (kind === what && scope.object(kind, i) && (o as Record<string, string>)[key] === from) {
      // (a look is of one type)
      const { look: _, ...rest } = o as Record<string, unknown>;
      return { ...(what === 'furniture' || what === 'trap' ? rest : (o as object)), [key]: to };
    }
    if (kind === 'trigger' && what === 'monster' && scope.all) {
      const tr = o as NonNullable<QuestDef['triggers']>[number];
      if (tr.spawn.some((s) => s.type === from)) return { ...tr, spawn: tr.spawn.map((s) => (s.type === from ? { ...s, type: to } : s)) };
    }
    return o;
  });
}

