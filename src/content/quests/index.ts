import { QuestDef } from '../../engine/types';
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

export function questById(id: string): QuestDef {
  const q = QUESTS.find((qq) => qq.id === id);
  if (!q) throw new Error(`Unknown quest ${id}`);
  return q;
}
