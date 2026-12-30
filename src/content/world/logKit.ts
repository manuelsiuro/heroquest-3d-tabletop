// The logbook's rows that every land has alike (./log.ts).

import { LAND_RELICS, RELICS } from '../finds/legends';
import type { Condition, FolkId } from './folk';
import type { Lead } from './log';
import type { PlaceId } from './places';
import type { RegionId } from './region';

/** Heard once this holds. */
export const fact = (f: string): Condition[] => [{ has: [f] }];

/** What somebody says waits in a land's chapters, from one of them on (as ./talkKit.ts `ahead`; each starts at the place of its name). */
export const ahead = <T extends PlaceId>(who: FolkId, chapters: readonly T[], from: T = chapters[0]): Lead[] =>
  chapters.slice(chapters.indexOf(from)).map((at) => ({ id: `${who}.${at}`, heard: fact(`heard:${who}.ahead.${at}`), done: [`won:${at}`], at, who }));

/** A place on no map until somebody tells of it: found out by whom the company meets there. */
export const secret = (at: PlaceId, meeting: string = at): Lead => ({ id: at, heard: fact(`know:${at}`), done: [`meet:${meeting}`], at });

/** Where each of a land's relics lies, once somebody told of it. `at`: the place a quest is met at; a chapter and a side quest have it by their own name. */
export const relicLeads = (land: RegionId, at = (quest: string) => quest.split('.').pop() as PlaceId): Lead[] =>
  LAND_RELICS[land].map((id) => ({ id: `relic.${id}`, heard: fact(`heard:${RELICS[id].teller}.relic.${id}`), done: [`relic:${id}`], at: at(RELICS[id].home), who: RELICS[id].teller }));
