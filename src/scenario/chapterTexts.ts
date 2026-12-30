// The texts of a chapter by the keys the game looks them up with: what the editor registers for a
// playtest, what the game registers to play it, and what the export writes. (The game imports this.)

import { FOLK_IDS } from '../content/world/folk';
import type { LocaleText, QuestLocalization, ScenarioChapter } from './pack';

export const isBlank = (v: LocaleText | undefined): boolean => !v?.en.trim() && !v?.fr.trim();

/** The keys of what a boss named so says beside its name: as its second act begins, and as it goes to its lair. */
export const bossLines = (name: string): { phase: string; lair: string } => ({ phase: `${name}.phase`, lair: `${name}.lair` });

/** Every text of a chapter passed through `f`. */
export function mapTexts(i18n: QuestLocalization, f: (v: LocaleText) => LocaleText): QuestLocalization {
  const all = (rec: Record<string, LocaleText>) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, f(v)]));
  return {
    title: f(i18n.title),
    brief: f(i18n.brief),
    goal: f(i18n.goal),
    bosses: all(i18n.bosses),
    relics: all(i18n.relics),
    messages: all(i18n.messages),
    ...(i18n.captives && { captives: all(i18n.captives) }),
    ...(i18n.champions && { champions: all(i18n.champions) }),
    ...(i18n.line && { line: f(i18n.line) }),
    ...(i18n.spoken && { spoken: f(i18n.spoken) }),
    ...(i18n.talks && { talks: all(i18n.talks) }),
  };
}

/** The keys of all that is said in its conversations: what the villagers say; and each answer's, its own and the one it shares with every answer of its name. */
export function talkKeys(quest: ScenarioChapter['quest']): { said: string[]; answers: Array<[own: string, shared: string]> } {
  const said = new Set<string>();
  const answers = new Map<string, string>();
  for (const folk of FOLK_IDS)
    for (const node of quest.talks?.[folk] ?? []) {
      said.add(`talk.${folk}.${node.id}`);
      for (const r of node.replies) answers.set(`talk.${folk}.${node.id}.${r.id}`, `talk.any.${r.id}`);
    }
  return { said: [...said], answers: [...answers] };
}

/**
 * Every text the chapter brings, by its key, for a quest registered as `id`. A villager's words that
 * are still to be written are there too, blank: else the game's own might stand in for them.
 */
export function chapterTexts({ quest, i18n }: ScenarioChapter, id = quest.id): Array<[key: string, text: LocaleText]> {
  const under = (prefix: string, rec: Record<string, LocaleText> = {}) => Object.entries(rec).map(([k, v]): [string, LocaleText] => [`${prefix}${k}`, v]);
  const talks = i18n.talks ?? {};
  return [
    [`quest.${id}.title`, i18n.title],
    [`quest.${id}.brief`, i18n.brief],
    [`quest.${id}.goal`, i18n.goal],
    ...(isBlank(i18n.line) ? [] : [[`foe.${id}.line`, i18n.line!] as [string, LocaleText]]),
    ...(isBlank(i18n.spoken) ? [] : [[`result.${id}.spoken`, i18n.spoken!] as [string, LocaleText]]),
    ...under('', i18n.bosses),
    ...under('relic.', i18n.relics),
    ...under('', i18n.messages),
    ...under('captive.', i18n.captives),
    ...under('champion.', i18n.champions),
    ...under('', talks).filter(([, v]) => !isBlank(v)),
    ...talkKeys(quest)
      .said.filter((k) => isBlank(talks[k]))
      .map((k): [string, LocaleText] => [k, { en: '', fr: '' }]),
  ];
}
