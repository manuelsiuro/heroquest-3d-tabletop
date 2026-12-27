// What ties two heroes together: six pairs, each with a rank that rises with what they do for each other in a
// quest (engine/bonds.ts). A new rank opens a talk by the fire (./fireside.ts); the later ones help in a fight.
import type { HeroClass } from '../engine/types';

export const PAIR_IDS = ['sellsword.runesmith', 'sellsword.ranger', 'sellsword.arcanist', 'runesmith.ranger', 'runesmith.arcanist', 'ranger.arcanist'] as const;
export type PairId = (typeof PAIR_IDS)[number];

export const heroesOf = (p: PairId) => p.split('.') as [HeroClass, HeroClass];

/** What brings two heroes closer, each counted once a quest. */
export const BOND_DEEDS = ['raise', 'aid', 'beside'] as const;
export type BondDeed = (typeof BOND_DEEDS)[number];

export const BOND = {
  /** The points at which each rank begins. */
  ranks: [2, 6, 11],
  /** Points for helping the other up; for healing, shielding or giving them mana; for foes felled with them at one's side. */
  points: { raise: 2, aid: 1, beside: 1 } satisfies Record<BondDeed, number>,
  /** Foes the two must fell shoulder to shoulder for it to count. */
  besideFoes: 2,
  /** The most a pair gains from a quest won before, an ambush or a floor of the Deep Vaults. */
  again: 1,
  /** From this rank, more Body for the one the other helps up. */
  raiseRank: 2,
  raiseBody: 1,
  /** From this rank, once a quest, a blow of `easeFrom` Body or more loses `ease` when the other stands beside. */
  easeRank: 3,
  easeFrom: 2,
  ease: 1,
} as const;

export const BOND_RANKS = [1, 2, 3] as const;
export type BondRank = (typeof BOND_RANKS)[number];
