// The finds a hero carries, in order: by kind or by grade, all of them or one kind.
import { FINDS, type FindId } from '../../content/finds/finds';
import { gradeOf } from '../../content/finds/grades';
import { FIND_SLOTS, slotOf, type FindSlot } from '../../content/finds/powers';

export type FindKind = FindSlot | 'use';
export const FIND_KINDS: readonly FindKind[] = [...FIND_SLOTS, 'use'];
export const kindOf = (id: FindId): FindKind => slotOf(FINDS[id]) ?? 'use';

export interface FindOrder {
  by: 'kind' | 'grade';
  /** Only this kind. */
  kind: FindKind | null;
}

/** The best first within a kind, the kinds in their order within a grade; what is equal stays as it was gained. */
export function inOrder<T extends { id: FindId }>(rows: readonly T[], { by, kind }: FindOrder): T[] {
  const place = (r: T) => FIND_KINDS.indexOf(kindOf(r.id));
  const byKind = (a: T, b: T) => place(a) - place(b);
  const byGrade = (a: T, b: T) => gradeOf(b.id) - gradeOf(a.id);
  const [first, then] = by === 'kind' ? [byKind, byGrade] : [byGrade, byKind];
  return rows.filter((r) => !kind || kindOf(r.id) === kind).sort((a, b) => first(a, b) || then(a, b));
}
