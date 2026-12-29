// How a quest ended, for its results.
import type { Tally } from '../../../engine/tally';
import type { GameState } from '../../../engine/types';

export interface QuestEnd {
  state: GameState;
  won: boolean;
  stats: { rounds: number; gold: number; slain: number; fallen: number };
  tally: Tally;
}

export const questEnd = (end: GameState, startGold: number, tally: Tally): QuestEnd => ({
  state: end,
  won: end.phase === 'won',
  stats: {
    rounds: end.round,
    gold: Math.max(0, end.heroes.reduce((a, h) => a + (h.alive ? h.gold : 0), 0) - startGold),
    slain: end.monsters.filter((m) => !m.alive).length,
    fallen: end.heroes.filter((h) => !h.alive).length,
  },
  tally,
});
