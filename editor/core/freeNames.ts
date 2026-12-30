// The names a piece's things take on the map it is laid on: ids, relics, texts, key colours and villagers.

import type { FolkId } from '../../src/content/world/folk';
import { KEY_COLORS, type FolkDef, type KeyColor, type QuestDef } from '../../src/engine/types';
import { bossLines } from '../../src/scenario/chapterTexts';
import type { LocaleText } from '../../src/scenario/pack';
import type { Fragment, TextTable } from './fragment';
import { ensureUniqueId } from './grid';
import { KINDS, rebuild } from './objects';
import { freeFolk } from './places';
import type { ObjectKind } from './types';

type Texts = Fragment['texts'];

/** Each id the piece has of a kind, and the free one it becomes. */
function freeIds(q: QuestDef, piece: QuestDef, kind: ObjectKind): Map<string, string> {
  const row = KINDS[kind];
  const used = row.list(q).flatMap((o) => row.id!.of(o) ?? []);
  const map = new Map<string, string>();
  for (const o of row.list(piece)) {
    const id = row.id!.of(o);
    if (!id || map.has(id)) continue;
    const free = ensureUniqueId(id, used);
    used.push(free);
    map.set(id, free);
  }
  return map;
}

/** Two chests may not hold one relic: the objective would take either. */
function freeRelics(q: QuestDef, piece: QuestDef): Map<string, string> {
  const used = q.chests.flatMap((ch) => ch.relic || []);
  const map = new Map<string, string>();
  for (const { relic } of piece.chests) {
    if (!relic || map.has(relic)) continue;
    const free = ensureUniqueId(relic, used);
    used.push(free);
    map.set(relic, free);
  }
  return map;
}

/** One door a colour: a lock whose colour is taken gets another, with its key. Null when no colour is left. */
function freeColours(q: QuestDef, piece: QuestDef): Map<KeyColor, KeyColor> | null {
  const locks = new Set(q.doors.flatMap((d) => d.lock ?? []));
  const map = new Map<KeyColor, KeyColor>();
  for (const { lock } of piece.doors) {
    if (!lock || map.has(lock)) continue;
    const free = locks.has(lock) ? KEY_COLORS.find((k) => !locks.has(k) && !piece.doors.some((d) => d.lock === k)) ?? KEY_COLORS.find((k) => !locks.has(k)) : lock;
    if (!free) return null;
    locks.add(free);
    map.set(lock, free);
  }
  return map;
}

/** Everybody stands on a map once: for one who is there already somebody else comes. Null when nobody is left. */
function freePeople(q: QuestDef, piece: QuestDef): Map<FolkId, FolkId> | null {
  const map = new Map<FolkId, FolkId>();
  const free = freeFolk({ ...q, folk: [...(q.folk ?? []), ...(piece.folk ?? [])] });
  for (const { id } of piece.folk ?? []) {
    const who = q.folk?.some((o) => o.id === id) ? free.shift() : id;
    if (!who) return null;
    map.set(id, who);
  }
  return map;
}

/** The keys a piece brings: each goes with its own door, or serves one here that has none; the others are spare. */
function keyring(q: QuestDef, colours: ReadonlyMap<KeyColor, KeyColor>) {
  const keyed = new Set([...(q.keys ?? []), ...q.chests, ...q.monsters].map((o) => o.key));
  let spare = 0;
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
  return { keyFor, withKey, spare: () => spare };
}

const same = (a: LocaleText, b: LocaleText) => a.en === b.en && a.fr === b.fr;

/** The piece under names that are free in the chapter, with the texts it adds there; or why there are none. */
export function freeNames(q: QuestDef, i18n: Texts, f: Fragment, notes: string[]): { quest: QuestDef; texts: Texts } | string {
  const ids = { monster: freeIds(q, f.quest, 'monster'), chest: freeIds(q, f.quest, 'chest'), prop: freeIds(q, f.quest, 'prop'), trigger: freeIds(q, f.quest, 'trigger'), sidequest: freeIds(q, f.quest, 'sidequest') };
  const relics = freeRelics(q, f.quest);
  const colours = freeColours(q, f.quest);
  if (!colours) return `All ${KEY_COLORS.length} key colours are in use here: it brings one more locked door.`;
  const people = freePeople(q, f.quest);
  if (!people) return 'Every villager stands on this map already.';
  const keys = keyring(q, colours);

  const texts: Texts = {};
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
  /** The words of a thing whose name was chosen above. */
  const bring = (table: TextTable, names: ReadonlyMap<string, string>) => {
    for (const [was, now] of names) {
      const text = f.texts[table]?.[was];
      if (text) texts[table] = { ...i18n[table], ...texts[table], [now]: text };
    }
  };
  bring('relics', relics);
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
        if (title && !i18n.talks?.[`${key}.title`]) texts.talks = { ...i18n.talks, ...texts.talks, [`${key}.title`]: title };
        return { ...v, name: key };
      }
      case 'monster': {
        const m = keys.withKey(o as QuestDef['monsters'][number]);
        const champion = m.id !== undefined && m.name === `champion.${m.id}`;
        const id = m.id && ids.monster.get(m.id);
        if (!m.name) return { ...m, ...(id ? { id } : {}) };
        const name = champion ? `champion.${id}` : textKey('bosses', m.name);
        const [from, to] = [bossLines(m.name), bossLines(name)];
        for (const line of ['phase', 'lair'] as const) {
          const text = f.texts.bosses?.[from[line]];
          if (text && !i18n.bosses?.[to[line]]) texts.bosses = { ...i18n.bosses, ...texts.bosses, [to[line]]: text };
        }
        return { ...m, ...(id ? { id } : {}), name };
      }
      case 'chest': {
        const ch = keys.withKey(o as QuestDef['chests'][number]);
        return { ...ch, ...(ch.id ? { id: ids.chest.get(ch.id) } : {}), ...(ch.relic ? { relic: relics.get(ch.relic) } : {}) };
      }
      case 'key': {
        const k = o as { key: KeyColor };
        const to = keys.keyFor(k.key);
        return to ? { ...k, key: to } : null;
      }
      case 'door': {
        const d = o as QuestDef['doors'][number];
        return d.lock ? { ...d, lock: colours.get(d.lock) } : d;
      }
      case 'prop':
        return { ...(o as { id: string }), id: ids.prop.get((o as { id: string }).id) };
      case 'trigger': {
        const tr = o as NonNullable<QuestDef['triggers']>[number];
        return { ...tr, id: ids.trigger.get(tr.id), ...(tr.message ? { message: textKey('messages', tr.message) } : {}) };
      }
      case 'sidequest': {
        const sq = o as NonNullable<QuestDef['sidequests']>[number];
        return {
          ...sq,
          id: ids.sidequest.get(sq.id),
          ...(sq.relic ? { relic: relics.get(sq.relic) ?? sq.relic } : {}),
          ...(sq.target ? { target: ids.monster.get(sq.target) ?? sq.target } : {}),
          ...(sq.captive ? { captive: textKey('captives', sq.captive) } : {}),
        };
      }
      default:
        return o;
    }
  });
  bring('champions', ids.monster);
  // names went under keys of their own above; what is said keeps its key, which holds who says it (one whose words stay behind brings none)
  const speakers = [...people].flatMap(([id, who]) => (who === id && !q.talks?.[id] ? [id] : []));
  const wanted = (key: string) => speakers.length > 0 && (key.startsWith('talk.any.') || speakers.some((id) => key.startsWith(`talk.${id}.`)));
  for (const key of Object.keys(f.texts.talks ?? {})) if (!i18n.talks?.[key] && wanted(key)) texts.talks = { ...i18n.talks, ...texts.talks, [key]: f.texts.talks![key] };
  const spare = keys.spare();
  if (spare) notes.push(`${spare} key${spare > 1 ? 's' : ''} without a door stayed behind`);
  return { quest, texts };
}
