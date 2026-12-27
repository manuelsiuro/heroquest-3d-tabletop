// How a pack's chapters follow one another when they are played as one campaign.

import { holds } from '../../src/engine/folk';
import type { ScenarioPack } from './types';

/**
 * The index of the chapter to play next: the first one, in order, not done and whose `when` holds; -1 when the
 * campaign is over. `done`: the quest ids played or passed over; `facts` include `won:<id>` for each one won.
 */
export const nextChapter = (pack: ScenarioPack, done: readonly string[], facts: readonly string[]): number =>
  pack.chapters.findIndex((c) => !done.includes(c.quest.id) && holds(c.when, facts));
