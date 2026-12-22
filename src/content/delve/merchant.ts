// Between-floor traveling merchant for multi-floor Deep Vaults runs.
// Offers a deterministic discounted selection of consumables seeded by the next floor's questId.

import { withFind } from '../../engine/finds/carry';
import { FINDS, type FindId } from '../finds/finds';
import { ITEMS } from '../items';
import { tierOf } from './creatures';
import { FIND_LOOT, findTable } from './finds';
import { pick } from './grid';
import { depthOf, parseDelveId } from './spec';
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

export interface FindOffer {
  find: FindId;
  price: number;
}

/** The merchant's finds before floor `questId`: of its depth, no gem (it would be sold at the stair for less). */
export function merchantFinds(questId: string): FindOffer[] {
  const spec = parseDelveId(questId);
  if (!spec) return [];
  const r = rng(hashStr(`${questId}:finds`));
  const table = findTable(depthOf(spec)).filter(([id]) => FINDS[id].kind !== 'gem');
  const out: FindOffer[] = [];
  while (out.length < FIND_LOOT.offers) {
    const find = pick(r, table);
    if (!out.some((o) => o.find === find)) out.push({ find, price: FIND_LOOT.price[tierOf(find)] });
  }
  return out;
}

/** Hero `cls` buys one of the merchant's finds before floor `questId`. */
export function buyFind(c: Campaign, cls: HeroClass, questId: string, offer: FindOffer): Campaign {
  const party = c.party.map((h) => (h.cls === cls && h.gold >= offer.price ? { ...withFind(h, questId, offer.find), gold: h.gold - offer.price } : h));
  return { ...c, party };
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
