// The company's logbook (engine/logbook.ts): what is written in it, as data (./regions/<id>/log.ts). It is read from what the
// land remembers (./talks.ts on facts), so an old campaign has its past too. Beside those facts it knows
// `meet:<meeting>` (met on the road), `deed:<place>` (the place's deed was done),
// `bond:<pair>` (their last talk by the fire is over, ../fireside.ts), and of the relics
// (../finds/legends.ts) `relic:<id>` (the company has it) and `woke:<id>`.
// A new fact needs a row here, or a word in tests/logbook.test.ts on why it has none.

import { PAIR_IDS } from '../bonds';
import type { Condition, FolkId } from './folk';
import { RELIC_IDS } from '../finds/legends';
import type { PlaceId } from './places';
import { REGION_LIST } from './regions';

/** What sort of thing it was: its sign on the page. */
export type TaleKind = 'chapter' | 'victory' | 'choice' | 'kept' | 'meeting' | 'work' | 'back' | 'echo' | 'bond' | 'relic';

/**
 * The story so far: a fact and its sort. Texts: `tale.<fact>`, with dots for its colons, one or two sentences
 * the company writes itself ("we"). Told in the order things happened.
 */
export const TALES: ReadonlyArray<readonly [fact: string, kind: TaleKind]> = [
  ...REGION_LIST.flatMap((r) => r.tales),
  // the relics, awake
  ...RELIC_IDS.map((id) => [`woke:${id}`, 'relic'] as const),
  // two heroes who have told each other everything
  ...PAIR_IDS.map((p) => [`bond:${p}`, 'bond'] as const),
];

/** Something the company was told of, that points somewhere. Text: `lead.<id>`. */
export interface Lead {
  id: string;
  /** What shows that somebody did tell it: any of these. */
  heard: readonly Condition[];
  /** Any of these facts: it was followed up, and is struck off. */
  done: readonly string[];
  /** Where it points. */
  at: PlaceId;
  /** Who told it, or whom it is about. */
  who?: FolkId;
}

export const LEADS: readonly Lead[] = REGION_LIST.flatMap((r) => r.leads);
