// A scripted party that plays quests through the real rules, used to prove
// every quest can be won and to measure the difficulty curve.

import type { BlessingId } from '../src/content/blessings';
import { questById } from '../src/content/quests';
import type { Again } from '../src/content/reckoning';
import { tradeOf, TRADERS } from '../src/content/traders';
import { besideFoe } from '../src/engine/finds/blow';
import type { QuestBonds } from '../src/engine/bonds';
import { gainOptions, hasTalent, pendingPicks, statPicks } from '../src/engine/growth';
import { guardShoots } from '../src/engine/guard';
import { offerCost } from '../src/engine/market';
import { activeHero, adjacentDoors, attackTargets, boardOfState, canDrink, interactables, meleeTargets, monsterVisible, onBoard, rangedTargets, reachable, touching, visibleOf } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import { heroAtk } from '../src/engine/stats';
import { tradersNear } from '../src/engine/trade';
import { type Difficulty, type Gain, type GameState, GROWTH_STATS, type GrowthStat, type HeroClass, type HeroState, type PartyHero, type QuestDef } from '../src/engine/types';
import { drinkMana, standGuard, tryAction } from './actions';
import { bestWear, MOST_CHANGES, offerGain, useless, worthIt } from './botCamp';
import { unblockPrisoner, wayTo } from './doors';
import { goalFor } from './goals';
import kits from './kits.json';
import { dirTo, hazardsOn } from './plan';
import { dodge, markedNow, staysPut } from './omens';
import { act, type BotRun, moveTo } from './run';
import { heldExit, heldWarden, tideHighNow } from './sidequests';

/** A pending trinket offer: the bot takes the first one. */
function takeOffer(run: BotRun) {
  const o = run.state.offer;
  if (o && run.state.phase === 'heroes') act(run, { a: 'pick', trinket: o.options[0] });
}

/** The stats each class grows in a delve, by preference (it spreads its picks over them). */
const GROWTH_PLAN: Record<HeroClass, GrowthStat[]> = {
  sellsword: ['atk', 'def'],
  runesmith: ['def', 'atk'],
  ranger: ['atk', 'move'],
  arcanist: ['def', 'move'],
};

/** The bot's choice at a level: a talent whenever one is offered, else its least-picked favourite stat, else anything left. */
export function botGain(h: Pick<PartyHero, 'cls' | 'growth' | 'talents' | 'rises'>): Gain | null {
  const options = gainOptions(h);
  const talent = options.find((o) => !(GROWTH_STATS as readonly string[]).includes(o));
  if (talent) return talent;
  const liked = GROWTH_PLAN[h.cls].filter((st) => options.includes(st)).sort((a, c) => statPicks(h.growth, a) - statPicks(h.growth, c));
  return liked[0] ?? options[0] ?? null;
}

/** A delve hero's level choices waiting: the bot makes them all. */
function takeGrowth(run: BotRun) {
  for (const h of run.state.heroes) {
    for (let k = pendingPicks(h); k > 0 && h.alive && run.state.phase === 'heroes'; k--) {
      const gain = botGain(run.state.heroes.find((x) => x.id === h.id)!);
      if (!gain || !act(run, { a: 'grow', hero: h.id, gain })) break;
    }
  }
}

/**
 * The nearest loot pile (or skeleton's bones, to crush them) the hero can reach this turn,
 * when no foe is in sight (-1: none).
 */
function lootStep(s: GameState, h: HeroState): number {
  if (!s.loot.length && !s.bones.length) return -1;
  const b = boardOfState(s);
  const vis = visibleOf(s);
  if (s.monsters.some((m) => monsterVisible(s, vis, m))) return -1;
  const reach = reachable(s, h.id);
  const held = heldExit(s);
  let best = -1;
  let bestLen = 9999;
  for (const l of [...s.loot, ...s.bones]) {
    const i = l.y * b.w + l.x;
    const p = reach.get(i);
    // not over embers or a vent for a handful of coins
    if (p && p.length < bestLen && !hazardsOn(s, p) && !p.includes(held)) {
      best = i;
      bestLen = p.length;
    }
  }
  return best;
}

/** Walks onto a skeleton's bones within reach (not over hazards). True when it did. */
function toBones(run: BotRun): boolean {
  const s = run.state;
  const h = activeHero(s);
  if (!s.bones.length || !onBoard(h) || h.turn.moveLeft <= 0) return false;
  const b = boardOfState(s);
  const reach = reachable(s, h.id);
  const held = heldExit(s);
  const i = s.bones.map((o) => o.y * b.w + o.x).find((k) => reach.has(k) && !hazardsOn(s, reach.get(k)!) && !reach.get(k)!.includes(held));
  return i !== undefined && moveTo(run, i);
}

/** Everybody wears what suits them best of all the company carries (changing costs no action). */
function dressUp(run: BotRun) {
  if (run.plain) return;
  const bags = run.state.heroes.map((h) => (h.alive ? h.finds.spare.join() : '')).join('|');
  if (bags === run.bags) return;
  for (let k = 0; k < MOST_CHANGES; k++) {
    const w = bestWear(run.state.heroes.filter((h) => h.alive));
    if (!w) break;
    if (w.from !== w.to && !act(run, { a: 'giveFind', hero: w.from, to: w.to, find: w.find })) break;
    if (!act(run, { a: 'wearFind', hero: w.to, find: w.find })) break;
  }
  run.bags = run.state.heroes.map((h) => (h.alive ? h.finds.spare.join() : '')).join('|');
}

/** Beside a trader: sells what is of no use, buys what helps for its price, a draught for who has none. */
function trade(run: BotRun, who: HeroClass) {
  const me = () => run.state.heroes.find((h) => h.id === who)!;
  for (const { id } of tradersNear(run.state, boardOfState(run.state), me())) {
    const t = () => run.state.traders.find((x) => x.id === id)!;
    // a jeweller waits at the camp for the valuables a trader here pays less for
    for (const goods of run.plain ? [] : useless(me(), run.state.heroes)) if (TRADERS[t().trader].trades.includes(tradeOf(goods))) act(run, { a: 'sell', hero: who, trader: id, goods });
    while (!run.plain) {
      const h = me();
      const best = t()
        .stock.map((o, offer) => ({ offer, gain: offerGain(h, o.goods), cost: offerCost(h, o) }))
        .filter((o) => o.cost <= h.gold && worthIt(o.gain, o.cost))
        .sort((x, y) => y.gain - x.gain)[0];
      if (!best || !act(run, { a: 'buy', hero: who, trader: id, offer: best.offer })) break;
      dressUp(run);
    }
    const draught = t().stock.findIndex((o) => 'item' in o.goods && o.goods.item === 'draught');
    if (draught >= 0 && me().draughts === 0 && me().gold >= t().stock[draught].price) act(run, { a: 'buy', hero: who, trader: id, offer: draught });
  }
}

/** Of the tiles within reach beside a foe where an ally stands already, the nearest: a blow from there has a die more. -1: none. */
function sharedPlace(s: GameState, h: HeroState): number {
  const b = boardOfState(s);
  const vis = visibleOf(s);
  const spare = heldWarden(s)?.id;
  const held = heldExit(s);
  const foes = s.monsters.filter((m) => m.id !== spare && monsterVisible(s, vis, m) && besideFoe(s, h, m));
  if (!foes.length) return -1;
  const found = new Set(s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * b.w + t.x));
  let best = -1;
  let len = Infinity;
  for (const [i, walk] of reachable(s, h.id)) {
    if (walk.length >= len || found.has(i) || hazardsOn(s, walk) || walk.includes(held)) continue;
    if (!foes.some((m) => touching(s, b, i % b.w, Math.floor(i / b.w), m.x, m.y))) continue;
    best = i;
    len = walk.length;
  }
  return best;
}

/** How much of a blocked hero's way the others leave free. */
const WANTED_STEPS = 5;

/** Nobody did anything but roll and end their turn, two rounds long. */
function stalled({ actions }: BotRun): boolean {
  const last = actions.slice(-16);
  return last.length === 16 && last.every((a) => a.a === 'roll' || a.a === 'end');
}

/** Steps off the tiles an ally needs, to the nearest other one. True when the hero moved. */
function stepAside(run: BotRun, h: HeroState, wanted: ReadonlySet<number>): boolean {
  const s = run.state;
  const { w } = boardOfState(s);
  const found = new Set(s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * w + t.x));
  const free = [...reachable(s, h.id)].filter(([i, walk]) => !wanted.has(i) && !found.has(i) && !hazardsOn(s, walk)).sort((a, b) => a[1].length - b[1].length)[0];
  return Boolean(free) && moveTo(run, free[0]);
}

/** Opens the door on path `p`'s first step, or walks as far along it as the hero gets. True when it did. */
function walkAlong(run: BotRun, h: HeroState, p: number[]): boolean {
  const s = run.state;
  const b = boardOfState(s);
  // a closed door on the next edge: open it
  const d = dirTo(b, h.y * b.w + h.x, p[0]);
  const e = b.edge[(h.y * b.w + h.x) * 4 + d];
  if (e >= 0 && !s.doors[e].open) {
    return adjacentDoors(s, h).includes(s.doors[e].id) && act(run, { a: 'door', id: s.doors[e].id });
  }
  const reach = reachable(s, h.id);
  const held = heldExit(s);
  const marked = markedNow(s);
  let target = -1;
  for (let i = p.length - 1; i >= 0; i--) {
    const walk = reach.get(p[i]);
    // never over more embers or vents than the plan itself crosses (nor over a held exit on the way elsewhere)
    if (walk && hazardsOn(s, walk) <= hazardsOn(s, p.slice(0, i + 1)) && (p[i] === held || !walk.includes(held))) {
      // rather not end the walk on ground about to fall, or about to be struck
      if (target < 0) target = p[i];
      if (!s.cracks.includes(p[i]) && !marked.has(p[i])) {
        target = p[i];
        break;
      }
    }
  }
  // a prisoner who followed into a nook stands in the way: further off first, so they fall in behind
  if (target < 0) target = unblockPrisoner(s, h, p[0], held);
  if (target < 0) {
    // allies stand in the way, and nobody has got anywhere for a while: they step off it on their turns
    if (stalled(run)) run.wanted = new Set(p.slice(0, WANTED_STEPS));
    return false;
  }
  return moveTo(run, target);
}

export function heroTurn(run: BotRun) {
  takeOffer(run);
  takeGrowth(run);
  dressUp(run);
  let h = activeHero(run.state);
  if (h.body <= 2 && canDrink(run.state, h)) act(run, { a: 'drink' });
  drinkMana(run, h.id);
  if (meleeTargets(run.state, h).length || (hasTalent(h, 'steady_aim') && rangedTargets(run.state, h).length)) tryAction(run);
  if (run.state.phase !== 'heroes') return;
  act(run, { a: 'roll' });
  for (let k = 0; k < 10 && run.state.phase === 'heroes'; k++) {
    let s = run.state;
    h = activeHero(s);
    if (!onBoard(h) || h.turn.moveLeft <= 0 || staysPut(s, h)) break;
    // fleeing a collapse, the hero does not stop to fight
    if (meleeTargets(s, h).length && !h.turn.acted && !s.collapse) break;
    const b0 = boardOfState(s);
    // done fighting: end the turn on a skeleton's bones, so they are crushed when they stir
    if (h.turn.acted && !s.collapse && toBones(run)) break;
    if (run.wanted?.has(h.y * b0.w + h.x)) {
      const aside = stepAside(run, h, run.wanted);
      run.wanted = undefined;
      if (aside) break;
    }
    if (!s.collapse && tradersNear(s, b0, h).length) {
      trade(run, h.id);
      for (const t of tradersNear(run.state, b0, h)) (run.met ??= new Set()).add(`${h.id}:${t.id}`);
      s = run.state;
      h = activeHero(s);
    }
    const loot = s.collapse ? -1 : lootStep(s, h);
    if (loot >= 0 && moveTo(run, loot)) continue;
    if (s.sidequests) run.tideHigh = tideHighNow(s, run.tideHigh ?? false);
    const goal = goalFor(run, h);
    if (!goal) break;
    if (run.hunting && !h.turn.acted && !s.collapse && !guardShoots(h) && heroAtk(h) > 1) {
      const place = sharedPlace(s, h);
      if (place >= 0 && moveTo(run, place)) continue;
    }
    const pull = s.pieces.find((o) => o.type === 'lever' && !o.on && o.x === goal[0] && o.y === goal[1]);
    if (pull && interactables(s, h).includes(pull.id) && act(run, { a: 'interact', id: pull.id })) continue;
    const way = wayTo(run, h, goal);
    if (way === 'acted') continue;
    if (!way?.length || !walkAlong(run, h, way)) break;
  }
  if (run.state.phase === 'heroes' && onBoard(activeHero(run.state)) && !activeHero(run.state).turn.acted) {
    tryAction(run);
  }
  if (!run.plain && standGuard(run)) return;
  takeOffer(run);
  // free strikes (or a shot), as long as there are any
  while (run.state.phase === 'heroes' && activeHero(run.state).turn.cleave === 1) {
    const [m] = attackTargets(run.state, activeHero(run.state));
    if (!m || !act(run, { a: 'attack', target: m.id })) break;
  }
  if (run.state.phase === 'heroes' && !run.state.collapse) toBones(run);
  if (run.state.phase === 'heroes') dodge(run);
  if (run.state.phase === 'heroes') act(run, { a: 'end' });
}

/** What a company comes with: what it did in the vale, what its heroes are to each other, what is left to hunt, and its Reckoning and oaths when it is not the first time through. */
export interface Past extends Again {
  facts?: readonly string[];
  bonds?: QuestBonds;
  /** The most trophies the quest may give (engine/orders.ts). */
  hunt?: number;
  difficulty?: Difficulty;
  /** Played by somebody who makes little of what they have: finds stay where they were first put on, nobody stands guard (and see plainCamp, ./botCamp.ts). */
  plain?: boolean;
}

export function playQuest(questId: string, party: PartyHero[], seed: number, maxRounds = 60, blessing?: BlessingId, { plain, ...past }: Past = {}): BotRun {
  const q = questById(questId);
  const run: BotRun = { plain, state: createGame(q, party, seed, { blessing, ...past }), events: [], actions: [] };
  let guard = 0;
  while (run.state.phase === 'heroes' && run.state.round <= maxRounds && guard++ < 5000) heroTurn(run);
  return run;
}

/**
 * What the companies of a few played campaigns held as they set out for each quest, by its order (and
 * after the last one): gear, finds, gold and all. Written by `npx tsx scripts/campaignRun.ts 20 --jobs=8 --kits`,
 * to run again when the traders, the loot or the quests change much.
 */
export const KITS = kits as unknown as PartyHero[][][];

/** The kit of a company reaching quest `order`; each seed's is that of one of the campaigns, in turn. */
export function kitFor(order: number, seed = 0): PartyHero[] {
  const held = KITS[Math.max(0, Math.min(KITS.length - 1, order))];
  return structuredClone(held[seed % held.length]);
}

/** How the bot fares in quest q over seeds 1..n, with a company of this past (none: nothing behind it): win rate, heroes fallen per run, rounds per win. */
export function measureQuest(q: QuestDef, seeds: number, past?: Past): { win: number; deaths: number; rounds: number } {
  let wins = 0;
  let deaths = 0;
  let rounds = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const run = playQuest(q.id, kitFor(q.order, seed), seed, undefined, undefined, past);
    if (run.state.phase === 'won') {
      wins++;
      rounds += run.state.round;
    }
    deaths += run.state.heroes.filter((h) => !h.alive).length;
  }
  return { win: wins / seeds, deaths: deaths / seeds, rounds: rounds / Math.max(1, wins) };
}
