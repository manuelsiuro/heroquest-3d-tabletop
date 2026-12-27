// How good a find is, in five grades: the tier that sets how rare it is and its price (content/catalogue),
// as the player sees it. Names: texts `grade.1` to `grade.5`; its mark: ui/forge/grade.tsx.

import { tierOf } from '../bestiary/haunting';
import type { FindId } from './finds';
import { GREAT_TIER } from './placing';

export const GRADES = [1, 2, 3, 4, 5] as const;
export type Grade = (typeof GRADES)[number];

export const gradeOf = (id: FindId): Grade => tierOf(id) as Grade;

/** From this grade on, a find is a moment of its own: a light and a chord on the board, a card on the results. */
export const isGreat = (id: FindId): boolean => gradeOf(id) >= GREAT_TIER;

/** Never alone: the pips and the name say the grade too. */
export const GRADE_COLOR: Record<Grade, string> = {
  1: '#a89c8a',
  2: '#74c2a0',
  3: '#7db4ff',
  4: '#cf9dff',
  5: '#ffc94d',
};

/** Those of a quest's gains that get a card of their own: its prize and the great ones, or the best of the fine ones. */
export function notable(ids: readonly FindId[], prize?: FindId | null): FindId[] {
  const best = ids.filter((id) => id === prize || isGreat(id));
  if (best.length) return best.sort((a, b) => Number(b === prize) - Number(a === prize) || gradeOf(b) - gradeOf(a));
  const top = ids.reduce<FindId | null>((a, id) => (a && gradeOf(a) >= gradeOf(id) ? a : id), null);
  return top && gradeOf(top) >= 3 ? [top] : [];
}

/** The best of some finds, if any is great. */
export const greatest = (ids: readonly FindId[]): FindId | null =>
  ids.filter(isGreat).reduce<FindId | null>((best, id) => (best && gradeOf(best) >= gradeOf(id) ? best : id), null);
