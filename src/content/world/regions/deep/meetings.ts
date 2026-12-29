// Who the company meets on the Greendeep's roads (as ../../meetings.ts says).

import type { Meeting } from '../../meetings';
import type { DEEP_MEETINGS } from './ids';

type DeepMeeting = (typeof DEEP_MEETINGS)[number];

export const MEETINGS: Record<DeepMeeting, Meeting> = {
  // one of Rootfast's, asleep on her feet, on her way to the trees
  nightwalker: { who: 'captive', only: 'night', when: { has: ['won:drownedsteps'], not: ['won:rootthrone'] }, a: { watches: 1, ok: [['mark', 'sleeper']] }, b: { ok: [['blessing', 'mercy']] } },
  nightwalker_home: { who: 'captive', when: { has: ['road:sleeper'] }, a: { ok: [['food', 3], ['rest']] }, b: { ok: [['place', 'firstseed'], ['blessing', 'calm']] } },
  // a house, and the old woman in it, who has forgotten where it goes
  snailhouse: { who: 'bestiary/drowsy_snail', size: 1.4, a: { meals: 1, ok: [['scout', 3]] }, b: { watches: 1, ok: [['find']] } },
  snailhouse_2: { who: 'bestiary/drowsy_snail', size: 1.4, a: { ok: [['place', 'oldnest'], ['food', 1]] }, b: { gold: 10, ok: [['blessing', 'fortune']] } },
  snailhouse_3: { who: 'bestiary/drowsy_snail', size: 1.4, a: { ok: [['gold', 35]] }, b: { watches: 1, ok: [['blessing', 'calm'], ['scout', 2]] } },
  // Ambrose Tine, before he has a crown of rope and forty men (./chapters.ts `heartwood`)
  tine: { who: 'bestiary/leatherapron_slaver', land: ['greendeep'], when: { has: ['won:sawpit'], not: ['won:heartwood'] }, a: { watches: 1, ok: [['gold', 40], ['mark', 'tine']] }, b: { ok: [['item', 'lantern_oil', 1], ['mark', 'bogged']] } },
  tine_sour: { who: 'bestiary/leatherapron_slaver', held: true, when: { has: ['road:bogged'], not: ['won:heartwood'] }, a: { gold: 40, ok: [['blessing', 'calm'], ['mark', 'settled']] }, b: { ok: [['blessing', 'omen']] } },
  // an old servant with a load and nobody left to bring it to
  porter: { who: 'bestiary/faience_servant', land: ['greendeep'], a: { ok: [['mark', 'porter']] }, b: { odds: 0.6, ok: [['find']], bad: [['wound']] } },
  porter_back: { who: 'bestiary/faience_servant', land: ['greendeep'], when: { has: ['road:porter'] }, a: { ok: [['gold', 30]] }, b: { watches: 1, ok: [['scout', 4]] } },
  beeswarm: { land: ['greendeep'], a: { odds: 0.6, ok: [['food', 3]], bad: [['wound']] }, b: { watches: 1, ok: [['blessing', 'calm']] } },
  // it says what the company is about to say
  echoer: { who: 'wraith', only: 'mist', a: { odds: 0.55, ok: [['find']], bad: [['blessing', 'omen']] }, b: { watches: 1, ok: [['blessing', 'calm']] } },
  mothlamp: { who: 'bestiary/mourning_moth', size: 1.5, only: 'night', a: { ok: [['scout', 3]] }, b: { odds: 0.6, ok: [['item', 'mana_vial', 1]], bad: [['blessing', 'omen']] } },
  toadchoir: { who: 'bestiary/wartmound_toad', land: ['mire'], a: { watches: 1, ok: [['blessing', 'fortune']] }, b: { ok: [['place', 'glowpool'], ['food', 1]] } },
  // off the main roads
  glowpool: { at: 'glowpool', a: { odds: 0.6, ok: [['find']], bad: [['blessing', 'omen']] }, b: { ok: [['blessing', 'mercy'], ['rest']] } },
  oldnest: { at: 'oldnest', a: { odds: 0.6, ok: [['find']], bad: [['wound']] }, b: { ok: [['gold', 40], ['scout', 2]] } },
  firstseed: { at: 'firstseed', a: { ok: [['food', 3], ['blessing', 'vigour']] }, b: { ok: [['rest'], ['blessing', 'fortune']] } },
};

export const SERIES: ReadonlyArray<readonly DeepMeeting[]> = [['snailhouse', 'snailhouse_2', 'snailhouse_3']];
