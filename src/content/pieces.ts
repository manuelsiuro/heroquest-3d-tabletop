import { PieceType } from '../engine/types';

/** Pieces that fill their tile (barrels, levers, statues, rune stones); a chandelier hangs overhead, a bridge is ground. */
export const SOLID_PIECE: Record<PieceType, boolean> = {
  barrel: true,
  chandelier: false,
  lever: true,
  statue: true,
  bridge: false,
  // the switches of sealed doors: a standing rune stone fills its tile, a sconce hangs on the wall
  runestone: true,
  sconce: false,
  gong: true,
  oil_jar: true,
  mirror: true,
  spring: true,
  mana_crystal: true,
  valve: true,
  bookstand: true,
  grindstone: true,
  beast_pen: true,
  offering: true,
  ballista: true,
  coffin: true,
  bell_rope: true,
  ladder: true,
};

/** The tools (engine/tools.ts): every number the rules and the help texts quote. */
export const TOOL = {
  /** gong: every foe within this Chebyshev distance wakes, and loses its next turn coming to its senses. */
  gongRange: 10,
  /** oil_jar: tiles the oil covers. */
  oilTiles: 4,
  /** Tiles a mirror shows in the open, where there is no room to light. */
  mirrorTiles: 50,
  /** spring: Body it heals. */
  springHeal: 2,
  /** mana_crystal: mana it gives back. */
  crystalMana: 3,
  /** valve: how far the steam goes, and its damage. */
  steamReach: 4,
  steamDamage: 2,
  /** bookstand: the map it shows, within this Chebyshev distance; what the tide rises by. */
  bookReach: 9,
  bookTide: 2,
  /** grindstone: attack dice added to the hero's next attack. */
  whetDice: 1,
  /** beast_pen: how far off the beast smells a foe. */
  beastSmell: 6,
  /** offering: its price, and the ward dice every hero then has at least, for the rest of the quest. */
  offeringGold: 50,
  offeringWard: 1,
  /** ballista: dice of its bolt (each hit a wound to everything in the line), and its range. */
  ballistaDice: 4,
  ballistaRange: 8,
  /** coffin: the chance it holds something, and the gold in it. */
  coffinLuck: 0.6,
  coffinGold: 40,
};

/** Things to use in a room: every number the rules and the help texts quote. */
export const PIECE = {
  /** Barrel: damage (cause 'fire') to every figure within `barrelRadius` (Chebyshev) when it blows. */
  barrelDamage: 2,
  barrelRadius: 1,
  /** Chandelier: brought down by a hero in sight within this Chebyshev distance. */
  chandelierRange: 6,
  /** Chandelier: damage to every figure on its tile and the four next to it. */
  chandelierDamage: 2,
};
