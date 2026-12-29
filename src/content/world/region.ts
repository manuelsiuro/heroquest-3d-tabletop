// A land the company can travel, with the campaign that is played in it (docs/worlds.md): what each of
// content/world/regions/<id>/index.ts gives. Harrow Vale is one of them. Types only; the list of all
// of them is ./regions/index.ts. A land's texts: src/i18n/regions/<id>.<en|fr>.ts, each `export default { 'key': 'text', ... } as const`
// (`region.<id>.name`, `.kicker`, `.desc`, `.rule` are in en.ts and fr.ts). Ids are unique across all the lands.

import type { QuestDef } from '../../engine/types';
import type { BlessingId } from '../blessings';
import type { EndingCard } from '../ending';
import type { RelicId } from '../finds/legends';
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
  /** Facts that make roads safer or not (multiplied), everywhere, on one land's roads, or on those between two chapters' places. */
  risks: ReadonlyArray<{ has: string; by: number; land?: Wild; chapters?: true }>;
  /** Text of the rule for the map's first hint and the help: `region.<id>.rule`. */
}

/** The end of a campaign: its last chapter, the choice after it (`<fact>:<way>`), and the epilogue. */
export interface RegionEnding {
  chapter: string;
  fact: string;
  /**
   * Three ways, and who speaks for each. Texts: `ending.<fact>.<way>`, `.say`, `.price`, and around them `ending.<fact>.open`,
   * `.waits`, `.text`, `.ways`, `.closed`, `.closed.text` (as the ledger's `ending.open` ...; ./regions/keys.ts).
   */
  ways: ReadonlyArray<{ id: string; voice: FolkId }>;
  /** Texts `epilogue.<card>` and `epilogue.<card>.<line>`: a card's id is unique across the lands too (`coast_heroes`, not `heroes`). */
  cards: readonly EndingCard[];
}

export interface RegionDef {
  id: RegionId;
  /** Tiles of its map: x to the east, y to the south. */
  sheet: { w: number; h: number };
  start: string;
  /** The fact that shows every `secret` place of it (Harrow Vale: the beacon on the Crown); none: each has to be told of. */
  lookout?: string;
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
  /** The relics (../finds/legends.ts) that may turn up in it, in chests, on stalls and as prizes; none: they stay in Harrow Vale, where their stories are. */
  relics?: readonly RelicId[];
  /** The pages a new campaign opens on: `opening.<region>.<page>` and `.text` (./regions/keys.ts). */
  opening: readonly string[];
}
