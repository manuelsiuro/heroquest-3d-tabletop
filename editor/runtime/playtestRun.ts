// A playtest that does not begin as the game would: on a chosen tile, or with the company of the chapters before.

import type { Campaign } from '../../src/engine/campaign';
import type { QuestDef } from '../../src/engine/types';
import { fillStarts } from '../core/grid';
import type { ScenarioPack } from '../../src/scenario/pack';

export interface PlaytestRun {
  /** The company that sets out (none: the preset chosen in the playtest). */
  company?: Campaign;
  /** What it remembers, and the chapters played or passed over (quest ids). */
  facts: string[];
  done: string[];
  /** Start here instead, for this game only. */
  from?: readonly [number, number];
  /** Go on with the chapters after this one, with the same company. */
  chain?: ScenarioPack;
}

/** The quest with its four starts on the free tiles nearest to this one. */
export const startingAt = (q: QuestDef, [x, y]: readonly [number, number]): QuestDef => fillStarts({ ...q, start: [] }, [x, y]);
