// Harrow Vale: the places on its map, the roads between them and what can be done at each. The map
// itself is drawn by render/vale (positions here are its own: x to the east, y to the south, in tiles
// of a 100 by 72 sheet). Names and words: `place.<id>.name`, `place.<id>.text`.

import type { Wild } from './ids';

export const PLACE_IDS = ['alderwick', 'mill', 'oak', 'thornwood', 'burners', 'shrine', 'sisters', 'barrow', 'pass', 'crown'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];

/** Something done at a place, once every `days` (0: only ever once). Texts: `deed.<id>` and `deed.<id>.done`. */
export interface PlaceDeed {
  id: 'forage' | 'pray' | 'dig';
  days: number;
}

export interface Place {
  x: number;
  y: number;
  /** The quest met there (`vale.<quest>`), if any. */
  quest?: string;
  village?: true;
  deed?: PlaceDeed;
  /** Not on the map, nor open to travel, until the company holds this fact. */
  needs?: string;
}

export const PLACES: Record<PlaceId, Place> = {
  alderwick: { x: 36, y: 46, village: true },
  mill: { x: 22, y: 38, deed: { id: 'forage', days: 3 } },
  oak: { x: 50, y: 37, deed: { id: 'dig', days: 0 } },
  thornwood: { x: 18, y: 19, quest: 'wolves' },
  burners: { x: 38, y: 17, quest: 'burners' },
  shrine: { x: 61, y: 25, deed: { id: 'pray', days: 3 } },
  sisters: { x: 70, y: 47, quest: 'sisters' },
  barrow: { x: 53, y: 60, quest: 'barrow', needs: 'know:barrow' },
  pass: { x: 77, y: 21, quest: 'pass' },
  crown: { x: 88, y: 9, quest: 'crown', needs: 'won:pass' },
};

export interface Track {
  a: PlaceId;
  b: PlaceId;
  /** Watches it takes (a day has four). */
  watches: number;
  /** Chance of an ambush by day. */
  risk: number;
  land: Wild;
}

export const TRACKS: readonly Track[] = [
  { a: 'alderwick', b: 'mill', watches: 1, risk: 0.04, land: 'forest' },
  { a: 'alderwick', b: 'oak', watches: 1, risk: 0.06, land: 'forest' },
  { a: 'mill', b: 'thornwood', watches: 1, risk: 0.2, land: 'forest' },
  { a: 'thornwood', b: 'burners', watches: 1, risk: 0.26, land: 'forest' },
  { a: 'oak', b: 'burners', watches: 1, risk: 0.18, land: 'forest' },
  { a: 'oak', b: 'shrine', watches: 1, risk: 0.14, land: 'forest' },
  { a: 'oak', b: 'sisters', watches: 1, risk: 0.18, land: 'forest' },
  { a: 'alderwick', b: 'barrow', watches: 2, risk: 0.16, land: 'forest' },
  { a: 'barrow', b: 'sisters', watches: 1, risk: 0.2, land: 'forest' },
  { a: 'shrine', b: 'pass', watches: 1, risk: 0.26, land: 'peaks' },
  { a: 'pass', b: 'crown', watches: 2, risk: 0.34, land: 'peaks' },
];

export const VALE = {
  start: 'alderwick' as PlaceId,
  /** The watches of a day: morning, noon, dusk, night. */
  watches: 4,
  night: 3,
  /** Added to a road's risk after dark, and what the heartstone, given or sold, and the lit beacon make of the whole. */
  nightRisk: 0.18,
  given: 0.5,
  sold: 1.35,
  beacon: 0.6,
  /** Meals: carried at first, at most, the price of one, and what foraging brings. */
  food: 4,
  maxFood: 9,
  foodCost: 8,
  forage: 3,
  /** A night at the inn, for the company (supper and breakfast with it). */
  inn: 25,
  /** Gold under the gallows oak. */
  dig: 60,
};
