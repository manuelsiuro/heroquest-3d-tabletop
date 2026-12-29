// Who plays whom, and who speaks for the company.

import { HERO_ORDER, type HeroClass } from '../engine/types';
import type { PlayerId, Room } from './types';

/** What of a table says who is who. */
export type Company = Pick<Room, 'players' | 'here' | 'leader' | 'seats' | 'lent'>;

/** How long a player must be gone before their heroes may be lent, in milliseconds. */
export const LEND_AFTER = 60_000;

const isHere = (r: Company, id: PlayerId | null | undefined): id is PlayerId => Boolean(id && r.here.includes(id));

/** The one who breaks ties: the leader, or while they are away the first of those who are here. */
export const headOf = (r: Company): PlayerId | null => (isHere(r, r.leader) || !r.here.length ? r.leader : (r.players.find((p) => isHere(r, p.id))?.id ?? null));

/** Who plays a hero now. */
export const playerOf = (r: Company, hero: HeroClass): PlayerId | null => r.lent[hero] ?? r.seats[hero] ?? headOf(r);

export const heroesOf = (r: Company, id: PlayerId): HeroClass[] => HERO_ORDER.filter((h) => playerOf(r, h) === id);

/** The company plays something already: whose the heroes are is settled. */
const setOff = (r: { campaign: unknown; quest: unknown; at: Room['at'] }): boolean => Boolean(r.campaign || r.quest || r.at === 'tale');

/** Why `by` cannot give this hero to `to`, or null. */
export function cannotSeat(r: Company & Pick<Room, 'campaign' | 'at' | 'left'> & { quest: unknown }, by: PlayerId, hero: HeroClass, to: PlayerId | null, now: number): string | null {
  if (to && !r.players.some((p) => p.id === to)) return 'lan.err.nobody';
  const holder = r.seats[hero];
  // one's own, or a free one for oneself; before the company sets out the leader arranges it all
  if (holder === by || (holder === null && (to === by || by === headOf(r))) || (!setOff(r) && by === headOf(r))) return null;
  if (by !== headOf(r)) return 'lan.err.taken';
  if (isHere(r, holder)) return 'lan.err.here';
  return now - (r.left[holder!] ?? 0) < LEND_AFTER ? 'lan.err.wait' : null;
}

export function seat(r: Room, by: PlayerId, hero: HeroClass, to: PlayerId | null): Room {
  const holder = r.seats[hero];
  const { [hero]: _, ...lent } = r.lent;
  // (somebody else's hero is only lent: they have them back when they come)
  if (setOff(r) && holder && holder !== by) return { ...r, lent: to && to !== holder ? { ...lent, [hero]: to } : lent };
  return { ...r, lent, seats: { ...r.seats, [hero]: to } };
}

/** The table without a player who will not be back. */
export function dropped(r: Room, id: PlayerId): Room {
  const without = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k, v]) => k !== id && v !== id));
  return {
    ...r,
    players: r.players.filter((p) => p.id !== id),
    seats: Object.fromEntries(HERO_ORDER.map((h) => [h, r.seats[h] === id ? null : r.seats[h]])) as Room['seats'],
    lent: Object.fromEntries(Object.entries(r.lent).filter(([h, to]) => to !== id && r.seats[h as HeroClass] !== id)),
    left: without(r.left),
    done: without(r.done),
    leader: r.leader === id ? headOf(r) : r.leader,
  };
}

export const came = (r: Room, id: PlayerId): Room => ({
  ...r,
  here: [...new Set([...r.here, id])],
  left: Object.fromEntries(Object.entries(r.left).filter(([p]) => p !== id)),
  lent: Object.fromEntries(Object.entries(r.lent).filter(([h]) => r.seats[h as HeroClass] !== id)),
});

export const gone = (r: Room, id: PlayerId, now: number): Room => ({ ...r, here: r.here.filter((p) => p !== id), left: { ...r.left, [id]: now } });
