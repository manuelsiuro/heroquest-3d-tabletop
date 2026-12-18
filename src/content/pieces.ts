/**
 * Things to use in a room, and how monsters of some kinds behave. Every number the rules and the
 * help texts quote is here.
 */
export const PIECE = {
  /** Barrel: damage (cause 'fire') to every figure within `barrelRadius` (Chebyshev) when it blows. */
  barrelDamage: 2,
  barrelRadius: 1,
  /** Chandelier: brought down by a hero in sight within this Chebyshev distance. */
  chandelierRange: 6,
  /** Chandelier: damage to every figure on its tile and the four next to it. */
  chandelierDamage: 2,
};

export const BEHAVIOUR = {
  /** A boss in its second phase (from `phase2At` Body): extra attack dice. */
  bossPhaseAtk: 1,
  /** Skeleton: Body it rises with from its bones (once). */
  riseBody: 1,
  /** Hound: extra attack dice when another monster also touches its target. */
  packDice: 1,
  /** Cultist: chance it begins a ritual in place of moving or shooting (aware, seen by the party, no hero next to it). */
  ritualChance: 0.25,
  /** Cultist: rituals it may complete in a quest. */
  ritualsMax: 1,
  /** Cultist: Ash Tide rise when a ritual completes. */
  ritualTide: 2,
};
