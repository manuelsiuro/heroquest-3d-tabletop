import { TRINKETS, TrinketId } from '../engine/types';
import { DELVE_TRINKETS } from './delveLoot';
import { isDelve } from './delve/spec';
import { findSum, type FindsOwner } from './finds/sum';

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
  // the Deep Vaults' trinkets (the picklock ring's lock bonus is LOCK.ringBonus, content/delveLoot.ts)
  /** magpie_charm: extra gold when the wearer's valuables are sold, as a share of their worth. */
  magpieShare: 0.5,
  /** herb_pouch: Body added to each draught and poultice the wearer takes. */
  herbHeal: 1,
  /** thorn_band: damage to a foe whose melee blow wounds the wearer. */
  thornDamage: 1,
};

/** The trinkets a quest may offer: the Deep Vaults' own only on a delve floor. */
export const offerPool = (questId: string): readonly TrinketId[] => (isDelve(questId) ? TRINKETS : TRINKETS.filter((t) => !DELVE_TRINKETS.includes(t)));

/** Body a draught or a poultice heals the hero: the herb pouch adds to it. */
export const herbHeal = (h: { trinket?: TrinketId } & FindsOwner, n: number) => n + (h.trinket === 'herb_pouch' ? TRINKET.herbHeal : 0) + findSum(h, 'herbs');

/** Gold a hero receives from `n` found: the gambler's coin adds its share. */
export function foundGold(h: { trinket?: TrinketId } & FindsOwner, n: number): number {
  if (n <= 0) return n;
  return n + (h.trinket === 'gamblers_coin' ? Math.floor(n * TRINKET.coinShare) : 0) + Math.floor((n * findSum(h, 'purse')) / 100);
}
