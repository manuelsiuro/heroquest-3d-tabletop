import type { Difficulty, MonsterPlacement } from '../engine/types';
import { DIFFICULTY_DEFS, difficultyOf, LESSONS } from './difficulty';
import { answerAt, oathFoes, RECKONING, type Again, type Answer } from './reckoning';
import { FINDS } from './finds/finds';
import { slotOf } from './finds/powers';
import type { FindsOwner } from './finds/sum';
import { MONSTERS } from './monsters';
import { roundByChance, type Rand } from '../lib/draw';

/**
 * Elite monsters: a placed (non-boss) monster may be an elite, with one more Body and a trait.
 * An elite always drops loot with a consumable, and felling one lowers the Ash Tide.
 */
export const ELITE = {
  /** Chance each placed non-boss monster is an elite, by quest order (0: the tutorial). */
  chance: [0, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.14, 0.15, 0.16],
  /** Chance a wanderer the tide brings at level 3 is an elite. */
  tideChance: 0.25,
  /** Extra Body (and maximum Body). */
  body: 1,
  /** burning: extra damage when its blow lands. */
  burningDamage: 1,
  /** armoured: extra defence dice. */
  armouredDef: 1,
  /** swift: extra squares of movement. */
  swiftMove: 3,
  /** vampiric: Body it heals (up to its maximum) whenever it deals damage. */
  vampiricHeal: 1,
  /** Ash Tide change when an elite is felled. */
  tide: -1,
};

/** The elite chance for a quest of this order. */
export const eliteChance = (order: number) => ELITE.chance[Math.max(0, Math.min(ELITE.chance.length - 1, order))];

/**
 * The campaign's foes answer the finds and the levels a company has by then: a foe of the ordinary rooms
 * has this many more attack dice and Body, by quest order (1.4: one, and a second for four in ten).
 */
export const HARDENED = {
  atk: [0, 0, 0.5, 1.2, 2.2, 2.7, 3.5, 3.4, 5.1, 4.8],
  body: [0, 0, 0.4, 0.8, 1.4, 2.1, 2.9, 3.2, 3.2, 2.9],
  /** No foe's attack is raised past this. */
  maxAtk: 8,
  /** Bosses answer the company's talents too: Body more, by quest order. */
  boss: [0, 0, 1, 2, 3, 3, 4, 5, 6, 8],
  /** The foes of the lands' places gain so many times as much: their fights are short and alone in their day, and the last levels' companies win them at a walk. */
  vale: [1, 1, 1, 1, 1, 1, 1, 1.1, 1.2, 1.5],
};

/** The share of what foes gain that is left on this difficulty, after the company's hard lessons, and what its oaths add. */
export const sharpness = ({ lessons = 0, oaths, difficulty }: Again & { difficulty?: Difficulty }): number => DIFFICULTY_DEFS[difficultyOf(difficulty)].foeShare * (1 - LESSONS.ease * Math.min(LESSONS.most, lessons)) * (1 + oathFoes(oaths));

/** Gives each foe `atk` more attack dice (none past `max`) and `body` more Body, in place. */
function harden(foes: readonly MonsterPlacement[], atk: number, body: number, max: number, r: Rand) {
  for (const m of foes) {
    const base = MONSTERS[m.type];
    const dice = roundByChance(r, atk);
    const more = roundByChance(r, body);
    if (dice) m.atk = Math.max(m.atk ?? base.atk, Math.min(max, (m.atk ?? base.atk) + dice));
    if (more) m.body = (m.body ?? base.body) + more;
  }
}

/** Hardens the ordinary foes of a campaign quest of this order (in place). `share`: how much of it (sharpness). */
export function hardenQuest(foes: readonly MonsterPlacement[], order: number, r: Rand, bosses: readonly MonsterPlacement[] = [], share = 1) {
  const at = Math.max(0, Math.min(HARDENED.atk.length - 1, order));
  harden(foes, share * HARDENED.atk[at], share * HARDENED.body[at], HARDENED.maxAtk, r);
  for (const m of bosses) m.body = (m.body ?? MONSTERS[m.type].body) + Math.round(share * HARDENED.boss[at]);
}

/** Hardens all the foes of a quest of this order in a later Reckoning (in place): those of the story too, for the company has met them. */
export function hardenAgain(foes: readonly MonsterPlacement[], answer: Answer, order: number, r: Rand, share = 1) {
  const { atk, body, king } = order >= 9 ? answer.finale : { atk: 0, body: 0, king: 0 };
  const at = (n: readonly [number, number], last: number) => share * (answerAt(n, order) + last);
  harden(foes.filter((m) => !m.boss), at(answer.atk, atk), at(answer.body, body), RECKONING.maxAtk, r);
  harden(foes.filter((m) => m.boss), at(answer.bossAtk, atk), at(answer.bossBody, king), RECKONING.maxAtk, r);
}

/**
 * A company may go down into the Deep Vaults at any time with all the finds it has kept, so the
 * vaults answer them. For each find a hero can wear (on average): so many more attack dice and Body
 * for every foe, and so many more foes (a share of those in the rooms).
 */
export const DELVE_ANSWER = { atk: 1.25, body: 0.8, more: 0.15, maxAtk: 8 };

/** The slots a hero of the company can fill, on average: worn or carried, so undressing at the door changes nothing (runes left out: all bear one). */
export const findsBorne = (party: readonly FindsOwner[]): number =>
  party.reduce((n, { finds }) => n + new Set([...Object.values(finds.worn), ...finds.spare].map((id) => slotOf(FINDS[id])).filter((slot) => slot !== 'rune')).size, 0) / Math.max(1, party.length);

/** Hardens every foe of a delve floor (in place) against a company that bears `borne` finds a hero. */
export const hardenFloor = (foes: readonly MonsterPlacement[], borne: number, r: Rand) => harden(foes, borne * DELVE_ANSWER.atk, borne * DELVE_ANSWER.body, DELVE_ANSWER.maxAtk, r);
