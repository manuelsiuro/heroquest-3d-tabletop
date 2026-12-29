// The Amber Waste: its places, the roads between them and what can be done at each (as Harrow Vale's,
// ../../places.ts). Its rule is the heat (./index.ts): a road set out on at noon costs a meal more, and
// the cool nights are safer than the days. For whoever draws the map: what stands where is told at the end.

import type { Place, Track } from '../../places';
import type { Bed, WorkDef } from '../../region';
import type { DUNES_PLACES } from './ids';

type DunesPlace = (typeof DUNES_PLACES)[number];

export const PLACES: Record<DunesPlace, Place> = {
  sunfold: { x: 23, y: 41, village: { bed: 'coolcellar', meal: 9 } },
  lanternhalt: { x: 82, y: 43, village: { bed: 'wagonbeds', meal: 11 }, known: true },
  // the chapters, each opening the next
  drywell: { x: 36, y: 47, story: 'drywell', known: true, deed: { id: 'welldrip', days: 4, watches: 1, gives: ['item', 'mana_vial', 1] } },
  bonemarket: { x: 50, y: 55, story: 'bonemarket', needs: 'won:drywell', known: true, deed: { id: 'lastbid', days: 0, watches: 1, gives: ['find'] } },
  glasskiln: { x: 57, y: 37, story: 'glasskiln', needs: 'won:bonemarket', known: true, deed: { id: 'anneal', days: 0, watches: 2, cost: 150, gives: ['rune'] } },
  sandgate: { x: 75, y: 27, story: 'sandgate', needs: 'won:glasskiln', known: true, deed: { id: 'gatelamps', days: 0, watches: 1, gives: ['fact', 'lit:sandgate'] } },
  mirrorfield: { x: 95, y: 27, story: 'mirrorfield', needs: 'won:sandgate', known: true, deed: { id: 'glasswool', days: 4, watches: 1, gives: ['item', 'glare_powder', 1] } },
  stilltomb: { x: 96, y: 55, story: 'stilltomb', needs: 'won:mirrorfield', known: true, deed: { id: 'fresheners', days: 4, watches: 1, gives: ['blessing', 'mercy'] } },
  dialcourt: { x: 110, y: 40, story: 'dialcourt', needs: 'won:stilltomb', known: true, deed: { id: 'courthours', days: 4, watches: 1, gives: ['scout', 2] } },
  noonthrone: { x: 121, y: 27, story: 'noonthrone', needs: 'won:dialcourt', known: true, deed: { id: 'duskwatch', days: 5, watches: 1, gives: ['blessing', 'vigour'] } },
  // side quests
  jackals: { x: 35, y: 28, quest: 'jackals', deed: { id: 'nightcart', days: 3, watches: 2, gives: ['purse', 30] }, again: { days: 5, levels: 2 } },
  saltpan: { x: 21, y: 59, quest: 'saltpan', deed: { id: 'saltrake', days: 4, watches: 1, gives: ['item', 'warding_salt', 1] }, again: { days: 5, levels: 2 } },
  wyrmtrack: { x: 66, y: 57, quest: 'wyrmtrack', deed: { id: 'sloughs', days: 5, watches: 1, gives: ['purse', 30] }, again: { days: 6, levels: 2 } },
  stargazer: { x: 79, y: 11, quest: 'stargazer', deed: { id: 'nightsky', days: 4, watches: 1, gives: ['blessing', 'calm'] }, again: { days: 6, levels: 1 } },
  // by the way
  figgrove: { x: 12, y: 29, deed: { id: 'figs', days: 3, watches: 1, gives: ['food', 4] } },
  windcatch: { x: 9, y: 49, deed: { id: 'coolair', days: 3, watches: 0, gives: ['blessing', 'calm'] } },
  colossus: { x: 49, y: 18, deed: { id: 'bigtoe', days: 0, watches: 0, gives: ['purse', 60] } },
  gnomon: { x: 113, y: 58, deed: { id: 'longshade', days: 5, watches: 1, gives: ['blessing', 'fortune'] } },
  // told of by somebody (who waits there on the first visit: ./meetings.ts)
  singing: { x: 24, y: 13, needs: 'know:singing', secret: true, deed: { id: 'dunesong', days: 5, watches: 1, gives: ['blessing', 'fortune'] } },
  mirage: { x: 43, y: 66, needs: 'know:mirage', secret: true, deed: { id: 'nopond', days: 4, watches: 1, gives: ['food', 4] } },
  cistern: { x: 64, y: 16, needs: 'know:cistern', secret: true, deed: { id: 'oldwater', days: 4, watches: 1, gives: ['item', 'draught', 1] } },
};

export const TRACKS: readonly Track[] = [
  // the west, round Sunfold: soft sand between oases
  { a: 'sunfold', b: 'drywell', watches: 1, risk: 0.06, land: 'dunes' },
  { a: 'sunfold', b: 'figgrove', watches: 1, risk: 0.05, land: 'dunes' },
  { a: 'sunfold', b: 'windcatch', watches: 1, risk: 0.05, land: 'dunes' },
  { a: 'sunfold', b: 'jackals', watches: 1, risk: 0.2, land: 'dunes' },
  { a: 'sunfold', b: 'saltpan', watches: 1, risk: 0.18, land: 'dunes' },
  { a: 'windcatch', b: 'saltpan', watches: 1, risk: 0.16, land: 'dunes' },
  { a: 'jackals', b: 'colossus', watches: 1, risk: 0.2, land: 'dunes' },
  { a: 'drywell', b: 'bonemarket', watches: 1, risk: 0.16, land: 'dunes' },
  { a: 'colossus', b: 'glasskiln', watches: 1, risk: 0.2, land: 'dunes' },
  { a: 'bonemarket', b: 'glasskiln', watches: 1, risk: 0.18, land: 'dunes' },
  // the canyon: a rope bridge by the kilns, a dry riverbed in the south, the gate road along the east rim
  { a: 'glasskiln', b: 'lanternhalt', watches: 2, risk: 0.14, land: 'canyon' },
  { a: 'bonemarket', b: 'wyrmtrack', watches: 1, risk: 0.26, land: 'canyon' },
  { a: 'wyrmtrack', b: 'lanternhalt', watches: 1, risk: 0.24, land: 'canyon' },
  { a: 'lanternhalt', b: 'sandgate', watches: 1, risk: 0.14, land: 'canyon' },
  { a: 'sandgate', b: 'stargazer', watches: 1, risk: 0.26, land: 'canyon' },
  // the lands of Dial, beyond its gate
  { a: 'sandgate', b: 'mirrorfield', watches: 1, risk: 0.16, land: 'dunes', needs: 'won:sandgate' },
  { a: 'lanternhalt', b: 'stilltomb', watches: 1, risk: 0.16, land: 'dunes' },
  { a: 'mirrorfield', b: 'dialcourt', watches: 1, risk: 0.18, land: 'dunes' },
  { a: 'stilltomb', b: 'gnomon', watches: 1, risk: 0.14, land: 'dunes' },
  { a: 'stilltomb', b: 'dialcourt', watches: 1, risk: 0.18, land: 'dunes' },
  { a: 'gnomon', b: 'dialcourt', watches: 1, risk: 0.18, land: 'dunes' },
  { a: 'dialcourt', b: 'noonthrone', watches: 1, risk: 0.22, land: 'dunes' },
  // off the roads
  { a: 'jackals', b: 'singing', watches: 1, risk: 0.14, land: 'dunes', path: true },
  { a: 'bonemarket', b: 'mirage', watches: 1, risk: 0.16, land: 'dunes', path: true },
  { a: 'colossus', b: 'cistern', watches: 1, risk: 0.2, land: 'canyon', path: true },
];

export const BEDS: Readonly<Record<string, Bed>> = {
  coolcellar: { cost: 25, liftsOmen: true, work: 'shadecloth', wakes: 'vigour' },
  wagonbeds: { cost: 12, liftsOmen: false, work: 'wellhouse', wakes: 'calm' },
};

export const WORKS: readonly WorkDef[] = [
  /** The dune roads are safer (./index.ts). */
  { id: 'waylamps', at: 'sunfold', cost: 500, needs: 'won:bonemarket' },
  { id: 'shadecloth', at: 'sunfold', cost: 900, needs: 'built:waylamps' },
  { id: 'wellhouse', at: 'lanternhalt', cost: 1400, needs: 'won:sandgate' },
  /** Good for nothing but to be heard. */
  { id: 'duskbell', at: 'lanternhalt', cost: 2000, needs: 'won:noonthrone' },
];

/*
 * For the map artist: the sheet is 128 by 72, and its shape is a canyon.
 *
 * - The canyon cuts the sheet from top to bottom, red, stepped, 8 to 12 tiles wide with a dry riverbed: from
 *   (70,0) down by (68,16), (68,30), (69,43), to (65,57) and out at (60,72). A rope bridge at (68,40) carries the road from
 *   the kilns to Lanternhalt. The road of `wyrmtrack` runs in its bed; `sandgate` and `stargazer` stand on its east rim.
 * - West of it: long gold dunes, crests running north-west to south-east, highest round `singing`. South-west: the salt
 *   flat, white and cracked, an oval from (10,54) to (32,69). No river, no trees but at the green dots: Sunfold, the fig
 *   grove, the pond at `mirage` (which shimmers, and should look slightly wrong).
 * - East of it: pale hard sand, rows of mirrors on posts from (88,18) to (104,34), all turned to Dial. Dial is the white
 *   and glass city between (106,34) and (125,46); the tower of `noonthrone` stands over it with a second small sun at its
 *   top. All shadows of the eastern third may point the wrong way, towards the west and away from that sun.
 * - sunfold: flat clay houses round a sunk square, palms, a well with a queue; `built:shadecloth`: cloths over the square;
 *   `built:waylamps`: lamps on posts along the dune roads. lanternhalt: wagons in a ring, lanterns on poles; `built:wellhouse`:
 *   a small domed well; `built:duskbell`: a bell on a frame.
 * - drywell: a stepped pit like a funnel, ropes going down; won: a small green tuft at the bottom. bonemarket: ribs of a huge
 *   beast with awnings between them; won: the awnings folded, some gone. glasskiln: five beehive kilns, smoke; won: no smoke.
 * - sandgate: bronze doors between two cliffs, half buried; won: open; `lit:sandgate`: two lamps on it.
 * - mirrorfield: the densest rows, a glare; won: a third of the mirrors look down. stilltomb: a small domed tomb in a ring
 *   of dusk-blue shade; won: its lamp out. dialcourt: a paved round square with a sundial; won: people on it.
 * - noonthrone: the glass tower; `noon:broken`: the small sun gone, stars at night; `noon:veiled`: half as bright, cloths on
 *   the mirrors; `noon:turned`: the light falls into a well beside the tower, and there is green round every well of the map.
 * - jackals: a stranded water cart, eyes at night; saltpan: posts across white crust; wyrmtrack: a furrow as wide as a road
 *   through the riverbed; won: a sloughed skin on the rocks. stargazer: a round tower with a slit dome; won: lit at night.
 * - figgrove: a dozen fig trees round a trough. windcatch: tall towers with slits, ribbons in the wind. colossus: a stone
 *   giant buried to the ribs, one hand up, a big toe out of the sand some way off. gnomon: the fallen pointer of a giant sundial.
 * - singing: one tall dune, knife-edged. cistern: steps down under a cliff overhang, a glint of water.
 */
