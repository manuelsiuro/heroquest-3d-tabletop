// Pure ScenarioPack / QuestDef JSON parsing helpers. The game reads saved scenarios with them, so
// they import only content the game has anyway, never the editor's own tables (nor the French texts).

import { HABITATS } from '../../src/content/bestiary/habitats';
import { MAX_DEPTH } from '../../src/content/depth';
import { FINDS } from '../../src/content/finds/finds';
import { ITEMS } from '../../src/content/items';
import { MONSTERS } from '../../src/content/monsters';
import { TRADERS } from '../../src/content/traders';
import { CHEST_KINDS, VALUABLES, type QuestDef } from '../../src/engine/types';
import type { LocaleText, QuestLocalization, ScenarioChapter, ScenarioPack } from './types';

function emptyI18nForQuest(q: QuestDef): QuestLocalization {
  return {
    title: { en: q.id, fr: q.id },
    brief: { en: '', fr: '' },
    goal: { en: '', fr: '' },
    bosses: {},
    relics: {},
    messages: {},
    captives: {},
    champions: {},
  };
}

function normalizeQuest(raw: Record<string, unknown>): QuestDef {
  const q = structuredClone(raw) as unknown as QuestDef;
  if (!q.themes || typeof q.themes !== 'object' || Array.isArray(q.themes)) q.themes = {};
  if (!q.objective || typeof q.objective !== 'object') q.objective = { kind: 'escape' };
  if (typeof q.order !== 'number' || !Number.isFinite(q.order)) q.order = 0;
  if (typeof q.reward !== 'number' || !Number.isFinite(q.reward)) q.reward = 100;
  q.wanderer ??= 'goblin';
  return q;
}

type Raw = Record<string, unknown>;

const isRaw = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** Whether a table has this id (an own key: "constructor" is no monster). */
const known = (table: object, id: unknown): boolean => typeof id === 'string' && Object.hasOwn(table, id);
const isTile = (o: Raw): boolean => Number.isInteger(o.x) && Number.isInteger(o.y);

/** What is wrong with a list of ids, if anything. */
function idsError(v: unknown, what: string, ok: (id: unknown) => boolean): string | null {
  if (v === undefined) return null;
  if (!Array.isArray(v)) return `${what} must be a list`;
  const bad = v.find((id) => !ok(id));
  return bad === undefined ? null : `${what}: unknown "${String(bad)}"`;
}

const flagError = (v: unknown, what: string): string | null => (v === undefined || v === true ? null : `${what} can only be true`);

function monsterError(m: unknown, what: string): string | null {
  if (!isRaw(m) || !isTile(m)) return `${what} has no whole x and y`;
  if (!known(MONSTERS, m.type)) return `${what}: unknown kind "${String(m.type)}"`;
  return flagError(m.fixed, `${what}: fixed`) ?? idsError(m.phase2Summon, `${what}: phase2Summon`, (id) => known(MONSTERS, id));
}

function chestError(c: unknown, what: string): string | null {
  if (!isRaw(c) || !isTile(c)) return `${what} has no whole x and y`;
  if (c.kind !== undefined && !(CHEST_KINDS as readonly unknown[]).includes(c.kind)) return `${what}: unknown kind "${String(c.kind)}"`;
  return (
    idsError(c.finds, `${what}: finds`, (id) => known(FINDS, id)) ??
    idsError(c.valuables, `${what}: valuables`, (id) => (VALUABLES as readonly unknown[]).includes(id)) ??
    idsError(c.items, `${what}: items`, (id) => known(ITEMS, id) && ITEMS[id as keyof typeof ITEMS].slot === 'consumable') ??
    flagError(c.bounty, `${what}: bounty`)
  );
}

/** The first thing in a quest that the game's tables do not know, or null: such a quest would break the editor and the game. */
function contentError(q: Raw): string | null {
  const each = (list: unknown, name: string, check: (v: unknown, what: string) => string | null): string | null => {
    if (list === undefined) return null;
    if (!Array.isArray(list)) return `${name}s must be a list`;
    for (let i = 0; i < list.length; i++) {
      const err = check(list[i], `${name} ${i + 1}`);
      if (err) return err;
    }
    return null;
  };
  const whole = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
  return (
    each(q.monsters, 'monster', monsterError) ??
    each(q.chests, 'chest', chestError) ??
    each(q.traders, 'trader', (t, what) => (!isRaw(t) || !isTile(t) ? `${what} has no whole x and y` : known(TRADERS, t.trader) ? null : `${what}: unknown trader "${String(t.trader)}"`)) ??
    each(q.triggers, 'trigger', (t, what) => (isRaw(t) && Array.isArray(t.spawn) ? each(t.spawn, `${what} spawn`, monsterError) : `${what} has no spawn list`)) ??
    idsError(q.habitats, 'habitats', (id) => known(HABITATS, id)) ??
    (q.depth !== undefined && !whole(q.depth, MAX_DEPTH) ? `depth must be 0 to ${MAX_DEPTH}` : null) ??
    (q.prize !== undefined && q.prize !== 'random' && !known(FINDS, q.prize) ? `unknown prize "${String(q.prize)}"` : null) ??
    (q.rune !== undefined && !(known(FINDS, q.rune) && FINDS[q.rune as keyof typeof FINDS].kind === 'rune') ? `unknown rune "${String(q.rune)}"` : null) ??
    (q.wanderer !== undefined && !known(MONSTERS, q.wanderer) ? `unknown wanderer "${String(q.wanderer)}"` : null)
  );
}

export function parseScenarioObject(data: unknown): { pack?: ScenarioPack; error?: string } {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'JSON root must be an object.' };
  }
  const obj = data as Record<string, unknown>;

  // Full ScenarioPack
  if (obj.version === 1 && Array.isArray(obj.chapters) && obj.chapters.length > 0) {
    const chapters: ScenarioChapter[] = [];
    for (let i = 0; i < obj.chapters.length; i++) {
      const ch = obj.chapters[i] as Record<string, unknown>;
      if (!ch?.quest || !isQuestLike(ch.quest)) {
        return { error: `Chapter ${i + 1} is missing a valid quest object.` };
      }
      const bad = contentError(ch.quest);
      if (bad) return { error: `Chapter ${i + 1}: ${bad}.` };
      const q = normalizeQuest(ch.quest);
      const i18n = normalizeI18n(ch.i18n, q);
      chapters.push({ quest: q, i18n, notes: typeof ch.notes === 'string' ? ch.notes : '' });
    }
    const updatedAt = typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now();
    const pack: ScenarioPack = {
      version: 1,
      id: typeof obj.id === 'string' && obj.id ? obj.id : 'imported_scenario',
      title: normalizeLocale(obj.title, 'Imported Scenario'),
      author: typeof obj.author === 'string' ? obj.author : '',
      description: normalizeLocale(obj.description, ''),
      partyPreset:
        obj.partyPreset === 'fresh' || obj.partyPreset === 'mid' || obj.partyPreset === 'veteran' || obj.partyPreset === 'chapter'
          ? obj.partyPreset
          : 'chapter',
      chapters,
      updatedAt,
    };
    return { pack };
  }

  // Standalone QuestDef JSON
  if (isQuestLike(obj)) {
    const bad = contentError(obj);
    if (bad) return { error: `Quest: ${bad}.` };
    const q = normalizeQuest(obj);
    const pack: ScenarioPack = {
      version: 1,
      id: `${q.id}_pack`,
      title: { en: q.id, fr: q.id },
      author: '',
      description: { en: '', fr: '' },
      partyPreset: 'chapter',
      chapters: [{ quest: q, i18n: emptyI18nForQuest(q), notes: '' }],
      updatedAt: Date.now(),
    };
    return { pack };
  }

  return { error: 'Unrecognized JSON format. Expected a ScenarioPack (v1) or a QuestDef.' };
}

export function parseScenario(rawJson: string): { pack?: ScenarioPack; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(rawJson);
  } catch (err) {
    return { error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  return parseScenarioObject(data);
}

function isQuestLike(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  const validMap = Array.isArray(o.map) && o.map.every((row) => typeof row === 'string');
  const validStart =
    Array.isArray(o.start) &&
    o.start.every(
      (pt) => Array.isArray(pt) && pt.length === 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number'
    );
  return (
    typeof o.id === 'string' &&
    validMap &&
    typeof o.biome === 'string' &&
    validStart &&
    Array.isArray(o.doors) &&
    Array.isArray(o.monsters) &&
    Array.isArray(o.chests) &&
    Array.isArray(o.furniture) &&
    Array.isArray(o.traps)
  );
}

function normalizeLocale(v: unknown, fallback: string): LocaleText {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return {
      en: typeof o.en === 'string' ? o.en : fallback,
      fr: typeof o.fr === 'string' ? o.fr : fallback,
    };
  }
  return { en: fallback, fr: fallback };
}

function normalizeI18n(v: unknown, q: QuestDef): QuestLocalization {
  if (!v || typeof v !== 'object') return emptyI18nForQuest(q);
  const o = v as Record<string, unknown>;
  const mapRecord = (r: unknown): Record<string, LocaleText> => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return {};
    const out: Record<string, LocaleText> = {};
    for (const [k, val] of Object.entries(r as Record<string, unknown>)) {
      out[k] = normalizeLocale(val, '');
    }
    return out;
  };
  return {
    title: normalizeLocale(o.title, q.id),
    brief: normalizeLocale(o.brief, ''),
    goal: normalizeLocale(o.goal, ''),
    bosses: mapRecord(o.bosses),
    relics: mapRecord(o.relics),
    messages: mapRecord(o.messages),
    captives: mapRecord(o.captives),
    champions: mapRecord(o.champions),
  };
}
