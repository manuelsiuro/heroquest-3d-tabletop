// How deep a quest plays, 0 to 2: what its chests, foes and traders hold, and which of the
// catalogue's creatures it draws (content/finds, content/bestiary).

import type { QuestDef } from '../engine/types';
import { depthOf, parseDelveId } from './delve/spec';

export const MAX_DEPTH = 2;

/** The first campaign order of each depth past the first. */
const DEEPER = [3, 7];

export function questDepth(q: Pick<QuestDef, 'id' | 'order' | 'depth'>): number {
  if (q.depth !== undefined) return q.depth;
  const spec = parseDelveId(q.id);
  return spec ? depthOf(spec) : DEEPER.filter((order) => q.order >= order).length;
}
