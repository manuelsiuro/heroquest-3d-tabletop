// A game the bot plays: what it keeps in mind from turn to turn, and how it acts.

import { boardOfState } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import type { Action, GameEvent, GameState } from '../src/engine/types';

export interface BotRun {
  /** The player who makes little of what they have (`Past.plain`, ./bot.ts). */
  plain?: boolean;
  /** The finds carried and not worn when the company last dressed: nothing to try on until they change. */
  bags?: string;
  /** Tiles a blocked hero needs: whoever stands there steps aside. */
  wanted?: ReadonlySet<number>;
  /** Traders visited, by hero. */
  met?: Set<string>;
  state: GameState;
  events: GameEvent[];
  actions: Action[];
  /** A delve floor's tide rose high: only side quests cheap on the way (TIDE_DETOUR) until it falls back a level. */
  tideHigh?: boolean;
  /** Planning costs from side quests' places (`floodOf`), while `key` (the doors, the round) holds. */
  floods?: { key: string; at: Map<number, Int32Array> };
  /** The hero goes for a foe in sight, not for the quest's goal. */
  hunting?: boolean;
  /** The side quests the party set out for (`Task` keys), and the place each hero walks to (a tile). */
  route?: { tasks: Set<string>; goal: Map<string, number> };
}

/** Does `a` through the real rules. False: they refuse it, and nothing changed. */
export function act(run: BotRun, a: Action): boolean {
  const r = step(run.state, a);
  if (r.error) return false;
  run.state = r.state;
  run.events.push(...r.events);
  run.actions.push(a);
  return true;
}

/** Walks the active hero to tile `i`. */
export const moveTo = (run: BotRun, i: number): boolean => {
  const { w } = boardOfState(run.state);
  return act(run, { a: 'move', x: i % w, y: Math.floor(i / w) });
};
