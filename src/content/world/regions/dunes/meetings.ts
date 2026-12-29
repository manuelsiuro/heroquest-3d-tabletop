// Who the company meets on the roads of the Amber Waste (as ../../meetings.ts says).

import type { Meeting } from '../../meetings';
import type { DUNES_MEETINGS } from './ids';

export const MEETINGS: Record<(typeof DUNES_MEETINGS)[number], Meeting> = {
  // a man who sells the shade of an awning, by the quarter hour
  amber_shade: { who: 'peddler', land: ['dunes'], a: { gold: 15, ok: [['blessing', 'calm']] }, b: { watches: 1, ok: [['scout', 3]] } },
  // on her way to Sunfold with nothing in it
  amber_jar: { who: 'captive', land: ['dunes'], when: { not: ['won:noonthrone'] }, a: { meals: 2, ok: [['mark', 'jar']] }, b: { ok: [['gold', 10]] } },
  amber_jar_back: { who: 'captive', when: { has: ['road:jar'] }, a: { ok: [['food', 4], ['blessing', 'mercy']] }, b: { ok: [['find']] } },
  // the Cup House weighs waterskins on the open road
  amber_scales: { who: 'bestiary/strongroom_halberdier', held: true, when: { not: ['won:noonthrone'] }, a: { gold: 25, ok: [['scout', 2]] }, b: { odds: 0.6, ok: [['gold', 40]], bad: [['wound']] } },
  // under a cartwheel, by one claw
  amber_scorpion: { who: 'bestiary/obsidian_scorpion', size: 1.3, land: ['canyon', 'dunes'], when: { has: ['won:drywell'] }, a: { watches: 1, ok: [['mark', 'scorpion']] }, b: { odds: 0.7, ok: [['gold', 40]], bad: [['wound']] } },
  amber_scorpion_back: { who: 'bestiary/obsidian_scorpion', size: 1.3, when: { has: ['road:scorpion'] }, a: { ok: [['place', 'cistern']] }, b: { ok: [['item', 'draught', 1], ['blessing', 'fortune']] } },
  // he writes receipts for rain, so that nobody can say there was none
  amber_clerk: { who: 'scribe', riddle: true, a: { ok: [['gold', 40], ['blessing', 'fortune']] }, b: { ok: [['item', 'mana_vial', 1]] } },
  // she has no shadow, and she is not supposed to be this far from the tower
  amber_girl: { who: 'bestiary/glass_phantom', size: 0.7, land: ['dunes'], when: { has: ['won:mirrorfield'], not: ['won:noonthrone'] }, a: { watches: 1, ok: [['mark', 'girl']] }, b: { ok: [['scout', 3]] } },
  // three small kobolds who live off broken glass, and do better every time
  amber_pickers: { who: 'bestiary/ochre_kobold', land: ['dunes'], a: { gold: 15, ok: [['item', 'glare_powder', 1]] }, b: { meals: 1, ok: [['scout', 3]] } },
  amber_pickers_2: { who: 'bestiary/ochre_kobold', a: { gold: 25, ok: [['find']] }, b: { watches: 1, ok: [['item', 'mana_vial', 1], ['food', 1]] } },
  amber_pickers_3: { who: 'bestiary/ochre_kobold', a: { ok: [['blessing', 'fortune'], ['gold', 30]] }, b: { ok: [['find']] } },
  // at the places on no map
  amber_mirage: { at: 'mirage', a: { ok: [['food', 4], ['rest']] }, b: { watches: 1, ok: [['find']] } },
  amber_singing: { at: 'singing', a: { watches: 1, ok: [['blessing', 'calm'], ['rest']] }, b: { ok: [['find']] } },
  amber_cistern: { at: 'cistern', a: { ok: [['item', 'draught', 2]] }, b: { watches: 1, ok: [['find'], ['gold', 40]] } },
};

/** These come back in turn, a dozen days apart. */
export const SERIES: ReadonlyArray<ReadonlyArray<(typeof DUNES_MEETINGS)[number]>> = [['amber_pickers', 'amber_pickers_2', 'amber_pickers_3']];
