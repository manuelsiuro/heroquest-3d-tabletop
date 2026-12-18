import { QuestDef } from '../../engine/types';
import { validateQuest } from '../../engine/validate';
import { generateFloor } from '../delve/generate';
import { parseDelveId } from '../delve/spec';
import { ASHGATE } from './ashgate';
import { LANTERNS } from './lanterns';
import { CARTOGRAPHER } from './cartographer';
import { CINDERS } from './cinders';
import { ARCHIVE } from './archive';
import { THRONE } from './throne';
import { BELLFIELD } from './bellfield';
import { GALLERIES } from './galleries';
import { SUNKEN } from './sunken';
import { FALLINGHALL } from './fallinghall';

/** The campaign in order (each quest's `order` is its index here). */
export const QUESTS: QuestDef[] = [ASHGATE, LANTERNS, BELLFIELD, CARTOGRAPHER, GALLERIES, CINDERS, SUNKEN, ARCHIVE, FALLINGHALL, THRONE];

/** Delve floors made so far (a floor is made once, then shared like a written quest). */
const floors = new Map<string, QuestDef>();

/** A written quest, or a delve floor (made from its id the first time it is asked for). */
export function questById(id: string): QuestDef {
  const q = QUESTS.find((qq) => qq.id === id) ?? floors.get(id);
  if (q) return q;
  const spec = parseDelveId(id);
  if (!spec) throw new Error(`Unknown quest ${id}`);
  const made = generateFloor(spec, validateQuest);
  floors.set(id, made);
  return made;
}
