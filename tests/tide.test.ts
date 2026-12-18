// 0.7: terrain, the Ash Tide, the dungeon event deck and what a room holds when first entered.
import { describe, expect, it } from 'vitest';
import { DREAD } from '../src/content/dread';
import { EVENT_CARDS, EVENTS, ROOM, deckFor } from '../src/content/events';
import { ITEMS, SHOP_ORDER } from '../src/content/items';
import { DROP_ITEMS } from '../src/content/loot';
import { MONSTERS } from '../src/content/monsters';
import { QUESTS } from '../src/content/quests';
import { ASHGATE } from '../src/content/quests/ashgate';
import { LANTERNS } from '../src/content/quests/lanterns';
import { ARCHIVE } from '../src/content/quests/archive';
import * as dev from '../src/engine/devOps';
import { costed } from '../src/engine/path';
import {
  boardOfState,
  canUse,
  dreadLevel,
  heroById,
  interactables,
  isFree,
  monsterAttackBonus,
  monsterVisible,
  rangedTargets,
  reachable,
  standable,
  terrainAt,
  visibleOf,
} from '../src/engine/queries';
import type { Ctx } from '../src/engine/ctx';
import { step } from '../src/engine/reducer';
import { createGame, freshParty, upgradeState } from '../src/engine/state';
import { stepsFrom } from '../src/engine/world';
import { Action, GameEvent, GameState, HeroClass, QuestDef, Terrain, TERRAINS } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { kitFor, playQuest } from './bot';

const hero = heroById;
const W = (s: GameState) => boardOfState(s).w;
const tile = (s: GameState, x: number, y: number) => y * W(s) + x;
const code = (t: Terrain) => TERRAINS.indexOf(t) + 1;
const setT = (s: GameState, x: number, y: number, t: Terrain | null) => (s.terrain[tile(s, x, y)] = t ? code(t) : 0);
const ok = (s: GameState, a: Action) => {
  const r = step(s, a);
  expect(r.error).toBeUndefined();
  return r;
};
const of = <T extends GameEvent['t']>(ev: GameEvent[], t: T) => ev.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);

/** Everything explored, ordinary doors open, every monster gone (revive the ones a test needs). */
function sandbox(q: QuestDef = ASHGATE, seed = 1): GameState {
  const s = createGame(q, freshParty(), seed);
  s.explored.fill(1);
  for (const d of s.doors) if (!d.secret) d.open = true;
  for (const m of s.monsters) m.alive = false;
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
const ctxOf = (s: GameState): Ctx => ({ s, b: boardOfState(s), q: QUESTS.find((q) => q.id === s.questId)!, ev: [] });

// ---------------------------------------------------------------- terrain

describe('terrain', () => {
  it('stores one code per tile from the quest, and terrainAt reads it', () => {
    const s = createGame(ASHGATE, freshParty(), 1);
    expect(s.terrain.length).toBe(boardOfState(s).w * boardOfState(s).h);
    expect(terrainAt(s, 13, 2)).toBe('rubble');
    expect(terrainAt(s, 2, 2)).toBeNull();
    // saves store 1 + the index in TERRAINS: the codes never move (a new terrain goes at the end)
    expect(TERRAINS.slice(0, 6)).toEqual(['water', 'rubble', 'chasm', 'embers', 'dark', 'bridge']);
  });

  it.each(['water', 'rubble'] as const)('%s costs 2 movement to enter', (t) => {
    const s = sandbox();
    setT(s, 1, 2, t);
    place(s, 'sellsword', 2, 2, 1);
    expect(reachable(s, 'sellsword').has(tile(s, 1, 2))).toBe(false);
    const s2 = structuredClone(s);
    place(s2, 'sellsword', 2, 2, 3);
    expect(reachable(s2, 'sellsword').get(tile(s2, 1, 2))).toEqual([tile(s2, 1, 2)]);
    const r = ok(s2, { a: 'move', x: 1, y: 2 });
    expect(hero(r.state, 'sellsword').turn.moveLeft).toBe(1);
  });

  it('of two equal paths the one without embers is taken', () => {
    const s = sandbox();
    hero(s, 'runesmith').x = 4;
    hero(s, 'runesmith').y = 1;
    hero(s, 'ranger').x = 4;
    hero(s, 'ranger').y = 4;
    hero(s, 'arcanist').x = 3;
    hero(s, 'arcanist').y = 4;
    setT(s, 2, 3, 'embers');
    place(s, 'sellsword', 2, 2, 6);
    const p = reachable(s, 'sellsword').get(tile(s, 3, 3))!;
    expect(p).toEqual([tile(s, 3, 2), tile(s, 3, 3)]);
  });

  it('embers burn a hero who steps on them', () => {
    const s = sandbox();
    setT(s, 1, 2, 'embers');
    place(s, 'sellsword', 2, 2, 4);
    const r = ok(s, { a: 'move', x: 1, y: 2 });
    expect(of(r.events, 'damage')).toEqual([{ t: 'damage', to: { kind: 'hero', id: 'sellsword' }, amount: 1, cause: 'fire' }]);
    expect(hero(r.state, 'sellsword').body).toBe(hero(s, 'sellsword').body - 1);
  });

  it('a chasm cannot be stood on or crossed, but sight and arrows cross it', () => {
    const s = sandbox();
    setT(s, 6, 2, 'chasm');
    revive(s, 'm1', 7, 2);
    place(s, 'ranger', 5, 2, 8);
    const b = boardOfState(s);
    expect(standable(s, b, tile(s, 6, 2))).toBe(false);
    expect(isFree(s, b, 6, 2)).toBe(false);
    const reach = reachable(s, 'ranger');
    expect(reach.has(tile(s, 6, 2))).toBe(false);
    expect(reach.has(tile(s, 8, 2))).toBe(false);
    expect(monsterVisible(s, visibleOf(s), s.monsters[0])).toBe(true);
    expect(rangedTargets(s, hero(s, 'ranger')).map((m) => m.id)).toEqual(['m1']);
  });

  it('a foe blown into a chasm by gale falls and dies, the caster’s kill, with no loot', () => {
    const base = sandbox(ASHGATE);
    base.heroes = base.heroes.map((h) => (h.id === 'arcanist' ? { ...h, schools: ['storm'] } : h));
    setT(base, 8, 2, 'chasm');
    revive(base, 'm1', 7, 2);
    place(base, 'arcanist', 6, 2);
    let r: ReturnType<typeof step> | null = null;
    for (let k = 1; k < 50 && !r; k++) {
      const s = structuredClone(base);
      s.rng = k;
      const t = ok(s, { a: 'cast', spell: 'gale', target: 'm1' });
      if (of(t.events, 'fall').length) r = t;
    }
    expect(r).not.toBeNull();
    const kinds = r!.events.map((e) => e.t);
    expect(kinds.slice(kinds.indexOf('pushed'))).toEqual(['pushed', 'fall', 'death']);
    expect(of(r!.events, 'pushed')[0]).toMatchObject({ id: 'm1', x: 8, y: 2 });
    expect(of(r!.events, 'death')[0]).toEqual({ t: 'death', who: { kind: 'monster', id: 'm1' }, by: 'arcanist' });
    expect(r!.state.monsters[0].alive).toBe(false);
    expect(r!.state.loot).toEqual([]);
  });

  it('a foe blown over embers burns', () => {
    const base = sandbox(ASHGATE);
    base.heroes = base.heroes.map((h) => (h.id === 'arcanist' ? { ...h, schools: ['storm'] } : h));
    setT(base, 8, 2, 'embers');
    revive(base, 'm1', 7, 2);
    place(base, 'arcanist', 6, 2);
    let r: ReturnType<typeof step> | null = null;
    for (let k = 1; k < 50 && !r; k++) {
      const s = structuredClone(base);
      s.rng = k;
      const t = ok(s, { a: 'cast', spell: 'gale', target: 'm1' });
      if (of(t.events, 'pushed').length) r = t;
    }
    expect(of(r!.events, 'damage')).toEqual([{ t: 'damage', to: { kind: 'monster', id: 'm1' }, amount: 1, cause: 'fire' }]);
  });

  it('monsters never walk over embers', () => {
    const s = sandbox();
    revive(s, 'm1', 8, 2);
    const blocked = structuredClone(s);
    setT(blocked, 6, 2, 'embers');
    expect(endRound(blocked).state.monsters[0].x).toBeGreaterThanOrEqual(7);
    expect(endRound(s).state.monsters[0].x).toBeLessThan(6);
  });

  it('monsters pay for water and rubble too', () => {
    const b = boardOfState(sandbox());
    const s = sandbox();
    setT(s, 6, 2, 'water');
    const r = costed(
      b,
      s.doors,
      8,
      2,
      (i) => standable(s, b, i),
      (i) => (s.terrain[i] ? 2 : 1),
      9,
    );
    expect(r.dist[tile(s, 5, 2)]).toBe(4);
  });

  it('a monster in the dark is seen only by a hero next to it', () => {
    const s = sandbox();
    setT(s, 12, 3, 'dark');
    const m = revive(s, 'm2', 12, 3);
    m.aware = false;
    place(s, 'sellsword', 9, 3);
    const vis = visibleOf(s);
    expect(vis[tile(s, 12, 3)]).toBe(1);
    expect(monsterVisible(s, vis, m)).toBe(false);
    const near = structuredClone(s);
    place(near, 'sellsword', 11, 2);
    expect(monsterVisible(near, visibleOf(near), near.monsters[1])).toBe(true);
    // walking up to it spots it
    const walk = structuredClone(s);
    place(walk, 'sellsword', 9, 3, 6);
    const r = ok(walk, { a: 'move', x: 11, y: 3 });
    expect(of(r.events, 'spotted')).toEqual([{ t: 'spotted', ids: ['m2'] }]);
  });

  it('kindling a brazier lights the dark around it', () => {
    const s = sandbox();
    s.dread = 5;
    setT(s, 3, 3, 'dark');
    setT(s, 4, 4, 'dark');
    place(s, 'sellsword', 1, 2);
    expect(interactables(s, hero(s, 'sellsword'))).toContain('f1');
    const r = ok(s, { a: 'interact', id: 'f1' });
    expect(r.events.map((e) => e.t)).toEqual(['kindle', 'dread', 'terrain']);
    expect(of(r.events, 'kindle')[0]).toEqual({ t: 'kindle', hero: 'sellsword', id: 'f1' });
    expect(of(r.events, 'dread')[0]).toEqual({ t: 'dread', value: 2, delta: -3, level: 0, cause: 'kindle' });
    expect(of(r.events, 'terrain')[0]).toEqual({ t: 'terrain', tiles: [tile(s, 3, 3)], terrain: null });
    expect(r.state.kindled).toEqual(['f1']);
    expect(terrainAt(r.state, 4, 4)).toBe('dark');
    const again = structuredClone(r.state);
    hero(again, 'sellsword').turn.acted = false;
    expect(interactables(again, hero(again, 'sellsword'))).not.toContain('f1');
  });
});

describe('terrain validation', () => {
  const variant = (terrain: QuestDef['terrain'], change?: (q: QuestDef) => void) => {
    const q = structuredClone(LANTERNS);
    q.terrain = terrain;
    change?.(q);
    return validateQuest(q);
  };
  it('every quest has terrain and braziers, and is valid', () => {
    for (const q of QUESTS) {
      expect(q.terrain?.length, q.id).toBeGreaterThan(0);
      const braziers = q.furniture.filter((f) => f.type === 'brazier').length;
      expect(braziers, q.id).toBeGreaterThanOrEqual(2);
      expect(braziers, q.id).toBeLessThanOrEqual(4);
      expect(validateQuest(q)).toEqual([]);
    }
    expect(QUESTS.find((q) => q.id === 'cartographer')!.terrain!.some((t) => t.type === 'chasm')).toBe(true);
  });
  it('terrain lies on open floor only', () => {
    expect(variant([{ type: 'water', x: 0, y: 0 }])).toContain('terrain water at (0,0) is not on a floor tile');
    expect(variant([{ type: 'rubble', x: 2, y: 2 }]).join()).toMatch(/terrain rubble at \(2,2\) is on start 1/);
    expect(variant([{ type: 'dark', x: 19, y: 1 }]).join()).toMatch(/terrain dark at \(19,1\) is on furniture/);
    expect(variant([{ type: 'dark', x: 9, y: 4 }]).join()).toMatch(/is on chest/);
    expect(
      variant([
        { type: 'dark', x: 5, y: 9, w: 2 },
        { type: 'water', x: 6, y: 9 },
      ]).join(),
    ).toMatch(/overlaps dark/);
  });
  it('a chasm may not cut off what the quest needs', () => {
    // the only way into the matron's crypt
    const errs = variant([{ type: 'chasm', x: 17, y: 5 }]);
    expect(errs).toContain('slay target is unreachable');
    expect(errs.join()).toMatch(/monster .* cannot be reached/);
    expect(variant([{ type: 'chasm', x: 4, y: 9 }]).join()).toMatch(/swallows monster/);
    // a chasm beside the way is fine
    expect(variant([{ type: 'chasm', x: 1, y: 8 }])).toEqual([]);
  });
});

// ---------------------------------------------------------------- the Ash Tide

describe('the Ash Tide', () => {
  it('has the agreed numbers', () => {
    expect(DREAD.max).toBe(18);
    expect([DREAD.kindle, DREAD.seal, DREAD.oil, DREAD.shrine, EVENTS.omen]).toEqual([-3, -3, -4, -2, -3]);
    expect([DREAD.round, DREAD.search, DREAD.trap, DREAD.roundFrom]).toEqual([1, 1, 1, 2]);
  });

  it('rises by one each round from the second, and reports its level', () => {
    let s = createGame(ASHGATE, freshParty(), 1);
    expect(s.dread).toBe(0);
    const r = endRound(s);
    s = r.state;
    expect(s.round).toBe(2);
    expect(of(r.events, 'dread')).toEqual([{ t: 'dread', value: 1, delta: 1, level: 0, cause: 'round' }]);
    s = structuredClone(s);
    s.dread = DREAD.levels[0] - 1;
    const up = endRound(s);
    expect(of(up.events, 'dreadLevel')).toEqual([{ t: 'dreadLevel', level: 1, rising: true }]);
    expect(dreadLevel(up.state)).toBe(1);
  });

  it('never goes past its bounds', () => {
    const s = sandbox();
    s.dread = DREAD.max;
    expect(of(endRound(s).events, 'dread')).toEqual([]);
    const r = dev.devStep(sandbox(), dev.setDread(-5));
    expect(r.state.dread).toBe(0);
  });

  it('rises with a treasure search and a sprung trap', () => {
    const s = sandbox();
    const r = ok(s, { a: 'searchTreasure' });
    expect(of(r.events, 'dread')[0]).toMatchObject({ delta: 1, cause: 'search' });
    const t = sandbox();
    place(t, 'sellsword', 9, 4, 4);
    const r2 = ok(t, { a: 'move', x: 9, y: 6 });
    expect(of(r2.events, 'trap').length).toBe(1);
    expect(of(r2.events, 'dread')[0]).toMatchObject({ delta: 1, cause: 'trap' });
  });

  it('falls with lantern oil, which needs some dread to burn away', () => {
    const s = sandbox();
    hero(s, 'sellsword').belt = { lantern_oil: 1 };
    expect(canUse(s, hero(s, 'sellsword'), 'lantern_oil')).toBe('err.noTarget');
    s.dread = DREAD.levels[1] + 1;
    const r = ok(s, { a: 'use', item: 'lantern_oil' });
    expect(r.events.map((e) => e.t)).toEqual(['use', 'dread', 'dreadLevel']);
    expect(of(r.events, 'use')[0]).toEqual({ t: 'use', hero: 'sellsword', item: 'lantern_oil', target: 'sellsword', x: undefined, y: undefined });
    expect(r.state.dread).toBe(DREAD.levels[1] - 3);
    expect(hero(r.state, 'sellsword').belt?.lantern_oil).toBe(0);
    expect(of(r.events, 'dreadLevel')[0]).toEqual({ t: 'dreadLevel', level: 1, rising: false });
  });

  it('lantern oil is sold, dropped and carried like the other belt items', () => {
    expect(ITEMS.lantern_oil).toEqual({ id: 'lantern_oil', slot: 'consumable', price: 80 });
    expect(SHOP_ORDER.indexOf('lantern_oil')).toBe(SHOP_ORDER.indexOf('ember_scroll') + 1);
    expect(DROP_ITEMS).toContainEqual(['lantern_oil', 10]);
  });

  it('falls when a ward altar is sealed', () => {
    const s = sandbox(ARCHIVE);
    s.dread = 5;
    place(s, 'sellsword', 15, 2);
    const r = ok(s, { a: 'interact', id: 'altar_east' });
    expect(of(r.events, 'dread')[0]).toEqual({ t: 'dread', value: 2, delta: -3, level: 0, cause: 'seal' });
  });

  it('level 1: monsters walk one square further', () => {
    const s = sandbox();
    revive(s, 'm1', 7, 2);
    s.dread = DREAD.levels[0];
    const roll = of(endRound(s).events, 'monsterRoll')[0];
    expect(roll.total).toBe(MONSTERS.goblin.speed + roll.die + DREAD.walkBonus);
    const calm = sandbox();
    revive(calm, 'm1', 7, 2);
    const r2 = of(endRound(calm).events, 'monsterRoll')[0];
    expect(r2.total).toBe(MONSTERS.goblin.speed + r2.die);
  });

  it('level 2: a wanderer rises out of sight, away from the party, on the right rounds', () => {
    const s = sandbox();
    s.round = DREAD.tideEvery - 1;
    s.dread = DREAD.levels[1];
    const r = endRound(s);
    const spawn = of(r.events, 'spawn');
    expect(spawn).toHaveLength(1);
    expect(spawn[0]).toMatchObject({ type: ASHGATE.wanderer, cause: 'tide' });
    const m = r.state.monsters.find((mm) => mm.id === spawn[0].id)!;
    expect(m.aware).toBe(true);
    expect(visibleOf(r.state)[tile(s, m.x, m.y)]).toBe(0);
    const steps = stepsFrom(ctxOf(r.state), undefined, true);
    expect(steps[tile(s, m.x, m.y)]).toBeGreaterThanOrEqual(DREAD.tideMinSteps);
    // not on another round
    const other = sandbox();
    other.round = DREAD.tideEvery;
    other.dread = DREAD.levels[1];
    expect(of(endRound(other).events, 'spawn')).toEqual([]);
  });

  it('level 3: monsters roll one more attack die', () => {
    const s = sandbox();
    revive(s, 'm1', 4, 2);
    s.dread = DREAD.levels[2];
    expect(monsterAttackBonus(s)).toBe(DREAD.attackBonus);
    const atk = of(endRound(s).events, 'attack').find((e) => e.from.kind === 'monster')!;
    expect(atk.atk.length).toBe(MONSTERS.goblin.atk + 1);
  });
});

// ---------------------------------------------------------------- event deck

describe('the dungeon event deck', () => {
  it('holds the shared cards and the biome’s, nothing else', () => {
    const shared = EVENT_CARDS.filter((c) => !c.biome).reduce((t, c) => t + c.copies, 0);
    expect(shared).toBe(13);
    for (const q of QUESTS) {
      const deck = deckFor(q.biome);
      expect(deck.length).toBe(shared + 4);
      for (const i of deck) expect([undefined, q.biome]).toContain(EVENT_CARDS[i].biome);
    }
    const s = createGame(LANTERNS, freshParty(), 1);
    expect(s.events.slice().sort((a, c) => a - c)).toEqual(deckFor('catacomb'));
    expect(createGame(ASHGATE, freshParty(), 1).events).toEqual([]);
  });

  it('draws a card at the start of each round from the third, never in the tutorial', () => {
    let s = createGame(LANTERNS, freshParty(), 1);
    let r = endRound(s);
    expect(of(r.events, 'dungeon')).toEqual([]);
    s = r.state;
    const top = EVENT_CARDS[s.events[0]].id;
    r = endRound(s);
    const kinds = r.events.map((e) => e.t);
    expect(of(r.events, 'dungeon')).toEqual([{ t: 'dungeon', card: top }]);
    expect(kinds.indexOf('dungeon')).toBeGreaterThan(kinds.lastIndexOf('phase'));
    expect(r.state.events.length).toBe(s.events.length - 1);
    // an empty pile is reshuffled
    const empty = structuredClone(r.state);
    empty.events = [];
    expect(endRound(empty).state.events.length).toBe(deckFor('catacomb').length - 1);
    // the tutorial
    let t = createGame(ASHGATE, freshParty(), 1);
    for (let i = 0; i < 4; i++) t = endRound(t).state;
    expect(t.events).toEqual([]);
  });

  const play = (s: GameState, card: string) => {
    const r = dev.devStep(s, dev.drawEvent(card));
    expect(r.error).toBeUndefined();
    expect(r.events[0]).toEqual({ t: 'dungeon', card });
    return r;
  };
  const nearParty = (s: GameState, tiles: number[], radius: number) => {
    const steps = stepsFrom(ctxOf(s));
    for (const i of tiles) {
      expect(steps[i]).toBeGreaterThanOrEqual(1);
      expect(steps[i]).toBeLessThanOrEqual(radius);
    }
  };

  it('quiet, gust and omen of light', () => {
    expect(play(sandbox(LANTERNS), 'quiet').events).toHaveLength(1);
    expect(play(sandbox(LANTERNS), 'gust').state.dread).toBe(EVENTS.gust);
    const s = sandbox(LANTERNS);
    s.dread = 5;
    const r = play(s, 'omen_of_light');
    expect(of(r.events, 'dread')[0]).toEqual({ t: 'dread', value: 2, delta: -3, level: 0, cause: 'event' });
  });

  it.each([
    ['tremor', EVENTS.tremor, 'rubble'],
    ['collapse', EVENTS.collapse, 'rubble'],
    ['lights_out', EVENTS.lightsOut, 'dark'],
  ] as const)('%s changes %i plain explored tiles near the party', (card, n, terrain) => {
    const s = sandbox(LANTERNS);
    const r = play(s, card);
    const ev = of(r.events, 'terrain')[0];
    expect(ev.terrain).toBe(terrain);
    expect(ev.tiles).toHaveLength(n);
    nearParty(s, ev.tiles, EVENTS.near);
    for (const i of ev.tiles) {
      expect(s.terrain[i]).toBe(0);
      expect(r.state.terrain[i]).toBe(code(terrain));
    }
  });

  it('second wind heals every hero by one', () => {
    const s = sandbox(LANTERNS);
    hero(s, 'ranger').body -= 2;
    const r = play(s, 'second_wind');
    expect(of(r.events, 'heal')).toEqual([{ t: 'heal', to: 'ranger', amount: 1, cause: 'event' }]);
  });

  it('merchant gift and lost lantern leave a pile near a hero', () => {
    const r = play(sandbox(LANTERNS), 'merchant_gift');
    const loot = of(r.events, 'loot')[0];
    expect(loot).toMatchObject({ gold: 0, from: 'event' });
    expect(loot.items).toHaveLength(1);
    expect(r.state.loot).toHaveLength(1);
    const l = play(sandbox(LANTERNS), 'lost_lantern');
    expect(of(l.events, 'loot')[0].items).toEqual(['lantern_oil']);
  });

  it.each([
    ['restless_dead', 1, LANTERNS.wanderer],
    ['sentries', EVENTS.sentries, 'goblin'],
    ['hollow_procession', EVENTS.procession, 'skeleton'],
  ] as const)('%s brings %i out of sight', (card, n, type) => {
    const s = sandbox(LANTERNS);
    const r = play(s, card);
    const spawns = of(r.events, 'spawn');
    expect(spawns).toHaveLength(n);
    const vis = visibleOf(s);
    for (const sp of spawns) {
      expect(sp).toMatchObject({ type, cause: 'event' });
      const m = r.state.monsters.find((mm) => mm.id === sp.id)!;
      expect(m.aware).toBe(EVENTS.spawnAware);
      expect(vis[tile(s, m.x, m.y)]).toBe(0);
    }
  });

  it('whispers: a hero whose Mind dice show no block takes 1', () => {
    let hurt = 0;
    let spared = 0;
    for (let k = 1; k <= 20; k++) {
      const s = sandbox(LANTERNS);
      s.rng = k;
      const dmg = of(play(s, 'whispers').events, 'damage');
      for (const d of dmg) expect(d).toMatchObject({ amount: 1, cause: 'hazard' });
      hurt += dmg.length;
      spared += 4 - dmg.length;
    }
    expect(hurt).toBeGreaterThan(0);
    expect(spared).toBeGreaterThan(0);
  });

  it('mine cart: everyone on the longest straight run of corridor with a figure on it takes the cart damage', () => {
    const s = sandbox(LANTERNS);
    place(s, 'sellsword', 5, 13);
    revive(s, 'm9'); // a hound on the same corridor
    const r = play(s, 'mine_cart');
    const cart = of(r.events, 'cart')[0];
    expect(cart.tiles).toHaveLength(21);
    expect(cart.tiles).toContain(tile(s, 5, 13));
    expect(of(r.events, 'damage')).toEqual([
      { t: 'damage', to: { kind: 'monster', id: 'm9' }, amount: EVENTS.cartDamage, cause: 'hazard' },
      { t: 'damage', to: { kind: 'hero', id: 'sellsword' }, amount: EVENTS.cartDamage, cause: 'hazard' },
    ]);
    // nobody on a corridor: it rolls past unseen
    expect(play(sandbox(LANTERNS), 'mine_cart').events).toHaveLength(1);
  });

  it('vent rumble marks tiles that erupt when the monsters act, then smoulder', () => {
    const s = sandbox(LANTERNS);
    const r = play(s, 'vent_rumble');
    const vents = of(r.events, 'vents')[0].tiles;
    expect(vents.length).toBeGreaterThan(0);
    expect(vents.length).toBeLessThanOrEqual(EVENTS.vents);
    expect(r.state.vents).toEqual(vents);
    nearParty(s, vents, EVENTS.ventNear);
    const b = boardOfState(s);
    for (const i of vents) expect(b.region[i]).toBeGreaterThan(0);
    // a hero steps onto one
    const v = vents[0];
    const t = dev.devStep(r.state, dev.teleport('ranger', v % b.w, Math.floor(v / b.w))).state;
    const end = endRound(t);
    const kinds = end.events.map((e) => e.t);
    expect(kinds.indexOf('erupt')).toBe(kinds.indexOf('phase') + 1);
    expect(of(end.events, 'damage')).toContainEqual({ t: 'damage', to: { kind: 'hero', id: 'ranger' }, amount: EVENTS.ventDamage, cause: 'hazard' });
    expect(of(end.events, 'terrain')[0]).toEqual({ t: 'terrain', tiles: vents, terrain: 'embers' });
    expect(end.state.vents).toEqual([]);
  });

  it('bellows: dread up and embers in the rooms near the party', () => {
    const r = play(sandbox(LANTERNS), 'bellows');
    expect(r.state.dread).toBe(EVENTS.bellowsDread);
    const t = of(r.events, 'terrain')[0];
    expect(t.terrain).toBe('embers');
    expect(t.tiles).toHaveLength(EVENTS.bellows);
  });

  it('rising water floods tiles next to water; cold water hurts whoever stands in it', () => {
    const s = sandbox(LANTERNS);
    setT(s, 2, 4, 'water');
    const r = play(s, 'rising_water');
    expect(of(r.events, 'terrain')[0].tiles.sort()).toEqual([tile(s, 1, 4), tile(s, 2, 3), tile(s, 3, 4)].sort());
    const c = sandbox(LANTERNS);
    setT(c, 2, 2, 'water');
    expect(of(play(c, 'cold_water').events, 'damage')).toEqual([{ t: 'damage', to: { kind: 'hero', id: 'sellsword' }, amount: 1, cause: 'hazard' }]);
  });

  it('the king’s voice: monsters roll one more attack die this round', () => {
    const r = play(sandbox(LANTERNS), 'kings_voice');
    expect(r.state.empowered).toBe(r.state.round);
    expect(monsterAttackBonus(r.state)).toBe(1);
    const later = structuredClone(r.state);
    later.round += 1;
    expect(monsterAttackBonus(later)).toBe(0);
  });
});

// ---------------------------------------------------------------- rooms

describe('entering a room for the first time', () => {
  /** Lanterns: the Sellsword outside the south crypt's door, about to walk in. */
  const atCrypt = () => {
    const s = sandbox(LANTERNS);
    place(s, 'sellsword', 5, 12, 6);
    return s;
  };
  const crypt = (s: GameState) => boardOfState(s).region[tile(s, 5, 11)];
  /** The first rng state that makes the room hold `kind` (or nothing for 'quiet'). */
  function walkIn(kind: string, to: [number, number] = [5, 10]) {
    for (let k = 1; k < 500; k++) {
      const s = atCrypt();
      s.rng = k;
      const r = ok(s, { a: 'move', x: to[0], y: to[1] });
      const room = of(r.events, 'room')[0];
      if ((room?.kind ?? 'quiet') === kind) return { before: s, ...r };
    }
    throw new Error(`no ${kind}`);
  }

  it('the start room counts as entered; a room is rolled once', () => {
    const s = createGame(LANTERNS, freshParty(), 1);
    expect(s.entered).toEqual([boardOfState(s).region[tile(s, 2, 2)]]);
    const r = walkIn('omen');
    expect(r.state.entered).toContain(crypt(r.state));
    const back = structuredClone(r.state);
    place(back, 'sellsword', 5, 12, 6);
    expect(of(ok(back, { a: 'move', x: 5, y: 10 }).events, 'room')).toEqual([]);
  });

  it('quiet: nothing happens', () => {
    const r = walkIn('quiet');
    expect(hero(r.state, 'sellsword')).toMatchObject({ x: 5, y: 10 });
  });

  it('ambush: a wanderer waits, aware, at the far end of the room, and the walk stops', () => {
    const r = walkIn('ambush');
    expect(r.events.map((e) => e.t)).toContain('room');
    expect(of(r.events, 'room')[0]).toEqual({ t: 'room', hero: 'sellsword', room: crypt(r.state), kind: 'ambush' });
    const sp = of(r.events, 'spawn')[0];
    expect(sp).toMatchObject({ type: LANTERNS.wanderer, cause: 'room' });
    const m = r.state.monsters.find((mm) => mm.id === sp.id)!;
    expect(m.aware).toBe(true);
    expect(hero(r.state, 'sellsword')).toMatchObject({ x: 5, y: 11 });
    const b = boardOfState(r.state);
    const far = Math.abs(m.x - 5) + Math.abs(m.y - 11);
    for (const i of b.roomTiles[crypt(r.state)]) {
      const x = i % b.w;
      const y = (i - x) / b.w;
      if (isFree(r.before, b, x, y)) expect(Math.abs(x - 5) + Math.abs(y - 11)).toBeLessThanOrEqual(far);
    }
  });

  it('omen: the tide rises by one', () => {
    const r = walkIn('omen');
    expect(of(r.events, 'dread')[0]).toMatchObject({ delta: ROOM.omen, cause: 'event' });
  });

  it('cache: a purse of 20–40 gold lies in the room', () => {
    const r = walkIn('cache');
    const loot = of(r.events, 'loot')[0];
    expect(loot.from).toBe('room');
    expect(loot.gold).toBeGreaterThanOrEqual(20);
    expect(loot.gold).toBeLessThanOrEqual(40);
    expect(loot.items).toEqual([]);
    expect(boardOfState(r.state).region[tile(r.state, loot.x, loot.y)]).toBe(crypt(r.state));
  });

  it('shrine: appears on an inner tile; praying heals, lowers dread, once', () => {
    const r = walkIn('shrine');
    const shrine = r.state.props.find((p) => p.type === 'shrine')!;
    expect(shrine).toMatchObject({ sealed: false });
    expect(shrine.id).toMatch(/^p\d+$/);
    const b = boardOfState(r.state);
    expect(b.region[tile(r.state, shrine.x, shrine.y)]).toBe(crypt(r.state));
    expect(standable(r.state, b, tile(r.state, shrine.x, shrine.y))).toBe(false);
    const s = structuredClone(r.state);
    const h = place(s, 'ranger', shrine.x - 1, shrine.y);
    h.body = h.maxBody - 3;
    s.dread = 5;
    expect(interactables(s, h)).toContain(shrine.id);
    const p = ok(s, { a: 'interact', id: shrine.id });
    expect(p.events.map((e) => e.t)).toEqual(['pray', 'dread']);
    expect(of(p.events, 'pray')[0]).toEqual({ t: 'pray', hero: 'ranger', id: shrine.id, heal: ROOM.shrineHeal });
    expect(of(p.events, 'dread')[0]).toMatchObject({ value: 3, delta: -2, cause: 'shrine' });
    expect(hero(p.state, 'ranger').body).toBe(h.maxBody - 1);
    const again = structuredClone(p.state);
    hero(again, 'ranger').turn.acted = false;
    expect(interactables(again, hero(again, 'ranger'))).not.toContain(shrine.id);
  });

  it('never in a boss’s room or in the tutorial', () => {
    for (let k = 1; k < 40; k++) {
      const s = sandbox(LANTERNS);
      s.rng = k;
      revive(s, 'matron');
      place(s, 'sellsword', 17, 6, 6);
      expect(of(ok(s, { a: 'move', x: 17, y: 4 }).events, 'room')).toEqual([]);
      const t = sandbox(ASHGATE);
      t.rng = k;
      place(t, 'sellsword', 9, 3, 6);
      expect(of(ok(t, { a: 'move', x: 11, y: 3 }).events, 'room')).toEqual([]);
    }
  });

  it('the seal objective counts ward altars only, never shrines', () => {
    let s = sandbox(ARCHIVE);
    s.props.push({ id: 'p99', type: 'shrine', x: 4, y: 1, sealed: false });
    const seals: GameEvent[] = [];
    for (const [id, x, y] of [
      ['altar_east', 15, 2],
      ['altar_west', 5, 8],
      ['altar_south', 16, 14],
    ] as const) {
      s = structuredClone(s);
      const h = place(s, 'sellsword', x, y);
      h.turn.acted = false;
      h.turn.done = false;
      const r = ok(s, { a: 'interact', id });
      seals.push(...of(r.events, 'seal'));
      s = r.state;
    }
    expect(seals.map((e) => (e.t === 'seal' ? [e.sealed, e.total] : []))).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    expect(s.phase).toBe('won');
    expect(s.props.find((p) => p.id === 'p99')!.sealed).toBe(false);
  });
});

// ---------------------------------------------------------------- saves, cheats, determinism

describe('old saves, cheats and determinism', () => {
  it('upgradeState fills the 0.7 fields of an older save', () => {
    const s = createGame(LANTERNS, freshParty(), 1);
    const b = boardOfState(s);
    const roomB = b.region[tile(s, 9, 5)];
    for (const i of b.roomTiles[roomB]) s.explored[i] = 1;
    const raw = s as Partial<GameState>;
    for (const k of ['terrain', 'dread', 'kindled', 'events', 'vents', 'empowered', 'entered'] as const) delete raw[k];
    const up = upgradeState(s);
    expect(up.terrain).toEqual(createGame(LANTERNS, freshParty(), 1).terrain);
    expect([up.dread, up.kindled, up.vents, up.empowered]).toEqual([0, [], [], 0]);
    expect(up.events.slice().sort((a, c) => a - c)).toEqual(deckFor('catacomb'));
    expect(up.entered).toContain(b.region[tile(s, 2, 2)]);
    expect(up.entered).toContain(roomB);
    expect(step(up, { a: 'roll' }).error).toBeUndefined();
  });

  it('a quest save from 0.6 loads upgraded', async () => {
    const mem = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => mem.set(k, v),
      removeItem: (k: string) => mem.delete(k),
    };
    const st = await import('../src/game/storage');
    const old = JSON.parse(JSON.stringify(createGame(ARCHIVE, freshParty(), 2)));
    for (const k of ['terrain', 'dread', 'kindled', 'events', 'vents', 'empowered', 'entered']) delete old[k];
    mem.set(st.KEYS.quest, JSON.stringify({ state: old, log: [], savedAt: 1 }));
    const loaded = st.loadQuest()!.state;
    expect(terrainAt(loaded, 13, 3)).toBe('water');
    expect(loaded.dread).toBe(0);
    expect(loaded.events.length).toBe(deckFor('flooded').length);
  });

  it('developer cheats: set dread, play a card, change terrain (both call styles)', () => {
    let s = sandbox(LANTERNS);
    let r = dev.devStep(s, dev.setDread(12));
    expect(r.state.dread).toBe(12);
    expect(of(r.events, 'dreadLevel')).toEqual([{ t: 'dreadLevel', level: 2, rising: true }]);
    r = dev.devStep(r.state, dev.setDread(99));
    expect(r.state.dread).toBe(DREAD.max);
    expect(dev.devStep(s, dev.drawEvent('no_such_card')).error).toBe('no such event card');
    // any biome's card plays anywhere
    r = dev.devStep(s, dev.drawEvent('kings_voice'));
    expect(r.state.empowered).toBe(s.round);
    expect(r.state.events).toEqual(s.events);
    r = dev.devStep(s, dev.setTerrain(1, 2, 'water'));
    expect(r.events).toEqual([{ t: 'terrain', tiles: [tile(s, 1, 2)], terrain: 'water' }]);
    r = dev.devStep(r.state, dev.setTerrain(1, 2, null));
    expect(terrainAt(r.state, 1, 2)).toBeNull();
    expect(dev.devStep(s, dev.setTerrain(2, 2, 'chasm')).error).toBe('something stands there');
    expect(dev.devStep(s, dev.setTerrain(0, 0, 'water')).error).toBe('not a floor tile');
    s = r.state;
    expect(s.terrain.every((c) => c === 0 || c === code('dark'))).toBe(true);
  });

  it('the same seed and actions give the same game, tide and events included', () => {
    const a = playQuest('cartographer', kitFor(2), 5);
    const b = playQuest('cartographer', kitFor(2), 5);
    expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events));
    expect(b.state).toEqual(a.state);
    expect(a.events.some((e) => e.t === 'dungeon')).toBe(true);
    // replaying the actions from the start gives the same final state
    let s = createGame(
      QUESTS.find((q) => q.id === 'cartographer')!,
      kitFor(2),
      5,
    );
    for (const act of a.actions) s = ok(s, act).state;
    expect(s).toEqual(a.state);
  });
});
