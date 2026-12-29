// Buying and selling: the camp's traders between quests, and those standing on a quest's map. What
// is for sale is drawn from a seed; prices and shares are in content/traders.ts.

import { VALUABLE_GOLD } from '../content/chests';
import { CUP_DRINKS, swore, type Again } from '../content/reckoning';
import { tierOf } from '../content/bestiary/haunting';
import { findTable } from '../content/finds/placing';
import { FINDS, type FindId } from '../content/finds/finds';
import { strangeFinds } from '../content/finds/legends';
import { CONSUMABLES, ITEMS } from '../content/items';
import { BARGAIN, TRADE, tradable, tradeOf, tradeOfFind, TRADERS, type TraderId } from '../content/traders';
import { TRINKET } from '../content/trinkets';
import { hashStr, rng } from '../lib/math';
import { type Campaign } from './campaign';
import { regionIn } from '../content/world/regions';
import { piled, receiveFind, takeOne } from './finds/carry';
import { leanOf } from './finds/sets';
import { buy, canBuy, gearWorth, tradeInRefund, unequip } from './gear';
import { addConsumable, consumableCount, withHero } from './party';
import type { ConsumableId, Goods, HeroClass, ItemId, Offer, PartyHero } from './types';
import { pick, type Rand } from '../lib/draw';

const findPrice = (id: FindId): number => TRADE.price[tierOf(id)];

/** What a trader has for sale: their usual items, and a few finds of this depth. */
export function traderStock(trader: TraderId, depth: number, r: Rand): Offer[] {
  const rule = TRADERS[trader];
  const table = findTable(depth).filter(([id]) => tradable(id) && rule.trades.includes(tradeOfFind(id)));
  const finds: Offer[] = [];
  while (finds.length < rule.finds && table.length) {
    const find = pick(r, table);
    table.splice(table.findIndex(([id]) => id === find), 1);
    finds.push({ goods: { find }, price: findPrice(find), once: true });
  }
  return [...rule.items.map((item): Offer => ({ goods: { item }, price: ITEMS[item].price })), ...finds];
}

/** The Oath of the Cup: a trader sells one of each drink only. */
export const rationed = (stock: Offer[], again: Again): Offer[] =>
  swore(again, 'cup') ? stock.map((o): Offer => ('item' in o.goods && CUP_DRINKS.some((d) => d === (o.goods as { item: ItemId }).item) ? { ...o, once: true } : o)) : stock;

/** What a hero gets from this trader for one of something. Gems and valuables fetch their gold, more with the magpie charm; a rune forged on gear counts in its price. */
export function sellPrice(h: Pick<PartyHero, 'trinket' | 'equipment'>, trader: TraderId, goods: Goods): number {
  const known = TRADERS[trader].trades.includes(tradeOf(goods));
  const find = 'find' in goods ? FINDS[goods.find] : null;
  const gold = 'valuable' in goods ? VALUABLE_GOLD[goods.valuable] : find?.kind === 'gem' ? find.gold : null;
  if (gold !== null) {
    const magpie = h.trinket === 'magpie_charm' ? 1 + TRINKET.magpieShare : 1;
    return Math.floor(gold * (known ? TRADE.gold : TRADE.otherGold) * magpie);
  }
  const price = 'item' in goods ? gearWorth(h, goods.item) : findPrice((goods as { find: FindId }).find);
  return Math.floor(price * (known ? TRADE.known : TRADE.other));
}

/** Everything a hero may sell, one entry a kind: what is carried, and the gear worn. */
export function sellable(h: PartyHero): Array<{ goods: Goods; n: number }> {
  const e = h.equipment;
  const gear = [e.weapon, e.helm && 'helm', e.shield && 'buckler', e.body].filter((i): i is ItemId => Boolean(i));
  const out: Array<{ goods: Goods; n: number }> = gear.map((item) => ({ goods: { item }, n: 1 }));
  for (const item of CONSUMABLES) if (consumableCount(h, item)) out.push({ goods: { item }, n: consumableCount(h, item) });
  for (const id of new Set(h.finds.spare)) if (tradable(id)) out.push({ goods: { find: id }, n: h.finds.spare.filter((x) => x === id).length });
  for (const p of h.finds.pack) out.push({ goods: { find: p.id }, n: piled(p) });
  for (const v of new Set(h.valuables)) out.push({ goods: { valuable: v }, n: h.valuables.filter((x) => x === v).length });
  return out;
}

export const sameGoods = (a: Goods, b: Goods): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What an offer costs this hero: gear takes what it replaces in part payment (below zero, the hero gets the difference back). */
export const offerCost = (h: PartyHero, o: Offer): number => ('item' in o.goods ? o.price - tradeInRefund(h, o.goods.item) : o.price);

/** What this trader pays for all the valuables a hero carries. */
export const valuablesWorth = (h: PartyHero, trader: TraderId): number => h.valuables.reduce((n, valuable) => n + sellPrice(h, trader, { valuable }), 0);

/** What an offer takes off the usual price of an item. */
export const bargainOf = (o: Offer): number => ('item' in o.goods ? ITEMS[o.goods.item].price - o.price : 0);

/** The hero with that much more in hand, to pay the usual price. */
const rebated = (h: PartyHero, o: Offer): PartyHero => (bargainOf(o) ? { ...h, gold: h.gold + bargainOf(o) } : h);

/** Why the hero cannot buy an offer (a text key), or null. */
export function buyError(h: PartyHero, o: Offer): string | null {
  if ('item' in o.goods) return canBuy(rebated(h, o), o.goods.item);
  return h.gold < o.price ? 'shop.tooPoor' : null;
}

/** Takes one of `goods` from the hero and pays them (in place): the gold, or null when they have none. */
export function sellGoods(h: PartyHero, trader: TraderId, goods: Goods): number | null {
  if (!sellable(h).some((x) => sameGoods(x.goods, goods))) return null;
  const gold = sellPrice(h, trader, goods);
  if ('valuable' in goods) h.valuables.splice(h.valuables.indexOf(goods.valuable), 1);
  else if ('find' in goods) takeOne(h, goods.find);
  else {
    const { slot } = ITEMS[goods.item];
    if (slot === 'consumable') addConsumable(h, goods.item as ConsumableId, -1);
    else h.equipment = unequip(h, slot).equipment;
  }
  h.gold += gold;
  return gold;
}

// ---------------------------------------------------------------- the camp

/** An offer of the camp, with the key that marks it sold. */
export interface CampOffer extends Offer {
  key: string;
}

/** What a trader of the camp has for sale since the last quest won, at this depth (never a relic the company has, nor one of another land). */
export function campStock(c: Campaign, trader: TraderId, depth: number): CampOffer[] {
  const r = rng(hashStr(`${c.started}:${c.market.visit}:${trader}`));
  // (the peddler is only met this way at a delve's stair, where no oath holds)
  const stock: CampOffer[] = rationed(traderStock(trader, depth, r), trader === 'peddler' ? {} : c).map((o) => ({ ...o, key: `${trader}:${Object.values(o.goods)[0]}` }));
  if (c.market.visit === 1 && trader === BARGAIN.trader) stock.push({ goods: { item: BARGAIN.item }, price: BARGAIN.price, once: true, key: `${trader}:bargain` });
  const never = new Set([...leanOf(c.party).never, ...strangeFinds(regionIn(c))]);
  return stock.filter((o) => !c.market.sold.includes(o.key) && !('find' in o.goods && never.has(o.goods.find)));
}

/** Pays for an offer: items are taken at once, a find is left to the caller. */
export function payOffer(h: PartyHero, o: Offer) {
  if ('item' in o.goods) Object.assign(h, buy(rebated(h, o), o.goods.item));
  else h.gold -= o.price;
}

export function campBuy(c: Campaign, cls: HeroClass, o: CampOffer): Campaign {
  const hero = c.party.find((h) => h.cls === cls);
  if (!hero || buyError(hero, o)) return c;
  const next = withHero(c, cls, (h) => {
    payOffer(h, o);
    if ('find' in o.goods) receiveFind(h, o.goods.find);
  });
  return o.once ? { ...next, market: { ...c.market, sold: [...c.market.sold, o.key] } } : next;
}

export const campSell = (c: Campaign, cls: HeroClass, trader: TraderId, goods: Goods): Campaign => withHero(c, cls, (h) => sellGoods(h, trader, goods));

export const campSellValuables = (c: Campaign, cls: HeroClass, trader: TraderId): Campaign =>
  withHero(c, cls, (h) => {
    for (const valuable of h.valuables.slice()) sellGoods(h, trader, { valuable });
  });
