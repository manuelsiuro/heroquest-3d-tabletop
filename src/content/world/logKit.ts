// The logbook's rows that every land has alike (./log.ts).

import { LAND_RELICS, RELICS } from '../finds/legends';
import type { Lead } from './log';
import type { PlaceId } from './places';
import type { RegionId } from './region';

/** Where each of a land's relics lies, once somebody told of it. `at`: the place a quest is met at; a chapter and a side quest have it by their own name. */
export const relicLeads = (land: RegionId, at = (quest: string) => quest.split('.').pop() as PlaceId): Lead[] =>
  LAND_RELICS[land].map((id) => ({ id: `relic.${id}`, heard: [{ has: [`heard:${RELICS[id].teller}.relic.${id}`] }], done: [`relic:${id}`], at: at(RELICS[id].home), who: RELICS[id].teller }));
