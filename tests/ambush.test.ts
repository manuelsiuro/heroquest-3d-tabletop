// The ambushes on the vale's roads: their boards, what each kind asks, and how hard they are.
import { describe, expect, it } from 'vitest';
import { parseWorldId, WILD_GEN, WILD_KINDS, wildId, wildKind, type WildKind, WILDS } from '../src/content/world/ids';
import { wildBoard } from '../src/content/world/wild';
import { questById } from '../src/content/quests';
import { castQuest } from '../src/engine/casting';
import { boardOf } from '../src/engine/board';
import { hash } from '../src/engine/rng';
import { startRound } from '../src/engine/rounds';
import { onSlain } from '../src/engine/outcome';
import { createGame, freshParty } from '../src/engine/state';
import type { GameState, QuestDef } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { LANGS, setLang, t } from '../src/i18n';
import { linesFor } from '../src/ui/chronicle';
import { objectiveProgress } from '../src/ui/objective';
import { questT, questText } from '../src/ui/text';
import { kitFor, playQuest } from '../bot/bot';
import { ok, place } from './helpers';
import { VALE_LANDS } from '../src/content/world/regions/vale/ids';

/** The n-th ambush of a kind on a land. */
const idOf = (kind: WildKind, n = 1, level = 3, land: (typeof WILDS)[number] = 'forest') => wildId(land, level, n * WILD_KINDS.length + WILD_KINDS.indexOf(kind));
const start = (kind: WildKind, level = 3) => createGame(questById(idOf(kind, 1, level)), freshParty(), 1);
/** Every foe but the leader gone and the whole board seen; what the rules need to go on from there. */
const quiet = (s: GameState) => {
  s.monsters = s.monsters.filter((m) => m.id === 'leader');
  s.explored.fill(1);
  return { s, q: questById(s.questId), b: boardOf(questById(s.questId)), ev: [] };
};

describe('the boards of the ambushes', () => {
  it('move WILD_GEN on when they change (a fight under way is dropped then: its board is made again from its id)', () => {
    const boards = VALE_LANDS.flatMap((land) => Array.from({ length: 30 }, (_, seed) => questById(wildId(land, 1 + (seed % 9), seed + 1))));
    // (not the foes' own dice and Body: how hard those yet to come are may be tuned under a fight)
    const ground = JSON.stringify(boards, (key, v) => (key === 'atk' || key === 'body' ? undefined : v));
    expect([WILD_GEN, hash(ground)]).toEqual([1, 1197062258]);
  });

  it('keep most of their foes on cramped ground', () => {
    for (const seed of [66456, 67035]) for (const land of WILDS) expect(questById(wildId(land, 4, seed)).monsters.length).toBeGreaterThanOrEqual(3);
  });

  it('are sound, whatever the land, the level and the seed', () => {
    for (const land of WILDS)
      for (let seed = 1; seed <= 270; seed++) {
        const id = wildId(land, 1 + (seed % 9), seed);
        const q = questById(id);
        expect(validateQuest(q), id).toEqual([]);
        expect(q.monsters.length, id).toBeGreaterThanOrEqual(2);
        for (const m of q.monsters) expect(q.start.every(([x, y]) => Math.max(Math.abs(x - m.x), Math.abs(y - m.y)) > 2), id).toBe(true);
      }
  });

  it('come out the same from the same id, and not from another', () => {
    for (const land of WILDS)
      for (let seed = 1; seed <= 10; seed++) {
        const id = wildId(land, 5, seed);
        const again = wildBoard(id, land, 5, seed, validateQuest);
        expect(again).toEqual(questById(id));
        expect(again).not.toBe(questById(id));
        expect(questById(wildId(land, 5, seed + 5)).map).not.toEqual(again.map);
      }
  });

  it('ask what their seed says, on every land', () => {
    const asks: Record<WildKind, QuestDef['objective']['kind']> = { break: 'escape', hold: 'hold', slay: 'slay', rescue: 'rescue', toll: 'retrieve' };
    for (const land of WILDS)
      for (let seed = 1; seed <= 25; seed++) expect(questById(wildId(land, 4, seed)).objective.kind).toBe(asks[wildKind(seed)]);
    for (const id of ['wild.forest@3.12', 'wild.streets@3.12']) expect(parseWorldId(id)?.wild?.seed).toBe(12);
  });

  it('lay every land out in several ways', () => {
    const has = (land: (typeof WILDS)[number], pred: (q: QuestDef) => boolean) => Array.from({ length: 40 }, (_, k) => questById(wildId(land, 3, k + 1))).filter(pred).length;
    const lies = (type: string) => (q: QuestDef) => Boolean(q.terrain?.some((x) => x.type === type));
    expect(has('forest', lies('water'))).toBeGreaterThan(4);
    expect(has('forest', lies('dark'))).toBeGreaterThan(4);
    expect(has('peaks', (q) => Boolean(q.pieces?.some((p) => p.type === 'bridge')))).toBeGreaterThan(4);
    expect(has('peaks', (q) => lies('chasm')(q) && !q.pieces?.length)).toBeGreaterThan(4);
    expect(has('streets', (q) => q.furniture.some((f) => f.type === 'well'))).toBeGreaterThan(4);
    expect(has('streets', lies('rubble'))).toBe(40);
  });

  it('hold the land’s own creatures, awake, and harder further on', () => {
    const might = (level: number) => {
      let sum = 0;
      for (let n = 1; n <= 12; n++) for (const m of castQuest(questById(idOf('break', n, level)), freshParty(), n).monsters) sum += m.atk ?? 0;
      return sum;
    };
    expect(might(9)).toBeGreaterThan(might(5));
    expect(might(5)).toBeGreaterThan(might(1));
    const s = start('break');
    expect(s.monsters.every((m) => m.aware)).toBe(true);
    // the camp has not heard yet
    const camps = [1, 2, 3, 4, 5, 6].map((n) => createGame(questById(idOf('slay', n)), freshParty(), 1));
    expect(camps.some((c) => c.monsters.some((m) => !m.aware))).toBe(true);
  });
});

describe('what each kind asks', () => {
  it('break through: the first at the far end wins it', () => {
    const s = start('break');
    quiet(s);
    const [x, y] = questById(s.questId).exit!;
    place(s, s.active, x - 1, y, 5);
    const { state, events } = ok(s, { a: 'move', x, y });
    expect(state.phase).toBe('won');
    expect(linesFor(events, state).map((l) => l.text.k)).toContain('log.escape.road');
  });

  it('hold out: won when the last round is over, and not a round before', () => {
    const s = start('hold');
    const { objective, triggers, exit } = questById(s.questId);
    expect(exit).toBeUndefined();
    if (objective.kind !== 'hold') throw new Error(objective.kind);
    const ctx = quiet(s);
    s.round = objective.rounds - 1;
    startRound(ctx);
    expect([s.phase, s.round]).toEqual(['heroes', objective.rounds]);
    startRound(ctx);
    expect([s.phase, s.round]).toEqual(['won', objective.rounds]);
    // every wave has the time to arrive
    for (const tr of triggers!) expect(tr.when.kind === 'round' && tr.when.n < objective.rounds).toBe(true);
  });

  it('hold out: lost with the last hero', () => {
    const lost = Array.from({ length: 40 }, (_, k) => playQuest(idOf('hold', k + 1, 9), kitFor(1, k), k + 1).state).filter((s) => s.phase === 'lost');
    expect(lost.length).toBeGreaterThan(20);
    for (const s of lost) expect(s.heroes.some((h) => h.alive)).toBe(false);
  });

  it('kill the leader: the others do not matter', () => {
    const s = start('slay');
    const ctx = { ...quiet(createGame(questById(s.questId), freshParty(), 1)), s };
    onSlain(ctx, s.monsters.find((m) => m.id !== 'leader')!);
    expect(s.phase).toBe('heroes');
    onSlain(ctx, s.monsters.find((m) => m.id === 'leader')!);
    expect(s.phase).toBe('won');
  });

  it('free the carter: only he makes the end of the road a victory', () => {
    const s = start('rescue');
    quiet(s);
    const [x, y] = questById(s.questId).exit!;
    place(s, s.active, x - 1, y, 5);
    expect(ok(s, { a: 'move', x, y }).state.phase).toBe('heroes');
    s.companion = { ...s.companion!, freed: true, leader: s.active };
    expect(ok(s, { a: 'move', x, y }).state.phase).toBe('won');
  });

  it('take the toll chest: worth the most, and always with a find', () => {
    const s = start('toll');
    quiet(s);
    const chest = s.chests.find((c) => c.relic === 'toll_chest')!;
    expect(chest.finds).toHaveLength(1);
    expect(chest.gold).toBeGreaterThan(questById(idOf('break')).chests[0].gold);
    const [x, y] = questById(s.questId).exit!;
    place(s, s.active, x - 1, y, 5);
    expect(ok(s, { a: 'move', x, y }).state.phase).toBe('heroes');
    s.heroes.find((h) => h.id === s.active)!.relic = 'toll_chest';
    expect(ok(s, { a: 'move', x, y }).state.phase).toBe('won');
  });

  it('brings the later foes as strong as the level says', () => {
    const s = start('hold', 9);
    const q = questById(s.questId);
    const ctx = quiet(s);
    s.round = 1;
    startRound(ctx);
    const came = s.monsters.filter((m) => m.id.startsWith('w')).slice(0, q.triggers![0].spawn.length);
    expect(came.map((m) => [m.type, m.body, m.maxBody, m.atk])).toEqual(q.triggers![0].spawn.map((sp) => [sp.type, sp.body, sp.body, sp.atk]));
  });
});

describe('their words', () => {
  it('are there for every kind and land, in both languages', () => {
    for (const lang of LANGS) {
      setLang(lang);
      for (const land of WILDS)
        for (const kind of WILD_KINDS)
          for (const level of [1, 5, 9]) {
            const id = idOf(kind, 1, level, land);
            for (const part of ['title', 'brief', 'goal'] as const) {
              const text = questT(id, part);
              expect(text, `${lang} ${id} ${part}`).not.toBe(questText(id, part).k);
              expect(text, `${lang} ${id} ${part}`).not.toMatch(/[{}|]/);
            }
            for (const tr of questById(id).triggers ?? []) expect(t(tr.message!)).not.toBe(tr.message);
          }
    }
    setLang('en');
  });

  it('count the rounds left to hold', () => {
    const s = start('hold');
    expect(objectiveProgress(s)).toBe('Hold out: 7 more rounds');
    s.round = 7;
    expect(objectiveProgress(s)).toBe('Hold out: 1 more round');
    s.phase = 'won';
    expect(objectiveProgress(s)).toBeNull();
  });
});

describe('how hard they are', () => {
  it.each(WILD_KINDS)('%s: mostly won, not without a scare, and soon over', (kind) => {
    let [won, falls, rounds, n] = [0, 0, 0, 0];
    for (const land of VALE_LANDS)
      for (const level of [1, 3, 5, 7, 9])
        // (the first dozen are easier than most: 24 come out as a hundred do)
        for (let seed = 1; seed <= 24; seed++, n++) {
          const { state } = playQuest(idOf(kind, seed, level, land), kitFor(level, seed), seed);
          if (state.phase === 'won') won++;
          falls += state.heroes.reduce((sum, h) => sum + (h.falls ?? 0), 0);
          rounds += state.round;
        }
    expect(won / n).toBeGreaterThan(0.72);
    expect(won / n).toBeLessThan(0.98);
    expect(falls / n).toBeGreaterThan(0.8);
    expect(rounds / n).toBeLessThan(13);
  });

  it.each(WILDS.filter((land) => !(VALE_LANDS as readonly string[]).includes(land)))('%s: no harder there than on the vale’s roads', { timeout: 120_000 }, (land) => {
    let [won, n] = [0, 0];
    for (const kind of WILD_KINDS) for (const level of [1, 5, 9]) for (let seed = 1; seed <= 4; seed++, n++) if (playQuest(idOf(kind, seed, level, land), kitFor(level, seed), seed).state.phase === 'won') won++;
    expect(won / n).toBeGreaterThan(0.65);
  });
});
