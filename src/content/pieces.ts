import { PieceType } from '../engine/types';

/**
 * Things to use in a room, and how monsters of some kinds behave. Every number the rules and the
 * help texts quote is here.
 */
/** Pieces that fill their tile (barrels, levers, statues, rune stones); a chandelier hangs overhead, a bridge is ground. */
export const SOLID_PIECE: Record<PieceType, boolean> = {
  barrel: true,
  chandelier: false,
  lever: true,
  statue: true,
  bridge: false,
  // the Deep Vaults' switches: a standing rune stone fills its tile, a sconce hangs on the wall
  runestone: true,
  sconce: false,
};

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
  // the Deep Vaults' own kinds
  /** Gloom weaver: how far (tiles, in sight) it casts its web, and how many rounds it needs between two webs. */
  webRange: 4,
  webEvery: 3,
  /** Murk wraith: Mind its touch takes when it wounds, never below `chillFloor`. */
  chillMind: 1,
  chillFloor: 1,
  /** Stonehide hulk: damage to a hero thrown back into a wall, a figure or a hazard. */
  slamDamage: 1,
  /** Orc crusher: extra damage when its blow lands. */
  heavyDamage: 1,
  /** Pack leader: extra attack dice for pack hunters within `alphaRange` tiles (Chebyshev) of it. */
  alphaDice: 1,
  alphaRange: 3,
};
