// What the company did in a land, felt in its chapters (./regions/<id>/echoes.ts): a fact (./talks.ts), the chapter it
// reaches, and what is otherwise on its board. The board as written is the one of a company that never went
// there. Those without a `when` are on every board of their chapter: small puzzles, whose line is the clue.
// Texts: `echo.<id>`, said when the company comes upon it ("Because you ..."), and `tale.echo.<id>` in the
// logbook (./log.ts). Applied by engine/echoes.ts.
//
// A choice is felt either way it went, and neither way is the better one: what one brings in kind the
// other brings in peace. Only the stolen purse and the sold stone cost something: they were paid for.
//
// A game under way keeps the ids it began with, and its things by their place in these lists: once one has
// shipped, add to the end of its lists, never reorder or remove (as for a quest: engine/types.ts QuestDef).

import type { ChestDef, DoorDef, FurnitureDef, PieceDef, SidequestDef, Theme, TraderDef, TriggerDef } from '../../engine/types';
import type { TraderId } from '../traders';
import type { Condition, FolkId } from './folk';
import { REGION_LIST } from './regions';

export interface BoardChange {
  /** Rock dug out: `rows` of the map from (x, y) on (a new room's letter, with its theme). */
  dig?: { x: number; y: number; rows: string[]; theme: Theme };
  /** Added after the quest's own. */
  doors?: DoorDef[];
  chests?: ChestDef[];
  furniture?: FurnitureDef[];
  pieces?: PieceDef[];
  traders?: TraderDef[];
  sidequests?: SidequestDef[];
  /** In place of the quest's trigger of the same id. */
  trigger?: TriggerDef;
  /** The terrain that starts on these tiles is gone: a dark corner lit, a floor bailed dry. */
  clear?: Array<[number, number]>;
  /** Doors (`d<n>`) that stand open from the start, or, secret ones, that are known. */
  open?: string[];
  known?: string[];
}

export interface Echo {
  id: string;
  quest: string;
  /** None: on every board of the quest. */
  when?: Condition;
  /** Whose face stands beside the words. */
  who?: FolkId | TraderId;
  /** Told once one of these tiles was seen; none: when the trigger in `change` fires. */
  signs?: Array<[number, number]>;
  change: BoardChange;
}

export const ECHOES: readonly Echo[] = REGION_LIST.flatMap((r) => r.echoes);

/** What a company may remember of Harrow Vale as it goes down: nothing, every good turn and hard truth, or the other way each time (for measuring and the developer drawer). */
export const PASTS: Record<'none' | 'good' | 'other', readonly string[]> = {
  none: [],
  good: ['stone:given', 'book:kept', 'wendle:told', 'aldith:truth', 'road:family', 'road:axle', 'road:wolf', 'road:giant', 'won:burners', 'paid:supper', 'built:houses'],
  other: ['stone:sold', 'book:burned', 'wendle:spared', 'aldith:kind', 'road:robbed'],
};
