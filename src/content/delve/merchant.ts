// Between-floor traveling merchant for multi-floor Deep Vaults runs.
// Offers a deterministic discounted selection of consumables seeded by the next floor's questId.

import { ITEMS } from '../items';
import type { Campaign } from '../../engine/campaign';
import { addConsumable } from '../../engine/party';
import type { ConsumableId, HeroClass } from '../../engine/types';
import { hashStr, rng } from '../../lib/math';

export interface MerchantOffer {
  item: ConsumableId;
  price: number;
  basePrice: number;
}

const MERCHANT_POOL: readonly ConsumableId[] = [
  'holy_water',
  'fire_flask',
  'smoke_bomb',
  'ember_scroll',
  'lantern_oil',
  'poultice',
  'glare_powder',
  'warding_salt',
  'bull_tonic',
  'snare_net',
  'cave_flare',
];

const discounted = (base: number) => Math.round((base * 0.85) / 5) * 5;

/** Deterministic 4-item discounted stock (always including a healing draught in slot 0). */
export function merchantStock(questId: string): MerchantOffer[] {
  const r = rng(hashStr(`${questId}:merchant`));
  const picks: ConsumableId[] = ['draught'];
  const pool = [...MERCHANT_POOL];
  while (picks.length < 4 && pool.length > 0) {
    const idx = Math.floor(r() * pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }
  return picks.map((item) => {
    const basePrice = ITEMS[item].price;
    return { item, basePrice, price: discounted(basePrice) };
  });
}

/** Purchases one offer from the traveling merchant using hero `cls`'s gold. */
export function buyMerchantOffer(c: Campaign, cls: HeroClass, offer: MerchantOffer): Campaign {
  const hero = c.party.find((h) => h.cls === cls);
  if (!hero || hero.gold < offer.price) return c;
  const party = c.party.map((h) => {
    if (h.cls !== cls) return h;
    const copy = structuredClone(h);
    copy.gold -= offer.price;
    addConsumable(copy, offer.item);
    return copy;
  });
  return { ...c, party };
}
