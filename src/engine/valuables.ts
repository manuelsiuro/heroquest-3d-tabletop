// Valuables (Deep Vaults only): gems, idols and purses a hero carries through a floor, sold for
// gold when the floor is won. A hero who fell before then loses them, as they lose their gold.

import { VALUABLE_GOLD } from '../content/delveLoot';
import { TRINKET } from '../content/trinkets';
import type { Ctx } from './ctx';
import { gemGold } from './finds/blow';
import { HeroState, ValuableId } from './types';

/** What a hero's valuables sell for: the magpie charm adds its share. */
export function valuablesWorth(h: { trinket?: HeroState['trinket'] }, valuables: readonly ValuableId[]): number {
  const n = valuables.reduce((a, v) => a + VALUABLE_GOLD[v], 0);
  return h.trinket === 'magpie_charm' ? n + Math.floor(n * TRINKET.magpieShare) : n;
}

/** At victory every living hero sells what they carry (a written quest's heroes carry none). */
export function sellValuables(ctx: Ctx) {
  for (const h of ctx.s.heroes) {
    const gems = h.finds?.gems ?? [];
    if (!h.alive || (!h.valuables?.length && !gems.length)) continue;
    const gold = valuablesWorth(h, h.valuables ?? []) + gemGold(h);
    ctx.ev.push({ t: 'appraise', hero: h.id, valuables: h.valuables?.slice() ?? [], ...(gems.length ? { gems: gems.slice() } : {}), gold });
    if (h.finds) h.finds.gems = [];
    h.gold += gold;
    h.valuables = [];
  }
}
