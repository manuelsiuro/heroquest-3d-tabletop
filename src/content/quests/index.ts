import { QuestDef } from '../../engine/types';
import { ASHGATE } from './q0-ashgate';
import { LANTERNS } from './q1-lanterns';
import { CARTOGRAPHER } from './q2-cartographer';
import { CINDERS } from './q3-cinders';
import { ARCHIVE } from './q4-archive';
import { THRONE } from './q5-throne';

export const QUESTS: QuestDef[] = [ASHGATE, LANTERNS, CARTOGRAPHER, CINDERS, ARCHIVE, THRONE];

export function questById(id: string): QuestDef {
  const q = QUESTS.find((qq) => qq.id === id);
  if (!q) throw new Error(`Unknown quest ${id}`);
  return q;
}
