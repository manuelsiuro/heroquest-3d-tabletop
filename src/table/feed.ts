// The quest as one device sees it: with a hero of its own up, and step after step at its own pace.

import { onBoard } from '../engine/queries';
import type { GameEvent, GameState, HeroClass } from '../engine/types';
import type { Tally } from '../engine/tally';
import type { LogLine } from '../ui/chronicle';
import type { News, PlayerId } from './types';
import type { Shown } from './protocol';

/** Whom a player has up: the one they chose while that hero can still act, else another of theirs, else whoever the table has up. */
export function upFor(s: GameState, mine: readonly HeroClass[], chosen: HeroClass | null): HeroClass {
  const able = (id: HeroClass) => {
    const h = s.heroes.find((x) => x.id === id);
    return Boolean(h && onBoard(h) && !h.turn.done);
  };
  if (chosen && mine.includes(chosen) && able(chosen)) return chosen;
  if (mine.includes(s.active) && able(s.active)) return s.active;
  return mine.find(able) ?? (chosen && mine.includes(chosen) ? chosen : (mine[0] ?? s.active));
}

/** One thing to show. */
export interface Step {
  rev: number;
  by?: PlayerId;
  state: GameState;
  /** To be played on the board; null: the state is simply so (a walk taken back, a line that was cut). */
  events: GameEvent[] | null;
  /** The chronicle and the feats up to here, for a device that has not seen all of it. */
  log: LogLine[];
  tally: Tally;
}

/** So far behind, a device stops telling and shows how things are. */
const FAR_BEHIND = 12;

/** What a device has still to show. It waits here while the screen that shows it is being built. */
export class Feed<T = Step> {
  private steps: T[] = [];
  private told: (() => void) | null = null;

  /** `jump`: the last of what waits, made into a plain "it is so now". */
  constructor(private jump: (last: T) => T) {}

  push(step: T) {
    if (this.steps.length >= FAR_BEHIND) this.leap(step);
    else {
      this.steps.push(step);
      this.told?.();
    }
  }
  /** Straight to how things are: whatever waited is not shown. */
  leap(last: T) {
    this.steps = [this.jump(last)];
    this.told?.();
  }
  next = (): T | undefined => this.steps.shift();
  /** Calls when there is something to show (at once, if there is already). */
  listen = (told: () => void): (() => void) => {
    this.told = told;
    if (this.steps.length) told();
    return () => {
      if (this.told === told) this.told = null;
    };
  };
}

export const questFeed = () => new Feed<Step>((s) => ({ ...s, events: null }));

/** What some news means for the quest on the board; null: nothing to show. */
export function stepOf(news: News, now: Shown): Step | null {
  if (!now.quest) return null;
  const { rev } = now;
  const { state, log, tally } = now.quest;
  if (news.n === 'quest') return { rev, by: news.by, state, events: news.events, log, tally };
  return news.n === 'undo' || news.n === 'look' ? { rev, state, events: null, log, tally } : null;
}
