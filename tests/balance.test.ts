import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { kitFor, playQuest } from './bot';

const SEEDS = 60;

describe('every quest is winnable and the curve rises', () => {
  const results = QUESTS.map((q) => {
    let wins = 0;
    let deaths = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const run = playQuest(q.id, kitFor(q.order), seed);
      if (run.state.phase === 'won') wins++;
      deaths += run.state.heroes.filter((h) => !h.alive).length;
    }
    return { id: q.id, win: wins / SEEDS, deaths: deaths / SEEDS };
  });

  it.each(results.map((r) => [r.id, r] as const))('%s is won by the bot often enough', (_id, r) => {
    expect(r.win).toBeGreaterThanOrEqual(r.id === 'throne' ? 0.4 : 0.85);
  });

  it('difficulty never drops by much from one quest to the next', () => {
    expect(results.length).toBe(10);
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
