// The orders the camp's traders fill for the company's trophies (content/orders.ts, ./pouch.ts), and
// the finds the smith breaks down into fittings for them.

import { gradeOf, isGreat } from '../content/finds/grades';
import type { FindId } from '../content/finds/finds';
import { isRelic } from '../content/finds/legends';
import { setOf, setRule } from '../content/finds/sets';
import { findsHeld } from '../content/finds/sum';
import { cycleOf } from '../content/reckoning';
import { MAX_LEVEL } from '../content/growth';
import { ORDERS, ORDER_IDS, orderPrice, type OrderId } from '../content/orders';
import { fittingsOf, PART_IDS, type PartId, type Parts } from '../content/trophies';
import { companyGold, companyPays, firstWin, stepOf, type Campaign } from './campaign';
import { isRune, receiveFind, takeOne } from './finds/carry';
import { bestFor } from './finds/worth';
import { withHero } from './party';
import { emptyPouch, plusParts, trophiesLeft, type Pouch } from './pouch';
import type { HeroClass, PartyHero } from './types';

export const pouchOf = (c: Campaign): Pouch => c.pouch ?? emptyPouch();

/** How many trophies a quest may give the company (createGame). */
export const huntOf = (c: Campaign, questId: string): number => trophiesLeft(pouchOf(c), questId, firstWin(c, questId));

// ---------------------------------------------------------------- orders

/** The chapters that open orders: those won (as Harrow Vale's ten count them, whatever the land), in the Reckonings before this one too, and those a scenario's company brought; with so many `more` won. */
const chaptersWon = (c: Campaign, more: number): number => (cycleOf(c) - 1) * MAX_LEVEL + stepOf(c, more) + (c.past ?? 0);

/** Chapters still to win before an order is taken (0: it is). */
export function ordersIn(c: Campaign, id: OrderId): number {
  let more = 0;
  while (chaptersWon(c, more) < ORDERS[id].chapters) more++;
  return more;
}

export interface PartNeed {
  part: PartId;
  /** Held, never more than needed. */
  have: number;
  need: number;
}

/** What an order takes, against a pouch (the camp's, or in a quest with what was gathered there). */
export const needsOf = (id: OrderId, held: Parts): PartNeed[] =>
  PART_IDS.flatMap((part) => {
    const need = ORDERS[id].parts[part];
    return need ? [{ part, need, have: Math.min(need, held[part] ?? 0) }] : [];
  });

export const partsReady = (id: OrderId, held: Parts): boolean => needsOf(id, held).every((x) => x.have >= x.need);

/** What the company holds in the middle of a quest: its pouch and what it picked up since. */
export const heldWith = (pouch: Pouch, got: Parts = {}): Parts => plusParts(pouch.held, got);

/** Why an order cannot be made now (a text key), or null. */
export function cannotOrder(c: Campaign, id: OrderId): string | null {
  const { held, filled } = pouchOf(c);
  if (filled.includes(id)) return 'order.made';
  if (ordersIn(c, id)) return 'order.later';
  if (!partsReady(id, held)) return 'order.missing';
  return companyGold(c) < orderPrice(id) ? 'shop.tooPoor' : null;
}

/** The trader makes the find for a hero; the company pays together. A goal reached is no longer one. */
export function fillOrder(c: Campaign, id: OrderId, cls: HeroClass): Campaign {
  if (cannotOrder(c, id)) return c;
  const { goal, ...pouch } = pouchOf(c);
  const next = withHero(companyPays(c, orderPrice(id)), cls, (h) => receiveFind(h, id));
  return { ...next, pouch: { ...pouch, held: plusParts(pouch.held, ORDERS[id].parts, -1), filled: [...pouch.filled, id], ...(goal && goal !== id ? { goal } : {}) } };
}

/** Marks the order the company works towards, or none. */
export function setGoal(c: Campaign, id: OrderId | null): Campaign {
  const { goal: _, ...pouch } = pouchOf(c);
  return { ...c, pouch: id && !pouch.filled.includes(id) ? { ...pouch, goal: id } : pouch };
}

/** The orders the traders take now and have not made. */
export const openOrders = (c: Campaign): OrderId[] => ORDER_IDS.filter((id) => !ordersIn(c, id) && !pouchOf(c).filled.includes(id));

// ---------------------------------------------------------------- breaking finds down

/** The finds a hero carries and does not wear that the smith can take apart, each once (a rune is no thing). */
export const breakable = (h: PartyHero): FindId[] => [...new Set([...h.finds.spare, ...h.finds.pack.map((p) => p.id)])].filter((id) => !isRune(id));

export type BreakWarning = 'great' | 'better' | 'relic' | 'set';

/** What to warn of before a find is broken down (text keys): it is great, somebody would be better off wearing it, it is a relic, or the company has another piece of its set. */
export function breakWarnings(party: readonly PartyHero[], id: FindId): BreakWarning[] {
  const set = setOf(id);
  const held = party.flatMap(findsHeld);
  return [...(isGreat(id) ? (['great'] as const) : []), ...(bestFor(party, id).gain > 0.01 ? (['better'] as const) : []), ...(isRelic(id) ? (['relic'] as const) : []), ...(set && setRule(set).pieces.some((p) => p !== id && held.includes(p)) ? (['set'] as const) : [])];
}

/** The smith takes one find apart: its fittings go to the pouch. */
export function breakDown(c: Campaign, cls: HeroClass, id: FindId): Campaign {
  const hero = c.party.find((h) => h.cls === cls);
  if (!hero || !breakable(hero).includes(id)) return c;
  const pouch = pouchOf(c);
  return { ...withHero(c, cls, (h) => takeOne(h, id)), pouch: { ...pouch, held: plusParts(pouch.held, { fitting: fittingsOf(gradeOf(id)) }) } };
}
