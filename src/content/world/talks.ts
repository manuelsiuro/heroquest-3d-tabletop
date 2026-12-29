// What the people of the villages say, as data (./regions/<id>/talks.ts). A villager opens with the first node whose `when`
// holds; an answer may lead to another node (`to`), else the talk goes back to their first words, or
// ends (`bye`). Texts: `talk.<folk>.<node>` and `talk.<folk>.<node>.<reply>`, or `talk.any.<reply>` for
// an answer that is given in many places.
// Facts: `met:<folk>`, `take:<quest>` (promised), `won:<quest>` (done: written by engine/vale.ts for a quest
// or a chapter of the campaign, by the one it was for when it is an errand), `paid:<quest>`, `know:<place>`
// (put on the map), `bless:<blessing>` (rests on the company at once), `heard:<folk>.<node>` (news told once).
// What the logbook writes of them, and of what is `heard`: ./log.ts. A land's own facts: ./regions/<id>/talks.ts.

import type { ConsumableId, HeroClass } from '../../engine/types';
import type { Condition, FolkId } from './folk';
import { everywhere } from './regions';

export interface Reply {
  id: string;
  /** Only this hero can say it: their portrait stands beside it. */
  hero?: HeroClass;
  when?: Condition;
  facts?: string[];
  /** Gold the company is paid (engine/talk.ts `pledge` grows it with the level), or the hero pays. */
  gold?: number;
  cost?: number;
  items?: ConsumableId[];
  to?: string;
  bye?: true;
}

export interface TalkNode {
  id: string;
  when?: Condition;
  /** Only reached by an answer. */
  sub?: true;
  replies: Reply[];
}

export const TALKS = everywhere((r) => r.talks) as Record<FolkId, TalkNode[]>;

/** Errands of words, done by asking around: the facts one takes, in turn, whom each is heard from, and the fact without which they are not there yet. */
export const ERRANDS: Partial<Record<string, Array<[fact: string, from: FolkId, needs?: string]>>> = everywhere((r) => r.errands);
