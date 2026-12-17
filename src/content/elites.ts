import { ELITE_TRAITS, EliteTrait } from '../engine/types';

export { ELITE_TRAITS };
export type { EliteTrait };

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
