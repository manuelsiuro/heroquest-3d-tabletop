import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { KIT_BUDGET, kitFor, measureQuest, playQuest } from './bot';

const SEEDS = 60;

/** The bot's least win rate per quest (the finale is meant to be hard). */
const MIN_WIN: Partial<Record<string, number>> = { throne: 0.4 };

describe('every quest is winnable and the curve rises', () => {
  const results = QUESTS.map((q) => ({ id: q.id, ...measureQuest(q, SEEDS) }));

  it.each(results.map((r) => [r.id, r] as const))('%s is won by the bot often enough', (_id, r) => {
    expect(r.win).toBeGreaterThanOrEqual(MIN_WIN[r.id] ?? 0.85);
  });

  it('difficulty never drops by much from one quest to the next', () => {
    // every quest has its gear budget (a new one must be given its own)
    expect(KIT_BUDGET.length).toBe(QUESTS.length);
    const score = results.map((r) => r.deaths + 4 * (1 - r.win));
    for (let i = 1; i < score.length; i++) expect(score[i]).toBeGreaterThan(score[i - 1] - 0.35);
    expect(score[score.length - 1]).toBeGreaterThan(score[0] + 1);
  });

  it('a seeded playthrough of the tutorial is stable', () => {
    const run = playQuest('ashgate', kitFor(0), 7);
    expect(run.actions).toMatchSnapshot();
    expect(run.state.phase).toBe('won');
  });
});
