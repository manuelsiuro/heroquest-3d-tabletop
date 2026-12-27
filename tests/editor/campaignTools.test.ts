import { describe, expect, it } from 'vitest';
import { QUESTS } from '../../src/content/quests';
import { createGame } from '../../src/engine/state';
import type { FolkDef } from '../../src/engine/types';
import { BUNDLED_SCENARIOS } from '../../src/scenario/bundled';
import { nextChapter } from '../../src/scenario/nextChapter';
import { addChapter, chapterAfterStep, deleteChapter, duplicateChapter, levelsByPosition, loadChapter, moveChapter, questIdError, renameQuest, setCondition, setLevel } from '../../editor/core/chapters';
import { checkConditions, factChoices, pathOf } from '../../editor/core/conditions';
import { factName, factsBefore, knownFacts } from '../../editor/core/facts';
import { createBlankChapter } from '../../editor/core/grid';
import { preflight } from '../../editor/core/preflight';
import { chapterStats, goalDistance, packStats } from '../../editor/core/stats';
import type { ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';
import { campaignReport, playCampaign, playsTheSame, tune, type CampaignOptions, type ChapterReport } from '../../editor/runtime/campaignSimulator';
import { startingAt } from '../../editor/runtime/playtestRun';
import { runBalanceSimulation } from '../../editor/runtime/simulator';
import { byRoom, noTrace, traceGame } from '../../editor/runtime/trace';
import { kitFor, playQuest } from '../../bot/bot';

/** The first `n` bundled scenarios as one pack. */
const bundled = (n: number): ScenarioPack => ({ ...BUNDLED_SCENARIOS[0], id: 'tour', chapters: BUNDLED_SCENARIOS.slice(0, n).map((p) => structuredClone(p.chapters[0])) });
/** Blank chapters `a`, `b`, `c`… */
const blank = (...whens: Array<ScenarioChapter['when']>): ScenarioPack => ({
  ...BUNDLED_SCENARIOS[0],
  chapters: whens.map((when, i) => ({ ...createBlankChapter('abcdefgh'[i], i), ...(when && { when }) })),
});
/** Chapter `i`'s keeper may be told one of two things. */
const withTalk = (p: ScenarioPack, i: number): ScenarioPack => {
  const folk: FolkDef[] = [{ id: 'keeper', x: 1, y: 1 }];
  const talks = { keeper: [{ id: 'hello', replies: [{ id: 'yes', facts: ['oath:kept'] }, { id: 'no', facts: ['oath:broken', 'bless:vigour'] }] }] };
  return { ...p, chapters: p.chapters.map((c, j) => (j === i ? { ...c, quest: { ...c.quest, folk, talks } } : c)) };
};
const messages = (p: ScenarioPack, i: number) => checkConditions(p)[i].problems.map((x) => x.message).join(' ');

describe('the chapters of a pack', () => {
  it('keep their level when they move, are copied or others go', () => {
    const p = bundled(4);
    const level = (q: ScenarioPack) => Object.fromEntries(q.chapters.map((c) => [c.quest.id, c.quest.order]));
    const moved = moveChapter(p, 3, 0);
    expect(moved.chapters.map((c) => c.quest.id)).toEqual([3, 0, 1, 2].map((i) => p.chapters[i].quest.id));
    expect(level(moved)).toEqual(level(p));
    expect(moveChapter(p, 0, -1)).toBe(p);
    expect(moveChapter(p, 3, 4)).toBe(p);
    const twice = duplicateChapter(p, 1);
    expect(twice.chapters).toHaveLength(5);
    expect(twice.chapters[2].quest).toMatchObject({ id: `${p.chapters[1].quest.id}_copy`, order: p.chapters[1].quest.order });
    expect(level(deleteChapter(p, 0))).toEqual({ ...level(p), [p.chapters[0].quest.id]: undefined });
    expect(deleteChapter(blank(undefined), 0).chapters).toHaveLength(1);
  });

  it('take the levels of the game’s campaign on demand, never past the last one', () => {
    const p = levelsByPosition(moveChapter(bundled(4), 3, 0));
    expect(p.chapters.map((c) => c.quest.order)).toEqual([0, 1, 2, 3]);
    expect(levelsByPosition(p)).toBe(p);
    expect(setLevel(p.chapters[0], 40).quest.order).toBe(9);
    expect(addChapter(p).chapters.at(-1)!.quest.order).toBe(4);
  });

  it('a renamed quest is followed by all that waits for it to be won, and by its own messages', () => {
    const base = withTalk(blank(undefined, { has: ['won:a'] }, { not: ['won:a', 'x'] }), 1);
    const p: ScenarioPack = {
      ...base,
      chapters: base.chapters.map((c, i) => {
        if (!i) return { ...c, quest: { ...c.quest, triggers: [{ id: 't', when: { kind: 'round', n: 2 }, spawn: [], message: 'msg.gate' }] }, i18n: { ...c.i18n, messages: { 'msg.gate': { en: 'x', fr: 'x' }, 'msg.gate.a': { en: 'y', fr: 'y' } } } };
        if (i > 1) return c;
        const talks = { keeper: [{ id: 'hello', when: { not: ['won:a'] }, replies: [{ id: 'yes', when: { has: ['won:a'] } }] }] };
        return { ...c, quest: { ...c.quest, folk: [{ ...c.quest.folk![0], when: { has: ['won:a'] } }], talks } };
      }),
    };
    const next = renameQuest(p, 0, 'gate');
    expect(JSON.stringify(next)).not.toContain('won:a"');
    expect(next.chapters.map((c) => c.when)).toEqual([undefined, { has: ['won:gate'] }, { not: ['won:gate', 'x'] }]);
    expect(next.chapters[1].quest.folk![0].when).toEqual({ has: ['won:gate'] });
    expect(next.chapters[1].quest.talks!.keeper![0]).toEqual({ id: 'hello', when: { not: ['won:gate'] }, replies: [{ id: 'yes', when: { has: ['won:gate'] } }] });
    expect(Object.keys(next.chapters[0].i18n.messages!)).toEqual(['msg.gate', 'msg.gate.gate']);
    // a map that says nothing of it is still the one that was measured
    expect(next.chapters[2].quest).toBe(p.chapters[2].quest);
    expect(renameQuest(p, 2, 'end').chapters[1]).toBe(p.chapters[1]);
    expect(renameQuest(next, 0, 'a')).toEqual(p);
  });

  it('refuse an id that is taken or not one, and leave twins’ conditions alone', () => {
    const p = blank(undefined, { has: ['won:a'] });
    expect(renameQuest(p, 0, 'b')).toBe(p);
    expect(questIdError(p, 0, 'b')).toMatch(/Chapter 2/);
    expect(['', 'a b', 'é'].every((id) => questIdError(p, 0, id))).toBe(true);
    const twins = { ...p, chapters: [p.chapters[0], ...p.chapters] };
    expect(renameQuest(twins, 0, 'c').chapters[2].when).toEqual({ has: ['won:a'] });
  });

  it('take a ready chapter after the last one, or in place of one, whose turn it takes', () => {
    const p = setLevel(createBlankChapter('z'), 9);
    const full = { ...blank(undefined, { has: ['won:a'] }), chapters: [...blank(undefined, { has: ['won:a'] }).chapters, p] };
    const added = loadChapter(full, createBlankChapter('a', 3));
    expect(added.chapters.at(-1)!.quest).toMatchObject({ order: 9 });
    expect(added.chapters.at(-1)!.quest.id).not.toBe('a');
    const put = loadChapter(full, createBlankChapter('new', 3), 0);
    expect(put.chapters[1].when).toEqual({ has: ['won:new'] });
    expect(loadChapter(full, createBlankChapter('new', 3), 1).chapters[1]).toMatchObject({ when: { has: ['won:a'] }, quest: { id: 'new', order: 3 } });
  });

  it('show the one a step back or forward changed', () => {
    const p = blank(undefined, undefined, undefined);
    const edited = { ...p, chapters: p.chapters.map((c, i) => (i === 2 ? setLevel(c, 7) : c)) };
    expect(chapterAfterStep(edited, p, 0)).toBe(2);
    expect(chapterAfterStep(edited, p, 2)).toBe(2);
    // moved: the one on screen stays there; added and undone: the last one left
    expect(chapterAfterStep(moveChapter(p, 0, 2), p, 2)).toBe(0);
    expect(chapterAfterStep(addChapter(p), p, 3)).toBe(2);
    expect(chapterAfterStep(deleteChapter(p, 1), p, 0)).toBe(1);
  });

  it('drop an empty condition', () => {
    const c = setCondition(createBlankChapter('a'), { has: ['won:b'], not: [] });
    expect(c.when).toEqual({ has: ['won:b'] });
    expect('when' in setCondition(c, { has: [], not: [] })).toBe(false);
  });
});

describe('what comes next', () => {
  it('is the first chapter not done whose condition holds', () => {
    const p = blank(undefined, { has: ['x'] }, undefined);
    expect(nextChapter(p, [], [])).toBe(0);
    expect(nextChapter(p, ['a'], ['won:a'])).toBe(2);
    expect(nextChapter(p, ['a'], ['won:a', 'x'])).toBe(1);
    expect(nextChapter(p, ['a', 'b', 'c'], ['x'])).toBe(-1);
  });
});

describe('conditions', () => {
  it('know the facts of chapters won and of the answers given', () => {
    const p = withTalk(blank(undefined, undefined), 0);
    expect(knownFacts(p.chapters)).toEqual([
      { fact: 'won:a', from: [0] },
      { fact: 'oath:kept', from: [0], said: 'keeper' },
      { fact: 'oath:broken', from: [0], said: 'keeper' },
      { fact: 'won:b', from: [1] },
    ]);
    expect(factsBefore(p.chapters, 1)).toEqual(['won:a', 'oath:kept', 'oath:broken']);
    // what is said in a chapter is known to its later talks, not as it begins
    const known = (inTalk: boolean) => factChoices(p, 0, inTalk).filter((f) => !f.later).map((f) => f.fact);
    expect([known(false), known(true)]).toEqual([[], ['oath:kept', 'oath:broken']]);
    expect(factName('  oath  kept ')).toBe('oath_kept');
  });

  it('say which chapters are branches', () => {
    const p = withTalk(blank(undefined, { has: ['oath:kept'] }, { not: ['won:b'] }, undefined), 0);
    expect(checkConditions(p).map((c) => c.verdict)).toEqual(['always', 'sometimes', 'sometimes', 'always']);
    expect(checkConditions(p).flatMap((c) => c.problems)).toEqual([]);
    expect(pathOf(p, new Set(['oath:kept'])).path).toEqual([0, 1, 3]);
    expect(pathOf(p, new Set()).path).toEqual([0, 2, 3]);
    // the company that comes to the third chapter
    expect(pathOf(p, new Set(['oath:kept']), 2).facts).toEqual(['won:a', 'oath:kept', 'won:b']);
  });

  it('warn of one that never holds, always holds, or looks ahead', () => {
    expect(messages(blank(undefined, { not: ['won:a'] }), 1)).toMatch(/never hold/);
    expect(messages(blank(undefined, { has: ['won:a'] }), 1)).toMatch(/always holds/);
    expect(messages(blank({ has: ['won:b'] }, undefined), 0)).toMatch(/later one/);
    expect(messages(blank({ has: ['won:a'] }), 0)).toMatch(/itself/);
    expect(messages(blank(undefined, { has: ['nobody:knows'] }), 1)).toMatch(/Nothing in this campaign/);
    expect(messages(blank(undefined, { has: ['won:a'], not: ['won:a'] }), 1)).toMatch(/both for and against/);
    // through another branch: b is played only without the oath, c asks for both
    expect(messages(withTalk(blank(undefined, { not: ['oath:kept'] }, { has: ['won:b', 'oath:kept'] }), 0), 2)).toMatch(/never hold/);
  });
});

describe('statistics', () => {
  it('measure the way to each goal of the campaign', () => {
    for (const q of QUESTS) expect(goalDistance(q), q.id).toBeGreaterThan(0);
    const walled = structuredClone(QUESTS[1]);
    walled.doors = [];
    expect(goalDistance(walled)).toBeNull();
  });

  it('count what a chapter holds', () => {
    const [c] = bundled(1).chapters;
    const s = chapterStats(c);
    expect(s.gold).toBeGreaterThanOrEqual(c.quest.reward);
    expect(s.foes).toBe(c.quest.monsters.length);
    expect(s.byRoom.reduce((n, r) => n + r.threat, 0)).toBeCloseTo(s.threat);
    expect(s.minutes).toBeGreaterThan(0);
    expect(chapterStats({ ...c, i18n: { ...c.i18n, spoken: { en: 'one two three', fr: 'un deux trois quatre' } } }).words).toBeGreaterThan(s.words);
  });

  it('warn of a spike, of missing treasure and of the same goal again and again', () => {
    const p = bundled(3);
    const [a] = p.chapters;
    const poor = { ...a, quest: { ...a.quest, chests: [], prize: undefined } };
    const horde = { ...a, quest: { ...a.quest, monsters: a.quest.monsters.map((m) => ({ ...m, body: 20, atk: 7 })) } };
    const said = packStats({ ...p, chapters: [a, poor, horde] }).warnings.map((w) => `${w.chapter} ${w.message}`);
    expect(said.some((m) => /^1 No treasure/.test(m))).toBe(true);
    expect(said.some((m) => /^2 A sudden spike/.test(m))).toBe(true);
    expect(said.some((m) => /^2 The same goal/.test(m))).toBe(true);
    expect(packStats({ ...p, chapters: [a] }).warnings).toEqual([]);
  });
});

describe('the publish check', () => {
  const items = (p: ScenarioPack, id: string) => preflight(p, null).find((c) => c.id === id)!.items;

  it('finds twins, missing texts and things out of reach', () => {
    const p = bundled(2);
    expect(items(p, 'rules').filter((x) => x.severity === 'error')).toEqual([]);
    expect(items({ ...p, chapters: [p.chapters[0], p.chapters[0]] }, 'rules')[0]).toMatchObject({ severity: 'error', chapter: 1 });
    const mute = structuredClone(p);
    mute.chapters[1].i18n.goal.fr = '';
    mute.campaign = { camp: true, prologue: { en: 'Once', fr: '' }, epilogue: { en: '', fr: '' } };
    expect(items(mute, 'texts').map((x) => x.message)).toEqual(expect.arrayContaining(['The prologue: no text in French.', 'Its goal: no text in French.']));
    const shut = structuredClone(p);
    shut.chapters[0].quest.doors = [];
    expect(items(shut, 'reach').length).toBeGreaterThan(0);
  });

  it('judges the balance by the simulation, and says when there is none', () => {
    const p = bundled(1);
    expect(preflight(p, null).find((c) => c.id === 'balance')!.pending).toBeTruthy();
    const said = (winRate: number, tries = 10) => preflight(p, [{ tries, winRate }]).find((c) => c.id === 'balance')!.items.map((x) => x.message).join();
    expect(said(0.1)).toMatch(/Too hard/);
    expect(said(0.8)).toBe('');
    expect(said(0.8, 2)).toMatch(/Too few/);
  });
});

describe('the trace of a game', () => {
  it('ends where the heroes stand, whatever moved them, and loses only the Body they had', () => {
    for (const id of ['cartographer', 'galleries', 'fallinghall']) {
      const q = QUESTS.find((x) => x.id === id)!;
      const w = Math.max(...q.map.map((r) => r.length));
      for (let seed = 1; seed <= 3; seed++) {
        const party = kitFor(q.order, seed);
        const run = playQuest(id, party, seed);
        const t = traceGame(createGame(q, party, seed), run.events, w);
        for (const h of run.state.heroes) expect(t.walk[h.y * w + h.x], `${id} ${seed} ${h.id}`).toBeGreaterThan(0);
        for (const i of Object.keys(t.walk)) expect('# ').not.toContain(q.map[Math.floor(Number(i) / w)][Number(i) % w]);
        const blows = run.events.reduce((n, e) => n + (e.t === 'attack' && e.to.kind === 'hero' ? e.damage : e.t === 'damage' && e.to.kind === 'hero' ? e.amount : 0), 0);
        const lost = byRoom(q.map, w, t.body).reduce((n, r) => n + r.n, 0);
        expect(lost).toBeLessThanOrEqual(blows);
        expect(lost).toBeGreaterThan(blows * 0.7);
        expect(Object.values(t.falls).reduce((a, b) => a + b, 0)).toBe(run.events.filter((e) => e.t === 'down').length);
      }
    }
  });
});

describe('a simulated campaign', () => {
  const options: CampaignOptions = { preset: 'fresh', said: [], tries: 4, maxRounds: 60 };

  it('keeps one company from chapter to chapter, the same for the same seed', () => {
    const p = bundled(4);
    const run = playCampaign(p, options, 1);
    expect(run).toEqual(playCampaign(p, options, 1));
    expect(run.lostAt).toBeNull();
    expect(run.chapters.map((c) => c.chapter)).toEqual([0, 1, 2, 3]);
    expect(run.facts).toEqual(p.chapters.map((c) => `won:${c.quest.id}`));
    const purse = (i: number) => run.chapters[i].company.party.reduce((n, h) => n + h.gold, 0);
    expect(purse(0)).toBe(0);
    expect(run.chapters[1].company.completed).toEqual([p.chapters[0].quest.id]);
    const report = campaignReport(p, options, [run]);
    expect(report.finished).toBe(1);
    expect(report.chapters.map((c) => c.reached)).toEqual([1, 1, 1, 1]);
    expect(report.end!.gold).toBeGreaterThan(0);
  });

  it('passes over the branches not taken, and stops where asked', () => {
    let p = bundled(3);
    p = withTalk(p, 0);
    p.chapters[1] = { ...p.chapters[1], when: { has: ['oath:kept'] } };
    const played = (o: Partial<CampaignOptions>) => playCampaign(p, { ...options, ...o }, 2).chapters.map((c) => c.chapter);
    expect(played({})).toEqual([0, 2]);
    expect(played({ said: ['oath:kept'] })).toEqual([0, 1, 2]);
    expect(played({ said: ['oath:kept'], until: 1 })).toEqual([0]);
    expect(played({ until: 0 })).toEqual([]);
    expect(campaignReport(p, options, [playCampaign(p, options, 2)]).chapters.map((c) => c.passed)).toEqual([0, 1, 0]);
  });

  it('gives a campaign up after its tries, and says where', () => {
    const p = bundled(2);
    p.chapters[1].quest.monsters = p.chapters[1].quest.monsters.map((m) => ({ ...m, body: 40, atk: 12, awake: true, fixed: true }));
    const runs = [1, 2, 3, 4, 5].map((seed) => playCampaign(p, { ...options, tries: 2 }, seed));
    const report = campaignReport(p, options, runs);
    expect(report.finished).toBe(0);
    expect(report.chapters[1]).toMatchObject({ reached: 5, lost: 5, winRate: 0, tries: 2 });
    const t = tune(p.chapters[1], report.chapters[1], (r) => `room ${r}`, (m) => m);
    expect(t.verdict).toBe('hard');
    expect(t.advice).toMatch(/Most Body is lost in room/);
  });

  it('advises a level only where it changes the foes', () => {
    const c = bundled(3).chapters[2];
    const r: ChapterReport = { reached: 10, lost: 0, passed: 0, winRate: 0.3, deaths: 2, rounds: 20, tries: 2, gold: 0, finds: 0, trace: noTrace(), games: 10, body: 0, rooms: [], foes: [] };
    const at = (habitats: ScenarioChapter['quest']['habitats']) => tune({ ...c, quest: { ...c.quest, order: 2, habitats } }, r, String, String);
    expect(at(['crypts' as never]).level).toBe(1);
    expect(at(undefined).level).toBeUndefined();
    expect(tune(c, { ...r, reached: 2 }, String, String).verdict).toBe('few');
  });
});

describe('a playtest and a balance run', () => {
  it('starts on the chosen tile, with the four heroes on free tiles and the quest untouched', () => {
    const q = bundled(2).chapters[1].quest;
    const before = structuredClone(q);
    const there = startingAt(q, [7, 7]);
    expect(there.start[0]).toEqual([7, 7]);
    expect(new Set(there.start.map(String)).size).toBe(4);
    expect(q).toEqual(before);
  });

  it('hands over what the simulated games did on the map', async () => {
    const seen: Array<[number, number]> = [];
    await runBalanceSimulation(bundled(1).chapters[0], { runs: 2, preset: 'fresh', onTrace: (t, games) => seen.push([Object.keys(t.walk).length, games]) });
    expect(seen).toHaveLength(1);
    expect(seen[0][0]).toBeGreaterThan(10);
    expect(seen[0][1]).toBe(2);
  });

  it('keeps a measure while the maps, the conditions and the camp stay as they were', () => {
    const p = bundled(3);
    expect(playsTheSame(p, { ...p, title: { en: 'Other', fr: 'Autre' } })).toBe(true);
    expect(playsTheSame(p, moveChapter(p, 0, 1))).toBe(false);
    expect(playsTheSame(p, { ...p, chapters: p.chapters.map((c) => setCondition(c, { has: ['won:x'] })) })).toBe(false);
  });
});
