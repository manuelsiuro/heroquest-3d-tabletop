// What the ten quests' rooms look like, over what each quest's own file says is there: the looks of its
// furniture, doors and traps (by their number in its lists), a few pieces more, and the decor.

import type { DecorDef, FurnitureDef, QuestDef } from '../../engine/types';
import { LOOKS } from './looks';

/** A quest's looks. */
export interface Dress {
  furniture: Record<number, string>;
  doors: Record<number, string>;
  traps: Record<number, string>;
  /** Solid pieces besides the quest's own. */
  more: FurnitureDef[];
  decor: DecorDef[];
}

const looked = <T extends object>(list: T[], looks: Record<number, string>): T[] => list.map((o, i) => (looks[i] ? { ...o, look: looks[i] } : o));

/** `q` as the game shows it. */
export function dressed(q: QuestDef): QuestDef {
  const d = LOOKS[q.id];
  if (!d) return q;
  return { ...q, furniture: [...looked(q.furniture, d.furniture), ...d.more], doors: looked(q.doors, d.doors), traps: looked(q.traps, d.traps), decor: d.decor };
}
