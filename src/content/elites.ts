import type { MonsterPlacement } from '../engine/types';
import { MONSTERS } from './monsters';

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
 * The campaign's foes answer the finds a company has gathered by then: a foe of the ordinary rooms
 * has this many more attack dice and Body, by quest order (1.4: one, and a second for four in ten).
 */
export const HARDENED = {
  atk: [0, 0, 0.3, 0.6, 0.8, 1, 1.3, 1.5, 2, 2.4],
  body: [0, 0, 0.2, 0.3, 0.4, 0.5, 0.7, 0.8, 1, 1.1],
  /** No foe's attack is raised past this. */
  maxAtk: 6,
};

/** A whole number out of `n`: its fraction is the chance of one more. */
const some = (n: number, r: () => number) => Math.floor(n) + (r() < n % 1 ? 1 : 0);

/** Hardens the ordinary foes of a quest of this order (in place). */
export function hardenFoes(foes: readonly MonsterPlacement[], order: number, r: () => number) {
  const at = Math.max(0, Math.min(HARDENED.atk.length - 1, order));
  for (const m of foes) {
    const base = MONSTERS[m.type];
    m.atk = Math.max(m.atk ?? base.atk, Math.min(HARDENED.maxAtk, (m.atk ?? base.atk) + some(HARDENED.atk[at], r)));
    m.body = (m.body ?? base.body) + some(HARDENED.body[at], r);
  }
}
