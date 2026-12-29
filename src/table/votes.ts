// What the company decides together. Whoever wants something first opens the question with it; the
// others are for it, for something else that answers the same question, or for nothing.

import { questById } from '../content/quests';
import { worldOf } from '../engine/journey';
import { tripOf, wayTo } from '../engine/vale';
import type { CampAction } from '../engine/camp/actions';
import { headOf, type Company } from './seats';
import type { Order, PlayerId, Room, Vote } from './types';

/** How long a journey on the board waits for a no, and how long the leader waits for an answer, in milliseconds. */
export const FOLLOW = 8_000;
export const PATIENCE = 20_000;
/** After this long nobody need wait for the leader either. */
export const LONG = 60_000;

/** The camp's actions that are the company's to decide, and the question each one answers. */
const ASKS: Partial<Record<CampAction['t'], string>> = {
  road: 'road',
  settle: 'meeting',
  ledger: 'ledger',
  difficulty: 'difficulty',
  layDown: 'oath',
  flee: 'next',
  rest: 'next',
  sleep: 'next',
  deed: 'next',
  build: 'spend',
  bless: 'spend',
  order: 'spend',
};

/** The question an order is an answer to; null: it needs no other word than one's own. */
export function asks(r: Pick<Room, 'campaign'>, order: Order): string | null {
  switch (order.o) {
    case 'camp':
      return ASKS[order.a.t] ?? null;
    case 'act':
      return order.a.a === 'travel' ? 'travel' : order.a.a === 'depart' ? 'depart' : null;
    case 'journey': {
      // (a short walk on a safe road is no matter to put to a company)
      const w = worldOf(r.campaign!);
      const trip = tripOf(w, wayTo(w, order.to), r.campaign!.started);
      return trip.meals > 0 || trip.risk > 0 || trip.heat > 0 ? 'next' : null;
    }
    case 'setOut':
      return questById(order.quest).peaceful ? null : 'next';
    case 'daily':
    case 'tale':
    case 'chapter':
    case 'turn':
      return 'next';
    case 'again':
      return 'again';
    case 'abandon':
      return 'abandon';
    default:
      return null;
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The question opened by an order, or with one more answer to it. */
export function propose(v: Vote | null, ask: string, by: PlayerId, order: Order, now: number): Vote {
  if (!v) return { ask, options: [{ order, by }], by, picks: { [by]: 0 }, since: now, ...(ask === 'travel' ? { closes: now + FOLLOW } : {}) };
  const at = v.options.findIndex((o) => same(o.order, order));
  const options = at < 0 ? [...v.options, { order, by }] : v.options;
  return { ...v, options, picks: { ...v.picks, [by]: at < 0 ? options.length - 1 : at } };
}

/** What the company has decided: an answer, null for nothing, or undefined while it is not settled. */
export function verdict(r: Room, now: number): number | null | undefined {
  const v = r.vote!;
  if (takenBack(v)) return null;
  const picks = r.here.filter((p) => p in v.picks).map((p) => v.picks[p]);
  const count = new Map<number | null, number>();
  for (const p of picks) count.set(p, (count.get(p) ?? 0) + 1);
  const most = Math.max(0, ...count.values());
  const first = [...count].filter(([, n]) => n === most).map(([p]) => p);
  if (most * 2 > r.here.length) return first[0];
  if (picks.length < r.here.length && !(v.closes !== undefined && now >= v.closes)) return undefined;
  if (first.length === 1) return first[0];
  // a tie: the leader's side has it
  const lead = v.picks[headOf(r) ?? ''];
  return lead !== undefined && first.includes(lead) ? lead : undefined;
}

/** Whether `by` may settle it alone now: the leader once somebody lets the company wait or nobody agrees, anybody once the leader does. */
export function mayDecide(r: Company & Pick<Room, 'vote'>, by: PlayerId, now: number): boolean {
  if (!r.vote || !by) return false;
  const waited = now - r.vote.since;
  return waited >= LONG || (by === headOf(r) && (waited >= PATIENCE || r.here.every((p) => p in r.vote!.picks)));
}

/** Whoever asked takes it back before anybody else has answered. */
const takenBack = (v: Vote): boolean => v.picks[v.by] === null && Object.keys(v.picks).length === 1;
