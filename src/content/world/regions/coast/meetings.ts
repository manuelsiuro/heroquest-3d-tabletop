// Whom the company meets on the roads and the water of the Wrack Coast (as ../../meetings.ts).

import type { Meeting } from '../../meetings';
import type { COAST_MEETINGS } from './ids';

type CoastMeeting = (typeof COAST_MEETINGS)[number];

export const MEETINGS: Record<CoastMeeting, Meeting> = {
  // a carter who gathers what the sea leaves, up to the axle in it
  wrack_cart: { who: 'peddler', land: ['shore'], a: { watches: 1, ok: [['mark', 'cart'], ['food', 2]] }, b: { ok: [['mark', 'pilfered'], ['gold', 40]] } },
  wrack_cart_paid: { who: 'peddler', land: ['shore'], when: { has: ['road:cart'] }, a: { ok: [['find']] }, b: { ok: [['place', 'whalefall'], ['scout', 3]] } },
  wrack_cart_sour: { who: 'peddler', land: ['shore'], held: true, when: { has: ['road:pilfered'] }, a: { gold: 50, ok: [['blessing', 'calm']] }, b: { ok: [['blessing', 'omen']] } },
  wrack_seal: { land: ['shore', 'skerries'], a: { odds: 0.7, ok: [['mark', 'seal']], bad: [['mark', 'seal'], ['wound']] }, b: { ok: [['gold', 25]] } },
  wrack_seal_back: { land: ['skerries'], when: { has: ['road:seal'] }, a: { watches: 1, ok: [['place', 'grotto'], ['blessing', 'fortune']] }, b: { ok: [['food', 3]] } },
  wrack_lamp: { who: 'wraith', land: ['shore'], only: 'night', a: { odds: 0.55, ok: [['find']], bad: [['blessing', 'omen']] }, b: { watches: 1, ok: [['blessing', 'mercy']] } },
  wrack_letter: { a: { ok: [['place', 'bottle']] }, b: { ok: [['blessing', 'fortune']] } },
  wrack_choir: { who: 'bestiary/foamhair_siren', land: ['skerries'], only: 'mist', a: { watches: 1, ok: [['blessing', 'mercy']] }, b: { odds: 0.6, ok: [['gold', 40]], bad: [['wound']] } },
  // the assessor's clerk, who has lost his assessor to a head cold
  wrack_assessor: { who: 'bestiary/hopping_scholar', land: ['shore'], when: { has: ['won:wreckers'] }, a: { ok: [['mark', 'counted'], ['gold', 30]] }, b: { ok: [['mark', 'misled'], ['food', 3]] } },
  // a gull who has found out what bread is
  wrack_gull: { a: { meals: 1, ok: [['scout', 2]] }, b: { odds: 0.5, ok: [['gold', 20]], bad: [['wound']] } },
  wrack_gull_2: { a: { meals: 1, ok: [['blessing', 'vigour']] }, b: { ok: [['food', 1]] } },
  wrack_gull_3: { a: { ok: [['gold', 25]] }, b: { watches: 1, ok: [['blessing', 'calm']] } },
  // off the main roads
  grotto: { at: 'grotto', a: { watches: 1, ok: [['rest'], ['blessing', 'calm']] }, b: { ok: [['find'], ['blessing', 'omen']] } },
  bottle: { at: 'bottle', a: { watches: 1, ok: [['blessing', 'mercy'], ['gold', 20]] }, b: { odds: 0.6, ok: [['find']], bad: [['blessing', 'omen']] } },
  whalefall: { at: 'whalefall', who: 'bestiary/mourning_moth', size: 1.5, a: { ok: [['blessing', 'vigour'], ['food', 2]] }, b: { odds: 0.6, ok: [['find']], bad: [['wound']] } },
};

export const SERIES: ReadonlyArray<readonly CoastMeeting[]> = [['wrack_gull', 'wrack_gull_2', 'wrack_gull_3']];
