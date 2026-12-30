// How a quest ended, for its results.
import { goldWon } from '../../../engine/play';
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
    gold: goldWon(end, startGold),
    slain: end.monsters.filter((m) => !m.alive).length,
    fallen: end.heroes.filter((h) => !h.alive).length,
  },
  tally,
});
