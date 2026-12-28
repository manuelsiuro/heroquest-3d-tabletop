import { QuestDef } from '../../engine/types';
import { validateQuest } from '../../engine/validate';
import { generateFloor } from '../delve/generate';
import { isDelve, parseDelveId } from '../delve/spec';
import { parseWorldId } from '../world/ids';
import { VALE } from '../world/places';
import { WORLD_QUESTS } from '../world/quests';
import { wildBoard } from '../world/wild';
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
import { dressed } from './dressing';

/** The campaign in order (each quest's `order` is its index here). */
export const QUESTS: QuestDef[] = [ASHGATE, LANTERNS, BELLFIELD, CARTOGRAPHER, GALLERIES, CINDERS, SUNKEN, ARCHIVE, FALLINGHALL, THRONE].map(dressed);

/** Bump it when a written quest's board changes: one under way is dropped (game/saves.ts), the campaign is kept. */
export const QUEST_GEN = 2;

/** Delve floors and the vale's boards made so far (each is made once, then shared like a written quest). */
const floors = new Map<string, QuestDef>();

/** Standalone custom scenarios registered at runtime (never mutates QUESTS campaign array). */
const customQuests = new Map<string, QuestDef>();

export function registerCustomQuest(q: QuestDef): void {
  customQuests.set(q.id, q);
}

export function unregisterCustomQuest(id: string): void {
  customQuests.delete(id);
}

/** Whether `id` is one of the game's own: a written quest, a place of the vale, a delve floor. */
export const isGameQuest = (id: string): boolean => QUESTS.some((q) => q.id === id) || parseWorldId(id) !== null || isDelve(id);

/** A written quest, a custom scenario, a place of the vale at a level, or a delve floor (made from its id the first time it is asked for). */
export function questById(id: string): QuestDef {
  const q = customQuests.get(id) ?? QUESTS.find((qq) => qq.id === id) ?? floors.get(id);
  if (q) return q;
  const made = make(id);
  if (!made) throw new Error(`Unknown quest ${id}`);
  floors.set(id, made);
  return made;
}

function make(id: string): QuestDef | null {
  const world = parseWorldId(id);
  if (world?.wild) return wildBoard(id, world.wild.land, world.level, world.wild.seed, validateQuest);
  const place = world && WORLD_QUESTS.get(world.base);
  if (place) return { ...place, id, order: world.level, ...(world.again ? { prize: place.prize ?? 'random', reward: place.reward + VALE.againGold } : {}) };
  const spec = parseDelveId(id);
  return spec && generateFloor(spec, validateQuest);
}
