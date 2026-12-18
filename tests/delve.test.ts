import { describe, expect, it } from 'vitest';
import { generateFloor } from '../src/content/delve/generate';
import { DELVE_SIZES, delveId, isDelve, parseDelveId, type DelveSpec } from '../src/content/delve/spec';
import { questById } from '../src/content/quests';
import { finishQuest, newCampaign } from '../src/engine/campaign';
import { validateQuest } from '../src/engine/validate';
import { kitFor, playQuest } from './bot';

describe('delve floors (the Deep Vaults)', () => {
  it('reads back the floor an id names, and no written quest reads as one', () => {
    const spec: DelveSpec = { size: 'vast', floors: 3, floor: 2, seed: 4242 };
    expect(parseDelveId(delveId(spec))).toEqual(spec);
    expect(isDelve('ashgate')).toBe(false);
    expect(parseDelveId('delve-huge-3-0-1')).toBeNull();
    expect(parseDelveId('delve-long-3-3-1')).toBeNull();
  });

  it('makes a valid floor for every size, floor and many seeds', () => {
    for (const size of ['long', 'vast'] as const)
      for (let seed = 1; seed <= 12; seed++)
        for (let floor = 0; floor < 3; floor++) {
          const q = generateFloor({ size, floors: 3, floor, seed });
          expect(validateQuest(q), `${q.id}`).toEqual([]);
          expect(q.map[0].length).toBe(DELVE_SIZES[size].w);
          // a written quest's order 9 is the campaign's finale: a floor never claims it
          expect(q.order).toBeLessThanOrEqual(8);
        }
    const stress = generateFloor({ size: 'stress', floors: 1, floor: 0, seed: 1 });
    expect(validateQuest(stress)).toEqual([]);
    expect(stress.map.length).toBe(128);
  });

  it('the same id makes the same floor; the last floor holds the warden, the others a stair', () => {
    const a = generateFloor({ size: 'long', floors: 2, floor: 0, seed: 7 });
    expect(generateFloor({ size: 'long', floors: 2, floor: 0, seed: 7 })).toEqual(a);
    expect(a.objective.kind).toBe('escape');
    const last = generateFloor({ size: 'long', floors: 2, floor: 1, seed: 7 });
    expect(last.objective.kind).toBe('slay');
    expect(last.monsters.some((m) => m.boss && m.id === 'deep_warden')).toBe(true);
    expect(questById(delveId({ size: 'long', floors: 2, floor: 1, seed: 7 }))).toEqual(last);
  });

  it('a floor won pays like a quest but leaves the campaign where it was', () => {
    const c = newCampaign();
    const id = delveId({ size: 'long', floors: 1, floor: 0, seed: 3 });
    const end = { ...playQuest(id, c.party, 1, 1).state, phase: 'won' as const };
    const next = finishQuest(c, end, questById(id).reward);
    expect(next.completed).toEqual([]);
    expect(next.party.reduce((n, p) => n + p.gold, 0)).toBeGreaterThan(0);
  });

  it('the bot clears most long floors', () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const id = delveId({ size: 'long', floors: 3, floor: 0, seed });
      if (playQuest(id, kitFor(questById(id).order), seed, 80).state.phase === 'won') wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(4);
  });
});
