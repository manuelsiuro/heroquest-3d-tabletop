// A land the company can travel, with the campaign that is played in it (docs/worlds.md): what each of
// content/world/regions/<id>/index.ts gives. Harrow Vale is one of them. Types only; the list of all
// of them is ./regions/index.ts.

import type { QuestDef } from '../../engine/types';
import type { BlessingId } from '../blessings';
import type { EndingCard } from '../ending';
import type { Echo } from './echoes';
import type { FolkId } from './folk';
import type { Wild } from './ids';
import type { TaleKind, Lead } from './log';
import type { Meeting } from './meetings';
import type { Place, Track } from './places';
import type { TalkNode } from './talks';

export const REGION_IDS = ['vale', 'coast', 'dunes', 'rime', 'deep'] as const;
export type RegionId = (typeof REGION_IDS)[number];

/** Where a village puts the company up for the night (texts as `BEDS` in ./places.ts: `vale.<bed>` ...). */
export interface Bed {
  cost: number;
  liftsOmen: boolean;
  /** Once this work is built the bed is free, lifts omens and gives this blessing to a company with none. */
  work: string;
  wakes: BlessingId;
}

/** Something built for good in a village: `built:<id>`. Texts: `vale.work.<id>`, `.desc`, `vale.built.<id>`. */
export interface WorkDef {
  id: string;
  /** The village. */
  at: string;
  cost: number;
  needs: string;
}

/** What travel costs here besides what it costs everywhere. All of it is shown before setting out. */
export interface RegionRules {
  /** Added to a road's risk after dark (Harrow Vale: 0.18; below 0: the nights are safer). */
  nightRisk: number;
  /** Meals more for a road set out on at noon. */
  noonMeals?: number;
  /** Meals more for a night in the open. */
  campMeals?: number;
  /** Watches more for every road of this land on a day of this weather. */
  slow?: { land: Wild; weather: 'snow' | 'rain' | 'mist'; watches: number };
  /** Facts that make roads safer or not (multiplied), everywhere or on one land's roads. */
  risks: ReadonlyArray<{ has: string; by: number; land?: Wild }>;
  /** Text of the rule for the map's first hint and the help: `region.<id>.rule`. */
}

/** The end of a campaign: its last chapter, the choice after it (`<fact>:<way>`), and the epilogue. */
export interface RegionEnding {
  chapter: string;
  fact: string;
  /** Three ways, and who speaks for each. Texts: `ending.<fact>.<way>` ... as the ledger's. */
  ways: ReadonlyArray<{ id: string; voice: FolkId }>;
  cards: readonly EndingCard[];
}

export interface RegionDef {
  id: RegionId;
  /** Tiles of its map: x to the east, y to the south. */
  sheet: { w: number; h: number };
  start: string;
  /** Its two kinds of open ground: the ambushes' settings. */
  lands: readonly Wild[];
  rules: RegionRules;
  places: Readonly<Record<string, Place>>;
  tracks: readonly Track[];
  beds: Readonly<Record<string, Bed>>;
  works: readonly WorkDef[];
  /** The campaign's chapters in order: plain ids. */
  chapters: readonly QuestDef[];
  /** Villages and side quests: ids `<region>.<quest>`. */
  quests: readonly QuestDef[];
  folkHome: Readonly<Record<string, string>>;
  talks: Readonly<Record<string, TalkNode[]>>;
  /** As ERRANDS (./talks.ts). */
  errands: Readonly<Record<string, Array<[fact: string, from: FolkId, needs?: string]>>>;
  meetings: Readonly<Record<string, Meeting>>;
  /** Meetings that come back in turn (./meetings.ts SERIES). */
  series: ReadonlyArray<readonly string[]>;
  echoes: readonly Echo[];
  tales: ReadonlyArray<readonly [fact: string, kind: TaleKind]>;
  leads: readonly Lead[];
  ending: RegionEnding;
  /** The pages a new campaign opens on: `opening.<region>.<page>` and `.text`. */
  opening: readonly string[];
}
