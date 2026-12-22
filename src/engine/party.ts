// A hero's pack: draughts, holy water and trap kits have their own counters, every other
// consumable lives on the belt. The one place that knows which is which.

import { BeltItem, ConsumableId, HeroClass, PartyHero } from './types';

/** The consumables with their own counter on the hero (the rest go to the belt). */
const COUNTER = {
  draught: 'draughts',
  holy_water: 'holyWater',
  trap_kit: 'trapKits',
} as const satisfies Partial<Record<ConsumableId, keyof PartyHero>>;

const counterOf = (id: ConsumableId) => (id in COUNTER ? COUNTER[id as keyof typeof COUNTER] : undefined);

/** How many of consumable `id` the hero carries. */
export function consumableCount(p: PartyHero, id: ConsumableId): number {
  const key = counterOf(id);
  return key ? p[key] : (p.belt?.[id as BeltItem] ?? 0);
}

/** Puts n of a consumable in the hero's pack, in place (n may be negative: never below 0). */
export function addConsumable(p: PartyHero, id: ConsumableId, n = 1) {
  const key = counterOf(id);
  if (key) p[key] = Math.max(0, p[key] + n);
  else p.belt = { ...p.belt, [id]: Math.max(0, (p.belt?.[id as BeltItem] ?? 0) + n) };
}

/** A copy of the campaign in which one hero has changed (`change` works on a copy of theirs). */
export const withHero = <C extends { party: PartyHero[] }>(c: C, cls: HeroClass, change: (h: PartyHero) => void): C => ({
  ...c,
  party: c.party.map((p) => {
    if (p.cls !== cls) return p;
    const h = structuredClone(p);
    change(h);
    return h;
  }),
});

/** A copy of the hero with n more (or fewer, never below 0) of a consumable. */
export function withConsumable<T extends PartyHero>(p: T, id: ConsumableId, n: number): T {
  const out = { ...p };
  addConsumable(out, id, n);
  return out;
}
