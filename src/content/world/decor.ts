// Things for the eye only on the lands' boards (regions/<land>/decor.ts): written by look, laid into the
// quests when the tables are made, so that a quest's own file keeps to what the rules know.

import type { DecorDef, QuestDef } from '../../engine/types';

type At = readonly [x: number, y: number, rot?: 0 | 1 | 2 | 3];

/** Pieces of content/scenery by look, each at its places. */
export const lay = (looks: Readonly<Record<string, readonly At[]>>): DecorDef[] =>
  Object.entries(looks).flatMap(([look, at]) => at.map(([x, y, rot]): DecorDef => ({ look, x, y, ...(rot ? { rot } : {}) })));

/** The quests with their decor. */
export const decorated = (quests: readonly QuestDef[], decor: Readonly<Record<string, DecorDef[]>>): QuestDef[] => quests.map((q) => (decor[q.id] ? { ...q, decor: [...(q.decor ?? []), ...decor[q.id]] } : q));
