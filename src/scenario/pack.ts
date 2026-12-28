// A scenario pack: what the level editor writes and the game plays (no DOM, React or Three.js).

import type { Condition } from '../content/world/folk';
import { TRAP_TYPES, type FurnitureType, type PropType, type QuestDef, type Theme, type TrapType } from '../engine/types';

export interface LocaleText {
  en: string;
  fr: string;
}

export interface QuestLocalization {
  title: LocaleText;
  brief: LocaleText;
  goal: LocaleText;
  /** Keyed by `boss.<id>` (exact key stored in MonsterPlacement.name). */
  bosses: Record<string, LocaleText>;
  /** Keyed by relic id (without `relic.` prefix). */
  relics: Record<string, LocaleText>;
  /** Keyed by message key (exact key stored in TriggerDef.message). */
  messages: Record<string, LocaleText>;
  /** Keyed by captive id (without `captive.` prefix). */
  captives?: Record<string, LocaleText>;
  /** Keyed by champion id (without `champion.` prefix). */
  champions?: Record<string, LocaleText>;
  /** What the quest's master says when first seen (`foe.<quest>.line`). */
  line?: LocaleText;
  /** What the victory leads to, on the results screen (`result.<quest>.spoken`). */
  spoken?: LocaleText;
  /** The words and names of its people, by the exact text key (`talk.<folk>.<node>`, `talk.<folk>.<node>.<reply>`, a FolkDef's `name`). */
  talks?: Record<string, LocaleText>;
}

export interface ScenarioChapter {
  quest: QuestDef;
  i18n: QuestLocalization;
  notes?: string;
  /** A campaign's chapter is only played if this holds when its turn comes (else it is passed over): its facts are those of the chapters before, and `won:<quest id>`. */
  when?: Condition;
}

/** How the chapters are played as one campaign, in order, with one kept company. */
export interface CampaignSettings {
  /** The camp and its traders between two chapters. */
  camp: boolean;
  /** Told before the first chapter, and after the last. */
  prologue: LocaleText;
  epilogue: LocaleText;
}

export type PartyPreset = 'fresh' | 'mid' | 'veteran' | 'chapter';

export interface ScenarioPack {
  version: 1;
  id: string;
  title: LocaleText;
  author: string;
  description: LocaleText;
  partyPreset: PartyPreset;
  chapters: ScenarioChapter[];
  /** Absent (an older file): a camp between the chapters, and neither prologue nor epilogue. */
  campaign?: CampaignSettings;
  updatedAt: number;
}

/** Tiles a map may be wide or tall. */
export const MAP_MAX = 256;

/** Tiles a piece of scenery may be wide or deep. */
export const SCENERY_MAX = 12;

export const ALL_THEMES: readonly Theme[] = [
  'hall',
  'crypt',
  'library',
  'forge',
  'flooded',
  'shrine',
  'cell',
  'throne',
];

export const ALL_FURNITURE: readonly FurnitureType[] = [
  'table',
  'bookcase',
  'altar',
  'sarcophagus',
  'throne',
  'weapon_rack',
  'alchemy_bench',
  'cage',
  'brazier',
  'pillar',
  'rubble',
  'well',
  'fountain',
  'broken_statue',
  'candelabrum',
  'crate_stack',
  'fixture',
];

export const ALL_TRAPS: readonly TrapType[] = TRAP_TYPES;
export const ALL_PROPS: readonly PropType[] = ['ward_altar', 'shrine'];
