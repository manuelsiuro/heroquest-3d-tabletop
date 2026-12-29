// The places on the lands' maps, the roads between them and what can be done at each, as data of each
// land (./regions/<id>/places.ts). The maps themselves are drawn by render/vale (positions here are their
// own: x to the east, y to the south, in tiles of the land's sheet). Names and words: `place.<id>.name`,
// `place.<id>.text`.

import type { RoadEffect } from '../road';
import type { Wild } from './ids';
import type { Bed, WorkDef } from './region';
import { everywhere, REGION_LIST } from './regions';
import { COAST_PLACES } from './regions/coast/ids';
import { DEEP_PLACES } from './regions/deep/ids';
import { DUNES_PLACES } from './regions/dunes/ids';
import { RIME_PLACES } from './regions/rime/ids';
import { VALE_PLACES } from './regions/vale/ids';

/** Every land's (./regions/<id>/ids.ts): no two share one. */
export const PLACE_IDS = [...VALE_PLACES, ...COAST_PLACES, ...DUNES_PLACES, ...RIME_PLACES, ...DEEP_PLACES] as const;
export type PlaceId = (typeof PLACE_IDS)[number];

/** What a deed brings: what a scene on the road may (content/road.ts), or something of the map's own. */
export type DeedEffect =
  | Extract<RoadEffect, ['item' | 'blessing' | 'find', ...unknown[]]>
  /** Gold for the company, never more nor less. */
  | ['purse', number]
  | ['food', number]
  /** The company knows for this many days who waits on the roads. */
  | ['scout', number]
  /** A rune on the weapon of the hero who strikes hardest and can still take one. */
  | ['rune']
  | ['fact', string];

/**
 * Something done at a place, once every `days` (0: only ever once); at a place with a quest or a
 * chapter, only once that is won. Texts: `vale.deed.<id>` and `vale.done.<id>`.
 */
export interface PlaceDeed {
  id: string;
  days: number;
  watches: number;
  cost?: number;
  gives: DeedEffect;
}

export interface Place {
  x: number;
  y: number;
  /** The quest met there (`<region>.<quest>`), if any. */
  quest?: string;
  /** The chapter of the land's campaign that starts there, if any. */
  story?: string;
  /** On the map from the first day: everybody knows the way. */
  known?: true;
  /** People live here: a board to walk through, traders, a bed, and meals at this price. */
  village?: { bed: string; meal: number };
  /** Counted as Varnhold's, though no chapter starts there. */
  varnhold?: true;
  deed?: PlaceDeed;
  /** Days after which new foes hold the place's quest: a board some levels above the company, for a better prize. Text: `vale.again.<place>`. */
  again?: { days: number; levels: number };
  /** Not on the map, nor open to travel, until the company holds this fact. */
  needs?: string;
  /** On the map as soon as it is told of (`needs`), or once the land's `lookout` shows all of it. */
  secret?: true;
}

export const PLACES = everywhere((r) => r.places) as Record<PlaceId, Place>;

/**
 * What the company can have built for good in a village, one after the other, with gold it has no other
 * use for. Once paid it holds the fact `built:<id>`. Texts: `vale.work.<id>`, `.desc` and `vale.built.<id>`.
 */
export const WORKS: readonly WorkDef[] = REGION_LIST.flatMap((r) => r.works);

/**
 * Where a village puts the company up for the night, supper included. Texts: `vale.<id>`, `.desc` and
 * `vale.done.<id>`. Once its `work` is built the bed is free, lifts omens, and a company with no
 * blessing wakes with one (texts: `vale.<id>.built`, `.desc` and `vale.done.<id>.built`).
 */
export const BEDS: Readonly<Record<string, Bed>> = everywhere((r) => r.beds);

/** The place a quest is met at: a side quest of a land, or a chapter of its campaign. */
export const placeOf = (quest: string): PlaceId | undefined => PLACE_IDS.find((p) => (PLACES[p].story ?? PLACES[p].quest) === quest);

export interface Track {
  a: PlaceId;
  b: PlaceId;
  /** Watches it takes (a day has four). */
  watches: number;
  /** Chance of an ambush by day. */
  risk: number;
  land: Wild;
  /** Shut until the company holds this fact. */
  needs?: string;
  /** A footpath: no cart goes there. */
  path?: true;
  /** The watches (0 morning ... 3 night) at which one can set out on it: at another hour the company waits for the next of them. None: at any. */
  open?: readonly number[];
}

/** What travel costs in every land (what it costs besides: `RegionRules`, ./region.ts). */
export const VALE = {
  /** The watches of a day: morning, noon, dusk, night. */
  watches: 4,
  noon: 1,
  night: 3,
  /** What makes any road safer: the first day (nobody has heard of the company yet), and every place to win on it won. */
  firstDay: 0.25,
  quiet: 0.7,
  /** Meals: carried at first, and at most. */
  food: 4,
  maxFood: 9,
  /** Gold more for a return visit. */
  againGold: 40,
};
