// What the scripted party (./bot.ts) makes of its gear, finds and gold: who wears what, what is
// sold, what is bought from the traders. At the camp between two quests, and with the traders met
// in one. It plays as a sensible player would: no hoarding, no peeking at stock not drawn yet.

import { FINDS, type FindId } from '../src/content/finds/finds';
import { gradeOf } from '../src/content/finds/grades';
import { isRelic } from '../src/content/finds/legends';
import { FIND_SLOTS, slotOf, type UseStep } from '../src/content/finds/powers';
import { SET_IDS, setOf, setRule } from '../src/content/finds/sets';
import { findsHeld } from '../src/content/finds/sum';
import { ADVICE, type Build } from '../src/content/growth';
import { ITEMS } from '../src/content/items';
import { ORDERS, orderPrice, type OrderId } from '../src/content/orders';
import { TRADER_IDS, type TraderId } from '../src/content/traders';
import { WOUND_HEAL_COST } from '../src/content/difficulty';
import { ROAD_OPTIONS } from '../src/content/road';
import type { CampAction } from '../src/engine/camp/actions';
import { campStep } from '../src/engine/camp/step';
import { campDepth, canBless, cannotForge, healWound, type Campaign } from '../src/engine/campaign';
import { advised, nextChoice } from '../src/engine/growth';
import { cannotChoose, chooseRoad } from '../src/engine/road';
import { isRune, wearable } from '../src/engine/finds/carry';
import { linkSets } from '../src/engine/finds/sets';
import { bestFor, wearGain, wearing, worth } from '../src/engine/finds/worth';
import { forgeCost, forged, unequip, wearFree, type ForgeKind, type GearSlot } from '../src/engine/gear';
import { bargainOf, campBuy, campSell, campStock, offerCost, sellable, sellPrice, type CampOffer } from '../src/engine/market';
import { breakable, cannotOrder, needsOf, openOrders, pouchOf } from '../src/engine/orders';
import type { ConsumableId, Goods, HeroClass, PartyHero } from '../src/engine/types';

/** The traders who stay at the camp. */
const CAMP: TraderId[] = TRADER_IDS.filter((id) => id !== 'peddler');

/** Changes of gear at one go, at most: two pieces of a set go on one after the other, the first perhaps for the worse. */
export const MOST_CHANGES = 80;

interface Move {
  from: HeroClass;
  to: HeroClass;
  find: FindId;
}

/** The change of hands that helps most: a carried find somebody is better off wearing. Null when none is. */
export function bestWear(party: readonly PartyHero[]): Move | null {
  let best: Move | null = null;
  let most = 0.01;
  const base = new Map(party.map((h) => [h.cls, worth(h)]));
  for (const from of party)
    for (const find of new Set(from.finds.spare))
      for (const to of party) {
        if (!wearable(to.cls, find) || (from !== to && isRune(find))) continue;
        const dressed = wearing(to, find, from);
        // (a shared set is worth something to the others too)
        const gain = shares(to, dressed) ? partyGain(party, [{ from: from.cls, to: to.cls, find }]) : worth(dressed) - base.get(to.cls)!;
        if (gain > most) {
          most = gain;
          best = { from: from.cls, to: to.cls, find };
        }
      }
  return pairOf(party, most) ?? best;
}

const sharedWorn = ({ finds }: PartyHero): string => Object.values(finds.worn).filter((id) => SHARED.has(id)).join();
const SHARED: ReadonlySet<FindId> = new Set(SET_IDS.map(setRule).flatMap((s) => (s.shared ? s.pieces : [])));
const shares = (a: PartyHero, b: PartyHero): boolean => sharedWorn(a) !== sharedWorn(b);

/** What the whole company gains by some changes of gear. */
function partyGain(party: readonly PartyHero[], moves: readonly Move[]): number {
  const all = (p: readonly PartyHero[]) => p.reduce((n, h) => n + worth(h), 0);
  const next = party.map((h) => ({ ...h, finds: { ...h.finds } }));
  for (const { from, to, find } of moves) {
    const i = next.findIndex((h) => h.cls === to);
    next[i] = wearing(next[i], find, party.find((h) => h.cls === from));
  }
  linkSets(next);
  return all(next) - all(party);
}

/** Two pieces of a set in the bags, that are worth more together than any one change: the first of the two to put on. */
function pairOf(party: readonly PartyHero[], most: number): Move | null {
  let best: Move | null = null;
  for (const set of SET_IDS) {
    const moves = setRule(set).pieces.flatMap((find) => party.filter((from) => from.finds.spare.includes(find)).flatMap((from) => party.filter((to) => wearable(to.cls, find)).map((to): Move => ({ from: from.cls, to: to.cls, find }))));
    for (const a of moves)
      for (const b of moves) {
        if (a.find >= b.find || (a.to !== b.to && !setRule(set).shared) || (a.to === b.to && slotOf(FINDS[a.find]) === slotOf(FINDS[b.find]))) continue;
        const gain = partyGain(party, [a, b]);
        if (gain <= most) continue;
        most = gain;
        best = a;
      }
  }
  return best;
}

/** The steps of used finds the bot knows how to play (see useSome in ./bot.ts): a find of others only is sold. */
const PLAYED: ReadonlySet<UseStep[0]> = new Set([
  'heal', 'healAll', 'might', 'mightAll', 'ward', 'wardAll', 'tide', 'gold', 'lore', 'manaAll', 'bolt', 'hurt', 'drain',
  'freeze', 'weaken', 'rend', 'betray', 'hurtAll', 'freezeAll', 'cowAll', 'banish', 'blast',
]);

/** What a hero has no use for: finds nobody is better off with (the party is dressed), valuables, and gear a find stands in for. */
export function useless(h: PartyHero, party: readonly PartyHero[] = [h]): Goods[] {
  const out: Goods[] = [];
  const held = new Set(party.flatMap(findsHeld));
  // a relic, and a set begun, may be of use yet
  const kept = (id: FindId) => isRelic(id) || Boolean(setOf(id) && setRule(setOf(id)!).pieces.filter((p) => held.has(p)).length >= 2);
  const now = worth(h);
  for (const { goods, n } of sellable(h)) {
    let sell = false;
    if ('valuable' in goods) sell = true;
    else if ('find' in goods) {
      const r = FINDS[goods.find];
      sell = r.kind === 'use' ? !r.use.steps.some((st) => PLAYED.has(st[0])) : !kept(goods.find);
    } else {
      const { slot } = ITEMS[goods.item];
      sell = slot !== 'consumable' && worth(unequip(h, slot as GearSlot)) >= now;
    }
    if (sell) for (let k = 0; k < n; k++) out.push(goods);
  }
  return out;
}

/** Points of worth a coin must buy for the bot to part with it. */
const WORTH_PER_GOLD = 0.004;
/** The share of a purse that is spent without counting. */
const EASY_SHARE = 0.33;

/** What hero h gains by an offer worn at once (consumables: nothing). */
export function offerGain(h: PartyHero, goods: Goods): number {
  if ('valuable' in goods) return 0;
  if ('find' in goods) return wearGain(h, goods.find);
  const def = ITEMS[goods.item];
  if (def.slot === 'consumable' || def.forbidden?.includes(h.cls)) return 0;
  return worth(wearFree(h, goods.item)) - worth(h);
}

export const worthIt = (gain: number, cost: number, purse = 0): boolean => gain > 0.3 && gain >= (cost - purse * EASY_SHARE) * WORTH_PER_GOLD;

const gold = (c: Campaign) => c.party.reduce((n, h) => n + h.gold, 0);
const heroOf = (c: Campaign, cls: HeroClass) => c.party.find((h) => h.cls === cls)!;

/** Does an action, and writes it down for whoever wants to do the same (a table of players: ./botTable.ts). */
function go(c: Campaign, a: CampAction, { did }: CampLog): Campaign {
  const { campaign } = campStep(c, a);
  if (campaign !== c) did?.push(a);
  return campaign;
}

/** The company pays together: hero `cls` is lent what is missing. */
function lend(c: Campaign, cls: HeroClass, cost: number, log: CampLog): Campaign {
  for (const h of c.party) {
    const missing = cost - heroOf(c, cls).gold;
    if (missing > 0 && h.cls !== cls) c = go(c, { t: 'giveGold', hero: h.cls, to: cls, n: missing }, log);
  }
  return c;
}

export interface CampLog {
  /** Gold from sales, and spent by what it went on. */
  sold: number;
  gear: number;
  finds: number;
  supplies: number;
  /** What was done, one after the other (when asked for). */
  did?: CampAction[];
}
export const noLog = (): CampLog => ({ sold: 0, gear: 0, finds: 0, supplies: 0 });

/** Everybody wears what suits them best. */
function dress(c: Campaign, log: CampLog): Campaign {
  for (let k = 0; k < MOST_CHANGES; k++) {
    const w = bestWear(c.party);
    if (!w) break;
    c = go(go(c, { t: 'give', hero: w.from, to: w.to, id: w.find }, log), { t: 'wear', hero: w.to, id: w.find }, log);
  }
  return c;
}

type Purchase = { cls: HeroClass; gain: number; cost: number; make: CampAction; kind: 'gear' | 'finds' };

/** Where the company trades: the camp's traders, or the peddler at a delve's stair; how deep they are stocked; whether there is a forge. */
export interface Stop {
  traders: TraderId[];
  depth: number;
  forge: boolean;
}

/** The orders this stop's traders take now, whose trophies are all there. */
const hunted = (c: Campaign, traders: TraderId[]): OrderId[] =>
  openOrders(c).filter((id) => traders.includes(ORDERS[id].trader) && needsOf(id, pouchOf(c).held).every((x) => x.part === 'fitting' || x.have >= x.need));

/** Finds of no use are broken down, the plainest first, as long as an order worth its gold lacks nothing but fittings. */
function breakForOrders(c: Campaign, traders: TraderId[], log: CampLog): Campaign {
  for (;;) {
    const short = hunted(c, traders).some((id) => needsOf(id, pouchOf(c).held).some((x) => x.have < x.need) && orderPrice(id) <= gold(c) && worthIt(bestFor(c.party, id).gain, orderPrice(id), gold(c)));
    const spare = !short ? [] : c.party.flatMap((h) => useless(h, c.party).flatMap((g) => ('find' in g && breakable(h).includes(g.find) ? [{ cls: h.cls, id: g.find }] : [])));
    if (!spare.length) return c;
    const { cls, id } = spare.reduce((a, b) => (gradeOf(b.id) < gradeOf(a.id) ? b : a));
    c = go(c, { t: 'breakDown', hero: cls, id }, log);
  }
}

/** Everything on offer that makes a hero better. */
function wares(c: Campaign, { traders, depth, forge }: Stop): Purchase[] {
  const out: Purchase[] = [];
  const offers = traders.flatMap((trader) => campStock(c, trader, depth).map((o) => ({ ...o, trader })));
  for (const h of c.party) {
    for (const o of offers) {
      const gain = offerGain(h, o.goods);
      if (gain > 0) out.push({ cls: h.cls, gain, cost: offerCost(h, o), kind: 'find' in o.goods ? 'finds' : 'gear', make: { t: 'buy', hero: h.cls, trader: o.trader, depth, key: o.key } });
    }
    for (const kind of !forge ? [] : (['weaponRune', 'armorRune', 'focus'] as ForgeKind[])) {
      if (cannotForge(c, { ...h, gold: 1e6 }, kind)) continue;
      const gain = worth(forged(h, kind)) - worth(h);
      out.push({ cls: h.cls, gain, cost: forgeCost(h, kind), kind: 'gear', make: { t: 'forge', hero: h.cls, kind } });
    }
  }
  for (const id of hunted(c, traders)) {
    const { cls, gain } = bestFor(c.party, id);
    if (gain > 0 && !cannotOrder(c, id)) out.push({ cls, gain, cost: orderPrice(id), kind: 'finds', make: { t: 'order', hero: cls, id } });
  }
  return out;
}

/** Draughts each hero sets out with once the company can pay for them, by the quests won (a company that set out again knows better than to go without). */
const draughtsFor = ({ cycle, completed: { length: won } }: Campaign): number => (cycle ? 2 : won < 2 ? 0 : won < 6 ? 1 : 2);

/** One stay at the camp (or another stop): dress, break down or sell what is of no use, buy (or have made) what helps most for its price, then supplies. */
export function campTurn(c: Campaign, log: CampLog = noLog(), stop: Stop = { traders: CAMP, depth: campDepth(c), forge: true }): Campaign {
  const sell = () => {
    const before = gold(c);
    c = dress(c, log);
    if (stop.traders.includes('smith')) c = breakForOrders(c, stop.traders, log);
    for (const h of c.party)
      for (const goods of useless(h, c.party)) {
        const best = stop.traders.reduce((a, t) => (sellPrice(h, t, goods) > sellPrice(h, a, goods) ? t : a));
        c = go(c, { t: 'sell', hero: h.cls, trader: best, goods }, log);
      }
    log.sold += gold(c) - before;
  };
  sell();
  for (;;) {
    const purse = gold(c);
    const best = wares(c, stop)
      .filter((p) => p.cost <= purse && worthIt(p.gain, p.cost, purse))
      .sort((a, b) => b.gain / Math.max(20, b.cost) - a.gain / Math.max(20, a.cost))[0];
    if (!best) break;
    c = go(lend(c, best.cls, best.cost, log), best.make, log);
    log[best.kind] += purse - gold(c);
    sell();
  }
  const stock = () => stop.traders.flatMap((trader) => campStock(c, trader, stop.depth).map((o) => ({ ...o, trader })));
  const buy = (hero: HeroClass, { trader, price, key }: CampOffer & { trader: TraderId }) => {
    c = go(lend(c, hero, price, log), { t: 'buy', hero, trader, depth: stop.depth, key }, log);
    log.supplies += price;
  };
  const drink = (item: ConsumableId, wanted: (h: PartyHero) => boolean) => {
    for (const { cls } of c.party) {
      // (looked for anew each time: under the Oath of the Cup a trader has one only)
      const offers = stock().filter((o) => 'item' in o.goods && o.goods.item === item && !bargainOf(o));
      if (!offers.length || !wanted(heroOf(c, cls)) || gold(c) < offers[0].price) continue;
      buy(cls, offers[0]);
    }
  };
  // the first victory's bargain, for whoever has the fewest
  const cheap = stock().find((o) => bargainOf(o) > 0);
  if (cheap && gold(c) >= cheap.price) {
    const { cls } = c.party.reduce((a, h) => (h.draughts < a.draughts ? h : a));
    buy(cls, cheap);
  }
  for (let k = 1; k <= draughtsFor(c); k++) drink('draught', (h) => h.draughts < k);
  // a vial for each caster, where they are sold
  if (draughtsFor(c)) drink('mana_vial', (h) => h.schools.length > 0 && !h.belt.mana_vial);
  return c;
}

/** A blessing is bought once the company has this much left over. */
const BLESSING_PURSE = 500;

/** Every choice the levels left waiting, made as advised. */
export function makeChoices(c: Campaign, builds: Record<HeroClass, Build> = ADVICE, log: CampLog = noLog()): Campaign {
  for (const { cls } of c.party)
    for (let next = nextChoice(heroOf(c, cls)); next; next = nextChoice(heroOf(c, cls))) {
      c = go(c, { t: 'choose', hero: cls, gain: advised(heroOf(c, cls), builds[cls])! }, log);
    }
  return c;
}

/** Between two quests: the road (the first thing the company can afford), the levels' choices, the market, and a blessing with gold to spare. `depth`: how deep the camp is stocked, for a campaign other than the game's. */
export function betweenQuests(c: Campaign, log: CampLog = noLog(), depth = campDepth(c)): Campaign {
  if (c.road) c = go(c, { t: 'road', choice: ROAD_OPTIONS.find((o) => !cannotChoose(c, c.road!, o)) ?? null }, log);
  c = makeChoices(c, ADVICE, log);
  for (const h of c.party) while (heroOf(c, h.cls).wounds && gold(c) >= WOUND_HEAL_COST) c = go(lend(c, h.cls, WOUND_HEAL_COST, log), { t: 'heal', hero: h.cls }, log);
  c = campTurn(c, log, { traders: CAMP, depth, forge: true });
  return !canBless(c, 'vigour') && gold(c) >= BLESSING_PURSE ? go(c, { t: 'bless', id: 'vigour' }, log) : c;
}

/**
 * The camp of a player who makes little of it: no choice of a level (their heroes make them alone, late), no find bought, changed or made to
 * order, no forge. They sell their valuables, buy plain gear better than what they have, and draughts.
 */
export function plainCamp(c: Campaign, log: CampLog = noLog()): Campaign {
  const depth = campDepth(c);
  if (c.road) c = chooseRoad(c, null).campaign;
  for (const { cls } of c.party) {
    const before = gold(c);
    for (const { goods, n } of sellable(heroOf(c, cls))) if ('valuable' in goods) for (let k = 0; k < n; k++) c = campSell(c, cls, 'jeweller', goods);
    log.sold += gold(c) - before;
    const gear = campStock(c, 'smith', depth).filter((o) => 'item' in o.goods);
    for (let k = 0; k < 4; k++) {
      const h = heroOf(c, cls);
      const [best] = gear.filter((o) => offerGain(h, o.goods) > 0.3 && offerCost(h, o) <= h.gold).sort((a, b) => offerGain(h, b.goods) - offerGain(h, a.goods));
      if (!best) break;
      const purse = gold(c);
      c = campBuy(c, cls, best);
      log.gear += purse - gold(c);
    }
    while (heroOf(c, cls).draughts < draughtsFor(c)) {
      const purse = gold(c);
      const offer = campStock(c, 'apothecary', depth).find((o) => 'item' in o.goods && o.goods.item === 'draught');
      if (offer) c = campBuy(c, cls, offer);
      if (gold(c) === purse) break;
      log.supplies += purse - gold(c);
    }
    while (heroOf(c, cls).wounds && heroOf(c, cls).gold >= WOUND_HEAL_COST) c = healWound(c, cls);
  }
  return c;
}

/** Every find the company has, worn or carried (a rune once), and how many it wears. */
export function findsOf(party: readonly PartyHero[]): { all: FindId[]; worn: FindId[] } {
  const all: FindId[] = [];
  const worn: FindId[] = [];
  const runes = new Set<FindId>();
  for (const { finds } of party) {
    for (const slot of FIND_SLOTS) if (finds.worn[slot] && !isRune(finds.worn[slot]!)) worn.push(finds.worn[slot]!);
    for (const id of [...Object.values(finds.worn), ...finds.spare, ...finds.pack.map((p) => p.id)]) if (isRune(id)) runes.add(id); else all.push(id);
  }
  return { all: [...all, ...runes], worn };
}
