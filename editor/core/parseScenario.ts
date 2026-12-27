// Pure ScenarioPack / QuestDef JSON parsing helpers. The game reads saved scenarios with them, so
// they import only content the game has anyway, never the editor's own tables (nor the French texts).

import type { QuestDef } from '../../src/engine/types';
import { conditionError, isRaw, readQuest } from './questSchema';
import type { CampaignSettings, LocaleText, QuestLocalization, ScenarioChapter, ScenarioPack } from './types';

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

/** A quest that readQuest took, with what a hand-written one may leave out. */
function normalizeQuest(raw: Record<string, unknown>): QuestDef {
  const q = raw as unknown as QuestDef;
  q.themes ??= {};
  q.objective ??= { kind: 'escape' };
  q.order ??= 0;
  q.reward ??= 100;
  q.wanderer ??= 'goblin';
  return q;
}

/** `ignored`: the fields left out because the game knows none of that name, and where they were. */
export interface ParsedScenario {
  pack?: ScenarioPack;
  error?: string;
  ignored?: string[];
}

export function parseScenarioObject(data: unknown): ParsedScenario {
  if (!isRaw(data)) return { error: 'JSON root must be an object.' };
  const obj = data;

  // Full ScenarioPack
  if (obj.version === 1 && Array.isArray(obj.chapters) && obj.chapters.length > 0) {
    const chapters: ScenarioChapter[] = [];
    const ignored: string[] = [];
    for (let i = 0; i < obj.chapters.length; i++) {
      const ch = obj.chapters[i] as unknown;
      if (!isRaw(ch) || !isRaw(ch.quest)) return { error: `Chapter ${i + 1} is missing a quest object.` };
      const read = readQuest(ch.quest);
      if ('error' in read) return { error: `Chapter ${i + 1}: ${read.error}.` };
      const bad = conditionError(ch.when, 'when');
      if (bad) return { error: `Chapter ${i + 1}: ${bad}.` };
      ignored.push(...read.ignored.map((what) => `Chapter ${i + 1}: ${what}`));
      const q = normalizeQuest(read.quest);
      const i18n = normalizeI18n(ch.i18n, q);
      chapters.push({ quest: q, i18n, notes: typeof ch.notes === 'string' ? ch.notes : '', ...(isRaw(ch.when) ? { when: structuredClone(ch.when) } : {}) });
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
      ...(isRaw(obj.campaign) ? { campaign: normalizeCampaign(obj.campaign) } : {}),
      updatedAt,
    };
    return { pack, ignored };
  }

  // Standalone QuestDef JSON
  if (typeof obj.id === 'string' && 'map' in obj) {
    const read = readQuest(obj);
    if ('error' in read) return { error: `Quest: ${read.error}.` };
    const q = normalizeQuest(read.quest);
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
    return { pack, ignored: read.ignored };
  }

  return { error: 'Unrecognized JSON format. Expected a ScenarioPack (v1) or a QuestDef.' };
}

export function parseScenario(rawJson: string): ParsedScenario {
  let data: unknown;
  try {
    data = JSON.parse(rawJson);
  } catch (err) {
    return { error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  return parseScenarioObject(data);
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

/** What is missing is as in a file without any settings. */
const normalizeCampaign = (o: Record<string, unknown>): CampaignSettings => ({
  camp: o.camp !== false,
  prologue: normalizeLocale(o.prologue, ''),
  epilogue: normalizeLocale(o.epilogue, ''),
});

function normalizeI18n(v: unknown, q: QuestDef): QuestLocalization {
  if (!v || typeof v !== 'object') return emptyI18nForQuest(q);
  const o = v as Record<string, unknown>;
  const mapRecord = (r: unknown): Record<string, LocaleText> => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return {};
    return Object.fromEntries(Object.entries(r).map(([k, val]) => [k, normalizeLocale(val, '')]));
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
    ...(isRaw(o.line) && { line: normalizeLocale(o.line, '') }),
    ...(isRaw(o.spoken) && { spoken: normalizeLocale(o.spoken, '') }),
    ...(isRaw(o.talks) && { talks: mapRecord(o.talks) }),
  };
}
