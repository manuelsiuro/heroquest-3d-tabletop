// The next Reckoning: a company that has closed the king's account sets out again from the first
// chapter with all it has learnt and gained, against foes that remember it. Every number is here: how
// much harder each one is, what it pays, and the oaths a company may swear on setting out.
// Texts: `reckoning.*`, `oath.<id>` and `oath.<id>.desc`.

import { MUTATOR_DEFS, rewardMultiplier } from './difficulty';
import type { ConsumableId, DelveMutator, Difficulty, QuestDef } from '../engine/types';

export const OATH_IDS = ['lamp', 'water', 'worthy', 'bare', 'scars', 'cup', 'stone', 'drums'] as const;
export type OathId = (typeof OATH_IDS)[number];

/** What a campaign (or a quest under way) says of its Reckoning. None: the first time through, with no oath. */
export interface Again {
  /** 2 and more (absent: the first time). */
  cycle?: number;
  oaths?: readonly OathId[];
  /** Hard lessons learnt so far (LESSONS, ./difficulty.ts). */
  lessons?: number;
}

export interface OathDef {
  /** Added to a quest's gold, as a share of it. */
  pay: number;
  /** How much likelier a find is to be a great one, as a share of its chance. */
  luck: number;
  /** Added to what foes gain in the Reckoning, as a share of it: an oath whose own rule can be played around still costs something. */
  foes: number;
  /** One of the Deep Vaults' conditions, kept all campaign long (its own bonus is the pay). */
  mutator?: DelveMutator;
}

export const OATHS: Record<OathId, OathDef> = {
  lamp: { pay: MUTATOR_DEFS.darker_vaults.rewardBonus, luck: 0.1, foes: 0.12, mutator: 'darker_vaults' },
  water: { pay: MUTATOR_DEFS.rising_tide.rewardBonus, luck: 0.1, foes: 0.05, mutator: 'rising_tide' },
  worthy: { pay: MUTATOR_DEFS.elite_patrols.rewardBonus, luck: 0.15, foes: 0.03, mutator: 'elite_patrols' },
  bare: { pay: 0.1, luck: 0.05, foes: 0.04 },
  scars: { pay: 0.15, luck: 0.1, foes: 0.04 },
  cup: { pay: 0.1, luck: 0.05, foes: 0.04 },
  stone: { pay: 0.05, luck: 0.05, foes: 0.03 },
  drums: { pay: 0.15, luck: 0.1, foes: 0.05 },
};

/** The Oath of the Drums: at the start of a round, foes this many steps away or fewer wake, shut doors or not. */
export const DRUMS_REACH = 9;
/** The Oath of the Cup: what each trader sells once only between two victories. */
export const CUP_DRINKS: readonly ConsumableId[] = ['draught', 'poultice', 'mana_vial', 'mana_elixir'];

export const RECKONING = {
  /** The last one that is harder than the one before: from here on it stays as it is. */
  hardest: 4,
  /** Gold a hero takes along at most. */
  purse: 100,
  /** Added to every quest's gold for each step harder, as a share of it. */
  pay: 0.1,
  /** The same for the chance that a find is a great one. */
  luck: 0.2,
  /** Past level 10 the company gains this many levels in a Reckoning, each for as large a share of its chapters won. */
  levels: 2,
  /** The most dice a foe's attack is raised to. */
  maxAtk: 12,
};

/** How much harder a Reckoning is: each pair at the first chapter and at the last, and in between by even steps. */
export interface Answer {
  /** Attack dice and Body more for an ordinary foe (they stand in for HARDENED). */
  atk: readonly [number, number];
  body: readonly [number, number];
  /** The same for bosses. */
  bossAtk: readonly [number, number];
  bossBody: readonly [number, number];
  /** On top of that at the last chapter: attack dice for every foe, Body for the ordinary ones and for the king. */
  finale: { atk: number; body: number; king: number };
  /** The chance that a foe is an elite. */
  elites: readonly [number, number];
  /** How much harder than the foes they replace those drawn for a room may be. */
  room: readonly [number, number];
  /** The share of the rooms' foes joined by one more of their kind (past 1: by a second one). */
  more: readonly [number, number];
  /** The chance that a named foe holds a room. */
  named: number;
  /** The least depth its creatures are drawn at. */
  depth: number;
}

/** For the second, the third and the fourth. */
const ANSWERS: readonly Answer[] = [
  { atk: [5.6, 5.2], body: [4.2, 3.6], bossAtk: [2, 1], bossBody: [8, 10], finale: { atk: 3, body: 1, king: 16 }, elites: [0.3, 0.25], room: [4.5, 2.6], more: [1.3, 0.4], named: 0.4, depth: 1 },
  { atk: [6.4, 5.8], body: [5, 4.2], bossAtk: [2, 1], bossBody: [9, 12], finale: { atk: 5, body: 2, king: 22 }, elites: [0.35, 0.3], room: [4.8, 2.5], more: [1.5, 0.4], named: 0.5, depth: 2 },
  { atk: [6.8, 6.2], body: [5.4, 4.4], bossAtk: [2, 2], bossBody: [10, 14], finale: { atk: 5.4, body: 2.4, king: 26 }, elites: [0.4, 0.35], room: [5, 2.6], more: [1.7, 0.45], named: 0.6, depth: 2 },
];

export const cycleOf = (a: Again): number => a.cycle ?? 1;

/** How many steps harder than the first time. */
export const stepsHarder = (a: Again): number => Math.min(RECKONING.hardest, cycleOf(a)) - 1;

/** What the foes of a Reckoning answer with; null the first time. */
export const answerOf = (a: Again): Answer | null => ANSWERS[stepsHarder(a) - 1] ?? null;

/** One of its numbers at a quest's order (0 to 9). */
export const answerAt = ([first, last]: readonly [number, number], order: number): number => first + ((last - first) * Math.max(0, Math.min(9, order))) / 9;

export const swore = (a: Again, id: OathId): boolean => Boolean(a.oaths?.includes(id));

const sum = (oaths: readonly OathId[], of: (o: OathDef) => number) => oaths.reduce((n, id) => n + of(OATHS[id]), 0);

/** What these oaths add to a quest's gold, as a share of it. */
export const oathPay = (oaths: readonly OathId[] = []): number => sum(oaths, (o) => o.pay);

/** What a Reckoning adds by itself. */
export const cyclePay = (a: Again): number => stepsHarder(a) * RECKONING.pay;

/** How much likelier a find is a great one, as a share of its chance. */
export const oathLuck = (oaths: readonly OathId[] = []): number => sum(oaths, (o) => o.luck);
/** How much more foes gain, as a share of it. */
export const oathFoes = (oaths: readonly OathId[] = []): number => sum(oaths, (o) => o.foes);
export const luckOf = (a: Again): number => stepsHarder(a) * RECKONING.luck + oathLuck(a.oaths);

/** The Deep Vaults' conditions these oaths bring to a quest. */
export const oathMutators = (oaths: readonly OathId[] = []): DelveMutator[] => oaths.flatMap((id) => OATHS[id].mutator ?? []);

/** The gold a won quest really pays, shared between the survivors: with its difficulty, its conditions, its Reckoning and its oaths. */
export function questPay(reward: number, a: Again & { difficulty?: Difficulty; mutators?: readonly DelveMutator[] }): number {
  const { difficulty, mutators = [], oaths = [] } = a;
  const own = oaths.filter((id) => !OATHS[id].mutator);
  return Math.round(reward * (rewardMultiplier(difficulty, [...mutators, ...oathMutators(oaths)]) + oathPay(own) + cyclePay(a)));
}

/** Whether a quest teaches, and is made easy for it: only the first time through. */
export const isLesson = (q: Pick<QuestDef, 'tutorial'>, a: Again): boolean => Boolean(q.tutorial) && cycleOf(a) === 1;
