// Harrow Vale: the places on its map, the roads between them and what can be done at each. The map
// itself is drawn by render/vale (positions here are its own: x to the east, y to the south, in tiles
// of a 136 by 72 sheet). Names and words: `place.<id>.name`, `place.<id>.text`.

import type { Wild } from './ids';

export const PLACE_IDS = ['alderwick', 'mill', 'oak', 'thornwood', 'burners', 'shrine', 'sisters', 'barrow', 'pass', 'crown',
  // fallen Varnhold, east of the vale: a ruin over each chapter of the campaign, named as its quest
  'ashgate', 'lanterns', 'bellfield', 'cartographer', 'galleries', 'cinders', 'sunken', 'archive', 'fallinghall', 'throne',
  // the camp of those who came out alive, before the city's gate
  'lastlight'] as const;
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
  /** The campaign's chapter that starts there (a quest id of content/quests), if any. */
  story?: string;
  /** On the map from the first day: everybody knows the way. */
  known?: true;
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
  sisters: { x: 70, y: 47, quest: 'sisters', known: true },
  barrow: { x: 53, y: 60, quest: 'barrow', needs: 'know:barrow' },
  pass: { x: 77, y: 21, quest: 'pass' },
  crown: { x: 88, y: 9, quest: 'crown', needs: 'won:pass' },
  // each chapter opens the next (`won:<chapter>` comes from Campaign.completed: engine/vale.ts `recall`)
  ashgate: { x: 87, y: 49, story: 'ashgate', known: true },
  lanterns: { x: 98, y: 43, story: 'lanterns', needs: 'won:ashgate', known: true },
  bellfield: { x: 94.5, y: 58, story: 'bellfield', needs: 'won:lanterns', known: true },
  cartographer: { x: 103, y: 32, story: 'cartographer', needs: 'won:bellfield', known: true },
  galleries: { x: 116, y: 27, story: 'galleries', needs: 'won:cartographer', known: true },
  cinders: { x: 112, y: 46, story: 'cinders', needs: 'won:galleries', known: true },
  sunken: { x: 105.5, y: 58.5, story: 'sunken', needs: 'won:cinders', known: true },
  archive: { x: 119.5, y: 58, story: 'archive', needs: 'won:sunken', known: true },
  fallinghall: { x: 124.5, y: 47, story: 'fallinghall', needs: 'won:archive', known: true },
  throne: { x: 127, y: 34, story: 'throne', needs: 'won:fallinghall', known: true },
  lastlight: { x: 80, y: 57, village: true, known: true },
};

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
  // the king's road into Varnhold, and its broken streets
  { a: 'sisters', b: 'ashgate', watches: 1, risk: 0.12, land: 'forest' },
  { a: 'sisters', b: 'lastlight', watches: 1, risk: 0.12, land: 'forest' },
  { a: 'lastlight', b: 'ashgate', watches: 1, risk: 0.05, land: 'forest' },
  { a: 'ashgate', b: 'lanterns', watches: 1, risk: 0.1, land: 'streets' },
  { a: 'ashgate', b: 'bellfield', watches: 1, risk: 0.1, land: 'forest' },
  { a: 'lanterns', b: 'cartographer', watches: 1, risk: 0.14, land: 'peaks' },
  { a: 'pass', b: 'cartographer', watches: 1, risk: 0.2, land: 'peaks', needs: 'won:pass' },
  { a: 'cartographer', b: 'galleries', watches: 1, risk: 0.16, land: 'peaks' },
  { a: 'lanterns', b: 'cinders', watches: 1, risk: 0.14, land: 'streets' },
  { a: 'bellfield', b: 'sunken', watches: 1, risk: 0.14, land: 'forest' },
  { a: 'sunken', b: 'archive', watches: 1, risk: 0.14, land: 'streets' },
  { a: 'cinders', b: 'archive', watches: 1, risk: 0.16, land: 'streets' },
  { a: 'cinders', b: 'fallinghall', watches: 1, risk: 0.16, land: 'streets' },
  { a: 'fallinghall', b: 'throne', watches: 1, risk: 0.2, land: 'streets' },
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
