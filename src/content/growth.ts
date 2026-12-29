// The campaign's levels, experience and levels in the Deep Vaults (generated floors only), and the
// talents, which both give. Every number of the system lives here; the engine (engine/growth.ts) applies them and
// the texts read them.

import type { GrowthStat, HeroClass, RiseStat, TalentId } from '../engine/types';

export const MAX_LEVEL = 10;

/** Total experience a hero needs for each level (index: level - 1). A three-floor vast delve reaches about level 5. */
export const XP_FOR_LEVEL = [0, 40, 100, 180, 290, 420, 570, 740, 930, 1140] as const;

/** Levels whose choice also offers the class's talents (each talent is taken once). */
export const TALENT_LEVELS: readonly number[] = [3, 6, 9];

/** What each level gives on its own, before the choice. */
export const LEVEL_BODY = 1;

/** How often a stat may be chosen in one run (so a hero grows in more than one way). */
export const STAT_CAP: Record<GrowthStat, number> = { atk: 3, def: 3, mind: 3, move: 2 };
/** The same with what the campaign's levels gave already: a veteran's delve leaves them other things to choose. */
export const STAT_CAP_IN_ALL: Partial<Record<GrowthStat, number>> = { mind: 5, move: 3 };

/**
 * The campaign's levels, kept for good: one for each chapter won for the first time and one for two
 * of its land's side quests (engine/campaign.ts companyLevel), up to MAX_LEVEL. Each asks for one choice.
 * The levels past it are for those who set out again (content/reckoning.ts RECKONING.levels): the last one
 * raises the last stat its cap allows.
 */
export const CAMPAIGN = {
  maxLevel: 16,
  /** The levels that teach a talent; the others raise a stat by one. */
  talentLevels: [3, 5, 7, 9, 12, 14, 16] as readonly number[],
  /** How often a stat may be raised. */
  cap: { body: 3, mind: 3, move: 2 } satisfies Record<RiseStat, number>,
  /** Gold a trader asks to give a hero every choice back, for each choice made. */
  retrain: 25,
  /** So many choices may wait; past that, a victory has the hero make the oldest ones as advised (ADVICE). */
  waits: 2,
};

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

export const PATH_IDS = ['blade', 'shield', 'warder', 'breaker', 'marksman', 'trapper', 'pyre', 'veil'] as const;
export type PathId = (typeof PATH_IDS)[number];

export interface TalentPath {
  id: PathId;
  /** The last is the capstone: it changes a rule, and asks for CAPSTONE_NEEDS of the others. */
  talents: readonly [TalentId, TalentId, TalentId, TalentId];
}
export const CAPSTONE_NEEDS = 2;

/** Each class's two ways to play. */
export const TALENT_PATHS: Record<HeroClass, readonly [TalentPath, TalentPath]> = {
  sellsword: [
    { id: 'blade', talents: ['blood_rush', 'first_blood', 'hard_edge', 'reaping'] },
    { id: 'shield', talents: ['iron_hide', 'last_stand', 'vanguard', 'hold_the_line'] },
  ],
  runesmith: [
    { id: 'warder', talents: ['stoneward', 'field_medic', 'wide_aegis', 'living_wall'] },
    { id: 'breaker', talents: ['rune_breaker', 'grudge', 'cracked_plate', 'aftershock'] },
  ],
  ranger: [
    { id: 'marksman', talents: ['keen_eye', 'steady_aim', 'needle_point', 'second_arrow'] },
    { id: 'trapper', talents: ['fleetfoot', 'pathfinder', 'barbed_shot', 'hobble'] },
  ],
  arcanist: [
    { id: 'pyre', talents: ['deep_well', 'afterburn', 'cinder_step', 'wildfire'] },
    { id: 'veil', talents: ['echo', 'ash_robe', 'heavy_words', 'ash_walker'] },
  ],
};

/** The talents each class may learn, in the order the choice shows them. */
export const classTalents = (cls: HeroClass): TalentId[] => TALENT_PATHS[cls].flatMap((p) => p.talents);

/** A way to raise a hero: the talents, best first (a capstone waits for its path), and the stats in turn. */
export interface Build {
  talents: readonly TalentId[];
  rises: readonly RiseStat[];
}
/** What a player who hesitates is advised, what a hero left to choose alone takes, and what the bot does. */
export const ADVICE: Record<HeroClass, Build> = {
  sellsword: { talents: ['blood_rush', 'first_blood', 'reaping', 'hard_edge', 'iron_hide', 'last_stand', 'hold_the_line'], rises: ['body', 'body', 'body', 'move', 'move', 'mind', 'mind', 'mind'] },
  runesmith: { talents: ['stoneward', 'field_medic', 'living_wall', 'wide_aegis', 'grudge', 'rune_breaker', 'cracked_plate'], rises: ['body', 'move', 'body', 'move', 'body', 'mind', 'mind', 'mind'] },
  ranger: { talents: ['keen_eye', 'needle_point', 'second_arrow', 'steady_aim', 'fleetfoot', 'barbed_shot', 'pathfinder'], rises: ['body', 'body', 'move', 'body', 'mind', 'move', 'mind', 'mind'] },
  arcanist: { talents: ['deep_well', 'afterburn', 'wildfire', 'cinder_step', 'echo', 'ash_robe', 'heavy_words'], rises: ['mind', 'body', 'mind', 'body', 'mind', 'body', 'move', 'move'] },
};

/** The talents' numbers (their rules are in engine/growth.ts and the places it is called from). */
export const TALENT = {
  /** Blood Rush: Body a kill gives back. */
  rushHeal: 2,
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
  /** Last Stand: the Body left, once a quest, by the blow that would have felled the hero. */
  standBody: 1,
  /** Vanguard: the ward Battle Cry gives the allies next to the crier (their next blow is kindled too). */
  vanguardWard: 1,
  /** Field Medic: Body more for those the hero helps up. */
  medicBody: 2,
  /** Wide Aegis: how far Rune Aegis reaches. */
  aegisReach: 3,
  /** Pathfinder: how far off hidden traps are noticed (and none needs a kit). */
  pathRange: 2,
  /** Barbed Shot: more damage from Pinning Shot. */
  barbDamage: 2,
  /** Ash Robe: defence dice. */
  robeDice: 1,
  /** Cinder Step: the damage Ash Step does to every foe next to the tile left. */
  cinderDamage: 1,
  /** First Blood: attack dice against a foe at full Body. */
  firstDice: 1,
  /** Hard Edge, Needle Point: blocks an attack goes through. */
  pierce: 1,
  /** Living Wall: how near allies start the round warded, as the runesmith does (stoneWard). */
  wallReach: 1,
  /** Grudge: attack dice against bosses and elites. */
  grudgeDice: 1,
  /** Cracked Plate: defence dice the first wound takes off a foe. */
  crackDice: 1,
  /** Aftershock: the damage to every other foe next to the runesmith. */
  shockDamage: 1,
  /** Steady Aim: ranged dice before the ranger rolls to move. */
  steadyDice: 1,
  /** Afterburn: damage more from an attack spell that wounds. */
  burnDamage: 1,
  /** Wildfire: the damage to every foe next to one an attack spell fells. */
  wildDamage: 2,
  /** Heavy Words: Mind dice a foe loses when it tries to shake a spell off. */
  wordsDice: 1,
  /** Ash Walker: the rounds after which Ash Step is ready again. */
  walkRounds: 3,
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
