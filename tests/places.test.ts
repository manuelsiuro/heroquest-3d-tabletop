// 0.9: new kinds of place: rising water (repeating triggers), the collapse after a slayEscape
// quest's target falls, the new biomes' event cards, the campaign of ten.
import { describe, expect, it } from 'vitest';
import { COLLAPSE } from '../src/content/collapse';
import { EVENT_CARDS, EVENTS, deckFor, eventCardIndex } from '../src/content/events';
import { QUESTS } from '../src/content/quests';
import { BELLFIELD } from '../src/content/quests/bellfield';
import { FALLINGHALL } from '../src/content/quests/fallinghall';
import { GALLERIES } from '../src/content/quests/galleries';
import { SUNKEN } from '../src/content/quests/sunken';
import { newCampaign, unlockedQuests } from '../src/engine/campaign';
import { exitSteps, floodRise } from '../src/engine/collapse';
import * as dev from '../src/engine/devOps';
import { boardOfState, heroById, standable, terrainAt, terrainOf } from '../src/engine/queries';
import { damageHero } from '../src/engine/combat';
import type { Ctx } from '../src/engine/ctx';
import { firesAtRound, step } from '../src/engine/reducer';
import { createGame, freshParty, upgradeState } from '../src/engine/state';
import { Action, BIOMES, GameEvent, GameState, HeroClass, QuestDef } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { kitFor, playQuest } from './bot';

const hero = heroById;
const W = (s: GameState) => boardOfState(s).w;
const tile = (s: GameState, x: number, y: number) => y * W(s) + x;
const ok = (s: GameState, a: Action) => {
  const r = step(s, a);
  expect(r.error).toBeUndefined();
  return r;
};
const of = <T extends GameEvent['t']>(ev: GameEvent[], t: T) => ev.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);

/** Everything explored, ordinary doors open, every monster gone, a quiet event pile. */
function sandbox(q: QuestDef, seed = 1): GameState {
  const s = createGame(q, freshParty(), seed);
  s.explored.fill(1);
  for (const d of s.doors) if (!d.secret && !d.portcullis) d.open = true;
  for (const m of s.monsters) {
    m.alive = false;
    delete m.elite;
    delete m.lurking;
  }
  s.events = new Array(20).fill(eventCardIndex('quiet'));
  return s;
}
const revive = (s: GameState, id: string, x?: number, y?: number) => {
  const m = s.monsters.find((mm) => mm.id === id)!;
  m.alive = true;
  m.aware = true;
  if (x !== undefined) [m.x, m.y] = [x, y!];
  return m;
};
const place = (s: GameState, id: HeroClass, x: number, y: number, steps?: number) => {
  const h = hero(s, id);
  [h.x, h.y] = [x, y];
  s.active = id;
  if (steps !== undefined) {
    h.turn.rolled = steps;
    h.turn.moveLeft = steps;
  }
  return h;
};
/** Ends every hero's turn: the foes act and the next round starts. */
function endRound(s: GameState) {
  const ev: GameEvent[] = [];
  const round = s.round;
  while (s.round === round && s.phase === 'heroes') {
    const r = ok(s, { a: 'end' });
    s = r.state;
    ev.push(...r.events);
  }
  return { state: s, events: ev };
}
function run(s: GameState, fn: (ctx: Ctx) => unknown) {
  const r = dev.devStep(s, (ctx) => {
    fn(ctx);
  });
  expect(r.error).toBeUndefined();
  return r;
}
const wet = (s: GameState) => s.terrain.map((_, i) => i).filter((i) => terrainOf(s, i) === 'water');

// ---------------------------------------------------------------- the campaign of ten

describe('the campaign of ten', () => {
  it('weaves four new quests between the old ones, every reward larger than the last', () => {
    // each 0.9 place comes right after an older quest (new quests may be added later anywhere)
    const at = (id: string) => QUESTS.findIndex((q) => q.id === id);
    for (const [before, place] of [['lanterns', 'bellfield'], ['cartographer', 'galleries'], ['cinders', 'sunken'], ['archive', 'fallinghall']]) {
      expect(at(place), place).toBe(at(before) + 1);
    }
    expect([BELLFIELD.biome, GALLERIES.biome, SUNKEN.biome, FALLINGHALL.biome]).toEqual(['graveyard', 'cavern', 'sunken', 'ruin']);
    for (const b of ['graveyard', 'cavern', 'sunken', 'ruin'] as const) expect(BIOMES).toContain(b);
  });

  it('each new quest is sized like the others, with its own wanderer, pieces and chests', () => {
    for (const q of [BELLFIELD, GALLERIES, SUNKEN, FALLINGHALL]) {
      expect(validateQuest(q), q.id).toEqual([]);
      expect(q.map.length, q.id).toBe(15);
      expect(q.map[0].length, q.id).toBe(24);
      expect(q.monsters.length, q.id).toBeGreaterThanOrEqual(8);
      expect(q.monsters.length, q.id).toBeLessThanOrEqual(14);
      expect(q.chests.length, q.id).toBeGreaterThanOrEqual(2);
      expect(q.chests.length, q.id).toBeLessThanOrEqual(4);
      expect(q.wanderer, q.id).toBeTruthy();
    }
    expect(BELLFIELD.objective).toEqual({ kind: 'retrieve', relic: 'silver_clapper' });
    expect(SUNKEN.objective).toEqual({ kind: 'retrieve', relic: 'drowned_ledger' });
    expect(GALLERIES.objective.kind).toBe('escape');
    expect(FALLINGHALL.objective).toEqual({ kind: 'slayEscape', target: 'seneschal' });
    // the galleries: a rope bridge and a statue to fill a rift; the hall: chandeliers and a grille with its lever
    expect((GALLERIES.pieces ?? []).map((p) => p.type).sort()).toEqual(['bridge', 'statue']);
    expect((FALLINGHALL.pieces ?? []).map((p) => p.type).sort()).toEqual(['chandelier', 'chandelier', 'lever']);
    expect(FALLINGHALL.doors.filter((d) => d.portcullis).length).toBe(1);
    expect(FALLINGHALL.monsters.find((m) => m.boss)).toMatchObject({ name: 'boss.seneschal', phase2Summon: expect.any(Array) });
    expect(SUNKEN.triggers!.some((tr) => tr.when.kind === 'every' && tr.flood)).toBe(true);
  });

  it('the galleries can be crossed without the bridge (by the ledges), but the bridge is the short way', () => {
    const q = structuredClone(GALLERIES);
    q.pieces = q.pieces!.filter((p) => p.type !== 'bridge');
    q.terrain!.push({ type: 'chasm', x: 10, y: 4, w: 2 });
    expect(validateQuest(q)).toEqual([]);
    const s = sandbox(GALLERIES);
    const cut = sandbox(GALLERIES);
    for (const i of [tile(cut, 10, 4), tile(cut, 11, 4)]) cut.terrain[i] = 3;
    const from = (st: GameState) => exitSteps(st, boardOfState(st))[tile(st, 3, 3)];
    expect(from(cut)).toBeGreaterThan(from(s) + 4);
  });

  it('unlocks every completed quest and the first one not completed yet', () => {
    const c = newCampaign();
    expect(unlockedQuests(c)).toEqual(['ashgate']);
    expect(unlockedQuests({ ...c, completed: ['ashgate', 'lanterns'] })).toEqual(['ashgate', 'lanterns', 'bellfield']);
  });

  it('an old save that won the six old quests keeps them all and opens the first new one', () => {
    const old = { ...newCampaign(), completed: ['ashgate', 'lanterns', 'cartographer', 'cinders', 'archive', 'throne'] };
    expect(unlockedQuests(old)).toEqual(['ashgate', 'lanterns', 'bellfield', 'cartographer', 'cinders', 'archive', 'throne']);
    // an old save stopped half way: its quests stay open, the next new one opens
    const half = { ...newCampaign(), completed: ['ashgate', 'lanterns', 'cartographer'] };
    expect(unlockedQuests(half)).toEqual(['ashgate', 'lanterns', 'bellfield', 'cartographer']);
    // once the new one is won, the next quest not yet won opens
    expect(unlockedQuests({ ...half, completed: [...half.completed, 'bellfield'] })).toEqual(['ashgate', 'lanterns', 'bellfield', 'cartographer', 'galleries']);
    const all = { ...newCampaign(), completed: QUESTS.map((q) => q.id) };
    expect(unlockedQuests(all)).toEqual(QUESTS.map((q) => q.id));
  });
});

// ---------------------------------------------------------------- repeating triggers and rising water

describe('repeating triggers and rising water', () => {
  it('an every-n trigger fires from its first round on, every n rounds', () => {
    const w = { kind: 'every', n: 3 } as const;
    expect([2, 3, 4, 5, 6, 9, 10].map((r) => firesAtRound(w, r))).toEqual([false, true, false, false, true, true, false]);
    const from = { kind: 'every', n: 3, from: 4 } as const;
    expect([3, 4, 5, 6, 7, 10].map((r) => firesAtRound(from, r))).toEqual([false, true, false, false, true, true]);
    expect(firesAtRound({ kind: 'round', n: 5 }, 5)).toBe(true);
    expect(firesAtRound({ kind: 'sealed', count: 1 }, 5)).toBe(false);
  });

  it('the water rises in the sunken quarter again and again, and is never marked as fired', () => {
    let s = sandbox(SUNKEN);
    const tr = SUNKEN.triggers!.find((t) => t.flood)!;
    const rounds: number[] = [];
    const flooded: number[] = [];
    let before = wet(s).length;
    while (s.round < 11) {
      const r = endRound(s);
      s = r.state;
      if (of(r.events, 'message').some((e) => e.key === tr.message)) {
        rounds.push(s.round);
        flooded.push(wet(s).length - before);
      }
      before = wet(s).length;
    }
    expect(rounds).toEqual([4, 7, 10]);
    for (const n of flooded) {
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThanOrEqual(tr.flood!.spread);
    }
    expect(s.fired).not.toContain(tr.id);
  });

  it('floods only plain floor next to water, never a start, the exit, furniture, a piece or a chest', () => {
    const s = sandbox(SUNKEN);
    const b = boardOfState(s);
    const was = new Set(wet(s));
    const r = run(s, (ctx) => floodRise(ctx, 999));
    const now = wet(r.state).filter((i) => !was.has(i));
    expect(now.length).toBeGreaterThan(0);
    expect(of(r.events, 'terrain')).toEqual([{ t: 'terrain', tiles: now, terrain: 'water' }]);
    const starts = SUNKEN.start.map(([x, y]) => y * b.w + x);
    for (const i of now) {
      expect(standable(s, b, i)).toBe(true);
      expect(terrainOf(s, i)).toBeNull();
      expect(starts).not.toContain(i);
      expect(i).not.toBe(tile(s, SUNKEN.exit![0], SUNKEN.exit![1]));
      expect(s.pieces.some((p) => p.y * b.w + p.x === i)).toBe(false);
      const x = i % b.w;
      const y = Math.floor(i / b.w);
      expect(
        [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ].some(([dx, dy]) => was.has((y + dy) * b.w + x + dx)),
      ).toBe(true);
    }
  });

  it('chills every hero standing in water, and only them', () => {
    const s = sandbox(SUNKEN);
    place(s, 'sellsword', 12, 3);
    place(s, 'ranger', 2, 2);
    const r = run(s, (ctx) => floodRise(ctx, 1, 2));
    expect(of(r.events, 'damage')).toEqual([{ t: 'damage', to: { kind: 'hero', id: 'sellsword' }, amount: 2, cause: 'hazard' }]);
    expect(hero(r.state, 'sellsword').body).toBe(hero(s, 'sellsword').body - 2);
    expect(hero(r.state, 'ranger').body).toBe(hero(s, 'ranger').body);
  });

  it('validation covers repeating triggers and floods', () => {
    const bad = (patch: (q: QuestDef) => void) => {
      const q = structuredClone(SUNKEN);
      patch(q);
      return validateQuest(q);
    };
    expect(bad(() => {})).toEqual([]);
    expect(bad((q) => (q.triggers![0].when = { kind: 'every', n: 0 }))).toContain('trigger rising repeats every 0 rounds');
    expect(bad((q) => (q.triggers![0].when = { kind: 'every', n: 3, from: 1 }))).toContain('trigger rising starts at round 1');
    expect(bad((q) => (q.triggers![0].when = { kind: 'every', n: 1 }))).toContain('trigger rising would first fire before round 2');
    expect(bad((q) => (q.triggers![0].flood = { spread: 0 }))).toContain('trigger rising floods 0 tiles');
    expect(bad((q) => (q.triggers![0].flood = { spread: 2, chill: -1 }))).toContain('trigger rising chills by -1');
    expect(bad((q) => (q.terrain = q.terrain!.filter((t) => t.type !== 'water')))).toContain('trigger rising floods a quest without water');
    expect(bad((q) => (q.triggers![1].id = 'rising'))).toContain('two triggers named rising');
  });
});

// ---------------------------------------------------------------- the collapse

describe('slay, then escape the collapse', () => {
  /** The hall with only the seneschal, the grille open, the company near the apse. */
  function hall() {
    const s = sandbox(FALLINGHALL);
    for (const d of s.doors) d.open = true;
    revive(s, 'seneschal');
    place(s, 'sellsword', 18, 5);
    place(s, 'runesmith', 17, 5);
    place(s, 'ranger', 17, 4);
    place(s, 'arcanist', 16, 5);
    s.active = 'sellsword';
    return s;
  }
  const fell = (s: GameState) => dev.devStep(s, dev.killMonster('seneschal'));

  it('slaying the target does not win: the collapse begins', () => {
    const r = fell(hall());
    expect(r.state.phase).toBe('heroes');
    expect(r.state.collapse).toEqual({ from: r.state.round });
    expect(of(r.events, 'collapse')).toEqual([{ t: 'collapse' }]);
    expect(of(r.events, 'won')).toEqual([]);
    // no ground is marked yet: the company gets a turn to see it coming
    expect(r.state.cracks).toEqual([]);
  });

  it('a hero on the exit cannot leave before the collapse', () => {
    const s = hall();
    place(s, 'ranger', 2, 1, 3);
    const r = ok(s, { a: 'move', x: 1, y: 1 });
    expect(hero(r.state, 'ranger').escaped).toBe(false);
    expect(r.state.phase).toBe('heroes');
  });

  it('each round start marks the band of ground farthest from the exit, never near it', () => {
    let s = fell(hall()).state;
    const r = endRound(s);
    s = r.state;
    expect(s.cracks.length).toBe(COLLAPSE.band);
    expect(of(r.events, 'cracks')).toEqual([{ t: 'cracks', tiles: s.cracks }]);
    const b = boardOfState(s);
    const dist = exitSteps(s, b);
    const nearest = Math.min(...s.cracks.map((i) => dist[i]));
    expect(nearest).toBeGreaterThan(COLLAPSE.safe);
    for (let i = 0; i < dist.length; i++) if (!s.cracks.includes(i) && dist[i] >= 0) expect(dist[i]).toBeLessThanOrEqual(nearest);
    expect(s.cracks).not.toContain(tile(s, 1, 1));
  });

  it('marked ground falls: monsters on it fall to their death, heroes tumble nearer the exit and are hurt', () => {
    let s = fell(hall()).state;
    s = endRound(s).state;
    const b = boardOfState(s);
    const [a, c] = s.cracks;
    const before = exitSteps(s, b);
    // a skeleton on one marked tile, the ranger on another
    const m = revive(s, 'm4', a % b.w, Math.floor(a / b.w));
    m.frozen = true;
    const h = place(s, 'ranger', c % b.w, Math.floor(c / b.w));
    const body = h.body;
    const marked = s.cracks.slice();
    const r = endRound(s);
    s = r.state;
    for (const i of marked) expect(terrainOf(s, i)).toBe('chasm');
    expect(of(r.events, 'terrain')[0]).toEqual({ t: 'terrain', tiles: marked, terrain: 'chasm' });
    expect(of(r.events, 'fall')).toEqual([{ t: 'fall', id: 'm4' }]);
    expect(of(r.events, 'death').some((e) => e.who.kind === 'monster' && e.who.id === 'm4')).toBe(true);
    expect(s.bones).toEqual([]);
    const tumble = of(r.events, 'tumble');
    expect(tumble.length).toBe(1);
    const ran = hero(s, 'ranger');
    expect(tumble[0]).toEqual({ t: 'tumble', hero: 'ranger', x: ran.x, y: ran.y });
    expect(standable(s, b, tile(s, ran.x, ran.y))).toBe(true);
    expect(exitSteps(s, b)[tile(s, ran.x, ran.y)]).toBeLessThan(before[c]);
    expect(of(r.events, 'damage')).toContainEqual({ t: 'damage', to: { kind: 'hero', id: 'ranger' }, amount: COLLAPSE.tumbleDamage, cause: 'hazard' });
    expect(ran.body).toBe(body - COLLAPSE.tumbleDamage);
    // and the next band is marked
    expect(s.cracks.length).toBe(COLLAPSE.band);
    expect(s.cracks.some((i) => marked.includes(i))).toBe(false);
  });

  it('heroes leave by the exit one by one; the quest is won when nobody living is left inside', () => {
    let s = fell(hall()).state;
    place(s, 'ranger', 2, 1, 3);
    let r = ok(s, { a: 'move', x: 1, y: 1 });
    s = r.state;
    expect(hero(s, 'ranger').escaped).toBe(true);
    expect(of(r.events, 'escape')).toEqual([{ t: 'escape', who: { kind: 'hero', id: 'ranger' } }]);
    expect(s.phase).toBe('heroes');
    // the others: one leaves, one falls inside, the last one leaves
    hero(s, 'arcanist').alive = false;
    place(s, 'runesmith', 2, 2, 3);
    s = ok(s, { a: 'move', x: 1, y: 1 }).state;
    expect(s.phase).toBe('heroes');
    place(s, 'sellsword', 3, 1, 4);
    r = ok(s, { a: 'move', x: 1, y: 1 });
    expect(r.state.phase).toBe('won');
    expect(of(r.events, 'won').length).toBe(1);
  });

  it('the last hero inside falls: won if someone got out, lost if nobody did', () => {
    const s = fell(hall()).state;
    for (const id of ['runesmith', 'ranger', 'arcanist'] as const) hero(s, id).escaped = true;
    const r = run(s, (ctx) => damageHero(ctx, heroById(ctx.s, 'sellsword'), 99, 'hazard'));
    expect(r.state.phase).toBe('won');
    const none = fell(hall()).state;
    for (const id of ['runesmith', 'ranger', 'arcanist'] as const) hero(none, id).alive = false;
    const r2 = run(none, (ctx) => damageHero(ctx, heroById(ctx.s, 'sellsword'), 99, 'hazard'));
    expect(r2.state.phase).toBe('lost');
  });

  it('a hero already on the exit when the target falls leaves at once', () => {
    const s = hall();
    place(s, 'arcanist', 1, 1);
    const r = fell(s);
    expect(hero(r.state, 'arcanist').escaped).toBe(true);
    expect(r.state.phase).toBe('heroes');
  });

  it('validation: the target and the exit must be there and reachable', () => {
    const bad = (patch: (q: QuestDef) => void) => {
      const q = structuredClone(FALLINGHALL);
      patch(q);
      return validateQuest(q);
    };
    expect(bad(() => {})).toEqual([]);
    expect(bad((q) => (q.objective = { kind: 'slayEscape', target: 'nobody' }))).toContain('slay target nobody missing');
    expect(bad((q) => delete q.exit)).toContain('objective needs an exit');
    // the grille's lever moved behind it: the stair can never be reached
    expect(bad((q) => Object.assign(q.pieces![2], { x: 3, y: 4 }))).toContain('exit is unreachable');
  });

  it('the bot fells the warden and gets the company out, the same way every time', () => {
    const a = playQuest('fallinghall', kitFor(FALLINGHALL.order), 3);
    expect(a.state.phase).toBe('won');
    expect(of(a.events, 'collapse').length).toBe(1);
    expect(of(a.events, 'cracks').length).toBeGreaterThan(0);
    expect(a.state.heroes.filter((h) => h.alive).every((h) => h.escaped)).toBe(true);
    const b = playQuest('fallinghall', kitFor(FALLINGHALL.order), 3);
    expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events));
    let s = createGame(FALLINGHALL, kitFor(FALLINGHALL.order), 3);
    for (const act of a.actions) s = ok(s, act).state;
    expect(s).toEqual(a.state);
  });
});

// ---------------------------------------------------------------- the new event cards

describe('the new places’ event cards', () => {
  it('two kinds for each new setting, two copies each, in that setting’s deck only', () => {
    const cards: Record<string, string[]> = {
      graveyard: ['grave_mist', 'restless_graves'],
      cavern: ['rockfall', 'echoes'],
      sunken: ['swell', 'undertow'],
      ruin: ['quake', 'falling_masonry'],
    };
    for (const [biome, ids] of Object.entries(cards)) {
      expect(EVENT_CARDS.filter((c) => c.biome === biome).map((c) => c.id)).toEqual(ids);
      for (const id of ids) {
        expect(EVENT_CARDS.find((c) => c.id === id)!.copies).toBe(2);
        expect(deckFor(biome as never).filter((i) => EVENT_CARDS[i].id === id).length).toBe(2);
        expect(deckFor('gate').some((i) => EVENT_CARDS[i].id === id)).toBe(false);
      }
    }
  });

  it('grave mist darkens, restless graves raise two skeletons out of sight', () => {
    const s = sandbox(BELLFIELD);
    let r = dev.devStep(s, dev.drawEvent('grave_mist'));
    const dark = of(r.events, 'terrain')[0];
    expect(dark.terrain).toBe('dark');
    expect(dark.tiles.length).toBe(EVENTS.graveMist);
    r = dev.devStep(s, dev.drawEvent('restless_graves'));
    const spawned = of(r.events, 'spawn');
    expect(spawned.map((e) => [e.type, e.cause])).toEqual([
      ['skeleton', 'event'],
      ['skeleton', 'event'],
    ]);
  });

  it('a rockfall and a quake leave rubble, echoes raise the tide', () => {
    const s = sandbox(GALLERIES);
    let r = dev.devStep(s, dev.drawEvent('rockfall'));
    expect(of(r.events, 'terrain')[0]).toMatchObject({ terrain: 'rubble' });
    expect(of(r.events, 'terrain')[0].tiles.length).toBe(EVENTS.rockfall);
    r = dev.devStep(sandbox(FALLINGHALL), dev.drawEvent('quake'));
    expect(of(r.events, 'terrain')[0].tiles.length).toBe(EVENTS.quake);
    r = dev.devStep(s, dev.drawEvent('echoes'));
    expect(r.state.dread).toBe(EVENTS.echoes);
  });

  it('a swell floods next to the water, an undertow slows heroes standing in it', () => {
    const s = sandbox(SUNKEN);
    let r = dev.devStep(s, dev.drawEvent('swell'));
    const t = of(r.events, 'terrain')[0];
    expect(t.terrain).toBe('water');
    expect(t.tiles.length).toBeLessThanOrEqual(EVENTS.swell);
    expect(t.tiles.length).toBeGreaterThan(0);
    place(s, 'sellsword', 13, 2);
    r = dev.devStep(s, dev.drawEvent('undertow'));
    expect(hero(r.state, 'sellsword').turn.moveBonus).toBe(-EVENTS.undertow);
    expect(hero(r.state, 'runesmith').turn.moveBonus).toBe(0);
    r.state.active = 'sellsword';
    const roll = of(ok(r.state, { a: 'roll' }).events, 'roll')[0];
    expect(roll.total).toBe(Math.max(1, roll.base + roll.die - EVENTS.undertow));
  });

  it('falling masonry marks tiles, then the stones fall when the monsters act and leave rubble', () => {
    const s = sandbox(FALLINGHALL);
    place(s, 'sellsword', 8, 8);
    let r = dev.devStep(s, dev.drawEvent('falling_masonry'));
    const marked = r.state.masonry.slice();
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.length).toBeLessThanOrEqual(EVENTS.masonry);
    expect(of(r.events, 'masonry')).toEqual([{ t: 'masonry', tiles: marked }]);
    const b = boardOfState(s);
    const h = place(r.state, 'ranger', marked[0] % b.w, Math.floor(marked[0] / b.w));
    const body = h.body;
    r = endRound(r.state);
    expect(of(r.events, 'masonryFall')).toEqual([{ t: 'masonryFall', tiles: marked }]);
    expect(hero(r.state, 'ranger').body).toBe(body - EVENTS.masonryDamage);
    for (const i of marked) expect(terrainOf(r.state, i)).toBe('rubble');
    expect(r.state.masonry).toEqual([]);
  });
});

// ---------------------------------------------------------------- saves and determinism

describe('0.9 saves and determinism', () => {
  it('upgradeState fills the collapse, the cracks and the masonry of an older save', () => {
    const s = createGame(FALLINGHALL, freshParty(), 1);
    const raw = s as Partial<GameState>;
    delete raw.collapse;
    delete raw.cracks;
    delete raw.masonry;
    const up = upgradeState(s);
    expect([up.collapse, up.cracks, up.masonry]).toEqual([null, [], []]);
    expect(step(up, { a: 'roll' }).error).toBeUndefined();
  });

  it.each(['bellfield', 'galleries', 'sunken'])('%s plays the same from the same seed', (id) => {
    const q = QUESTS.find((qq) => qq.id === id)!;
    const a = playQuest(id, kitFor(q.order), 4);
    const b = playQuest(id, kitFor(q.order), 4);
    expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events));
    expect(b.state).toEqual(a.state);
  });

  it('the bot crosses the sunken quarter while the water rises', () => {
    const r = playQuest('sunken', kitFor(SUNKEN.order), 2);
    expect(r.state.phase).toBe('won');
    expect(of(r.events, 'message').filter((e) => e.key === 'msg.sunken.rising').length).toBeGreaterThan(1);
    expect(terrainAt(r.state, 12, 1)).toBe('water');
  });
});

describe('0.9 developer cheats', () => {
  it('begin the collapse, raise the water', () => {
    const s = sandbox(FALLINGHALL);
    const r = dev.devStep(s, dev.beginCollapse());
    expect(r.state.collapse).toEqual({ from: s.round });
    expect(dev.devStep(r.state, dev.beginCollapse()).error).toBe('already collapsing');
    expect(dev.devStep(sandbox(SUNKEN), dev.beginCollapse()).error).toBe('no collapse in this quest');
    const w = dev.devStep(sandbox(SUNKEN), dev.raiseWater(3));
    expect(of(w.events, 'terrain')[0].tiles.length).toBe(3);
    expect(dev.devStep(sandbox(SUNKEN), dev.raiseWater(0)).error).toBe('not a number');
  });

  it('the ground next to the grille’s lever never cracks', () => {
    let s = dev.devStep(sandbox(FALLINGHALL), dev.beginCollapse()).state;
    const b = boardOfState(s);
    const lever = s.pieces.find((p) => p.type === 'lever')!;
    const near = [tile(s, lever.x + 1, lever.y), tile(s, lever.x, lever.y + 1), tile(s, lever.x - 1, lever.y)].filter((i) => b.region[i] >= 0);
    for (let k = 0; k < 14 && s.phase === 'heroes'; k++) {
      s = endRound(s).state;
      for (const i of near) expect(s.cracks).not.toContain(i);
    }
    for (const i of near) expect(terrainOf(s, i)).not.toBe('chasm');
  });
});
