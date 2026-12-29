// Who the company meets on the White Marches' roads (as ../../meetings.ts says).

import type { Meeting } from '../../meetings';
import type { RIME_MEETINGS } from './ids';

type RimeMeeting = (typeof RIME_MEETINGS)[number];

export const MEETINGS: Record<RimeMeeting, Meeting> = {
  // people of snow, a household of them, in good woollen scarves
  drift_family: { land: ['tundra'], a: { ok: [['gold', 30], ['mark', 'scarves']] }, b: { watches: 1, ok: [['blessing', 'calm'], ['mark', 'snowfolk']] } },
  // and whoever had knitted them
  drift_coats: { who: 'captive', held: true, when: { has: ['road:scarves'] }, a: { gold: 30, ok: [['blessing', 'mercy']] }, b: { ok: [['blessing', 'omen']] } },
  // a man who will not leave his stove behind
  drift_stove: { who: 'captive', land: ['tundra'], a: { watches: 1, ok: [['mark', 'stove']] }, b: { ok: [['rest']] } },
  drift_stove_warm: { who: 'captive', when: { has: ['road:stove'] }, a: { ok: [['rest'], ['food', 2]] }, b: { ok: [['place', 'lastpine'], ['scout', 2]] } },
  // a hill across the road, breathing
  drift_bear: { who: 'bestiary/glacier_beast', size: 1.5, a: { watches: 1, ok: [['mark', 'bear']] }, b: { odds: 0.6, ok: [['find']], bad: [['wound']] } },
  drift_bear_up: { who: 'bestiary/glacier_beast', size: 1.5, when: { has: ['road:bear'] }, a: { watches: 1, ok: [['place', 'denhollow'], ['scout', 2]] }, b: { ok: [['blessing', 'vigour']] } },
  drift_lights: { land: ['glacier'], only: 'night', a: { odds: 0.55, ok: [['find']], bad: [['blessing', 'omen']] }, b: { watches: 1, ok: [['blessing', 'calm']] } },
  // still on his round, and long dead
  drift_post: { who: 'wraith', land: ['glacier'], a: { watches: 1, ok: [['blessing', 'mercy'], ['mark', 'post']] }, b: { ok: [['gold', 40], ['blessing', 'omen']] } },
  // a giant with a cold, who comes back
  drift_giant: { who: 'bestiary/rimebeard_giant', size: 1.6, a: { meals: 1, ok: [['scout', 3]] }, b: { odds: 0.6, ok: [['gold', 35]], bad: [['wound']] } },
  drift_giant_2: { who: 'bestiary/rimebeard_giant', size: 1.6, a: { watches: 1, ok: [['blessing', 'vigour']] }, b: { ok: [['food', 2]] } },
  drift_giant_3: { who: 'bestiary/rimebeard_giant', size: 1.6, a: { ok: [['gold', 25]] }, b: { watches: 1, ok: [['blessing', 'fortune']] } },
  // off the main roads
  denhollow: { at: 'denhollow', who: 'bestiary/glacier_beast', size: 1.5, a: { ok: [['rest'], ['food', 2]] }, b: { odds: 0.6, ok: [['find']], bad: [['wound']] } },
  amberlake: { at: 'amberlake', a: { ok: [['blessing', 'vigour'], ['food', 1]] }, b: { ok: [['find'], ['blessing', 'omen']] } },
  lastpine: { at: 'lastpine', a: { ok: [['blessing', 'mercy']] }, b: { watches: 1, ok: [['blessing', 'calm'], ['gold', 20]] } },
};

export const SERIES: ReadonlyArray<readonly RimeMeeting[]> = [['drift_giant', 'drift_giant_2', 'drift_giant_3']];
