// The White Marches: their places, the roads between them and what can be done at each (as Harrow Vale's,
// ../../places.ts). Their rule is the cold (./index.ts `rules`): a night in the open takes one more meal, and on a day
// of snow each road of the `glacier` one more watch. For whoever draws the map: what stands where is told at the end.

import type { Place, Track } from '../../places';
import type { Bed, WorkDef } from '../../region';
import type { RIME_PLACES } from './ids';

type RimePlace = (typeof RIME_PLACES)[number];

export const PLACES: Record<RimePlace, Place> = {
  hearthhold: { x: 25, y: 57, village: { bed: 'longhall', meal: 8 } },
  farcamp: { x: 60, y: 36, village: { bed: 'snowhouse', meal: 10 }, known: true },
  // the chapters, each opening the next: up to the glacier, along it, and down over the fjord
  snowgate: { x: 33, y: 45, story: 'snowgate', known: true, deed: { id: 'gatefire', days: 0, watches: 1, gives: ['fact', 'lit:snowgate'] } },
  stillmill: { x: 18, y: 38, story: 'stillmill', needs: 'won:snowgate', known: true, deed: { id: 'millstone', days: 0, watches: 2, cost: 150, gives: ['rune'] } },
  wolfpass: { x: 31, y: 26, story: 'wolfpass', needs: 'won:stillmill', known: true, deed: { id: 'wolfwool', days: 4, watches: 1, gives: ['purse', 25] } },
  icenave: { x: 46, y: 15, story: 'icenave', needs: 'won:wolfpass', known: true, deed: { id: 'sweepnave', days: 5, watches: 1, gives: ['blessing', 'fortune'] } },
  sleepers: { x: 64, y: 9, story: 'sleepers', needs: 'won:icenave', known: true, deed: { id: 'tuckin', days: 4, watches: 1, gives: ['blessing', 'mercy'] } },
  skywatch: { x: 88, y: 10, story: 'skywatch', needs: 'won:sleepers', known: true, deed: { id: 'southglass', days: 4, watches: 1, gives: ['scout', 2] } },
  frozenfleet: { x: 86, y: 49, story: 'frozenfleet', needs: 'won:skywatch', known: true, deed: { id: 'sunkenhold', days: 0, watches: 1, gives: ['find'] } },
  winterkeep: { x: 112, y: 32, story: 'winterkeep', needs: 'won:frozenfleet', known: true, deed: { id: 'jarlswindows', days: 5, watches: 1, gives: ['blessing', 'vigour'] } },
  // side quests
  whitestag: { x: 43, y: 63, quest: 'whitestag', deed: { id: 'shedantler', days: 4, watches: 1, gives: ['item', 'poultice', 1] }, again: { days: 5, levels: 2 } },
  trollbridge: { x: 47, y: 42, quest: 'trollbridge', deed: { id: 'trolldoors', days: 3, watches: 2, gives: ['purse', 30] }, again: { days: 6, levels: 2 } },
  mammoth: { x: 17, y: 14, quest: 'mammoth', deed: { id: 'beastfat', days: 4, watches: 1, gives: ['item', 'lantern_oil', 1] }, again: { days: 5, levels: 2 } },
  witchlights: { x: 107, y: 13, quest: 'witchlights', deed: { id: 'jarlight', days: 4, watches: 1, gives: ['item', 'mana_vial', 1] }, again: { days: 6, levels: 1 } },
  // by the way
  hotspring: { x: 46, y: 29, deed: { id: 'steambath', days: 3, watches: 1, gives: ['blessing', 'vigour'] } },
  runerow: { x: 74, y: 23, deed: { id: 'brushoff', days: 3, watches: 0, gives: ['blessing', 'calm'] } },
  sledhut: { x: 71, y: 47, deed: { id: 'icehole', days: 3, watches: 1, gives: ['food', 3] } },
  dryquay: { x: 62, y: 58, deed: { id: 'bilge', days: 0, watches: 0, gives: ['purse', 60] } },
  // told of by somebody (who waits there on the first visit: ./meetings.ts)
  denhollow: { x: 7, y: 29, needs: 'know:denhollow', secret: true, deed: { id: 'bearhoney', days: 4, watches: 1, gives: ['food', 4] } },
  amberlake: { x: 99, y: 62, needs: 'know:amberlake', secret: true, deed: { id: 'summerice', days: 5, watches: 1, gives: ['purse', 30] } },
  lastpine: { x: 8, y: 64, needs: 'know:lastpine', secret: true, deed: { id: 'mittens', days: 4, watches: 1, gives: ['blessing', 'fortune'] } },
};

export const TRACKS: readonly Track[] = [
  // the snow roads of the south and the west
  { a: 'hearthhold', b: 'snowgate', watches: 1, risk: 0.06, land: 'tundra' },
  { a: 'hearthhold', b: 'whitestag', watches: 1, risk: 0.18, land: 'tundra' },
  { a: 'whitestag', b: 'dryquay', watches: 1, risk: 0.14, land: 'tundra' },
  { a: 'snowgate', b: 'dryquay', watches: 2, risk: 0.1, land: 'tundra' },
  { a: 'snowgate', b: 'stillmill', watches: 1, risk: 0.1, land: 'tundra', needs: 'won:snowgate' },
  { a: 'stillmill', b: 'wolfpass', watches: 1, risk: 0.16, land: 'tundra' },
  { a: 'snowgate', b: 'trollbridge', watches: 1, risk: 0.2, land: 'tundra', needs: 'won:snowgate' },
  { a: 'trollbridge', b: 'farcamp', watches: 1, risk: 0.16, land: 'tundra', needs: 'won:trollbridge' },
  { a: 'farcamp', b: 'hotspring', watches: 1, risk: 0.12, land: 'tundra' },
  { a: 'hotspring', b: 'wolfpass', watches: 1, risk: 0.18, land: 'tundra' },
  { a: 'farcamp', b: 'runerow', watches: 1, risk: 0.14, land: 'tundra' },
  // over the ice: the fjord's, then the glacier's
  { a: 'dryquay', b: 'sledhut', watches: 1, risk: 0.06, land: 'glacier' },
  { a: 'sledhut', b: 'farcamp', watches: 1, risk: 0.08, land: 'glacier' },
  { a: 'sledhut', b: 'frozenfleet', watches: 1, risk: 0.18, land: 'glacier' },
  { a: 'frozenfleet', b: 'winterkeep', watches: 2, risk: 0.24, land: 'glacier' },
  { a: 'wolfpass', b: 'mammoth', watches: 1, risk: 0.22, land: 'glacier' },
  { a: 'wolfpass', b: 'icenave', watches: 1, risk: 0.18, land: 'glacier' },
  { a: 'hotspring', b: 'icenave', watches: 1, risk: 0.18, land: 'glacier' },
  { a: 'icenave', b: 'sleepers', watches: 1, risk: 0.14, land: 'glacier' },
  { a: 'runerow', b: 'sleepers', watches: 1, risk: 0.12, land: 'glacier' },
  { a: 'runerow', b: 'skywatch', watches: 1, risk: 0.2, land: 'glacier' },
  { a: 'skywatch', b: 'witchlights', watches: 1, risk: 0.24, land: 'glacier' },
  { a: 'witchlights', b: 'winterkeep', watches: 1, risk: 0.26, land: 'glacier', needs: 'won:witchlights' },
  // footpaths to what is on no map
  { a: 'hearthhold', b: 'lastpine', watches: 1, risk: 0.08, land: 'tundra', path: true },
  { a: 'stillmill', b: 'denhollow', watches: 1, risk: 0.14, land: 'tundra', path: true },
  { a: 'frozenfleet', b: 'amberlake', watches: 1, risk: 0.18, land: 'glacier', path: true },
];

/** A bench by the last fire of a hall that burns its chairs, and a hut of cut snow. */
export const BEDS: Readonly<Record<string, Bed>> = {
  longhall: { cost: 25, liftsOmen: true, work: 'tilestove', wakes: 'vigour' },
  snowhouse: { cost: 12, liftsOmen: false, work: 'turfhouse', wakes: 'mercy' },
};

export const WORKS: readonly WorkDef[] = [
  /** Lanterns on poles from the fjord to the ice: the glacier's roads are safer (./index.ts `rules`). */
  { id: 'firepoles', at: 'farcamp', cost: 500, needs: 'won:wolfpass' },
  { id: 'tilestove', at: 'hearthhold', cost: 900, needs: 'won:icenave' },
  { id: 'turfhouse', at: 'farcamp', cost: 1400, needs: 'built:firepoles' },
];

/*
FOR THE MAP (sheet 128 x 72; x east, y south)

The fjord is what makes this land: a wedge of ice whose open end is the whole south-east corner of the sheet. North shore from
Farcamp (58,37) by (70,39) (84,38) (96,36) (106,38) under the keep's cliff to (128,40); south shore from (57,40) by (58,50) (61,55)
(74,59) (88,60) to a last headland round (99,62), and off the sheet at (108,72). Its ice is flat, blue-white, wind-swept, with long
dark cracks, wider to the south-east; past x 118 grey open water and floes. Steep slate cliffs, highest on the north side.
The glacier fills the north from x 8 to 100, north of a line (8,20) (28,20) (40,21) (56,17) (72,15) (84,17) (100,16): a white dome,
its front a wall of blue ice with crevasses, two tongues down to the wolf pass (31,24) and to the rune row (72,19).
Peaks: bare slate with snow round the Skywatch (88,10, the highest), a ridge from (92,16) by (100,24) to the keep; another from
(22,32) by (38,32) to the snow gate, which is why the gate is the only way up. A wall of cut stone crosses the valley there (28,46)-(39,44).
Black pines: thick in the south from (30,66) to (58,68) round the stag's clearing (43,63), thinner by the mill; stumps, hundreds, round
Hearthhold and west of it as far as the last pine (8,64), the one tree left standing there. A frozen river, white with blue seams,
from the pass by the mill (18,38) to the south edge (12,72); a deep gorge from the hot springs (46,29) under the troll's bridge (47,42)
to the fjord (57,41). Hot springs round (46,29): four or five round pools, ochre and turquoise rims, steam always, bare warm
rock and the only green moss on the sheet. Northern lights at watch 3 over the glacier and Witchlights Tarn; before `won:witchlights` they hang down to it.

hearthhold: long turf halls round one great hall, one smoke only; behind it a tall stack under sailcloth, the beds: gone after `beds:burned`
  (a second smoke then). `built:tilestove`: a fat chimney. farcamp: five snow huts, dogs, sledges on end. `built:firepoles`: lanterns on
  poles along the ice, to the glacier. `built:turfhouse`: two green-roofed houses. snowgate: twin towers, shut doors; `won:snowgate`: open; `lit:snowgate`: a fire on one.
stillmill: mill, its wheel in ice. wolfpass: a cairn, a sledge shelter. icenave: a pointed arch in the ice wall, blue light in it. sleepers: a level white
  field, rows of low mounds, a broom; `stag:spared`: the stag stands at its edge. runerow: a long line of upright stones, bare; `paid:stones`: painted
  signs on them. skywatch: a thin tower on a needle of rock; `won:skywatch`: its lamp turns. frozenfleet: nine ships with bare masts, locked in at angles;
  `won:frozenfleet`: a black hole in the ice, the largest ship gone. winterkeep: a white keep on the cliff, one window lit; `won:winterkeep`: dark.
whitestag: a white stag on a rise; after the quest only its track, or a rack of antlers (`stag:hunted`). trollbridge: one stone arch, doors
  leaning on it, hung as shelter below. mammoth: a mammoth in a block of blue ice; before the quest fires round it. witchlights: a round black tarn.
hotspring: a bench and boots by a pool. sledhut: a hut on runners, a hole, a rod. dryquay: boats on trestles on the shore, painted, ready. denhollow: a hollow
  under roots, steam from it. amberlake: a small lake of yellow ice with flowers in it. lastpine: a big pine hung with mittens, and a swing.
After the last choice: `winter:opened`: water in the fjord, brown and green ground, brooks, no snow below y 20, boats afloat, 400 stones on a green field.
`winter:kept`: as before, but no smoke and no dogs; sledge tracks go off south. `winter:shared`: snow in the north and on the keep, green round Hearthhold and the south shore, one boat out.
*/
