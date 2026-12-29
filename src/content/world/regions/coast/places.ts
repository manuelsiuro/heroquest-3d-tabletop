// The Wrack Coast: its places, the roads between them and what can be done at each (as Harrow Vale's,
// ../../places.ts). Its rule is the tide: a causeway (`open: [0, 2]`) is bare at morning and at dusk only.
// For whoever draws the map: what stands where is told at the end of the file.

import type { Place, Track } from '../../places';
import type { Bed, WorkDef } from '../../region';
import type { COAST_PLACES } from './ids';

type CoastPlace = (typeof COAST_PLACES)[number];

export const PLACES: Record<CoastPlace, Place> = {
  saltmere: { x: 34, y: 32, village: { bed: 'dryanchor', meal: 8 } },
  gullrest: { x: 79, y: 43, village: { bed: 'netloft', meal: 10 }, known: true },
  // the chapters, each opening the next
  lampfall: { x: 41, y: 46, story: 'lampfall', known: true, deed: { id: 'trimwick', days: 0, watches: 1, gives: ['fact', 'lit:lampfall'] } },
  ropewalk: { x: 20, y: 23, story: 'ropewalk', needs: 'won:lampfall', known: true, deed: { id: 'tarpot', days: 4, watches: 1, gives: ['item', 'smoke_bomb', 1] } },
  wreckers: { x: 57, y: 22, story: 'wreckers', needs: 'won:ropewalk', known: true, deed: { id: 'lampoil', days: 4, watches: 1, gives: ['item', 'lantern_oil', 1] } },
  saltchapel: { x: 61, y: 40, story: 'saltchapel', needs: 'won:wreckers', known: true, deed: { id: 'plaques', days: 4, watches: 1, gives: ['blessing', 'mercy'] } },
  brinehall: { x: 75, y: 29, story: 'brinehall', needs: 'won:saltchapel', known: true, deed: { id: 'lostbox', days: 0, watches: 1, gives: ['find'] } },
  hulk: { x: 96, y: 34, story: 'hulk', needs: 'won:brinehall', known: true, deed: { id: 'irons', days: 0, watches: 2, cost: 150, gives: ['rune'] } },
  kelpdeep: { x: 85, y: 58, story: 'kelpdeep', needs: 'won:hulk', known: true, deed: { id: 'pearls', days: 4, watches: 1, gives: ['purse', 30] } },
  fathom: { x: 113, y: 48, story: 'fathom', needs: 'won:kelpdeep', known: true, deed: { id: 'stillwater', days: 5, watches: 1, gives: ['blessing', 'vigour'] } },
  // side quests
  sealskin: { x: 63, y: 55, quest: 'sealskin', deed: { id: 'sealsong', days: 5, watches: 1, gives: ['blessing', 'fortune'] }, again: { days: 5, levels: 2 } },
  smugglers: { x: 73, y: 12, quest: 'smugglers', deed: { id: 'brandy', days: 4, watches: 1, gives: ['item', 'draught', 1] }, again: { days: 6, levels: 2 } },
  clawpit: { x: 25, y: 59, quest: 'clawpit', deed: { id: 'crabpots', days: 3, watches: 1, gives: ['food', 4] }, again: { days: 5, levels: 2 } },
  foglight: { x: 107, y: 13, quest: 'foglight', deed: { id: 'foghorn', days: 4, watches: 1, gives: ['scout', 2] }, again: { days: 6, levels: 1 } },
  // by the way
  marram: { x: 19, y: 43, deed: { id: 'cockles', days: 3, watches: 1, gives: ['food', 3] } },
  gibbet: { x: 42, y: 15, deed: { id: 'cutdown', days: 0, watches: 1, gives: ['blessing', 'mercy'] } },
  ferrystage: { x: 49, y: 33, deed: { id: 'tideslate', days: 4, watches: 0, gives: ['scout', 1] } },
  teeth: { x: 92, y: 22, deed: { id: 'flotsam', days: 0, watches: 0, gives: ['purse', 60] } },
  // told of by somebody (who waits there on the first visit: ./meetings.ts)
  grotto: { x: 46, y: 60, needs: 'know:grotto', secret: true, deed: { id: 'sweetwater', days: 4, watches: 1, gives: ['blessing', 'calm'] } },
  bottle: { x: 101, y: 64, needs: 'know:bottle', secret: true, deed: { id: 'corks', days: 5, watches: 1, gives: ['purse', 30] } },
  whalefall: { x: 88, y: 8, needs: 'know:whalefall', secret: true, deed: { id: 'ribs', days: 4, watches: 1, gives: ['food', 4] } },
};

/** Bare sand twice a day: at morning and at dusk. */
const EBB = { open: [0, 2] };

export const TRACKS: readonly Track[] = [
  // the mainland's roads
  { a: 'saltmere', b: 'lampfall', watches: 1, risk: 0.06, land: 'shore' },
  { a: 'saltmere', b: 'marram', watches: 1, risk: 0.06, land: 'shore' },
  { a: 'saltmere', b: 'ropewalk', watches: 1, risk: 0.1, land: 'shore' },
  { a: 'saltmere', b: 'gibbet', watches: 1, risk: 0.12, land: 'shore' },
  { a: 'saltmere', b: 'ferrystage', watches: 1, risk: 0.04, land: 'shore' },
  { a: 'marram', b: 'ropewalk', watches: 1, risk: 0.14, land: 'shore' },
  { a: 'marram', b: 'clawpit', watches: 1, risk: 0.18, land: 'shore' },
  { a: 'marram', b: 'lampfall', watches: 1, risk: 0.12, land: 'shore' },
  { a: 'ropewalk', b: 'gibbet', watches: 1, risk: 0.16, land: 'shore' },
  { a: 'gibbet', b: 'wreckers', watches: 1, risk: 0.18, land: 'shore' },
  { a: 'gibbet', b: 'smugglers', watches: 2, risk: 0.22, land: 'skerries' },
  { a: 'smugglers', b: 'foglight', watches: 2, risk: 0.28, land: 'skerries' },
  // over the sands, at the ebb
  { a: 'ferrystage', b: 'saltchapel', watches: 1, risk: 0.12, land: 'shore', ...EBB },
  { a: 'saltchapel', b: 'gullrest', watches: 1, risk: 0.14, land: 'shore', ...EBB },
  { a: 'wreckers', b: 'brinehall', watches: 1, risk: 0.16, land: 'shore', ...EBB },
  { a: 'gullrest', b: 'hulk', watches: 1, risk: 0.18, land: 'shore', ...EBB },
  { a: 'gullrest', b: 'kelpdeep', watches: 1, risk: 0.2, land: 'skerries', ...EBB },
  // by boat
  { a: 'ferrystage', b: 'gullrest', watches: 2, risk: 0.1, land: 'skerries' },
  { a: 'gullrest', b: 'brinehall', watches: 1, risk: 0.14, land: 'skerries' },
  { a: 'gullrest', b: 'sealskin', watches: 1, risk: 0.18, land: 'skerries' },
  { a: 'brinehall', b: 'teeth', watches: 1, risk: 0.22, land: 'skerries' },
  { a: 'teeth', b: 'hulk', watches: 1, risk: 0.2, land: 'skerries' },
  { a: 'teeth', b: 'foglight', watches: 1, risk: 0.26, land: 'skerries' },
  { a: 'hulk', b: 'fathom', watches: 2, risk: 0.24, land: 'skerries' },
  { a: 'kelpdeep', b: 'fathom', watches: 1, risk: 0.24, land: 'skerries' },
  // footpaths to what is on no map
  { a: 'lampfall', b: 'grotto', watches: 1, risk: 0.1, land: 'skerries', path: true, ...EBB },
  { a: 'sealskin', b: 'grotto', watches: 1, risk: 0.14, land: 'skerries', path: true },
  { a: 'kelpdeep', b: 'bottle', watches: 1, risk: 0.18, land: 'skerries', path: true },
  { a: 'smugglers', b: 'whalefall', watches: 1, risk: 0.16, land: 'shore', path: true },
];

/** An inn whose ground floor is let to the sea, and a loft among the nets. */
export const BEDS: Readonly<Record<string, Bed>> = {
  dryanchor: { cost: 25, liftsOmen: true, work: 'upperfloor', wakes: 'vigour' },
  netloft: { cost: 12, liftsOmen: false, work: 'loftstove', wakes: 'mercy' },
};

export const WORKS: readonly WorkDef[] = [
  /** Somebody comes when somebody calls: the shore's roads are safer (./index.ts `rules`). */
  { id: 'lifeboat', at: 'saltmere', cost: 500, needs: 'won:wreckers' },
  { id: 'upperfloor', at: 'saltmere', cost: 900, needs: 'built:lifeboat' },
  { id: 'loftstove', at: 'gullrest', cost: 1400, needs: 'won:brinehall' },
];

/*
FOR THE MAP (sheet 136 x 72; x east, y south)

The coastline. Land fills the west and north-west, open sea the south-east half, right to the sheet's south and east edges.
The shore runs, from the south-west corner: (30,72) (33,62) (28,52) (32,46), out along a thin hooked spit to Lampfall
(41,46) and back, (30,40) round Saltmere's bay (36,36), a stubby point at the ferry stage (49,33), (51,27), the round
cove of the wreckers (57,22) between two cliffs, (66,19) (72,16) (84,13) (98,16), ending in the high cape of the Fog
Light (107,13), sheer on three sides; north of it a strip of beach at (88,8) under the cliffs, with sea beyond y < 5 from
x 80 on. Dunes and pale marram grass south of y 38 in the west; green downs with thrift and stone walls in the middle; a slow
tidal creek from (10,16) past the rope works (20,23) into Saltmere's bay. Cliffs of grey-black rock from x 60 to the cape.
Islands. Chapel Rock (61,40), small and round. Gull Island (79,43), the largest, about 14 by 9, green top, houses on the
south side. Old Port (75,29): roofs and one tower standing out of the water, no ground above it. The Seal Skerry (63,55): three
flat black rocks. The Teeth (92,22): five sea stacks as tall as houses, white with gulls. Hulk Bank (96,34): a long bare
sandbar. The Deep (85,58): kelp and wet rock, sea floor bared, ringed by standing water. Bottle Key (101,64): a speck of
sand with one dead tree. The Grotto (46,60): a black rock with a hole through it. Fathom (113,48): no land, a whirlpool
8 to 10 tiles wide with a mast turning in it.
Sandbars (pale, wet, ribbed, under the causeways): ferrystage - chapel - Gull Island - hulk; cove - Old Port; Gull Island - Deep;
Lampfall - Grotto. At watch 0 and 2 they lie dry; at noon and at night shallow water covers them, with a line of posts sticking out.
The seven lights: Lampfall, the Fog Light, the chapel's tower, the Teeth's tallest stack, Old Port's mole, Gull Island's west
point, the hulk's bank (an iron frame). All dark at first. `lit:lampfall`: a warm turning light at Lampfall. `won:foglight`: a white one
on the cape. `bell:told`: all seven burn. `bell:silenced`: only Lampfall and the cape. `bell:given`: none.

What stands at each place:
saltmere: gabled houses round a harbour with masts; the lowest row stands in water to the sills. Built `lifeboat`: a red boat on a slip;
  `upperfloor`: the inn a floor higher. `bell:given`: empty, water up to the eaves, no smoke; `bell:told`: dry lower street, a wall of names.
gullrest: upturned hulls used as houses, nets on poles, a green. `loftstove`: a smoking chimney on the net loft.
lampfall: white tower on the spit, its door open. ropewalk: a very long low burned shed, ribs of the roof, coils of rope.
wreckers: seven lanterns on poles along a cliff path, a hull broken below; `won:wreckers`: lanterns lie on the sand.
saltchapel: chapel with a short tower, votive ship on a pole. brinehall: a columned front, half drowned, clock stopped.
hulk: a black mastless ship on her side, barred ports; `won:hulk`: the ports stand open. kelpdeep: bow and ribs of several hulls in weed, a great bell half in the sand.
fathom: the whirlpool, a masthead with a torn flag; `won:fathom`: flat calm water and a buoy. sealskin: seals; `won:sealskin`: one more, and a shirt drying.
smugglers: cave mouth with a hoist and barrels. clawpit: round tide pools, a boat with a hole the shape of a claw. foglight: squat tower with a great horn, always mist; `won:foglight`: clear.
marram: dunes, a shell-raker's hut and her basket. gibbet: crossroads, an empty iron cage on a post (a man in it until the deed `cutdown`). ferrystage: jetty, bell on a post, flat boat, tide board.
teeth: stacks, gulls, a jammed crate. grotto: spring and ferns inside the arch. bottle: hundreds of bottles round the tree. whalefall: a whale's ribs like an open hall.
*/
