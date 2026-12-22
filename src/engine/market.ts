// Buying and selling: the camp's traders between quests, and those standing on a quest's map. What
// is for sale is drawn from a seed; prices and shares are in content/traders.ts.

import { VALUABLE_GOLD } from '../content/chests';
import { tierOf } from '../content/bestiary/haunting';
import { findTable } from '../content/finds/placing';
import { pick, type Rand } from '../content/delve/grid';
import { FINDS, type FindId } from '../content/finds/finds';
import { ITEMS } from '../content/items';
import { TRADE, tradable, tradeOf, tradeOfFind, TRADERS, type TraderId } from '../content/traders';
import { TRINKET } from '../content/trinkets';
import { hashStr, rng } from '../lib/math';
import type { Campaign } from './campaign';
import { putOnFind, receiveFind, stowFind, takeFind, usedOnce } from './finds/carry';
import { buy, canBuy, tradeInRefund, unequip, wearFree } from './gear';
import { withHero } from './party';
import { heroAtk, heroDef, heroSpeed } from './queries';
import { BELT_ITEMS, type BeltItem, type Goods, type HeroClass, type ItemId, type Offer, type PartyHero } from './types';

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

/** What a hero gets from this trader for one of something. Gems and valuables fetch their gold, more with the magpie charm. */
export function sellPrice(h: Pick<PartyHero, 'trinket'>, trader: TraderId, goods: Goods): number {
  const known = TRADERS[trader].trades.includes(tradeOf(goods));
  const find = 'find' in goods ? FINDS[goods.find] : null;
  const gold = 'valuable' in goods ? VALUABLE_GOLD[goods.valuable] : find?.kind === 'gem' ? find.gold : null;
  if (gold !== null) {
    const magpie = h.trinket === 'magpie_charm' ? 1 + TRINKET.magpieShare : 1;
    return Math.floor(gold * (known ? TRADE.gold : TRADE.otherGold) * magpie);
  }
  const price = 'item' in goods ? ITEMS[goods.item].price : findPrice((goods as { find: FindId }).find);
  return Math.floor(price * (known ? TRADE.known : TRADE.other));
}

const COUNTED = { draught: 'draughts', holy_water: 'holyWater', trap_kit: 'trapKits' } as const;

/** Everything a hero may sell, one entry a kind: what is carried, and the gear worn. */
export function sellable(h: PartyHero): Array<{ goods: Goods; n: number }> {
  const e = h.equipment;
  const gear = [e.weapon, e.helm && 'helm', e.shield && 'buckler', e.body].filter((i): i is ItemId => Boolean(i));
  const out: Array<{ goods: Goods; n: number }> = gear.map((item) => ({ goods: { item }, n: 1 }));
  for (const [item, key] of Object.entries(COUNTED)) if (h[key]) out.push({ goods: { item: item as ItemId }, n: h[key] });
  for (const item of BELT_ITEMS) if (h.belt[item]) out.push({ goods: { item }, n: h.belt[item]! });
  for (const id of new Set(h.finds.spare)) if (tradable(id)) out.push({ goods: { find: id }, n: h.finds.spare.filter((x) => x === id).length });
  for (const p of h.finds.pack) out.push({ goods: { find: p.id }, n: usedOnce(p.id) ? p.left : 1 });
  for (const v of new Set(h.valuables)) out.push({ goods: { valuable: v }, n: h.valuables.filter((x) => x === v).length });
  return out;
}

export const sameGoods = (a: Goods, b: Goods): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What an offer costs this hero: gear takes what it replaces in part payment (below zero, the hero gets the difference back). */
export const offerCost = (h: PartyHero, o: Offer): number => ('item' in o.goods ? o.price - tradeInRefund(h, o.goods.item) : o.price);

/** What the hero's dice and speed gain or lose with something bought and worn, or null when they do not wear it. */
export function wornChange(h: PartyHero, g: Goods): { attack: number; defence: number; speed: number } | null {
  let n = structuredClone(h);
  if ('valuable' in g) return null;
  if ('item' in g) {
    if (ITEMS[g.item].slot === 'consumable' || ITEMS[g.item].forbidden?.includes(h.cls)) return null;
    n = wearFree(n, g.item);
  } else {
    stowFind(n, g.find);
    if (putOnFind(n, g.find)) return null;
  }
  return { attack: heroAtk(n) - heroAtk(h), defence: heroDef(n) - heroDef(h), speed: heroSpeed(n) - heroSpeed(h) };
}

/** What this trader pays for all the valuables a hero carries. */
export const valuablesWorth = (h: PartyHero, trader: TraderId): number => h.valuables.reduce((n, valuable) => n + sellPrice(h, trader, { valuable }), 0);

/** Why the hero cannot buy an offer (a text key), or null. */
export function buyError(h: PartyHero, o: Offer): string | null {
  if ('item' in o.goods) return canBuy(h, o.goods.item);
  return h.gold < o.price ? 'shop.tooPoor' : null;
}

/** Takes one of `goods` from the hero and pays them (in place): the gold, or null when they have none. */
export function sellGoods(h: PartyHero, trader: TraderId, goods: Goods): number | null {
  if (!sellable(h).some((x) => sameGoods(x.goods, goods))) return null;
  const gold = sellPrice(h, trader, goods);
  if ('valuable' in goods) h.valuables.splice(h.valuables.indexOf(goods.valuable), 1);
  else if ('find' in goods) {
    // a find with several uses is sold whole; a pile of single ones, one at a time
    const p = takeFind(h, goods.find)!;
    if (usedOnce(goods.find) && p.left > 1) stowFind(h, goods.find, { ...p, left: p.left - 1 });
  } else {
    const { slot } = ITEMS[goods.item];
    if (slot !== 'consumable') h.equipment = unequip(h, slot).equipment;
    else if (goods.item in COUNTED) h[COUNTED[goods.item as keyof typeof COUNTED]] -= 1;
    else h.belt[goods.item as BeltItem]! -= 1;
  }
  h.gold += gold;
  return gold;
}

// ---------------------------------------------------------------- the camp

/** An offer of the camp, with the key that marks it sold. */
export interface CampOffer extends Offer {
  key: string;
}

/** What a trader of the camp has for sale since the last quest won, at this depth. */
export function campStock(c: Campaign, trader: TraderId, depth: number): CampOffer[] {
  const r = rng(hashStr(`${c.started}:${c.market.visit}:${trader}`));
  return traderStock(trader, depth, r)
    .map((o) => ({ ...o, key: `${trader}:${Object.values(o.goods)[0]}` }))
    .filter((o) => !c.market.sold.includes(o.key));
}

/** Pays for an offer: items are taken at once, a find is left to the caller. */
export function payOffer(h: PartyHero, o: Offer) {
  if ('item' in o.goods) Object.assign(h, buy(h, o.goods.item));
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
