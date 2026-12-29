// The talks by the fire: one for each rank of each pair (./bonds.ts), as data. Texts: `fire.<talk>.<line>`,
// its name `fire.<talk>.title`. A line may need a fact to be said: the vale's (world/talks.ts), `fell:<hero>` (went
// down in the last quest won) or `fire:<talk>` (that talk is over)
// or `land:away` (the campaign is another land's: Varnhold is where they come from, not where they are). Some let the player choose what one of the two
// says: both ways lead on, and neither costs anything. Who the four are, and what each owes: docs/story.md.
import type { HeroClass } from '../engine/types';
import type { BondRank, PairId } from './bonds';
import type { Condition } from './world/folk';

export type FireId = `${PairId}.${BondRank}`;
export type FireLine = readonly [who: HeroClass, id: string, when?: Condition];

export interface FireTalk {
  /** A fact it waits for, though the rank is there: a chapter won (in another land it waits for none). */
  needs?: `won:${string}`;
  lines: readonly FireLine[];
  /** What `who` says is the player's choice (texts `a` and `b`), and what follows each. */
  ask?: { who: HeroClass; a: readonly FireLine[]; b: readonly FireLine[] };
  end?: readonly FireLine[];
}

const K = 'sellsword';
const B = 'runesmith';
const S = 'ranger';
const M = 'arcanist';
const has = (...facts: string[]): Condition => ({ has: facts });
const not = (...facts: string[]): Condition => ({ not: facts });
const AWAY = has('land:away');
const HERE = not('land:away');

export const FIRESIDE: Record<FireId, FireTalk> = {
  // ---- Kaela and Brannoc: what a thing costs
  'sellsword.runesmith.1': {
    lines: [[B, '1', not('fell:sellsword')], [B, '1.fell', has('fell:sellsword')], [K, '2'], [B, '3'], [K, '4']],
    ask: { who: K, a: [[B, 'a1'], [K, 'a2']], b: [[B, 'b1'], [K, 'b2']] },
  },
  'sellsword.runesmith.2': {
    lines: [[B, '1'], [K, '2'], [K, '3'], [K, '4', not('won:tally')], [K, '4.crane', has('won:tally')]],
    ask: { who: B, a: [[K, 'a1']], b: [[K, 'b1']] },
    end: [[B, '5'], [K, '6']],
  },
  'sellsword.runesmith.3': {
    lines: [
      [B, '1'],
      [K, '2', not('fire:sellsword.arcanist.2', 'fire:sellsword.ranger.3')],
      [K, '2.paper', { has: ['fire:sellsword.arcanist.2'], not: ['fire:sellsword.ranger.3'] }],
      [K, '2.linnet', has('fire:sellsword.ranger.3')],
      [K, '3'],
      [B, '4'],
    ],
    ask: { who: K, a: [], b: [[B, 'b1'], [K, 'b2']] },
    end: [[B, '5']],
  },

  // ---- Kaela and Sylwen: the count
  'sellsword.ranger.1': {
    lines: [[S, '1'], [K, '2'], [S, '3'], [K, '4', not('fell:ranger')], [K, '4.fell', has('fell:ranger')]],
    ask: { who: S, a: [[K, 'a1'], [S, 'a2']], b: [[K, 'b1'], [S, 'b2']] },
    end: [[K, '5']],
  },
  'sellsword.ranger.2': {
    lines: [[K, '1'], [S, '2', not('won:burners')], [S, '2.kilns', has('won:burners')], [K, '3'], [S, '4']],
    ask: { who: K, a: [[S, 'a1']], b: [[S, 'b1']] },
    end: [[S, '5'], [K, '6']],
  },
  'sellsword.ranger.3': {
    lines: [[S, '1'], [K, '2'], [S, '3'], [S, '4'], [K, '5']],
    ask: { who: K, a: [[S, 'a1']], b: [[S, 'b1']] },
    end: [[S, '6', not('fire:sellsword.runesmith.3')], [K, '6.stone', has('fire:sellsword.runesmith.3')]],
  },

  // ---- Kaela and Maelis: letters
  'sellsword.arcanist.1': {
    lines: [[M, '1'], [K, '2'], [M, '3'], [K, '4']],
    ask: { who: M, a: [[K, 'a1'], [M, 'a2']], b: [[K, 'b1'], [M, 'b2']] },
    end: [[K, '5']],
  },
  'sellsword.arcanist.2': {
    lines: [[M, '1'], [K, '2'], [M, '3'], [K, '4']],
    ask: { who: M, a: [[K, 'a1'], [M, 'a2']], b: [[K, 'b1'], [M, 'b2']] },
    end: [[M, '5']],
  },
  'sellsword.arcanist.3': {
    needs: 'won:archive',
    lines: [[K, '1'], [M, '2'], [M, '3']],
    ask: { who: K, a: [[M, 'a1']], b: [[M, 'b1']] },
    end: [[K, '4'], [M, '5'], [K, '6', not('chair:told')], [K, '6.chair', has('chair:told')]],
  },

  // ---- Brannoc and Sylwen: marks
  'runesmith.ranger.1': {
    lines: [[B, '1', not('fell:ranger')], [B, '1.fell', has('fell:ranger')], [S, '2'], [B, '3'], [S, '4']],
    ask: { who: B, a: [[S, 'a1'], [B, 'a2']], b: [[S, 'b1'], [B, 'b2'], [S, 'b3']] },
  },
  'runesmith.ranger.2': {
    needs: 'won:ashgate',
    lines: [[B, '1', HERE], [B, '1.far', AWAY], [S, '2'], [B, '3']],
    ask: { who: S, a: [[B, 'a1'], [S, 'a2'], [B, 'a3']], b: [[B, 'b1'], [S, 'b2'], [B, 'b3']] },
  },
  'runesmith.ranger.3': {
    lines: [[S, '1'], [B, '2'], [S, '3'], [S, '4', not('won:cartographer')], [S, '4.odo', has('won:cartographer')]],
    ask: { who: B, a: [[S, 'a1'], [B, 'a2']], b: [[S, 'b1'], [B, 'b2']] },
    end: [[S, '5', not('fire:ranger.arcanist.3')], [S, '5.list', has('fire:ranger.arcanist.3')]],
  },

  // ---- Brannoc and Maelis: Varnhold, before
  'runesmith.arcanist.1': {
    lines: [[B, '1', HERE], [B, '1.far', AWAY], [M, '2', HERE], [M, '2.far', AWAY], [B, '3', HERE], [B, '3.far', AWAY], [M, '4']],
    ask: { who: B, a: [[M, 'a1', HERE], [M, 'a1.far', AWAY], [B, 'a2'], [M, 'a3']], b: [[M, 'b1'], [B, 'b2'], [M, 'b3']] },
  },
  'runesmith.arcanist.2': {
    lines: [[M, '1'], [B, '2'], [M, '3', not('won:archive')], [M, '3.archive', has('won:archive')], [B, '4']],
    ask: { who: B, a: [[M, 'a1']], b: [[M, 'b1']] },
    end: [[M, '5'], [B, '6']],
  },
  'runesmith.arcanist.3': {
    needs: 'won:archive',
    lines: [[M, '1'], [B, '2', not('gate:told')], [B, '2.gate', has('gate:told')], [M, '3'], [B, '4']],
    ask: { who: M, a: [[B, 'a1'], [M, 'a2']], b: [[B, 'b1'], [M, 'b2']] },
    end: [[B, '5']],
  },

  // ---- Sylwen and Maelis: names
  'ranger.arcanist.1': {
    lines: [[S, '1'], [M, '2'], [S, '3', not('fell:arcanist')], [S, '3.fell', has('fell:arcanist')], [M, '4']],
    ask: { who: S, a: [[M, 'a1']], b: [[M, 'b1']] },
    end: [[S, '5']],
  },
  'ranger.arcanist.2': {
    lines: [[M, '1'], [S, '2'], [M, '3'], [S, '4']],
    ask: { who: M, a: [[S, 'a1'], [M, 'a2']], b: [[S, 'b1'], [M, 'b2']] },
    end: [[S, '5']],
  },
  'ranger.arcanist.3': {
    needs: 'won:cartographer',
    lines: [[M, '1', HERE], [M, '1.far', AWAY], [M, '2'], [S, '3'], [M, '4']],
    ask: { who: S, a: [[M, 'a1']], b: [[M, 'b1']] },
    end: [[M, '5'], [S, '6']],
  },
};

export const FIRE_IDS = Object.keys(FIRESIDE) as FireId[];

/** Whose talk it is. */
export const pairOfTalk = (id: FireId) => id.slice(0, id.lastIndexOf('.')) as PairId;
