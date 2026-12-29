// The people of the lands who stand on the villages' boards, some of them only once a chapter or a quest
// is won (`when` on the quest's `folk`).
// Names `folk.<id>.name`; what they say: ./talks.ts.

import type { PlaceId } from './places';
import { everywhere } from './regions';
import { COAST_FOLK } from './regions/coast/ids';
import { DEEP_FOLK } from './regions/deep/ids';
import { DUNES_FOLK } from './regions/dunes/ids';
import { RIME_FOLK } from './regions/rime/ids';
import { VALE_FOLK } from './regions/vale/ids';

export const FOLK_IDS = [...VALE_FOLK, ...COAST_FOLK, ...DUNES_FOLK, ...RIME_FOLK, ...DEEP_FOLK] as const;
export type FolkId = (typeof FOLK_IDS)[number];

/** What the land must remember, and must not, for something to be so (see ./talks.ts on facts). */
export interface Condition {
  has?: string[];
  not?: string[];
}

/** The village where each is to be found. */
export const FOLK_HOME = everywhere((r) => r.folkHome) as Record<FolkId, PlaceId>;

/** The figure and portrait (public/traders) they wear: their own, or for two the one the company already met them in. */
export const folkFigure = (id: FolkId) => (id === 'odo' ? 'companion' : id === 'archivist' ? 'scribe' : id);
