// Who the company meets on the vale's roads, foes aside: a stranger, two things to do about it, and
// nearly always the choice to walk on. Each is met once in a campaign, but for those of `SERIES`, who come back
// after some days with something new; what was done is a `road:<what>` fact,
// and some come back because of it. Three wait at a place off the main roads (`at`) for the first
// visit. Texts: `meet.<id>`, `.text`, `.<option>`, `.<option>.ok` and, where it can go wrong, `.bad`.

import type { RoadChoice, RoadEffect } from '../road';
import type { Condition } from './folk';
import type { Wild } from './ids';
import type { PlaceId } from './places';

export type MeetEffect =
  | RoadEffect
  | ['food', number]
  /** The company knows for this many days who waits on the roads. */
  | ['scout', number]
  /** A place is on the map from now on (`know:<place>`). */
  | ['place', PlaceId]
  /** Somebody will remember it: the fact `road:<what>`. */
  | ['mark', string];

export interface MeetOption {
  /** What it costs: watches, meals, gold (worth more as the campaign goes on, as on the camp's road). */
  watches?: number;
  meals?: number;
  gold?: number;
  /** The chance that it goes well, where it may not. */
  odds?: number;
  ok: readonly MeetEffect[];
  bad?: readonly MeetEffect[];
}

export interface Meeting {
  /** The model that stands on the road (render/models/index.ts `loadFigures`), or the goose; none: only what is told. */
  who?: string;
  /** How large it stands beside the company (1: as its model is). */
  size?: number;
  when?: Condition;
  /** The roads it is met on (any). */
  land?: readonly Wild[];
  /** Only by night, or in the mist. */
  only?: 'night' | 'mist';
  /** Waits at this place for the first visit, and is met nowhere else. */
  at?: PlaceId;
  /** A riddle: what each answer brings is not told before. */
  riddle?: true;
  /** They will not let the company simply walk on. */
  held?: true;
  a: MeetOption;
  b: MeetOption;
}

export const MEETING_IDS = ['axle', 'axle_paid', 'axle_sour', 'giant', 'giant_wakes', 'satyr', 'sphinx', 'family', 'family_fire', 'goose', 'snare', 'wolf_guide', 'deadlight', 'goblins', 'guard', 'cyclops', 'scholar',
  'goblins_2', 'goblins_3', 'sphinx_2', 'sphinx_3', 'satyr_2', 'satyr_3', 'cyclops_2', 'cyclops_3',
  'weir', 'hermit', 'bones'] as const;
export type MeetingId = (typeof MEETING_IDS)[number];

export const MEETINGS: Record<MeetingId, Meeting> = {
  // Pip Farrow the peddler, helped or robbed
  axle: { who: 'peddler', land: ['forest'], a: { watches: 1, ok: [['mark', 'axle']] }, b: { ok: [['item', 'lantern_oil', 1], ['gold', 20], ['mark', 'robbed']] } },
  axle_paid: { who: 'peddler', when: { has: ['road:axle'] }, a: { ok: [['find']] }, b: { ok: [['place', 'weir'], ['scout', 3]] } },
  axle_sour: { who: 'peddler', held: true, when: { has: ['road:robbed'] }, a: { gold: 40, ok: [['blessing', 'calm'], ['mark', 'squared']] }, b: { ok: [['blessing', 'omen']] } },
  // asleep on his feet across the road
  giant: { who: 'bestiary/quarry_giant', size: 1.6, land: ['peaks', 'forest'], when: { has: ['won:wolves'] }, a: { odds: 0.6, ok: [['find']], bad: [['wound']] }, b: { watches: 1, ok: [['mark', 'giant']] } },
  giant_wakes: { who: 'bestiary/quarry_giant', size: 1.6, land: ['peaks', 'forest'], when: { has: ['road:giant'] }, a: { ok: [['scout', 4]] }, b: { meals: 1, ok: [['blessing', 'vigour'], ['gold', 25]] } },
  satyr: { who: 'bestiary/reedpipe_satyr', land: ['forest'], a: { watches: 1, ok: [['blessing', 'fortune']] }, b: { ok: [['place', 'hermit'], ['food', 1]] } },
  sphinx: { who: 'bestiary/riddling_sphinx', size: 1.35, land: ['peaks', 'streets'], riddle: true, a: { ok: [['gold', 40], ['blessing', 'fortune']] }, b: { ok: [['item', 'draught', 1]] } },
  // out of Varnhold with all they own
  family: { who: 'captive', land: ['forest'], when: { not: ['won:throne'] }, a: { meals: 2, ok: [['mark', 'family']] }, b: { ok: [['gold', 10]] } },
  family_fire: { who: 'captive', land: ['forest'], when: { has: ['road:family'] }, a: { ok: [['food', 3], ['rest']] }, b: { ok: [['blessing', 'mercy'], ['gold', 30]] } },
  goose: { who: 'goose', land: ['forest'], when: { has: ['won:barrow'] }, a: { meals: 1, ok: [['blessing', 'fortune']] }, b: { odds: 0.5, ok: [['food', 2]], bad: [['wound']] } },
  snare: { who: 'bestiary/ashcoat_wolf', land: ['forest', 'peaks'], a: { odds: 0.7, ok: [['mark', 'wolf']], bad: [['mark', 'wolf'], ['wound']] }, b: { ok: [['gold', 25]] } },
  wolf_guide: { who: 'bestiary/ashcoat_wolf', land: ['forest', 'peaks'], when: { has: ['road:wolf'] }, a: { watches: 1, ok: [['place', 'bones'], ['scout', 2]] }, b: { ok: [['blessing', 'calm']] } },
  deadlight: { who: 'wraith', only: 'mist', a: { odds: 0.55, ok: [['find']], bad: [['blessing', 'omen']] }, b: { watches: 1, ok: [['blessing', 'calm']] } },
  goblins: { who: 'goblin', a: { gold: 10, ok: [['scout', 2]] }, b: { odds: 0.6, ok: [['gold', 30]], bad: [['wound']] } },
  // still at his post, and long dead
  guard: { who: 'bestiary/strongroom_halberdier', land: ['streets'], a: { ok: [['blessing', 'mercy']] }, b: { ok: [['gold', 50], ['blessing', 'omen']] } },
  // the beacon keeps him awake
  cyclops: { who: 'bestiary/one_eyed_shepherd', size: 1.7, land: ['forest', 'peaks'], when: { has: ['won:crown'] }, a: { gold: 15, ok: [['food', 3], ['blessing', 'calm']] }, b: { watches: 1, ok: [['blessing', 'vigour']] } },
  scholar: { who: 'bestiary/hopping_scholar', when: { has: ['won:ashgate'], not: ['know:weir', 'won:crown'] }, a: { gold: 20, ok: [['place', 'weir'], ['place', 'hermit']] }, b: { ok: [['gold', 30]] } },
  // those who come back
  goblins_2: { who: 'goblin', a: { ok: [['scout', 3]] }, b: { gold: 10, ok: [['blessing', 'fortune']] } },
  goblins_3: { who: 'goblin', a: { watches: 1, ok: [['blessing', 'calm']] }, b: { ok: [['gold', 15]] } },
  sphinx_2: { who: 'bestiary/riddling_sphinx', size: 1.35, land: ['peaks', 'streets'], riddle: true, a: { ok: [['food', 2]] }, b: { ok: [['gold', 25], ['blessing', 'calm']] } },
  sphinx_3: { who: 'bestiary/riddling_sphinx', size: 1.35, land: ['peaks', 'streets'], riddle: true, a: { ok: [['gold', 25], ['blessing', 'vigour']] }, b: { ok: [['item', 'draught', 1]] } },
  satyr_2: { who: 'bestiary/reedpipe_satyr', land: ['forest'], a: { watches: 1, ok: [['rest']] }, b: { ok: [['blessing', 'vigour']] } },
  satyr_3: { who: 'bestiary/reedpipe_satyr', land: ['forest'], a: { watches: 1, ok: [['blessing', 'fortune']] }, b: { gold: 10, ok: [['food', 3]] } },
  cyclops_2: { who: 'bestiary/one_eyed_shepherd', size: 1.7, land: ['forest', 'peaks'], only: 'night', a: { ok: [['scout', 3]] }, b: { watches: 1, ok: [['rest']] } },
  cyclops_3: { who: 'bestiary/one_eyed_shepherd', size: 1.7, land: ['forest', 'peaks'], a: { ok: [['gold', 20]] }, b: { ok: [['food', 2]] } },
  // off the main roads
  weir: { at: 'weir', a: { odds: 0.6, ok: [['find']], bad: [['blessing', 'omen']] }, b: { ok: [['blessing', 'mercy'], ['food', 1]] } },
  hermit: { at: 'hermit', who: 'bestiary/snowbeard_tengu', a: { meals: 1, ok: [['blessing', 'vigour'], ['rest']] }, b: { ok: [['place', 'bones'], ['scout', 3]] } },
  bones: { at: 'bones', who: 'bestiary/mourning_moth', size: 1.5, a: { ok: [['find'], ['blessing', 'omen']] }, b: { ok: [['blessing', 'vigour'], ['gold', 30]] } },
};

/** Those who come back, `MEET.days` after they were last met: the first of each once, then the others in turn. */
export const SERIES: ReadonlyArray<readonly MeetingId[]> = (['goblins', 'sphinx', 'satyr', 'cyclops'] as const).map((id) => [id, `${id}_2`, `${id}_3`]);

export const meetOption = (id: MeetingId, o: RoadChoice): MeetOption => MEETINGS[id][o];

export const MEET = {
  /** The chance that a road without an ambush brings somebody. */
  chance: 0.32,
  /** Days before one of `SERIES` comes back. */
  days: 12,
  /** One that comes back for what was done is this much likelier than another. */
  again: 3,
};
