// The lands' boards off the campaign's chapters: villages and side quests (./regions/<id>/quests.ts).

import type { QuestDef } from '../../engine/types';
import { questName } from './ids';
import { REGION_LIST } from './regions';

const ALL = REGION_LIST.flatMap((r) => r.quests);

/** By their base id (`vale.wolves`). */
export const WORLD_QUESTS: ReadonlyMap<string, QuestDef> = new Map(ALL.map((q) => [q.id, q]));

const BY_NAME = new Map(ALL.map((q) => [questName(q.id), q]));
/** By its name alone (`wolves`, as in the fact `won:wolves`). */
export const placeQuest = (name: string): QuestDef | undefined => BY_NAME.get(name);
