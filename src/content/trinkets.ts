import { TRINKETS, TrinketId } from '../engine/types';

export { TRINKETS };
export type { TrinketId };

/**
 * Trinkets: one per hero, carried from quest to quest. A fallen boss or a reliquary offers a
 * choice of `TRINKET.offer` the hero does not wear. Names and texts are i18n keys
 * `item.<id>.name` / `item.<id>.desc`; pictures are public/items/<id>.webp. Every number here.
 */
export const TRINKET = {
  /** Trinkets offered at once. */
  offer: 3,
  /** wayfarer_buckle: movement. */
  buckleMove: 1,
  /** bloodstone: Body healed when the wearer fells a foe. */
  bloodstoneHeal: 1,
  /** owl_lens: hidden traps within this Chebyshev distance (and in sight) are found at the end of each step. */
  owlRange: 2,
  /** iron_knot: defence dice against ranged attacks. */
  knotDice: 1,
  /** cinder_ring: blocks ignored against the undead. */
  ringPierce: 1,
  /** gamblers_coin: extra gold, as a share of what the wearer finds (rounded down). */
  coinShare: 0.5,
  /** ward_sigil: Body left after the blow that would fell the wearer (once per quest). */
  sigilBody: 1,
  /** hunters_fang: attack dice against a foe at full Body. */
  fangDice: 1,
  /** lantern_shard: Ash Tide change for each foe the wearer fells. */
  shardTide: -1,
  /** quickdraw_glove: ranged dice (only with a bow or crossbow). */
  gloveDice: 1,
};

/** Gold a hero receives from `n` found: the gambler's coin adds its share. */
export function foundGold(h: { trinket?: TrinketId }, n: number): number {
  return h.trinket === 'gamblers_coin' && n > 0 ? n + Math.floor(n * TRINKET.coinShare) : n;
}
