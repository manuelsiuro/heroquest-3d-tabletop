// Harrow Vale: the places on its map, the roads between them and what can be done at each. The map
// itself is drawn by render/vale (positions here are its own: x to the east, y to the south, in tiles).
// Names and words: `place.<id>.name`, `place.<id>.text`.

import type { Place, Track } from '../../places';
import type { Bed, WorkDef } from '../../region';
import type { VALE_PLACES } from './ids';

export const PLACES: Record<(typeof VALE_PLACES)[number], Place> = {
  alderwick: { x: 36, y: 46, village: { bed: 'inn', meal: 8 } },
  mill: { x: 22, y: 38, deed: { id: 'forage', days: 3, watches: 1, gives: ['food', 3] } },
  oak: { x: 50, y: 37, deed: { id: 'dig', days: 0, watches: 0, gives: ['purse', 60] } },
  thornwood: { x: 18, y: 19, quest: 'wolves', again: { days: 5, levels: 2 } },
  burners: { x: 38, y: 17, quest: 'burners', deed: { id: 'smoke', days: 4, watches: 1, gives: ['item', 'smoke_bomb', 1] } },
  shrine: { x: 61, y: 25, deed: { id: 'pray', days: 3, watches: 0, gives: ['blessing', 'calm'] } },
  sisters: { x: 70, y: 47, quest: 'sisters', known: true, deed: { id: 'listen', days: 5, watches: 1, gives: ['blessing', 'fortune'] } },
  barrow: { x: 53, y: 60, quest: 'barrow', needs: 'know:barrow', deed: { id: 'eggs', days: 3, watches: 0, gives: ['food', 1] }, again: { days: 5, levels: 2 } },
  pass: { x: 77, y: 21, quest: 'pass', deed: { id: 'escort', days: 3, watches: 2, gives: ['purse', 30] }, again: { days: 6, levels: 2 } },
  crown: { x: 88, y: 9, quest: 'crown', needs: 'won:pass', deed: { id: 'lookout', days: 4, watches: 1, gives: ['scout', 2] }, again: { days: 6, levels: 1 } },
  // each chapter opens the next (`won:<chapter>` comes from Campaign.completed: engine/vale.ts `recall`)
  ashgate: { x: 87, y: 49, story: 'ashgate', known: true, deed: { id: 'light', days: 0, watches: 1, gives: ['fact', 'lit:ashgate'] } },
  lanterns: { x: 98, y: 43, story: 'lanterns', needs: 'won:ashgate', known: true, deed: { id: 'lamps', days: 4, watches: 1, gives: ['item', 'lantern_oil', 1] } },
  bellfield: { x: 94.5, y: 58, story: 'bellfield', needs: 'won:lanterns', known: true, deed: { id: 'graves', days: 4, watches: 1, gives: ['blessing', 'mercy'] } },
  cartographer: { x: 103, y: 32, story: 'cartographer', needs: 'won:bellfield', known: true, deed: { id: 'search', days: 0, watches: 1, gives: ['find'] } },
  galleries: { x: 116, y: 27, story: 'galleries', needs: 'won:cartographer', known: true, deed: { id: 'moss', days: 4, watches: 1, gives: ['item', 'poultice', 1] } },
  cinders: { x: 112, y: 46, story: 'cinders', needs: 'won:galleries', known: true, deed: { id: 'hone', days: 0, watches: 2, cost: 150, gives: ['rune'] } },
  sunken: { x: 105.5, y: 58.5, story: 'sunken', needs: 'won:cinders', known: true, deed: { id: 'fish', days: 3, watches: 1, gives: ['food', 3] } },
  archive: { x: 119.5, y: 58, story: 'archive', needs: 'won:sunken', known: true, deed: { id: 'study', days: 4, watches: 1, gives: ['scout', 2] } },
  fallinghall: { x: 124.5, y: 47, story: 'fallinghall', needs: 'won:archive', known: true, deed: { id: 'rubble', days: 0, watches: 1, gives: ['find'] } },
  throne: { x: 127, y: 34, story: 'throne', needs: 'won:fallinghall', known: true, deed: { id: 'hearth', days: 5, watches: 1, gives: ['blessing', 'vigour'] } },
  lastlight: { x: 80, y: 57, village: { bed: 'tents', meal: 10 }, varnhold: true, known: true },
  // (who waits there on the first visit: ./meetings.ts)
  weir: { x: 13.5, y: 50.5, needs: 'know:weir', secret: true, deed: { id: 'eels', days: 4, watches: 1, gives: ['food', 4] } },
  hermit: { x: 27.5, y: 7.5, needs: 'know:hermit', secret: true, deed: { id: 'counsel', days: 4, watches: 1, gives: ['blessing', 'calm'] } },
  bones: { x: 70, y: 8.5, needs: 'know:bones', secret: true, deed: { id: 'scales', days: 5, watches: 1, gives: ['purse', 30] } },
};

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
  { a: 'mill', b: 'weir', watches: 1, risk: 0.1, land: 'forest', path: true },
  { a: 'burners', b: 'hermit', watches: 1, risk: 0.16, land: 'forest', path: true },
  { a: 'pass', b: 'bones', watches: 1, risk: 0.24, land: 'peaks', path: true },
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

export const WORKS: readonly WorkDef[] = [
  /** The roads through the forest are safer (./index.ts). */
  { id: 'palisade', at: 'alderwick', cost: 500, needs: 'won:burners' },
  { id: 'roof', at: 'alderwick', cost: 900, needs: 'built:palisade' },
  { id: 'houses', at: 'lastlight', cost: 1400, needs: 'won:cartographer' },
  /** Good for nothing but to be read. */
  { id: 'names', at: 'lastlight', cost: 2000, needs: 'won:throne' },
];

export const BEDS: Readonly<Record<string, Bed>> = {
  inn: { cost: 25, liftsOmen: true, work: 'roof', wakes: 'vigour' },
  tents: { cost: 12, liftsOmen: false, work: 'houses', wakes: 'mercy' },
};
