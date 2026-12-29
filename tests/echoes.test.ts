// What the company did in the vale, felt in the chapters (content/world/echoes.ts, engine/echoes.ts):
// every board it can make is sound, is told of once, and is kept by the game it began with.
import { describe, expect, it } from 'vitest';
import { playQuest } from '../bot/bot';
import { QUESTS, questById, registerCustomQuest, unregisterCustomQuest } from '../src/content/quests';
import { PASTS } from '../src/content/world/echoes';
import { finishQuest, newCampaign } from '../src/engine/campaign';
import { boardFor } from '../src/engine/board';
import { deedsFelt, echoed, echoIds } from '../src/engine/echoes';
import { holds } from '../src/engine/folk';
import { withWorld } from '../src/engine/journey';
import { boardOfState, questOf } from '../src/engine/queries';
import { runStep, step } from '../src/engine/reducer';
import { startRound } from '../src/engine/rounds';
import { createGame, freshParty } from '../src/engine/state';
import type { GameEvent, GameState } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { newWorld } from '../src/engine/vale';
import { mendGame, soundGame } from '../src/game/saveCheck';
import { LANGS, t } from '../src/i18n';
import { ECHOES } from '../src/content/world/regions/vale/echoes';

const DEEDS = ECHOES.filter((e) => e.when);
const PUZZLES = ECHOES.filter((e) => !e.when);
const start = (quest: string, facts: readonly string[] = [], seed = 3) => createGame(questById(quest), freshParty(), seed, { facts });
const told = (ev: GameEvent[]) => ev.flatMap((e) => (e.t === 'echo' ? [e.id] : []));
/** The hidden sconce the shrine's lamp is. */
const sconce = (s: GameState) => s.pieces.find((p) => p.type === 'sconce')!.id;
const saved = (s: GameState) => JSON.parse(JSON.stringify(s));
/** The rounds go by, with no foe to disturb them. */
function rounds(s: GameState, n: number) {
  const ev: GameEvent[] = [];
  s.monsters.forEach((m) => (m.alive = false));
  for (let i = 0; i < n; i++) {
    const r = runStep(s, startRound);
    s = r.state;
    ev.push(...r.events);
  }
  return { s, ev };
}

describe('the table', () => {
  it('reaches at least six chapters with at least eight deeds, and some choices either way', () => {
    expect(DEEDS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(DEEDS.map((e) => e.quest)).size).toBeGreaterThanOrEqual(6);
    for (const [a, b] of [['book:kept', 'book:burned'], ['stone:given', 'stone:sold'], ['wendle:told', 'wendle:spared'], ['aldith:truth', 'aldith:kind']])
      for (const f of [a, b]) expect(DEEDS.some((e) => holds(e.when, [f])), f).toBe(true);
  });

  it('has no id twice, and only chapters and triggers that exist', () => {
    expect(new Set(ECHOES.map((e) => e.id)).size).toBe(ECHOES.length);
    for (const e of ECHOES) {
      const q = QUESTS.find((x) => x.id === e.quest)!;
      expect(q, e.id).toBeDefined();
      const { trigger, clear, open, known } = e.change;
      if (trigger) expect(q.triggers!.map((x) => x.id), e.id).toContain(trigger.id);
      else expect(e.signs, e.id).toBeDefined();
      for (const [x, y] of clear ?? []) expect(q.terrain!.some((x2) => x2.x === x && x2.y === y), e.id).toBe(true);
      for (const d of [...(open ?? []), ...(known ?? [])]) expect(q.doors[Number(d.slice(1)) - 1], e.id).toBeDefined();
    }
  });

  it('says "Because you" of a deed, in both languages, and a clue of a puzzle', () => {
    const because = { en: /Because (you|Pell)/, fr: /Parce que (vous|Pell)/ };
    for (const l of LANGS) {
      for (const e of ECHOES) expect(t(`echo.${e.id}`, undefined, l), e.id).not.toBe(`echo.${e.id}`);
      for (const e of DEEDS) expect(t(`echo.${e.id}`, undefined, l)).toMatch(because[l]);
      for (const e of PUZZLES) expect(t(`echo.${e.id}`, undefined, l)).not.toMatch(because[l]);
    }
  });
});

describe('the boards', () => {
  it('are sound whatever the company did', () => {
    for (const q of QUESTS) {
      const own = ECHOES.filter((e) => e.quest === q.id);
      for (let mix = 0; mix < 1 << own.length; mix++) {
        const ids = own.filter((_, i) => mix & (1 << i)).map((e) => e.id);
        expect(validateQuest(echoed(q, ids)), `${q.id}: ${ids.join()}`).toEqual([]);
      }
    }
  });

  it('are as written, puzzles aside, for a company that never went to the vale', () => {
    for (const q of QUESTS) {
      const s = start(q.id);
      expect(s.echoes ?? []).toEqual(PUZZLES.filter((e) => e.quest === q.id).map((e) => e.id));
      if (!s.echoes) expect(questOf(s)).toBe(q);
      const written = echoed(q, []);
      expect(s.chests.slice(0, q.chests.length).map((c) => [c.x, c.y])).toEqual(written.chests.map((c) => [c.x, c.y]));
      expect(s.doors.slice(0, q.doors.length).every((d) => !d.open && !d.found)).toBe(true);
    }
  });

  it('are the same for the same seed and the same deeds, in whatever order they were done', () => {
    for (const q of QUESTS) {
      expect(start(q.id, PASTS.good)).toEqual(start(q.id, PASTS.good));
      expect(start(q.id, [...PASTS.good].reverse()).echoes).toEqual(start(q.id, PASTS.good).echoes);
    }
  });

  it('leave a changed copy of a chapter to its author', () => {
    const copy = { ...questById('bellfield'), reward: 1 };
    registerCustomQuest(copy);
    try {
      expect(createGame(questById('bellfield'), freshParty(), 1, { facts: PASTS.good }).echoes).toBeUndefined();
    } finally {
      unregisterCustomQuest('bellfield');
    }
  });

  it('have what the deed brought', () => {
    const s = start('cartographer', ['won:burners']);
    expect(s.doors.find((d) => d.id === 'd8')).toMatchObject({ open: true });
    expect(s.pieces.filter((p) => p.door === 'd8').every((p) => p.on)).toBe(true);
    expect(start('cinders', ['paid:supper']).doors.find((d) => d.id === 'd10')).toMatchObject({ found: true, open: false });
    expect(start('galleries', ['road:axle']).traders.map((v) => v.trader)).toContain('peddler');
    const terrain = (facts: string[]) => questOf(start('archive', facts)).terrain!.length;
    expect(terrain(['built:houses'])).toBe(terrain([]) - 2);
    expect(echoIds('galleries', ['road:robbed', 'road:squared'])).toEqual([]);
  });
});

describe('coming upon it', () => {
  it('is told once, when its place is seen', () => {
    let s = start('lanterns', ['road:family']);
    s.monsters.forEach((m) => (m.alive = false));
    const b = boardOfState(s);
    expect(deedsFelt(s)).toMatchObject([{ met: false }]);
    s.explored[11 * b.w + 3] = 1;
    const r = step(s, { a: 'end' });
    expect(told(r.events)).toEqual(['family_cellar']);
    s = r.state;
    expect(s.facts).toContain('echo:family_cellar');
    expect(deedsFelt(s)).toMatchObject([{ met: true }]);
    expect(told(step(s, { a: 'end' }).events)).toEqual([]);
  });

  it('is told as its trigger fires, sooner or with nobody', () => {
    const quiet = rounds(start('bellfield', ['stone:given']), 8);
    expect(told(quiet.ev)).toEqual(['stone_quiet']);
    expect(quiet.ev.some((e) => e.t === 'spawn' && e.cause === 'trigger')).toBe(false);
    const cold = rounds(start('bellfield', ['stone:sold']), 5);
    expect(told(cold.ev)).toEqual(['stone_cold']);
    expect(cold.ev.filter((e) => e.t === 'spawn' && e.cause === 'trigger')).toHaveLength(3);
    expect(told(rounds(start('bellfield'), 8).ev)).toEqual([]);
  });

  it('is remembered by the vale once the chapter is won, and met anew when it is played again', () => {
    const facts = ['road:family'];
    const c = withWorld(newCampaign(), { ...newWorld(), facts });
    const s = start('lanterns', facts);
    const end: GameState = { ...s, phase: 'won', facts: [...s.facts!, 'echo:family_cellar', 'echo:lamp_smoke'] };
    const after = finishQuest(c, end, 0).world!.facts;
    expect(after).toEqual(['road:family', 'echo:family_cellar']);
    expect(start('lanterns', after).facts).toEqual(facts);
  });
});

describe('a game under way', () => {
  it('opens again on the board it began with', () => {
    for (const past of Object.values(PASTS))
      for (const q of QUESTS) {
        const s = start(q.id, past);
        expect(soundGame(saved(s)), q.id).toBe(true);
      }
  });

  it('from before there were any opens as it was', () => {
    for (const q of QUESTS) {
      // (a board without them: what an older version of the game saved)
      const copy = { ...q };
      const old = createGame(copy, freshParty(), 5);
      expect(old.echoes).toBeUndefined();
      expect(soundGame(saved(old)), q.id).toBe(true);
      expect(boardOfState(old)).toBe(boardFor(q, undefined));
    }
  });

  it('is refused or mended when its list is broken', () => {
    const s = start('bellfield', ['book:kept']);
    expect(soundGame({ ...saved(s), echoes: 'pell' })).toBe(false);
    // a board that is not the one its things stand on
    expect(soundGame({ ...saved(start('archive')), doors: start('archive').doors.slice(0, 9) })).toBe(false);
    const odd = { ...saved(s), echoes: ['pell_lights', 7, 'nobody'] };
    expect(soundGame(odd)).toBe(true);
    expect(mendGame(odd).echoes).toEqual(['pell_lights', 'nobody']);
  });
});

describe('the puzzles', () => {
  const near = (from: GameState, x: number, y: number) => {
    const s = structuredClone(from);
    const h = s.heroes[0];
    s.active = h.id;
    [h.x, h.y] = [x, y];
    h.turn.acted = false;
    s.monsters.forEach((m) => (m.alive = false));
    return s;
  };

  it('of the shrine: a search shows the lamp, and the lamp opens the wall', () => {
    let s = near(start('lanterns'), 19, 10);
    expect(step(s, { a: 'interact', id: sconce(s) }).error).toBeTruthy();
    s = step(s, { a: 'searchTraps' }).state;
    expect(s.pieces.find((p) => p.type === 'sconce')?.hidden).toBeFalsy();
    expect(s.doors.find((d) => d.id === 'd7')).toMatchObject({ open: false, found: false });
    const r = step(near(s, 19, 10), { a: 'interact', id: sconce(s) });
    expect(r.error).toBeUndefined();
    expect(r.state.doors.find((d) => d.id === 'd7')).toMatchObject({ open: true });
  });

  it('of the five fires: the three the notice names open the vault, the others do nothing', () => {
    let s = start('archive');
    const light = (id: string, x: number, y: number) => {
      const r = step(near(s, x, y), { a: 'interact', id });
      expect(r.error, id).toBeUndefined();
      s = r.state;
      return r.events.filter((e) => e.t === 'sidequest');
    };
    // (the two that do nothing come after all the quest's own things)
    const n = questById('archive').furniture.length;
    const vault = () => s.doors.find((d) => d.id === 'd10')!.open;
    expect(light(`f${n}`, 17, 1)).toEqual([]);
    expect(light(`f${n + 1}`, 18, 13)).toEqual([]);
    expect(light('f8', 2, 1)).toHaveLength(1);
    expect(light('f9', 18, 8)).toHaveLength(1);
    expect(vault()).toBe(false);
    expect(light('f10', 7, 13)).toMatchObject([{ status: 'done' }]);
    expect(vault()).toBe(true);
  });
});

it('the bot plays a chapter with every past', () => {
  for (const facts of Object.values(PASTS)) expect(playQuest('archive', freshParty(), 2, 60, undefined, { facts }).state.phase).toMatch(/won|lost/);
});
