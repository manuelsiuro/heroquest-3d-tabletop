import { describe, expect, it } from 'vitest';
import { tierOf } from '../src/content/bestiary/haunting';
import { QUESTS } from '../src/content/quests';
import { TRADE } from '../src/content/traders';
import type { PartyHero } from '../src/engine/types';
import { KITS, kitFor, measureQuest, playQuest } from '../bot/bot';
import { findsOf } from '../bot/botCamp';

/** (a multiple of the kits kept: each plays as often as the others) */
const SEEDS = 168;

/** The bot's least win rate, with the kits of played campaigns: whole campaigns win a chapter 96% of the time or more at the first try... */
const MIN_WIN = 0.9;
/** ...and the finale 66% (400 campaigns; ±3.6 here). */
const FINALE = [0.56, 0.78] as const;

describe('every quest is winnable and the curve rises', () => {
  const results = QUESTS.map((q) => ({ id: q.id, ...measureQuest(q, SEEDS) }));

  it.each(results.map((r) => [r.id, r] as const))('%s is won by the bot often enough', (_id, r) => {
    expect(r.win).toBeGreaterThanOrEqual(r.id === 'throne' ? FINALE[0] : MIN_WIN);
  });

  it('difficulty never drops by much from one quest to the next', () => {
    const score = results.map((r) => r.deaths + 4 * (1 - r.win));
    for (let i = 1; i < score.length; i++) expect(score[i], results[i].id).toBeGreaterThan(score[i - 1] - 0.35);
    expect(score[score.length - 1]).toBeGreaterThan(score[0] + 1);
    expect(results[results.length - 1].win).toBeLessThanOrEqual(FINALE[1]);
  });

  it('a seeded playthrough of the tutorial is stable', () => {
    const run = playQuest('ashgate', kitFor(0), 7);
    expect(run.actions).toMatchSnapshot();
    expect(run.state.phase).toBe('won');
  });
});

describe('what a company holds as the campaign goes on (bot/kits.json)', () => {
  const mean = (kits: PartyHero[][], of: (party: PartyHero[]) => number) => kits.reduce((n, p) => n + of(p), 0) / kits.length;
  const worn = (p: PartyHero[]) => findsOf(p).worn.length / p.length;
  const best = (p: PartyHero[]) => findsOf(p).worn.filter((id) => tierOf(id) >= 4).length / p.length;
  const purse = (p: PartyHero[]) => p.reduce((n, h) => n + h.gold, 0);

  it('has kits for every quest, and for the campaign won', () => {
    expect(KITS).toHaveLength(QUESTS.length + 1);
  });

  it('finds stay special: more with each quest, never a full set, few of the best by the fifth', () => {
    KITS.forEach((kits, i) => i && expect(mean(kits, worn)).toBeGreaterThan(mean(KITS[i - 1], worn)));
    expect(mean(KITS[5], worn)).toBeLessThan(4);
    expect(mean(KITS[5], best)).toBeLessThan(1);
    expect(mean(KITS[QUESTS.length], worn)).toBeLessThan(6.5);
  });

  it('gold never runs over: a whole company cannot buy two of the best finds with what it has left', () => {
    for (const kits of KITS) expect(mean(kits, purse)).toBeLessThan(2 * TRADE.price[5]);
  });
});
