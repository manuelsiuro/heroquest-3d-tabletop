import { PieceType } from '../engine/types';

/**
 * Things to use in a room. Every number the rules and the help texts quote is here (how monsters of
 * some kinds behave: content/monsters.ts BEHAVIOUR).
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

// moved to content/monsters.ts: the interface (src/ui/contentText.ts) still reads it from here
export { BEHAVIOUR } from './monsters';
