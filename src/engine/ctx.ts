// The working context every rule receives: the step's own copy of the state, its board and
// quest, and the events it emits. The rule modules are layered, from the bottom up, each importing
// only those before it (no import cycles):
//   ctx, party → world → doors → loot → outcome → spawn → combat → effects, tide, collapse → ai → reducer → devOps
// (queries, board, los, path, rng and dice sit under all of them; state and campaign beside them).

import type { Board } from './board';
import type { Actor, GameEvent, GameState, HeroClass, QuestDef } from './types';

export interface Ctx {
  s: GameState;
  b: Board;
  q: QuestDef;
  ev: GameEvent[];
}

export const heroActor = (id: HeroClass): Actor => ({ kind: 'hero', id });
export const monsterActor = (id: string): Actor => ({ kind: 'monster', id });
