// The working context every rule receives: the step's own copy of the state, its board and
// quest, and the events it emits. The rule modules are layered, from the bottom up, each importing
// only those before it (no import cycles; `npm run cycles` checks):
//   ctx, party, growth, valuables → world → doors, loot → spawn → sidequest → outcome → combat
//   → chests, delveFoes, effects, tide, collapse → ai → reducer → devOps
// (board, los, path, rng and dice sit under all of them, queries over growth and under world;
// state, a quest's first state, over sidequest and under tide; campaign over state, under chests).

import type { Board } from './board';
import type { Actor, GameEvent, GameState, HeroClass, QuestDef } from './types';

export interface Ctx {
  s: GameState;
  b: Board;
  q: QuestDef;
  ev: GameEvent[];
  /** Effects under way that may fell several foes at once (outcome.ts holdingWin): a delve floor's win waits for them. */
  winHold?: number;
  /** The slay target fell while the win was held: it comes when the effect ends. */
  winDue?: boolean;
}

export const heroActor = (id: HeroClass): Actor => ({ kind: 'hero', id });
export const monsterActor = (id: string): Actor => ({ kind: 'monster', id });
