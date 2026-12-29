// What the ready starts (./placeTemplates.ts, ./landTemplates.ts) are written with.

import type { FolkId } from '../../src/content/world/folk';
import type { RegionId } from '../../src/content/world/region';
import type { LocaleText, QuestLocalization, ScenarioChapter } from '../../src/scenario/pack';
import { applyDraft, setFolkName } from './talks';
import { TALK_TEMPLATES } from './talkTemplates';

export interface PlaceTemplate {
  label: string;
  desc: string;
  chapter: ScenarioChapter;
}

export const text = (en: string, fr: string): LocaleText => ({ en, fr });
export const words = (title: LocaleText, brief: LocaleText, goal: LocaleText, more: Partial<QuestLocalization> = {}): QuestLocalization => ({ title, brief, goal, bosses: {}, relics: {}, messages: {}, ...more });

/** The chapter with its people under names of their own, each with one of the ready conversations, in the voice of a land. */
export const settled = (c: ScenarioChapter, people: ReadonlyArray<[folk: FolkId, talk: string, name: LocaleText, title: LocaleText]>, voice?: RegionId): ScenarioChapter =>
  people.reduce((c, [folk, talk, name, title]) => {
    const said = applyDraft(c, folk, TALK_TEMPLATES.find((t) => t.id === talk)!.make(folk, voice), 'replace');
    return setFolkName(setFolkName(said, folk, 'name', name), folk, 'title', title);
  }, c);
