import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { validateQuest } from '../src/engine/validate';

describe('quest content', () => {
  it.each(QUESTS.map((q) => [q.id, q] as const))('%s is valid', (_id, q) => {
    expect(validateQuest(q)).toEqual([]);
  });

  it('quests are in order with unique ids', () => {
    expect(QUESTS.map((q) => q.order)).toEqual(QUESTS.map((_, i) => i));
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
  });

  it('rewards grow with the campaign', () => {
    for (let i = 1; i < QUESTS.length; i++) expect(QUESTS[i].reward).toBeGreaterThan(QUESTS[i - 1].reward);
  });
});
