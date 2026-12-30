// What playing a quest means beside its rules, for a game alone (ui/screens/game/useQuestPlay.ts) and for a table
// of several (table/room.ts): which walk can be taken back, the company's gold, the finds it has looked at.

import type { FindId } from '../content/finds/finds';
import { DIFFICULTY_DEFS, difficultyOf } from '../content/difficulty';
import { cloneState } from './clone';
import { lookedAt } from './finds/carry';
import type { Action, GameEvent, GameState, HeroClass } from './types';

/** Never in Grimdark. */
export const allowsUndo = (s: GameState): boolean => DIFFICULTY_DEFS[difficultyOf(s.difficulty)].allowUndo;

/** Whether what was just done can be taken back: a pure walk, with no discovery or event on it. */
export const canTakeBack = (s: GameState, a: Action, events: readonly GameEvent[]): boolean => allowsUndo(s) && a.a === 'move' && events.length > 0 && events.every((e) => e.t === 'step');

/** All that these heroes carry: what a quest starts with. */
export const goldOf = (heroes: ReadonlyArray<{ gold: number }>): number => heroes.reduce((n, h) => n + h.gold, 0);

/** What a quest brought home: the fallen bring nothing. */
export const goldWon = (end: GameState, startGold: number): number => Math.max(0, goldOf(end.heroes.filter((h) => h.alive)) - startGold);

/** The quest once the player has looked at these finds of a hero's: nothing else of it moves. */
export function afterLook(s: GameState, hero: HeroClass, ids: readonly FindId[]): GameState {
  const next = cloneState(s);
  lookedAt(next.heroes.find((h) => h.id === hero)!, ids);
  return next;
}
