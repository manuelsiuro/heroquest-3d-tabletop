// Who plays whom, and who speaks for the company.

import { pendingPicks } from '../engine/growth';
import { onBoard } from '../engine/queries';
import { HERO_ORDER, type HeroClass } from '../engine/types';
import type { PlayerId, Room } from './types';

/** What of a table says who is who. */
export type Company = Pick<Room, 'players' | 'here' | 'leader' | 'seats' | 'lent'>;

/** Who plays a hero in a quest when no player does: the host itself (server/companions.ts). */
export const COMPANION: PlayerId = 'companion';

/** How long a player must be gone before their heroes may be lent, and are played by the host meanwhile, in milliseconds. */
export const LEND_AFTER = 60_000;

const isHere = (r: Company, id: PlayerId | null | undefined): id is PlayerId => Boolean(id && r.here.includes(id));

/** The one who breaks ties: the leader, or while they are away the first of those who are here. */
export const headOf = (r: Company): PlayerId | null => (isHere(r, r.leader) || !r.here.length ? r.leader : (r.players.find((p) => isHere(r, p.id))?.id ?? null));

/** Who plays a hero in a quest. */
export const playerOf = (r: Company, hero: HeroClass): PlayerId => r.lent[hero] ?? r.seats[hero] ?? COMPANION;

/** Who sees to a hero between two quests: a companion's gear and gold are the leader's to look after. */
export function keeperOf(r: Company, hero: HeroClass): PlayerId | null {
  const lent = r.lent[hero];
  return (lent === COMPANION ? null : lent) ?? r.seats[hero] ?? headOf(r);
}

/** The heroes in a player's hands: those they play in the quest under way, or those they see to. */
export const heroesOf = (r: Company & { quest: unknown }, id: PlayerId): HeroClass[] => HERO_ORDER.filter((h) => (r.quest ? playerOf : keeperOf)(r, h) === id);

export const companionsOf = (r: Company): HeroClass[] => HERO_ORDER.filter((h) => playerOf(r, h) === COMPANION);

/** Whether a player who is here has this hero. */
const inHands = (r: Company, hero: HeroClass): boolean => isHere(r, playerOf(r, hero));

/** Whether the companions act now: once the players who are here have had their turns, or as soon as one of them sends the companions ahead. */
export function companionsAct(r: Room): boolean {
  const { quest } = r;
  if (!quest || quest.travel || r.vote || quest.state.phase !== 'heroes' || !HERO_ORDER.some((h) => inHands(r, h))) return false;
  const { heroes, offer, round } = quest.state;
  const theirs = companionsOf(r);
  if (offer) return theirs.includes(offer.hero);
  const waits = heroes.filter((h) => onBoard(h) && !h.turn.done);
  if (heroes.some((h) => theirs.includes(h.id) && onBoard(h) && pendingPicks(h) > 0)) return true;
  return waits.some((h) => theirs.includes(h.id)) && (quest.ahead === round || !waits.some((h) => inHands(r, h.id)));
}

/** Everybody here has somebody to play in a quest: whoever has nobody takes the first hero that is free. */
export function allSeated(r: Room): Room {
  let next = r;
  for (const id of r.here) {
    const free = HERO_ORDER.find((h) => !next.seats[h] && !next.lent[h]);
    if (free && !HERO_ORDER.some((h) => playerOf(next, h) === id)) next = { ...next, seats: { ...next.seats, [free]: id } };
  }
  return next;
}

/** The heroes whose player has been gone too long to wait for: the host plays them until they are back. */
export const abandoned = (r: Room, now: number): HeroClass[] =>
  r.here.length ? HERO_ORDER.filter((h) => { const id = playerOf(r, h); return id !== COMPANION && !isHere(r, id) && now - (r.left[id] ?? 0) >= LEND_AFTER; }) : [];

/** The company plays something already: whose the heroes are is settled. */
const setOff = (r: { campaign: unknown; quest: unknown; at: Room['at'] }): boolean => Boolean(r.campaign || r.quest || r.at === 'tale');

/** Why `by` cannot give this hero to `to`, or null. */
export function cannotSeat(r: Company & Pick<Room, 'campaign' | 'at' | 'left'> & { quest: unknown }, by: PlayerId, hero: HeroClass, to: PlayerId | null, now: number): string | null {
  if (to && !r.players.some((p) => p.id === to)) return 'lan.err.nobody';
  const holder = r.seats[hero];
  // (with nobody in the quest there is nobody for the companions to follow)
  if (to === null && r.quest && HERO_ORDER.every((h) => h === hero || !inHands(r, h))) return 'lan.err.last';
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
