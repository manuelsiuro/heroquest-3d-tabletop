// The Greendeep: its places, the roads between them and what can be done at each (as Harrow Vale's,
// ../vale/places.ts). Its rule is the glow: a fungus path (`open: [2, 3]`) is seen at dusk and by night only.
// The story goes round the great wood and ends in the middle of it.
// For whoever draws the map: what stands where is told at the end of the file.

import type { Place, Track } from '../../places';
import type { Bed, WorkDef } from '../../region';
import type { DEEP_PLACES } from './ids';

type DeepPlace = (typeof DEEP_PLACES)[number];

export const PLACES: Record<DeepPlace, Place> = {
  rootfast: { x: 18, y: 56, village: { bed: 'dryroom', meal: 8 } },
  highbough: { x: 79, y: 58, village: { bed: 'hammocks', meal: 10 }, known: true },
  // the chapters, each opening the next
  sawpit: { x: 31, y: 63, story: 'sawpit', known: true, deed: { id: 'sawdust', days: 4, watches: 1, gives: ['item', 'smoke_bomb', 1] } },
  drownedsteps: { x: 45, y: 57, story: 'drownedsteps', needs: 'won:sawpit', known: true, deed: { id: 'dredge', days: 0, watches: 1, gives: ['find'] } },
  weepingwood: { x: 61, y: 51, story: 'weepingwood', needs: 'won:drownedsteps', known: true, deed: { id: 'sap', days: 4, watches: 1, gives: ['item', 'poultice', 1] } },
  sporehall: { x: 101, y: 52, story: 'sporehall', needs: 'won:weepingwood', known: true, deed: { id: 'puffballs', days: 4, watches: 1, gives: ['item', 'glare_powder', 1] } },
  idolway: { x: 114, y: 39, story: 'idolway', needs: 'won:sporehall', known: true, deed: { id: 'sweep', days: 4, watches: 1, gives: ['blessing', 'mercy'] } },
  seedvault: { x: 98, y: 15, story: 'seedvault', needs: 'won:idolway', known: true, deed: { id: 'glean', days: 3, watches: 1, gives: ['food', 4] } },
  heartwood: { x: 74, y: 13, story: 'heartwood', needs: 'won:seedvault', known: true, deed: { id: 'whetstone', days: 0, watches: 2, cost: 150, gives: ['rune'] } },
  rootthrone: { x: 68, y: 33, story: 'rootthrone', needs: 'won:heartwood', known: true, deed: { id: 'shade', days: 5, watches: 1, gives: ['blessing', 'vigour'] } },
  // side quests
  mothfield: { x: 32, y: 27, quest: 'mothfield', deed: { id: 'mothdust', days: 4, watches: 1, gives: ['item', 'mana_vial', 1] }, again: { days: 5, levels: 2 } },
  toadmere: { x: 13, y: 37, quest: 'toadmere', deed: { id: 'toadlamp', days: 4, watches: 1, gives: ['item', 'lantern_oil', 1] }, again: { days: 5, levels: 2 } },
  vinebridge: { x: 117, y: 60, quest: 'vinebridge', deed: { id: 'lookdown', days: 4, watches: 1, gives: ['scout', 2] }, again: { days: 6, levels: 2 } },
  leechfen: { x: 61, y: 65, quest: 'leechfen', deed: { id: 'leeches', days: 3, watches: 1, gives: ['purse', 30] }, again: { days: 6, levels: 1 } },
  // by the way
  ringstump: { x: 32, y: 48, deed: { id: 'rings', days: 0, watches: 1, gives: ['purse', 60] } },
  honeycomb: { x: 92, y: 65, deed: { id: 'comb', days: 3, watches: 1, gives: ['food', 3] } },
  mossgiant: { x: 51, y: 20, deed: { id: 'lean', days: 3, watches: 1, gives: ['blessing', 'calm'] } },
  lanternfall: { x: 118, y: 22, deed: { id: 'moonmilk', days: 0, watches: 1, gives: ['fact', 'lit:lanternfall'] } },
  // told of by somebody (who waits there on the first visit: ./meetings.ts)
  glowpool: { x: 47, y: 39, needs: 'know:glowpool', secret: true, deed: { id: 'wade', days: 5, watches: 1, gives: ['blessing', 'fortune'] } },
  oldnest: { x: 111, y: 8, needs: 'know:oldnest', secret: true, deed: { id: 'feathers', days: 5, watches: 1, gives: ['purse', 30] } },
  firstseed: { x: 14, y: 14, needs: 'know:firstseed', secret: true, deed: { id: 'windfall', days: 4, watches: 1, gives: ['food', 4] } },
};

/** Marked by nothing but what shines: seen at dusk and by night. */
const GLOW = { open: [2, 3] };

export const TRACKS: readonly Track[] = [
  // the plank roads of the sawyers
  { a: 'rootfast', b: 'sawpit', watches: 1, risk: 0.06, land: 'greendeep' },
  { a: 'rootfast', b: 'ringstump', watches: 1, risk: 0.06, land: 'greendeep' },
  { a: 'sawpit', b: 'drownedsteps', watches: 1, risk: 0.14, land: 'greendeep' },
  { a: 'ringstump', b: 'drownedsteps', watches: 1, risk: 0.12, land: 'greendeep' },
  { a: 'drownedsteps', b: 'weepingwood', watches: 1, risk: 0.18, land: 'greendeep' },
  { a: 'weepingwood', b: 'highbough', watches: 1, risk: 0.14, land: 'greendeep' },
  // round the great wood, by its roots
  { a: 'highbough', b: 'honeycomb', watches: 1, risk: 0.08, land: 'greendeep' },
  { a: 'highbough', b: 'sporehall', watches: 1, risk: 0.18, land: 'greendeep' },
  { a: 'honeycomb', b: 'sporehall', watches: 1, risk: 0.14, land: 'greendeep' },
  { a: 'honeycomb', b: 'vinebridge', watches: 2, risk: 0.2, land: 'greendeep' },
  { a: 'sporehall', b: 'idolway', watches: 1, risk: 0.2, land: 'greendeep' },
  { a: 'vinebridge', b: 'idolway', watches: 1, risk: 0.22, land: 'greendeep' },
  { a: 'idolway', b: 'lanternfall', watches: 1, risk: 0.18, land: 'greendeep' },
  { a: 'lanternfall', b: 'seedvault', watches: 1, risk: 0.2, land: 'greendeep' },
  { a: 'seedvault', b: 'heartwood', watches: 1, risk: 0.24, land: 'greendeep' },
  { a: 'heartwood', b: 'mossgiant', watches: 1, risk: 0.24, land: 'greendeep' },
  { a: 'heartwood', b: 'rootthrone', watches: 1, risk: 0.28, land: 'mire' },
  // through black water, on stepping stones and by punt
  { a: 'rootfast', b: 'toadmere', watches: 1, risk: 0.16, land: 'mire' },
  { a: 'toadmere', b: 'mothfield', watches: 1, risk: 0.2, land: 'mire' },
  { a: 'ringstump', b: 'mothfield', watches: 1, risk: 0.2, land: 'greendeep' },
  { a: 'mothfield', b: 'mossgiant', watches: 1, risk: 0.22, land: 'greendeep' },
  { a: 'drownedsteps', b: 'leechfen', watches: 1, risk: 0.18, land: 'mire' },
  { a: 'leechfen', b: 'highbough', watches: 1, risk: 0.18, land: 'mire' },
  // straight over the still water, when the caps shine
  { a: 'highbough', b: 'idolway', watches: 1, risk: 0.16, land: 'mire', ...GLOW },
  { a: 'rootfast', b: 'mothfield', watches: 1, risk: 0.16, land: 'mire', ...GLOW },
  { a: 'weepingwood', b: 'rootthrone', watches: 1, risk: 0.24, land: 'mire', ...GLOW },
  { a: 'mossgiant', b: 'seedvault', watches: 1, risk: 0.2, land: 'greendeep', ...GLOW },
  // footpaths to what is on no map
  { a: 'ringstump', b: 'glowpool', watches: 1, risk: 0.14, land: 'mire', path: true, ...GLOW },
  { a: 'lanternfall', b: 'oldnest', watches: 1, risk: 0.18, land: 'greendeep', path: true },
  { a: 'mothfield', b: 'firstseed', watches: 1, risk: 0.16, land: 'greendeep', path: true },
];

/** The one dry room in Rootfast, over the mill race; and hammocks slung between boughs. */
export const BEDS: Readonly<Record<string, Bed>> = {
  dryroom: { cost: 25, liftsOmen: true, work: 'stoves', wakes: 'vigour' },
  hammocks: { cost: 12, liftsOmen: false, work: 'sliphouse', wakes: 'calm' },
};

export const WORKS: readonly WorkDef[] = [
  /** Planks with a rail along them: the wood's roads are safer (./index.ts `rules`). */
  { id: 'handrail', at: 'rootfast', cost: 500, needs: 'won:weepingwood' },
  { id: 'stoves', at: 'rootfast', cost: 900, needs: 'built:handrail' },
  { id: 'sliphouse', at: 'highbough', cost: 1400, needs: 'won:seedvault' },
];

/*
FOR THE MAP (sheet 136 x 72, the east edge past x 128 is forest; x east, y south)

The shape. No coast, no hills, no plain: one forest from edge to edge, and still green water in all of it. The story's road is a
great ring round an island in the middle; everything turns about (68,33).
Water. The Stillwater, 5 to 9 wide, comes down Lantern Fall (118,22), runs south past the idols (107,34), bends west (96,42) (86,46), then coils
once and a half round the middle: along y 43 to (56,42), up (52,32), over (60,23) (76,23), down (84,32), (78,40) and in to a round moat, 3 wide, about
the Root Throne's island (68,33; radius 6). A second arm leaves it at (56,43), winds (50,48) (38,55) (26,58), widens round Rootfast into a pool (18,60)
and goes off the sheet's west edge at (0,62). Black mires, flat and dotted with pads: Toadmere (13,37) 12 wide, Leech Fen (61,65) 14 by 6, and
round the Glow Pool (47,39). Water is green and mirrors; it never foams, but for the falls.
Falls. Lantern Fall: a white ribbon off a mossy cliff, 9 high, the only cliff of the map ((110,16) to (126,20)); two small ones by (100,20) and (70,20).
Giant trees, as tall as towers, trunks 3 to 4 wide with buttress roots that make bridges: Highbough's (79,58) the tallest but one; the Heart tree
(74,13), biggest of all; a ring of nine round the moat, their crowns nearly touching; some thirty more, thick in the north-east, thin round Rootfast,
where there are stumps. Under and between them common trees, tree ferns twice a hero's height, giant ferns.
Ruins. Stepped stone under moss: Drowned Steps (45,57), Idol Way (114,39), Seed Vault (98,15), broken stairs and walls along the ring road
near (88,48), (106,28), (86,12), (58,24).
Glowing caps, blue and amber, dark by day and bright at watch 2 and 3, along each track with `open`; few elsewhere. `lit:lanternfall`: the fall itself
shines blue at night, and a line of light goes down the river from it as far as (96,42). Moths by night over (32,27), mist at morning over the mires.

What stands at each place, and what changes it:
rootfast: a dozen houses built into the roots of a dead giant tree, on stilts, a mill wheel, stacked planks; `built:handrail`: a plank road with posts and
  lamps; `built:stoves`: smoke from every roof. highbough: huts and rope bridges in three rounds up the trunk, lamps; `built:sliphouse`: a long hut whose
  walls flutter with white paper.
sawpit: two long pits, trestles, a log across them; `won:sawpit`: saplings in the pits. drownedsteps: a stair going down into the water, wider at each step.
weepingwood: grey trunks with amber runs, people standing asleep; `won:weepingwood`: nobody, a red scarf on a branch. sporehall: a ring of caps as big as
  houses, puffing by turns; `won:sporehall`: still. idolway: twelve squat stone figures in two rows; `won:idolway`: all sit. seedvault: a stepped mound with a round
  stone door; `won:seedvault`: it stands open; `seed:sown`: green shoots all over the mound. heartwood: the biggest tree, a scaffold and a wedge cut in it;
  `won:heartwood`: no scaffold, the wedge bound with ropes. rootthrone: a hall of living roots like ribs on the island, a figure in its middle; after `won:rootthrone`
  empty; `grove:forgotten`: the ring of nine is bare; `grove:grafted`: a young tree in blossom there; `grove:written`: slips of paper on all nine.
mothfield: pale grass, white moths; `won:mothfield`: small ones. toadmere: a punt, a jetty with jars that shine. vinebridge: two trunks and a long bridge of vines over a
gorge. leechfen: black water, a row of jars on posts. ringstump: a stump wide enough to dance on, a saw rusted in it; `slip:read`: flowers on it. honeycomb: a hollow
tree dripping gold, straw hives. mossgiant: a stone giant asleep on his side, trees on his hip. glowpool: a round pool, bright as a window at night. oldnest: a nest
as large as a barn on a broken trunk. firstseed: one small apple tree in a round of mown grass.
*/
