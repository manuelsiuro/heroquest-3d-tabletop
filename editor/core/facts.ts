// The facts a company carries from one chapter to the next: the quests it won, and what it said to the people it met.

import type { FolkId } from '../../src/content/world/folk';
import { TALKS, type TalkNode } from '../../src/content/world/talks';
import type { QuestDef } from '../../src/engine/types';
import type { ScenarioChapter } from './types';

/** What somebody says on a board: their own words there, or those they have in the vale. */
const wordsOf = (q: QuestDef, id: FolkId): TalkNode[] => q.talks?.[id] ?? TALKS[id];

/** The facts the people of a quest may give, without doubles. */
export const factsSaid = (q: QuestDef): string[] => [...new Set((q.folk ?? []).flatMap((f) => wordsOf(q, f.id)).flatMap((n) => n.replies.flatMap((r) => r.facts ?? [])))];

/** What may be known when the chapter at `index` begins: `won:<quest id>` for each chapter before it, then all that is said there. */
export const factsBefore = (chapters: readonly ScenarioChapter[], index: number): string[] => {
  const before = chapters.slice(0, index).map((c) => c.quest);
  return [...new Set([...before.map((q) => `won:${q.id}`), ...before.flatMap(factsSaid)])];
};
