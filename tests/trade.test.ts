// The traders (content/traders.ts): what they sell and pay (engine/market.ts), at the camp between
// quests and on a quest's map (engine/trade.ts).
import { describe, expect, it } from 'vitest';
import { VALUABLE_GOLD } from '../src/content/chests';
import { tierOf } from '../src/content/bestiary/haunting';
import { findTable } from '../src/content/finds/placing';
import { FINDS, FIND_IDS, type FindId } from '../src/content/finds/finds';
import { ITEMS } from '../src/content/items';
import { NEVER_DRAWN } from '../src/content/finds/legends';
import { BARGAIN, TRADE, tradable, tradeOf, tradeOfFind, TRADERS, TRADER_IDS, type TraderId } from '../src/content/traders';
import { TRINKET } from '../src/content/trinkets';
import { finishQuest, newCampaign, type Campaign } from '../src/engine/campaign';
import { receiveFind, stowFind, takeOffFind } from '../src/engine/finds/carry';
/** What a rune on plain gear costs. */
const RUNE_FORGE_COST = 400;
import { bargainOf, buyError, campBuy, campSell, campStock, offerCost, payOffer, sameGoods, sellable, sellGoods, sellPrice, traderStock } from '../src/engine/market';
import { boardOfState, isFree, reachable, standable, touching } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import { tradersNear } from '../src/engine/trade';
import { DX, DY, HERO_ORDER, VALUABLES, type GameState, type Goods, type HeroClass, type ItemId, type Offer, type PartyHero, type QuestDef } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { registerCustomQuest } from '../src/content/quests';
import { rng } from '../src/lib/math';
import { LANTERNS } from './fixtures/quests';
import { hero, of, ok, place, sandbox } from './helpers';

const DEPTHS = [0, 1, 2];
const stock = (trader: TraderId, depth: number, seed = 1) => traderStock(trader, depth, rng(seed));
const findsIn = (offers: Offer[]): FindId[] => offers.flatMap((o) => ('find' in o.goods ? [o.goods.find] : []));
const itemsIn = (offers: Offer[]): ItemId[] => offers.flatMap((o) => ('item' in o.goods ? [o.goods.item] : []));
const rich = (cls: HeroClass, gold = 5000): PartyHero => ({ ...freshParty().find((h) => h.cls === cls)!, gold });
const RUNE = FIND_IDS.find((id) => FINDS[id].kind === 'rune')!;

describe('what the traders sell', () => {
  it('their usual items at their price, and finds of their trade and the depth, each once', () => {
    for (const trader of TRADER_IDS)
      for (const depth of DEPTHS)
        for (let seed = 1; seed <= 20; seed++) {
          const offers = stock(trader, depth, seed);
          const rule = TRADERS[trader];
          expect(itemsIn(offers)).toEqual(rule.items);
          const finds = findsIn(offers);
          expect(finds.length, `${trader} ${depth}`).toBe(rule.finds);
          expect(new Set(finds).size).toBe(finds.length);
          const held = new Set(findTable(depth).map(([id]) => id));
          for (const id of finds) {
            expect(held.has(id), id).toBe(true);
            expect(rule.trades).toContain(tradeOfFind(id));
          }
          for (const o of offers) {
            expect(Boolean(o.once)).toBe('find' in o.goods);
            expect(o.price).toBe('item' in o.goods ? ITEMS[o.goods.item].price : TRADE.price[tierOf((o.goods as { find: FindId }).find)]);
            expect(o.price).toBeGreaterThan(0);
          }
        }
  });

  it('never a rune, and between them every other find', () => {
    const met = new Set<FindId>();
    for (const trader of TRADER_IDS) for (const depth of DEPTHS) for (let seed = 1; seed <= 400; seed++) findsIn(stock(trader, depth, seed)).forEach((id) => met.add(id));
    for (const id of met) expect(FINDS[id].kind, id).not.toBe('rune');
    // (the relics of the lands lie in one place each: content/finds/legends.ts)
    const wares = FIND_IDS.filter((id) => tradable(id) && !NEVER_DRAWN.has(id));
    for (const id of wares) expect(TRADER_IDS.some((t) => TRADERS[t].trades.includes(tradeOfFind(id)) && DEPTHS.some((d) => findTable(d).some(([x]) => x === id))), id).toBe(true);
    expect(met.size).toBeGreaterThan(wares.length * 0.9);
  });

  it('better finds deeper down', () => {
    const mean = DEPTHS.map((depth) => {
      const tiers = TRADER_IDS.flatMap((trader) => Array.from({ length: 30 }, (_, seed) => findsIn(stock(trader, depth, seed)).map(tierOf)).flat());
      return tiers.reduce((a, b) => a + b, 0) / tiers.length;
    });
    expect(mean[0]).toBeLessThan(mean[1]);
    expect(mean[1]).toBeLessThan(mean[2]);
  });
});

describe('what they pay', () => {
  it('more for the goods they deal in, gold for gems and valuables, more with the magpie charm', () => {
    const h = rich('sellsword');
    const charmed = { ...h, trinket: 'magpie_charm' as const };
    const goods: Goods[] = [...Object.keys(ITEMS).map((item) => ({ item: item as ItemId })), ...FIND_IDS.filter(tradable).map((find) => ({ find })), ...VALUABLES.map((valuable) => ({ valuable }))];
    for (const g of goods) {
      const knows = TRADER_IDS.filter((t) => TRADERS[t].trades.includes(tradeOf(g)));
      const pays = (t: TraderId, who = h) => sellPrice(who, t, g);
      expect(knows.length, JSON.stringify(g)).toBeGreaterThan(0);
      for (const t of TRADER_IDS) {
        expect(pays(t), JSON.stringify(g)).toBeGreaterThan(0);
        if (!knows.includes(t)) expect(pays(t)).toBeLessThan(pays(knows[0]));
        else expect(pays(t)).toBe(pays(knows[0]));
      }
      const isGold = 'valuable' in g || ('find' in g && FINDS[g.find].kind === 'gem');
      if (isGold) expect(pays('jeweller', charmed)).toBe(Math.floor(pays('jeweller') * (1 + TRINKET.magpieShare)));
      else expect(pays(knows[0], charmed)).toBe(pays(knows[0]));
    }
    expect(sellPrice(h, 'jeweller', { valuable: 'garnet' })).toBe(VALUABLE_GOLD.garnet);
    expect(sellPrice(h, 'smith', { item: 'broadsword' })).toBe(Math.floor(ITEMS.broadsword.price * TRADE.known));
    expect(sellPrice(h, 'scribe', { item: 'broadsword' })).toBe(Math.floor(ITEMS.broadsword.price * TRADE.other));
  });

  it('nothing for what the hero has not, wears or knows', () => {
    const h = rich('sellsword', 0);
    receiveFind(h, 'oxblood_band');
    receiveFind(h, RUNE);
    stowFind(h, FIND_IDS.filter((id) => FINDS[id].kind === 'rune')[1]);
    expect(sellable(h)).toEqual([]);
    for (const goods of [{ find: 'oxblood_band' }, { find: RUNE }, { find: 'pyre_band' }, { item: 'helm' }, { item: 'draught' }, { valuable: 'garnet' }] as Goods[]) {
      const before = JSON.stringify(h);
      expect(sellGoods(h, 'peddler', goods), JSON.stringify(goods)).toBeNull();
      expect(JSON.stringify(h)).toBe(before);
    }
    // taken off, the ring can go
    takeOffFind(h, 'ring');
    expect(sellable(h)).toEqual([{ goods: { find: 'oxblood_band' }, n: 1 }]);
    expect(sellGoods(h, 'jeweller', { find: 'oxblood_band' })).toBe(h.gold);
    expect(sellable(h)).toEqual([]);
  });

  it('for a pile of throws one at a time, for a wand whole', () => {
    const pile = FIND_IDS.find((id) => { const r = FINDS[id]; return r.kind === 'use' && r.use.uses === 1; })!;
    const wand = FIND_IDS.find((id) => { const r = FINDS[id]; return r.kind === 'use' && (r.use.uses ?? 0) > 1; })!;
    const h = rich('arcanist', 0);
    for (let i = 0; i < 3; i++) receiveFind(h, pile);
    receiveFind(h, wand);
    expect(h.finds.pack.find((p) => p.id === pile)!.left).toBe(3);
    sellGoods(h, 'apothecary', { find: pile });
    expect(h.finds.pack.find((p) => p.id === pile)!.left).toBe(2);
    sellGoods(h, 'scribe', { find: wand });
    expect(h.finds.pack.map((p) => p.id)).toEqual([pile]);
    sellGoods(h, 'apothecary', { find: pile });
    sellGoods(h, 'apothecary', { find: pile });
    expect(h.finds.pack).toEqual([]);
  });
});

describe('buying and selling back', () => {
  /** Every offer there can be: the usual items, and every find a trader may have. */
  const offers = (trader: TraderId): Offer[] => [
    ...TRADERS[trader].items.map((item) => ({ goods: { item }, price: ITEMS[item].price })),
    ...FIND_IDS.filter((id) => tradable(id) && TRADERS[trader].trades.includes(tradeOfFind(id))).map((find): Offer => ({ goods: { find }, price: TRADE.price[tierOf(find)], once: true })),
  ];
  const take = (h: PartyHero, o: Offer) => {
    payOffer(h, o);
    if ('find' in o.goods) stowFind(h, o.goods.find);
  };

  it('returns the hero to where they were, never with more gold, for every kind of goods', () => {
    let checked = 0;
    for (const cls of HERO_ORDER)
      for (const trader of TRADER_IDS)
        for (const o of offers(trader)) {
          const h: PartyHero = { ...rich(cls), trinket: 'magpie_charm' };
          if (buyError(h, o)) continue;
          const before = structuredClone(h);
          take(h, o);
          expect(h.gold).toBe(before.gold - offerCost(before, o));
          expect(sellable(h).some((x) => sameGoods(x.goods, o.goods)), JSON.stringify(o.goods)).toBe(true);
          const best = TRADER_IDS.reduce((a, t) => (sellPrice(h, t, o.goods) > sellPrice(h, a, o.goods) ? t : a));
          sellGoods(h, best, o.goods);
          const gone = JSON.stringify(o.goods);
          expect(h.gold, gone).toBeLessThan(before.gold);
          expect({ ...h, gold: 0, equipment: 0, belt: 0 }, gone).toEqual({ ...before, gold: 0, equipment: 0, belt: 0 });
          expect(sellable(h), gone).toEqual(sellable(before));
          checked++;
        }
    expect(checked).toBeGreaterThan(400);
  });

  it('makes no gold through trade-ins either', () => {
    // any chain of three purchases of gear, everything sold at the end
    const smith = offers('smith').filter((o) => 'item' in o.goods);
    for (const cls of ['sellsword', 'arcanist'] as const)
      for (const a of smith) for (const b of smith) for (const c of smith) {
        // (without the potions a class starts with)
        const h = { ...rich(cls), draughts: 0, belt: {} };
        for (const o of [a, b, c]) if (!buyError(h, o)) take(h, o);
        for (const x of sellable(h)) sellGoods(h, 'smith', x.goods);
        expect(h.gold).toBeLessThanOrEqual(5000);
      }
  });

  it('gear takes what it replaces in part payment, its forged rune too', () => {
    const sword = { goods: { item: 'broadsword' as const }, price: ITEMS.broadsword.price };
    const h = rich('sellsword');
    expect(offerCost(h, sword)).toBe(sword.price);
    h.equipment = { weapon: 'short_sword' };
    expect(offerCost(h, sword)).toBe(sword.price - Math.floor(ITEMS.short_sword.price * TRADE.known));
    const helped = offerCost(h, sword);
    h.gold = helped;
    expect(buyError(h, sword)).toBeNull();
    h.gold = helped - 1;
    expect(buyError(h, sword)).toBe('shop.tooPoor');
    h.gold = helped;
    payOffer(h, sword);
    expect(h).toMatchObject({ gold: 0, equipment: { weapon: 'broadsword' } });
    h.equipment.weaponRune = 1;
    const axe = { goods: { item: 'war_axe' as const }, price: ITEMS.war_axe.price };
    expect(offerCost(h, axe)).toBe(axe.price - Math.floor((sword.price + RUNE_FORGE_COST) * TRADE.known));
    // a find has no part payment
    receiveFind(h, 'oxblood_band');
    expect(offerCost(h, { goods: { find: 'pyre_band' }, price: 140, once: true })).toBe(140);
  });
});

describe('the camp', () => {
  const funded = (gold = 2000): Campaign => {
    const c = newCampaign();
    return { ...c, party: c.party.map((h) => ({ ...h, gold })) };
  };
  const at = (c: Campaign, cls: HeroClass) => c.party.find((h) => h.cls === cls)!;
  const won = (c: Campaign): Campaign => finishQuest(c, { ...createGame(LANTERNS, c.party, 1), phase: 'won' }, 0);

  it('has the same stock however often it is looked at, and a new one after each quest won', () => {
    const c = funded();
    for (const trader of TRADER_IDS) {
      expect(campStock(c, trader, 1)).toEqual(campStock(c, trader, 1));
      const seen = new Set<string>();
      let later = c;
      for (let i = 0; i < 4; i++) {
        seen.add(findsIn(campStock(later, trader, 1)).join());
        later = won(later);
      }
      // (two draws of a few finds may happen to be the same)
      expect(seen.size, trader).toBeGreaterThan(2);
    }
    // a quest lost changes nothing
    expect(finishQuest(c, { ...createGame(LANTERNS, c.party, 1), phase: 'lost' }, 0).market).toEqual(c.market);
  });

  it('a find is sold once, until the traders restock; items never run out', () => {
    let c = funded();
    const [o, ...rest] = campStock(c, 'jeweller', 1);
    const { find } = o.goods as { find: FindId };
    c = campBuy(c, 'ranger', o);
    expect(at(c, 'ranger').gold).toBe(2000 - o.price);
    expect(sellable({ ...at(c, 'ranger'), finds: { ...at(c, 'ranger').finds, spare: [find], worn: {} } })).toEqual([{ goods: { find }, n: 1 }]);
    expect(campStock(c, 'jeweller', 1)).toEqual(rest);
    // sold back, it does not return to the counter
    expect(campStock(campSell(c, 'ranger', 'jeweller', { find }), 'jeweller', 1)).toEqual(rest);
    const draught = campStock(c, 'apothecary', 1).find((x) => 'item' in x.goods && x.goods.item === 'draught')!;
    const had = at(c, 'ranger').draughts;
    c = campBuy(campBuy(c, 'ranger', draught), 'ranger', draught);
    expect(at(c, 'ranger').draughts).toBe(had + 2);
    expect(campStock(c, 'apothecary', 1)).toContainEqual(draught);
    expect(won(c).market).toEqual({ visit: c.market.visit + 1, sold: [] });
  });

  it('has one bargain after the first victory, in reach of a first purse and worth no profit', () => {
    const bargain = (c: Campaign) => TRADER_IDS.flatMap((trader) => campStock(c, trader, 0).filter((o) => bargainOf(o) > 0));
    const first = funded(BARGAIN.price);
    expect(bargain(first)).toEqual([]);
    const c = { ...first, market: { visit: 1, sold: [] } };
    const [o, ...more] = bargain(c);
    expect(more).toEqual([]);
    expect(o.price).toBeLessThanOrEqual(sellPrice(at(c, 'ranger'), BARGAIN.trader, o.goods));
    expect(buyError({ ...at(c, 'ranger'), gold: BARGAIN.price - 1 }, o)).toBe('shop.tooPoor');
    const next = campBuy(c, 'ranger', o);
    expect(at(next, 'ranger')).toMatchObject({ gold: 0, draughts: at(c, 'ranger').draughts + 1 });
    expect(bargain(next)).toEqual([]);
    expect(bargain({ ...c, market: { visit: 2, sold: [] } })).toEqual([]);
  });

  it('refuses a purse too light and gear the class may not wear; the campaign it was given is left alone', () => {
    const poor = funded(0);
    for (const trader of TRADER_IDS) for (const o of campStock(poor, trader, 0)) expect(campBuy(poor, 'arcanist', o)).toBe(poor);
    const c = funded();
    const sword = campStock(c, 'smith', 0).find((x) => 'item' in x.goods && x.goods.item === 'broadsword')!;
    expect(buyError(at(c, 'arcanist'), sword)).toBe('shop.forbidden');
    expect(campBuy(c, 'arcanist', sword)).toBe(c);
    const before = JSON.stringify(c);
    const next = campBuy(c, 'sellsword', sword);
    campSell(next, 'sellsword', 'smith', { item: 'broadsword' });
    expect(JSON.stringify(c)).toBe(before);
    expect(at(next, 'sellsword').equipment.weapon).toBe('broadsword');
  });

  it('a find bought goes on at once, unless it would take the place of an Armory piece', () => {
    const buyOne = (c: Campaign, find: FindId) => at(campBuy(c, 'sellsword', { goods: { find }, price: 100, once: true, key: `x:${find}` }), 'sellsword').finds;
    expect(buyOne(funded(), 'oxblood_band')).toMatchObject({ worn: { ring: 'oxblood_band' }, spare: [] });
    expect(buyOne(funded(), 'cellar_fang')).toMatchObject({ worn: { weapon: 'cellar_fang' }, spare: [] });
    const c = funded();
    const armed = { ...c, party: c.party.map((h) => ({ ...h, equipment: { weapon: 'broadsword' as const } })) };
    expect(buyOne(armed, 'cellar_fang')).toMatchObject({ worn: {}, spare: ['cellar_fang'] });
  });
});

describe('a trader on a quest’s map', () => {
  // the first room of the lanterns' quest has an apothecary and a jeweller in it
  const free = (() => {
    const s = sandbox(LANTERNS);
    const b = boardOfState(s);
    const taken = (x: number, y: number) => s.heroes.some((h) => Math.abs(h.x - x) + Math.abs(h.y - y) <= 1) || LANTERNS.terrain!.some((t) => x >= t.x && x < t.x + (t.w ?? 1) && y >= t.y && y < t.y + (t.h ?? 1)) || LANTERNS.monsters.some((m) => m.x === x && m.y === y) || LANTERNS.traps.some((t) => t.x === x && t.y === y);
    const out: Array<[number, number]> = [];
    for (let y = 1; y < b.h - 1; y++)
      for (let x = 1; x < b.w - 1; x++) {
        const around = [0, 1, 2, 3].filter((d) => isFree(s, b, x + DX[d], y + DY[d]) && touching(s, b, x, y, x + DX[d], y + DY[d]));
        if (b.region[y * b.w + x] > 0 && isFree(s, b, x, y) && !taken(x, y) && around.length >= 3 && out.every(([ox, oy]) => Math.abs(ox - x) + Math.abs(oy - y) > 3)) out.push([x, y]);
      }
    return out;
  })();
  const QUEST: QuestDef = {
    ...LANTERNS,
    id: 'trade_test',
    traders: [
      { trader: 'apothecary', x: free[0][0], y: free[0][1] },
      { trader: 'jeweller', x: free[1][0], y: free[1][1] },
    ],
  };
  registerCustomQuest(QUEST);

  /** A game with the ranger next to trader `k`, and gold for all. */
  function met(k = 0, seed = 1): GameState {
    const s = sandbox(QUEST, seed);
    for (const h of s.heroes) h.gold = 1000;
    const { x, y } = s.traders[k];
    const b = boardOfState(s);
    const d = [0, 1, 2, 3].find((n) => isFree(s, b, x + DX[n], y + DY[n]) && touching(s, b, x, y, x + DX[n], y + DY[n]))!;
    place(s, 'ranger', x + DX[d], y + DY[d]);
    return s;
  }

  it('is a valid quest; they fill their tile, and their stock is drawn anew each game', () => {
    expect(validateQuest(QUEST)).toEqual([]);
    const s = met();
    expect(s.traders.map((t) => [t.id, t.trader])).toEqual([['v1', 'apothecary'], ['v2', 'jeweller']]);
    const b = boardOfState(s);
    for (const t of s.traders) expect(standable(s, b, t.y * b.w + t.x)).toBe(false);
    Object.assign(hero(s, 'ranger').turn, { rolled: 9, moveLeft: 9 });
    const walk = reachable(s, 'ranger');
    expect(walk.size).toBeGreaterThan(3);
    for (const t of s.traders) expect(walk.has(t.y * b.w + t.x)).toBe(false);
    expect(met(0, 1).traders).toEqual(s.traders);
    expect(new Set([1, 2, 3, 4, 5].map((seed) => findsIn(met(0, seed).traders[0].stock).join())).size).toBe(5);
  });

  it('trades with who stands next to them, and nobody else', () => {
    const s = met();
    const b = boardOfState(s);
    expect(tradersNear(s, b, hero(s, 'ranger')).map((t) => t.id)).toEqual(['v1']);
    expect(tradersNear(s, b, hero(s, 'sellsword'))).toEqual([]);
    const refused = [
      { a: 'buy', hero: 'sellsword', trader: 'v1', offer: 0 },
      { a: 'buy', hero: 'ranger', trader: 'v2', offer: 0 },
      { a: 'buy', hero: 'ranger', trader: 'v9', offer: 0 },
      { a: 'buy', hero: 'ranger', trader: 'v1', offer: 99 },
      { a: 'sell', hero: 'sellsword', trader: 'v1', goods: { item: 'draught' } },
    ] as const;
    for (const act of refused) expect(step(s, act).error, JSON.stringify(act)).toBe('err.noTrader');
    expect(step(s, { a: 'sell', hero: 'ranger', trader: 'v1', goods: { valuable: 'garnet' } }).error).toBe('err.noFind');
    // the fallen and those who left trade no more
    for (const gone of [{ alive: false }, { escaped: true }]) {
      const t = structuredClone(s);
      Object.assign(hero(t, 'ranger'), gone);
      expect(step(t, { a: 'buy', hero: 'ranger', trader: 'v1', offer: 0 }).error).toBe('err.noTrader');
    }
    const broke = structuredClone(s);
    hero(broke, 'ranger').gold = 0;
    broke.traders[0].stock.forEach((_, offer) => expect(step(broke, { a: 'buy', hero: 'ranger', trader: 'v1', offer }).error).toBe('shop.tooPoor'));
  });

  it('takes no action and any hero’s turn: the item in the pack, the gold gone', () => {
    const s = met();
    s.active = 'sellsword';
    const { price } = s.traders[0].stock[0];
    const before = structuredClone(s);
    const r = ok(s, { a: 'buy', hero: 'ranger', trader: 'v1', offer: 0 });
    expect(s).toEqual(before);
    expect(of(r.events, 'trade')).toEqual([{ t: 'trade', hero: 'ranger', trader: 'v1', goods: { item: 'draught' }, gold: price }]);
    expect(hero(r.state, 'ranger')).toMatchObject({ gold: 1000 - price, draughts: hero(s, 'ranger').draughts + 1 });
    expect(hero(r.state, 'ranger').turn).toEqual(hero(s, 'ranger').turn);
    // as often as asked
    expect(r.state.traders).toEqual(s.traders);
    const back = ok(r.state, { a: 'sell', hero: 'ranger', trader: 'v1', goods: { item: 'draught' } });
    expect(of(back.events, 'trade')[0]).toMatchObject({ sold: true, gold: Math.floor(price * TRADE.known) });
    expect(hero(back.state, 'ranger').gold).toBe(1000 - price + Math.floor(price * TRADE.known));
  });

  it('sells a find once, worn at once with its powers; the state stays plain data', () => {
    const s = met(1);
    const at = s.traders[1].stock.findIndex((o) => 'find' in o.goods);
    const o = s.traders[1].stock[at];
    const { find } = o.goods as { find: FindId };
    const r = ok(s, { a: 'buy', hero: 'ranger', trader: 'v2', offer: at });
    expect(s.traders[1].stock).toHaveLength(TRADERS.jeweller.finds);
    expect(r.state.traders[1].stock).toEqual(s.traders[1].stock.filter((x) => x !== o));
    expect(of(r.events, 'findGain')).toEqual([{ t: 'findGain', hero: 'ranger', id: find }]);
    expect(hero(r.state, 'ranger').gold).toBe(1000 - o.price);
    expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);
    // a ring of more Body gives it when it is put on
    const t = met(1);
    t.traders[1].stock = [{ goods: { find: 'oxblood_band' }, price: 10, once: true }];
    const { maxBody } = hero(t, 'ranger');
    const worn = ok(t, { a: 'buy', hero: 'ranger', trader: 'v2', offer: 0 }).state;
    expect(hero(worn, 'ranger')).toMatchObject({ maxBody: maxBody + 1, finds: { worn: { ring: 'oxblood_band' } } });
    // worn, it is not for sale; taken off, it is
    const ring = { a: 'sell', hero: 'ranger', trader: 'v2', goods: { find: 'oxblood_band' } } as const;
    expect(step(worn, ring).error).toBe('err.noFind');
    const off = ok(ok(worn, { a: 'shedFind', hero: 'ranger', slot: 'ring' }).state, ring).state;
    expect(hero(off, 'ranger')).toMatchObject({ maxBody, finds: { worn: {}, spare: [] } });
  });

  it('the validator wants a known one, on a free tile the heroes can reach', () => {
    const bad = (patch: object) => validateQuest({ ...QUEST, traders: [{ ...QUEST.traders![0], ...patch }] }).join('\n');
    expect(bad({ trader: 'baker' })).toMatch(/unknown trader baker/);
    expect(bad({ x: 0, y: 0 })).toMatch(/trader apothecary at \(0,0\) is not on a floor tile/);
    const [x, y] = QUEST.start[0];
    expect(bad({ x, y })).toMatch(/trader apothecary at .* overlaps start 1/);
    const c = QUEST.chests[0];
    expect(bad({ x: c.x, y: c.y })).toMatch(/overlaps chest/);
    // walled in by chasms
    const { x: tx, y: ty } = QUEST.traders![0];
    const walled = { ...QUEST, traders: [QUEST.traders![0]], terrain: [0, 1, 2, 3].map((d) => ({ type: 'chasm' as const, x: tx + DX[d], y: ty + DY[d] })) };
    expect(validateQuest(walled)).toContain('trader apothecary cannot be reached');
  });

  it('the validator knows the habitats, depths, prizes, finds and kinds there are', () => {
    const q = (patch: object) => validateQuest({ ...LANTERNS, ...patch } as QuestDef);
    expect(q({ habitats: ['webs'], depth: 2, prize: 'random' })).toEqual([]);
    expect(q({ prize: RUNE })).toEqual([]);
    expect(q({ habitats: ['bakery'] })).toContain('unknown habitat bakery');
    for (const depth of [-1, 3, 0.5]) expect(q({ depth })).toContain(`depth ${depth} is not 0 to 2`);
    expect(q({ prize: 'cake' })).toContain('unknown prize cake');
    expect(q({ wanderer: 'baker' })).toContain('unknown monster kind baker');
    const chest = (patch: object) => q({ chests: LANTERNS.chests.map((c, i) => (i === 0 ? { ...c, ...patch } : c)) }).join('\n');
    expect(chest({ kind: 'strongbox', locked: true, valuables: ['garnet'], finds: ['oxblood_band'] })).toBe('');
    expect(chest({ kind: 'rack', gear: true, bounty: true })).toBe('');
    expect(chest({ kind: 'crate' })).toMatch(/unknown kind crate/);
    expect(chest({ finds: ['cake'] })).toMatch(/unknown find cake/);
    expect(chest({ valuables: ['ruby'] })).toMatch(/unknown valuable ruby/);
    expect(chest({ kind: 'strongbox' })).toMatch(/only a strongbox is locked, and it always is/);
    expect(chest({ gear: true })).toMatch(/only a weapon rack holds gear/);
  });
});
