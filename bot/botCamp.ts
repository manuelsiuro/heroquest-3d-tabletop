// What the scripted party (./bot.ts) makes of its gear, finds and gold: who wears what, what is
// sold, what is bought from the traders. At the camp between two quests, and with the traders met
// in one. It plays as a sensible player would: no hoarding, no peeking at stock not drawn yet.

import { FINDS, type FindId } from '../src/content/finds/finds';
import { gradeOf } from '../src/content/finds/grades';
import { isRelic } from '../src/content/finds/legends';
import { FIND_SLOTS, slotOf, type UseStep } from '../src/content/finds/powers';
import { SET_IDS, setOf, setRule } from '../src/content/finds/sets';
import { findsHeld } from '../src/content/finds/sum';
import { ITEMS } from '../src/content/items';
import { ORDERS, orderPrice, type OrderId } from '../src/content/orders';
import { TRADER_IDS, type TraderId } from '../src/content/traders';
import { WOUND_HEAL_COST } from '../src/content/difficulty';
import { ROAD_OPTIONS } from '../src/content/road';
import { bless, campDepth, canBless, campGive, campWear, choose, forgeUpgrade, healWound, transferGold, type Campaign } from '../src/engine/campaign';
import { nextChoice } from '../src/engine/growth';
import { cannotChoose, chooseRoad } from '../src/engine/road';
import { isRune, wearable } from '../src/engine/finds/carry';
import { linkSets } from '../src/engine/finds/sets';
import { bestFor, wearGain, wearing, worth } from '../src/engine/finds/worth';
import { canForge, forgeCost, forged, unequip, wearFree, type ForgeKind, type GearSlot } from '../src/engine/gear';
import { bargainOf, campBuy, campSell, campStock, offerCost, sellable, sellPrice, type CampOffer } from '../src/engine/market';
import { breakable, breakDown, cannotOrder, fillOrder, needsOf, openOrders, pouchOf } from '../src/engine/orders';
import type { ConsumableId, Goods, HeroClass, PartyHero, RiseStat, TalentId } from '../src/engine/types';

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

/** What hero h gains by an offer worn at once (consumables: nothing). */
export function offerGain(h: PartyHero, goods: Goods): number {
  if ('valuable' in goods) return 0;
  if ('find' in goods) return wearGain(h, goods.find);
  const def = ITEMS[goods.item];
  if (def.slot === 'consumable' || def.forbidden?.includes(h.cls)) return 0;
  return worth(wearFree(h, goods.item)) - worth(h);
}

export const worthIt = (gain: number, cost: number): boolean => gain > 0.3 && gain >= cost * WORTH_PER_GOLD;

const gold = (c: Campaign) => c.party.reduce((n, h) => n + h.gold, 0);
const heroOf = (c: Campaign, cls: HeroClass) => c.party.find((h) => h.cls === cls)!;

/** The company pays together: hero `cls` is lent what is missing. */
function lend(c: Campaign, cls: HeroClass, cost: number): Campaign {
  for (const h of c.party) {
    const missing = cost - heroOf(c, cls).gold;
    if (missing > 0 && h.cls !== cls) c = transferGold(c, h.cls, cls, missing);
  }
  return c;
}

export interface CampLog {
  /** Gold from sales, and spent by what it went on. */
  sold: number;
  gear: number;
  finds: number;
  supplies: number;
}
export const noLog = (): CampLog => ({ sold: 0, gear: 0, finds: 0, supplies: 0 });

/** Everybody wears what suits them best. */
function dress(c: Campaign): Campaign {
  for (let k = 0; k < MOST_CHANGES; k++) {
    const w = bestWear(c.party);
    if (!w) break;
    c = campWear(campGive(c, w.from, w.to, w.find), w.to, w.find);
  }
  return c;
}

type Purchase = { cls: HeroClass; gain: number; cost: number; make: (c: Campaign) => Campaign; kind: 'gear' | 'finds' };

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
function breakForOrders(c: Campaign, traders: TraderId[]): Campaign {
  for (;;) {
    const short = hunted(c, traders).some((id) => needsOf(id, pouchOf(c).held).some((x) => x.have < x.need) && orderPrice(id) <= gold(c) && worthIt(bestFor(c.party, id).gain, orderPrice(id)));
    const spare = !short ? [] : c.party.flatMap((h) => useless(h, c.party).flatMap((g) => ('find' in g && breakable(h).includes(g.find) ? [{ cls: h.cls, id: g.find }] : [])));
    if (!spare.length) return c;
    const { cls, id } = spare.reduce((a, b) => (gradeOf(b.id) < gradeOf(a.id) ? b : a));
    c = breakDown(c, cls, id);
  }
}

/** Everything on offer that makes a hero better. */
function wares(c: Campaign, { traders, depth, forge }: Stop): Purchase[] {
  const out: Purchase[] = [];
  const offers: CampOffer[] = traders.flatMap((t) => campStock(c, t, depth));
  for (const h of c.party) {
    for (const o of offers) {
      const gain = offerGain(h, o.goods);
      if (gain > 0) out.push({ cls: h.cls, gain, cost: offerCost(h, o), kind: 'find' in o.goods ? 'finds' : 'gear', make: (cc) => campBuy(cc, h.cls, o) });
    }
    for (const kind of !forge ? [] : (['weaponRune', 'armorRune', 'focus'] as ForgeKind[])) {
      if (canForge({ ...h, gold: 1e6 }, kind)) continue;
      const gain = worth(forged(h, kind)) - worth(h);
      out.push({ cls: h.cls, gain, cost: forgeCost(h, kind), kind: 'gear', make: (cc) => forgeUpgrade(cc, h.cls, kind) });
    }
  }
  for (const id of hunted(c, traders)) {
    const { cls, gain } = bestFor(c.party, id);
    if (gain > 0 && !cannotOrder(c, id)) out.push({ cls, gain, cost: orderPrice(id), kind: 'finds', make: (cc) => fillOrder(cc, id, cls) });
  }
  return out;
}

/** Draughts each hero sets out with once the company can pay for them, by the quests won (a company that set out again knows better than to go without). */
const draughtsFor = ({ cycle, completed: { length: won } }: Campaign): number => (cycle ? 2 : won < 2 ? 0 : won < 6 ? 1 : 2);

/** One stay at the camp (or another stop): dress, break down or sell what is of no use, buy (or have made) what helps most for its price, then supplies. */
export function campTurn(c: Campaign, log: CampLog = noLog(), stop: Stop = { traders: CAMP, depth: campDepth(c), forge: true }): Campaign {
  const sell = () => {
    const before = gold(c);
    c = dress(c);
    if (stop.traders.includes('smith')) c = breakForOrders(c, stop.traders);
    for (const h of c.party)
      for (const goods of useless(h, c.party)) {
        const best = stop.traders.reduce((a, t) => (sellPrice(h, t, goods) > sellPrice(h, a, goods) ? t : a));
        c = campSell(c, h.cls, best, goods);
      }
    log.sold += gold(c) - before;
  };
  sell();
  for (;;) {
    const purse = gold(c);
    const best = wares(c, stop)
      .filter((p) => p.cost <= purse && worthIt(p.gain, p.cost))
      .sort((a, b) => b.gain / Math.max(20, b.cost) - a.gain / Math.max(20, a.cost))[0];
    if (!best) break;
    c = best.make(lend(c, best.cls, best.cost));
    log[best.kind] += purse - gold(c);
    sell();
  }
  const drink = (item: ConsumableId, wanted: (h: PartyHero) => boolean) => {
    for (const { cls } of c.party) {
      // (looked for anew each time: under the Oath of the Cup a trader has one only)
      const offers = stop.traders.flatMap((t) => campStock(c, t, stop.depth)).filter((o) => 'item' in o.goods && o.goods.item === item && !bargainOf(o));
      if (!offers.length || !wanted(heroOf(c, cls)) || gold(c) < offers[0].price) continue;
      c = campBuy(lend(c, cls, offers[0].price), cls, offers[0]);
      log.supplies += offers[0].price;
    }
  };
  // the first victory's bargain, for whoever has the fewest
  const cheap = stop.traders.flatMap((t) => campStock(c, t, stop.depth)).find((o) => bargainOf(o) > 0);
  if (cheap && gold(c) >= cheap.price) {
    const { cls } = c.party.reduce((a, h) => (h.draughts < a.draughts ? h : a));
    c = campBuy(lend(c, cls, cheap.price), cls, cheap);
    log.supplies += cheap.price;
  }
  for (let k = 1; k <= draughtsFor(c); k++) drink('draught', (h) => h.draughts < k);
  // a vial for each caster, where they are sold
  if (draughtsFor(c)) drink('mana_vial', (h) => h.schools.length > 0 && !h.belt.mana_vial);
  return c;
}

/** What the bot makes of a hero's levels: the talents, best first (a capstone waits for its path), and the stats in turn. */
export interface Build {
  talents: TalentId[];
  rises: RiseStat[];
}
export const BUILDS: Record<HeroClass, Build> = {
  sellsword: { talents: ['blood_rush', 'first_blood', 'reaping', 'hard_edge', 'iron_hide', 'last_stand', 'hold_the_line'], rises: ['body', 'body', 'body', 'move', 'move', 'mind', 'mind', 'mind'] },
  runesmith: { talents: ['stoneward', 'field_medic', 'living_wall', 'wide_aegis', 'grudge', 'rune_breaker', 'cracked_plate'], rises: ['body', 'move', 'body', 'move', 'body', 'mind', 'mind', 'mind'] },
  ranger: { talents: ['keen_eye', 'needle_point', 'second_arrow', 'steady_aim', 'fleetfoot', 'barbed_shot', 'pathfinder'], rises: ['body', 'body', 'move', 'body', 'mind', 'move', 'mind', 'mind'] },
  arcanist: { talents: ['deep_well', 'afterburn', 'wildfire', 'cinder_step', 'echo', 'ash_robe', 'heavy_words'], rises: ['mind', 'body', 'mind', 'body', 'mind', 'body', 'move', 'move'] },
};
/** A blessing is bought once the company has this much left over. */
const BLESSING_PURSE = 500;

/** Every choice the levels left waiting, made as the hero's build has it. */
export function makeChoices(c: Campaign, builds: Record<HeroClass, Build> = BUILDS): Campaign {
  for (const { cls } of c.party)
    for (let next = nextChoice(heroOf(c, cls)); next; next = nextChoice(heroOf(c, cls))) {
      const { rises = [] } = heroOf(c, cls);
      const { talents, rises: wanted } = builds[cls];
      const gain = next.kind === 'talent' ? talents.find((id) => next!.options.some((o) => o === id)) : wanted.find((st, i) => i >= rises.length && next!.options.some((o) => o === st));
      c = choose(c, cls, gain ?? next.options[0]);
    }
  return c;
}

/** Between two quests: the road (the first thing the company can afford), the levels' choices, the market, and a blessing with gold to spare. `depth`: how deep the camp is stocked, for a campaign other than the game's. */
export function betweenQuests(c: Campaign, log: CampLog = noLog(), depth = campDepth(c)): Campaign {
  if (c.road) c = chooseRoad(c, ROAD_OPTIONS.find((o) => !cannotChoose(c, c.road!, o)) ?? null).campaign;
  c = makeChoices(c);
  for (const h of c.party) while (heroOf(c, h.cls).wounds && gold(c) >= WOUND_HEAL_COST) c = healWound(lend(c, h.cls, WOUND_HEAL_COST), h.cls);
  c = campTurn(c, log, { traders: CAMP, depth, forge: true });
  return !canBless(c, 'vigour') && gold(c) >= BLESSING_PURSE ? bless(c, 'vigour') : c;
}

/**
 * The camp of a player who makes little of it: no choice of a level, no find bought, changed or made to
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
