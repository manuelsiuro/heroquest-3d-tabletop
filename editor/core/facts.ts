// The facts a company carries from one chapter to the next: the quests it won, and what it said to the people it met.

import type { QuestDef } from '../../src/engine/types';
import { talksOf } from '../../src/engine/talk';
import type { ScenarioChapter } from './types';

/** The facts the people of a quest may give, without doubles (a blessing is spent at once, it is nothing the company remembers). */
export const factsSaid = (q: QuestDef): string[] => [
  ...new Set((q.folk ?? []).flatMap((f) => talksOf(q, f.id)).flatMap((n) => n.replies.flatMap((r) => (r.facts ?? []).filter((x) => !x.startsWith('bless:'))))),
];

/** What may be known when the chapter at `index` begins: `won:<quest id>` for each chapter before it, then all that is said there. */
export const factsBefore = (chapters: readonly ScenarioChapter[], index: number): string[] => {
  const before = chapters.slice(0, index).map((c) => c.quest);
  return [...new Set([...before.map((q) => `won:${q.id}`), ...before.flatMap(factsSaid)])];
};
