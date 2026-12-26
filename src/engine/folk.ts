// Who stands on a board of the vale, as the company's facts have it: some only come once a quest is won.

import type { Condition } from '../content/world/folk';
import type { FolkDef, QuestDef } from './types';

export const holds = (when: Condition | undefined, facts: readonly string[]) =>
  (when?.has ?? []).every((f) => facts.includes(f)) && !(when?.not ?? []).some((f) => facts.includes(f));

export const folkHere = (q: QuestDef, facts: readonly string[] = []): FolkDef[] => (q.folk ?? []).filter((f) => holds(f.when, facts));
