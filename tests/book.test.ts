// What each hero did in a quest, the company's book, its deeds, and today's vault.
import { describe, expect, it } from 'vitest';
import { DEED_IDS, DEEDS } from '../src/content/deeds';
import { FINDS } from '../src/content/finds/finds';
import { DELVE_BOSSES } from '../src/content/delve/spec';
import { questById, QUESTS } from '../src/content/quests';
import { newCampaign } from '../src/engine/campaign';
import { DAILY_SCORE, dailyOf, dailyScore, dayOf } from '../src/engine/daily';
import { createGame } from '../src/engine/state';
import { bestMoments, FEATS, newTally, tally } from '../src/engine/tally';
import { type GameState } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { loadBook, writeQuest, type Book } from '../src/game/book';
import { en } from '../src/i18n/en';
import { DEED_ICON } from '../src/ui/camp/deedIcons';
import { kitFor } from '../bot/bot';
import { heroTurn } from '../bot/turn';
import type { BotRun } from '../bot/run';

/** The bot's game of a quest, its events counted step by step as the screen does. */
function played(questId: string, seed: number, start?: GameState) {
  const q = questById(questId);
  const run: BotRun = { state: start ?? createGame(q, kitFor(q.order, seed), seed), events: [], actions: [] };
  const tl = newTally();
  let seen = 0;
  for (let k = 0; run.state.phase === 'heroes' && k < 3000 && run.state.round < 60; k++) {
    heroTurn(run);
    tally(tl, run.events.slice(seen), run.state);
    seen = run.events.length;
  }
  return { end: run.state, tl, events: run.events };
}
const empty = (): Book => loadBook();

describe('the tally of a quest', () => {
  const { end, tl, events } = played('lanterns', 3);

  it('counts every foe felled, and what the heroes took and gave', () => {
    const deaths = events.filter((e) => e.t === 'death' && e.who.kind === 'monster').length;
    expect(Object.values(tl.felled).reduce((n, k) => n + k, 0)).toBe(deaths);
    expect(deaths).toBeGreaterThan(3);
    const heroes = Object.values(tl.heroes);
    expect(heroes.reduce((n, h) => n + h.slain, 0)).toBeLessThanOrEqual(deaths);
    expect(heroes.reduce((n, h) => n + h.dealt, 0)).toBeGreaterThan(5);
    expect(heroes.reduce((n, h) => n + h.falls, 0)).toBe(events.filter((e) => e.t === 'down').length);
    expect(end.phase).toBe('won');
  });

  it('tells a moment for each hero, no two the same feat', () => {
    const told = Object.values(bestMoments(tl)).filter((m) => m !== null);
    expect(told.length).toBeGreaterThan(2);
    expect(new Set(told.map((m) => m.feat)).size).toBe(told.length);
    for (const m of told) expect(m.n).toBeGreaterThan(0);
    expect(Object.values(bestMoments(newTally()))).toEqual([null, null, null, null]);
    for (const f of FEATS) expect(`feat.${f}` in en).toBe(true);
  });
});

describe('the company’s book', () => {
  const { end, tl } = played('lanterns', 3);
  const write = (b: Book, over: Partial<GameState> = {}, day?: string) => writeQuest(b, { ...end, ...over }, tl, newCampaign(), { day, gold: 100, now: 5 });

  it('notes creatures, finds, records and deeds, once each', () => {
    const one = write(empty());
    expect(one.newFoes.length).toBeGreaterThan(1);
    expect(one.deeds).toContain('first_light');
    expect(one.records).toEqual([]);
    expect(one.book.quests.lanterns).toMatchObject({ wins: 1, rounds: end.round });
    const two = write(one.book);
    expect(two.newFoes).toEqual([]);
    expect(two.newFinds).toEqual([]);
    expect(two.deeds).not.toContain('first_light');
    expect(two.records).toEqual([]);
    expect(write(two.book, { round: end.round - 1 }).records).toEqual(['rounds']);
    // the book given is never changed
    expect(empty().quests).toEqual({});
  });

  it('a lost quest still teaches the creatures, but sets no record', () => {
    const lost = write(empty(), { phase: 'lost' });
    expect(lost.newFoes.length).toBeGreaterThan(1);
    expect(lost.book.quests).toEqual({});
    expect(lost.deeds).not.toContain('first_light');
  });

  it('notes finds only when they come home, and never those lent for a day', () => {
    const heroes = structuredClone(end.heroes);
    heroes[0].finds.spare = ['oathblade'];
    expect(write(empty(), { heroes }).newFinds).toContain('oathblade');
    expect(write(empty(), { heroes, phase: 'lost' }).newFinds).toEqual([]);
    expect(write(empty(), { heroes }, '2026-01-01').newFinds).toEqual([]);
  });

  it('claims nothing about falls for a quest counted from its middle', () => {
    const w = writeQuest(empty(), { ...end, questId: 'bellfield' }, { ...newTally(), partial: true }, newCampaign(), { gold: 0, now: 5 });
    expect(w.book.quests.bellfield.falls).toBeUndefined();
    expect(w.deeds).not.toContain('all_home');
    expect(w.deeds).not.toContain('untouched');
  });

  it('keeps the best score of a day', () => {
    const one = write(empty(), {}, '2026-01-01');
    expect(one.book.quests).toEqual({});
    const worse = write(one.book, { phase: 'lost' }, '2026-01-01');
    expect(worse.book.days['2026-01-01']).toEqual({ best: one.score, tries: 2, won: true });
    expect(write(worse.book, { round: 1 }, '2026-01-01').records).toEqual(['day']);
  });

  it('every deed has a picture and words, and none is given for nothing', () => {
    const s = createGame(questById('lanterns'), newCampaign().party, 1);
    for (const id of DEED_IDS) {
      expect(DEED_ICON[id]).toBeDefined();
      expect(`deed.${id}` in en && `deed.${id}.desc` in en, id).toBe(true);
      expect(DEEDS[id]({ won: false, end: s, tally: newTally(), campaign: newCampaign(), order: 1, delveDone: false, floors: 0, days: 0, kinds: 0, slain: 0, finds: 0, bosses: 0, lands: 0 }), id).toBe(false);
    }
    expect(QUESTS[QUESTS.length - 1].order).toBe(9);
  });
});

describe('today’s vault', () => {
  const days = Array.from({ length: 8 }, (_, i) => dayOf(new Date(2026, 11, 20 + i)));

  it('is the same all day, another the next, and a valid floor with a master', () => {
    expect(days[0]).toBe('2026-12-20');
    expect(dailyOf(days[0])).toEqual(dailyOf(days[0]));
    expect(new Set(days.map((d) => dailyOf(d).questId)).size).toBe(days.length);
    for (const d of days) {
      const { questId, party } = dailyOf(d);
      const q = questById(questId);
      expect(validateQuest(q)).toEqual([]);
      expect(DELVE_BOSSES.map((b) => b.name)).toContain(q.monsters.find((m) => m.boss)!.name);
      for (const h of party) {
        expect(Object.keys(h.finds.worn).length, `${d} ${h.cls}`).toBeGreaterThan(1);
        for (const id of Object.values(h.finds.worn)) expect(FINDS[id]).toBeDefined();
        expect(h.talents).toHaveLength(1);
      }
    }
  });

  it('can be won, and a win always scores more than the same run lost', () => {
    let wins = 0;
    for (const d of days) {
      const daily = dailyOf(d);
      const { end, tl } = played(daily.questId, 1, createGame(questById(daily.questId), daily.party, daily.seed, { mutators: daily.mutators }));
      if (end.phase === 'won') wins++;
      const felled = Object.values(tl.felled).reduce((n, k) => n + k, 0);
      expect(dailyScore({ ...end, phase: 'won' }, felled, 200, 0) - dailyScore({ ...end, phase: 'lost' }, felled, 200, 0)).toBeGreaterThan(DAILY_SCORE.won / 2);
    }
    expect(wins).toBeGreaterThanOrEqual(3);
    expect(wins).toBeLessThan(days.length + 1);
    console.log('daily wins', wins, 'of', days.length);
  });
});
