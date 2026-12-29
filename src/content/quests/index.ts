import { QuestDef } from '../../engine/types';
import { validateQuest } from '../../engine/validate';
import { generateFloor } from '../delve/generate';
import { isDelve, parseDelveId } from '../delve/spec';
import { parseWorldId } from '../world/ids';
import { VALE } from '../world/places';
import { WORLD_QUESTS } from '../world/quests';
import { REGION_LIST, REGIONS } from '../world/regions';
import { wildBoard } from '../world/wild';

/** Harrow Vale's campaign in order (each quest's `order` is its index here). Those of a company: `chaptersOf` (../world/regions); of every land: `CHAPTERS`. */
export const QUESTS: readonly QuestDef[] = REGIONS.vale.chapters;

/** The chapters of all the lands, by id. */
export const CHAPTERS: ReadonlyMap<string, QuestDef> = new Map(REGION_LIST.flatMap((r) => r.chapters).map((q) => [q.id, q]));

/** Bump it when a written quest's board changes: one under way is dropped (game/saves.ts), the campaign is kept. */
export const QUEST_GEN = 2;

/** Delve floors and the lands' boards made so far (each is made once, then shared like a written quest). */
const floors = new Map<string, QuestDef>();

/** Standalone custom scenarios registered at runtime (never mutates the campaigns' chapters). */
const customQuests = new Map<string, QuestDef>();

export function registerCustomQuest(q: QuestDef): void {
  customQuests.set(q.id, q);
}

export function unregisterCustomQuest(id: string): void {
  customQuests.delete(id);
}

/** Whether `id` is one of the game's own: a written quest, a place of a land, a delve floor. */
export const isGameQuest = (id: string): boolean => CHAPTERS.has(id) || parseWorldId(id) !== null || isDelve(id);

/** A written quest, a custom scenario, a place of a land at a level, or a delve floor (made from its id the first time it is asked for). */
export function questById(id: string): QuestDef {
  const q = customQuests.get(id) ?? CHAPTERS.get(id) ?? floors.get(id);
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
