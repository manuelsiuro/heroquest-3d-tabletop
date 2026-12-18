// Experience and levels in the Deep Vaults (generated floors only: the campaign's heroes never
// change). Every number of the system lives here; the engine (engine/growth.ts) applies them and
// the texts read them.

import type { GrowthStat, HeroClass, TalentId } from '../engine/types';

export const MAX_LEVEL = 10;

/** Total experience a hero needs for each level (index: level - 1). A three-floor vast delve reaches about level 5. */
export const XP_FOR_LEVEL = [0, 40, 100, 180, 290, 420, 570, 740, 930, 1140] as const;

/** Levels whose choice also offers the class's talents (each talent is taken once). */
export const TALENT_LEVELS: readonly number[] = [3, 6, 9];

/** What each level gives on its own, before the choice. */
export const LEVEL_BODY = 1;

/** How often a stat may be chosen in one run (so a hero grows in more than one way). */
export const STAT_CAP: Record<GrowthStat, number> = { atk: 3, def: 3, mind: 3, move: 2 };

export const XP = {
  /** A foe's worth: Body counts twice, then its attack and defence dice (see monsterXp). */
  bodyWeight: 2,
  /** A boss is worth this many times its strength. */
  bossTimes: 3,
  /** The heroes who did not fell the foe share in it: this part of its worth each (rounded down). */
  assist: 0.5,
  /** Finding a secret door (each). */
  secret: 4,
  /** Opening a chest. */
  chest: 3,
  /** Breaking a locked or stuck door down (the Deep Vaults' doors). */
  door: 2,
  /** Opening a rune seal or a hidden passage with its switch. */
  seal: 3,
};

/**
 * The depths answer the company's strength: foes not met yet (on ground nobody has seen, unaware)
 * gain `body` Body for each `levelsPerTier` levels of the living heroes' mean level above 1, at
 * most `maxTier` times (engine/growth.ts matchFoes, at the start of every round).
 */
export const FOE_MATCH = { levelsPerTier: 1, body: 1, maxTier: 2 };

/** The talents each class may learn, in the order the choice shows them. */
export const CLASS_TALENTS: Record<HeroClass, readonly TalentId[]> = {
  sellsword: ['blood_rush', 'iron_hide'],
  runesmith: ['rune_breaker', 'stoneward'],
  ranger: ['keen_eye', 'fleetfoot'],
  arcanist: ['deep_well', 'echo'],
};

/** The talents' numbers (their rules are in engine/growth.ts and the places it is called from). */
export const TALENT = {
  /** Blood Rush: Body a kill gives back. */
  rushHeal: 1,
  /** Iron Hide: defence dice while at half Body or less. */
  hideDice: 1,
  /** Rune Breaker: attack dice against the undead and constructs. */
  breakerDice: 1,
  /** Stoneward: the ward (defence dice) the hero starts every round with. */
  stoneWard: 1,
  /** Keen Eye: ranged dice. */
  eyeDice: 1,
  /** Deep Well: dice an attack spell rolls more. */
  wellDice: 1,
};

/** A foe's experience from its strength: new monster types (and a variant's own numbers) are worth their due at once. */
export function monsterXp(m: { maxBody: number; atk: number; def: number; boss: boolean }): number {
  const worth = m.maxBody * XP.bodyWeight + m.atk + m.def;
  return m.boss ? worth * XP.bossTimes : worth;
}

/** The level a total of experience reaches. */
export function levelForXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= XP_FOR_LEVEL[level]) level++;
  return level;
}
