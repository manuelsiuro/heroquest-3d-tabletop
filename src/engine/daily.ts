// Today's vault: one floor for everybody, made from the date, played by a company made from the date
// too. It touches no campaign; the day's best score is kept in the company's book.

import { delveId } from '../content/delve/spec';
import { questById } from '../content/quests';
import { FINDS, type FindId } from '../content/finds/finds';
import { slotOf } from '../content/finds/powers';
import { findTable } from '../content/finds/placing';
import { TALENT_PATHS } from '../content/growth';
import { putOnFind, receiveFind, wearable } from './finds/carry';
import { hash, int, weighted } from './rng';
import { createGame, freshParty } from './state';
import { DELVE_MUTATORS, type DelveMutator, type GameState, type PartyHero } from './types';

export interface Daily {
  /** `2026-12-23`. */
  day: string;
  questId: string;
  seed: number;
  mutators: DelveMutator[];
  party: PartyHero[];
}

/** The day by the player's own clock. */
export const dayOf = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Finds each hero of the day wears, drawn from this depth. */
const FINDS_EACH = 3;
const DEPTH = 1;

export function dailyOf(day: string): Daily {
  const r = { rng: hash(`daily:${day}`) };
  const seed = 1 + int(r, 999_999_998);
  const mutators = [DELVE_MUTATORS[int(r, DELVE_MUTATORS.length)]];
  const table = findTable(DEPTH).filter(([id]) => slotOf(FINDS[id]) && slotOf(FINDS[id]) !== 'rune');
  const taken = new Set<FindId>();
  const party = freshParty().map((h): PartyHero => {
    h.draughts = Math.max(h.draughts, 1);
    h.trapKits = 1;
    h.equipment = { weapon: h.cls === 'arcanist' ? 'staff' : h.cls === 'ranger' ? 'crossbow' : 'broadsword', helm: h.cls !== 'arcanist', ...(h.cls === 'sellsword' || h.cls === 'runesmith' ? { body: 'chain_mail' as const } : {}) };
    for (let k = 0; k < FINDS_EACH; k++) {
      const worn = new Set(Object.keys(h.finds.worn));
      const fit = table.filter(([id]) => !taken.has(id) && wearable(h.cls, id) && !worn.has(slotOf(FINDS[id])!));
      if (!fit.length) break;
      const id = weighted(r, fit);
      taken.add(id);
      receiveFind(h, id);
      if (h.finds.spare.includes(id)) putOnFind(h, id);
    }
    // (a capstone asks for others first)
    const open = TALENT_PATHS[h.cls].flatMap((p) => p.talents.slice(0, -1));
    h.talents = [open[int(r, open.length)]];
    return h;
  });
  return { day, questId: delveId({ size: 'long', floors: 1, floor: 0, seed }), seed, mutators, party };
}

/** The day's vault from its beginning: the same dice for everybody. */
export const dailyGame = ({ questId, party, seed, mutators }: Daily): GameState => createGame(questById(questId), party, seed, { mutators });

/** What a day's run is worth: the master felled, the foes, the gold; less for the rounds and for each fall. */
export const DAILY_SCORE = { won: 500, foe: 12, gold: 0.5, round: 6, fall: 40 };

export function dailyScore(end: GameState, felled: number, gold: number, falls: number): number {
  const n = (end.phase === 'won' ? DAILY_SCORE.won : 0) + felled * DAILY_SCORE.foe + gold * DAILY_SCORE.gold - end.round * DAILY_SCORE.round - falls * DAILY_SCORE.fall;
  return Math.max(0, Math.round(n));
}

