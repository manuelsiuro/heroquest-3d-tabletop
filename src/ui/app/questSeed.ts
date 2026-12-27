import { devBridge } from '../../dev/bridge';
import type { Campaign } from '../../engine/campaign';
import { villageSeed } from '../../engine/journey';
import type { QuestDef } from '../../engine/types';

/** The seed of a new game of a quest (the developer drawer may have asked for one); a village stays the same between two visits. */
export const questSeed = (c: Campaign, quest: QuestDef): number =>
  (import.meta.env.DEV ? devBridge.takeSeed() : null) ?? (quest.peaceful ? villageSeed(c, quest.id) : (Date.now() & 0x7fffffff) ^ 0x5bd1e995);
