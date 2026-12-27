// How the chapters of a pack follow each other. Pure and light: the game plays by it, and the
// editor's board and simulator tell the same story.

import { holds } from '../../src/engine/folk';
import type { ScenarioPack } from './types';

/**
 * The chapter to play now, or -1: the campaign is over. `done` holds the quest ids played or passed
 * over so far; nothing before the last of them comes back. `won:<quest id>` is expected in `facts`.
 */
export function nextChapter(pack: ScenarioPack, done: readonly string[], facts: readonly string[]): number {
  const { chapters } = pack;
  let from = 0;
  chapters.forEach((c, i) => {
    if (done.includes(c.quest.id)) from = i + 1;
  });
  return chapters.findIndex((c, i) => i >= from && holds(c.when, facts));
}
