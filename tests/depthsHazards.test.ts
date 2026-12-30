// The Deep Vaults' own traps, grounds and tools: what each does to a small board of two rooms, that the
// animator's copy of the state follows it, and where the generator puts them.
import { describe, expect, it } from 'vitest';
import { TOOL } from '../src/content/pieces';
import { TRAP } from '../src/content/traps';
import { TERRAIN } from '../src/content/terrain';
import { questById, registerCustomQuest, QUESTS } from '../src/content/quests';
import { generateFloor } from '../src/content/delve/generate';
import { cloneState } from '../src/engine/clone';
import { foePlans } from '../src/engine/ai';
import { igniteBarrels } from '../src/engine/combat';
import { boardOfState, interactables, monsterVisible, reachable, standable, terrainAt, visibleOf } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import { TERRAINS, TOOL_TYPES, TRAP_TYPES, type Action, type GameState, type QuestDef, type Terrain, type ToolType, type TrapType } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { mirrorEvent } from '../src/render/anim/mirror';
import { endRound, of, place, revive, run, sandbox } from './helpers';

const WIDE = '#AAAAAAAAAABBBBBB#';
/** Two rooms side by side (x 1-10 and 11-16, y 1-6), an open door between them at the middle; a skeleton in each. */
const board = (id: string, more: Partial<QuestDef>): QuestDef => {
  const q: QuestDef = {
    id: `test-${id}`,
    order: 3,
    map: ['#'.repeat(18), ...Array<string>(6).fill(WIDE), '#'.repeat(18)],
    themes: { A: 'crypt', B: 'hall' },
    biome: 'keep',
    start: [[1, 1], [2, 1], [1, 2], [2, 2]],
    exit: [1, 6],
    doors: [{ x: 10, y: 3, d: 'E' }],
    monsters: [{ type: 'skeleton', x: 9, y: 6 }, { type: 'orc', x: 15, y: 5 }],
    chests: [],
    furniture: [],
    traps: [],
    objective: { type: 'kill_all' },
    wanderer: 'goblin',
    reward: 0,
    ...more,
  } as QuestDef;
  registerCustomQuest(q);
  return q;
};
const game = (id: string, more: Partial<QuestDef> = {}) => sandbox(board(id, more), 4, { quietEvents: true });
const walkTo = (x: number, y: number): Action => ({ a: 'move', x, y });

/** Runs an action that must be allowed, and holds the animator's copy of the state to where it led. */
function play(s: GameState, a: Action) {
  const r = step(s, a);
  expect(r.error).toBeUndefined();
  const sh = cloneState(s);
  for (const e of r.events) mirrorEvent(sh, e, r.state);
  const seen = (o: GameState) => ({
    heroes: o.heroes.map((h) => [h.id, h.x, h.y, h.alive]),
    monsters: o.monsters.map((m) => [m.id, m.x, m.y, m.alive, Boolean(m.lurking)]),
    pieces: o.pieces.map((p) => [p.id, Boolean(p.on), Boolean(p.gone)]),
    traps: o.traps.map((t) => [t.found, t.spent]),
    terrain: o.terrain,
  });
  expect(seen(sh)).toEqual(seen(r.state));
  return r;
}

describe('traps of the depths', () => {
  /** The knight walks onto a trap of that type at (5, 3), from the west. */
  const spring = (type: TrapType, set: (s: GameState) => void = () => {}) => {
    const s = game(`trap-${type}`, { traps: [{ type, x: 5, y: 3 }] });
    const h = place(s, s.heroes[0].id, 3, 3, 8);
    s.heroes.slice(1).forEach((o, k) => Object.assign(o, { x: 1 + k, y: 6 }));
    set(s);
    const r = play(s, walkTo(5, 3));
    expect(of(r.events, 'trap')).toMatchObject([{ trap: type }]);
    return { ...r, before: h, h: r.state.heroes[0] };
  };

  it('each springs once, and stops the walk', () => {
    for (const type of TRAP_TYPES) {
      const { state } = spring(type);
      expect(state.traps[0].spent, type).toBe(true);
    }
  });
  it('a net slows, a vent poisons', () => {
    expect(spring('net').h.ails?.slow).toBeDefined();
    expect(spring('gas').h.ails?.poison).toBeDefined();
  });
  it('bells wake the foes near, not the ones beyond', () => {
    const near = spring('alarm', (s) => {
      Object.assign(revive(s, s.monsters[0].id, 5 + TRAP.alarmRange, 6), { aware: false, lurking: true });
      Object.assign(revive(s, s.monsters[1].id, 16, 6), { aware: false, lurking: true });
    });
    expect(near.state.monsters.map((m) => m.aware)).toEqual([true, false]);
  });
  it('frost takes the action, a stone rolls on over whoever is behind', () => {
    expect(spring('frost').h.turn.acted).toBe(true);
    const { state, before } = spring('boulder', (s) => revive(s, s.monsters[0].id, 7, 3));
    expect(state.heroes[0].body).toBe(before.body - 1);
    expect(state.monsters[0].alive).toBe(false);
  });
  it('a whirl puts the hero in the other room', () => {
    // (a room the company has been in)
    expect(spring('whirl', (s) => s.entered.push(1, 2)).h.x).toBeGreaterThan(10);
    expect(spring('whirl').h).toMatchObject({ x: 5, y: 3 });
  });
  it('a hungry rune drinks mana, or blood from who has none', () => {
    const dry = spring('drain', (s) => void (s.heroes[0].mana = 0));
    expect(dry.h.body).toBe(dry.before.body - TRAP.drainHurt);
    expect(spring('drain', (s) => void (s.heroes[0].mana = 3)).h.mana).toBe(3 - TRAP.drainMana);
  });
  it('a lodestone drags armour to it', () => {
    const { state } = spring('lodestone', (s) => {
      s.heroes[1].equipment.body = 'plate';
      Object.assign(s.heroes[1], { x: 8, y: 3 });
      delete s.heroes[2].equipment.body;
      delete s.heroes[2].equipment.shield;
      Object.assign(s.heroes[2], { x: 5, y: 6 });
    });
    expect(Math.abs(state.heroes[1].x - 5)).toBeLessThanOrEqual(1);
    expect([state.heroes[2].x, state.heroes[2].y]).toEqual([5, 6]);
  });
  it('a maw brings a skeleton, a spout a cloud', () => {
    expect(spring('maw').state.monsters.filter((m) => m.alive)).toMatchObject([{ type: 'skeleton' }]);
    expect(spring('ash').state.smoke).toHaveLength(1);
  });
});

describe('grounds of the depths', () => {
  /** The first hero at (3, 3) with 8 steps, `type` on the tiles. */
  const on = (type: Terrain, tiles: [number, number][]) => {
    const s = game(`ground-${type}`, { terrain: tiles.map(([x, y]) => ({ type, x, y })) });
    place(s, s.heroes[0].id, 3, 3, 8);
    s.heroes.slice(1).forEach((o, k) => Object.assign(o, { x: 1 + k, y: 6 }));
    return s;
  };
  const wall = (x: number): [number, number][] => [1, 2, 3, 4, 5, 6].map((y) => [x, y]);

  it('mud costs double', () => {
    expect(play(on('mud', wall(4)), walkTo(4, 3)).state.heroes[0].turn.moveLeft).toBe(8 - TERRAIN.roughCost);
  });
  it('brambles and webs hold; a web tears', () => {
    for (const type of ['brambles', 'web'] as const) {
      const s = on(type, wall(5));
      const { state } = play(s, walkTo(5, 3));
      expect(state.heroes[0]).toMatchObject({ x: 5, turn: { moveLeft: 0 } });
      expect(terrainAt(state, 5, 3)).toBe(type === 'web' ? null : type);
      // (no way through them is offered)
      const { state: far } = play(s, walkTo(5, 4));
      expect(far.heroes[0].x).toBe(5);
    }
  });
  it('ice slides whoever stops on it, one tile on', () => {
    const s = on('ice', [[4, 3], [5, 3]]);
    expect(play(s, walkTo(5, 3)).state.heroes[0]).toMatchObject({ x: 6, y: 3 });
    expect(play(s, walkTo(7, 3)).state.heroes[0]).toMatchObject({ x: 7, y: 3 });
  });
  it('bones wake the foes near', () => {
    const s = on('bones', [[4, 3]]);
    revive(s, s.monsters[0].id, 7, 5).aware = false;
    const r = play(s, walkTo(4, 3));
    expect(of(r.events, 'crack')).toMatchObject([{ woke: [s.monsters[0].id] }]);
  });
  it('acid burns the hero, and no foe walks in it', () => {
    const s = on('acid', wall(6));
    const body = s.heroes[0].body;
    revive(s, s.monsters[0].id, 9, 3);
    expect(endRound(s).state.monsters[0].x).toBeGreaterThan(6);
    expect(play(s, walkTo(6, 3)).state.heroes[0].body).toBe(body - TERRAIN.acidDamage);
  });
  it('tall grass hides a foe from afar', () => {
    const s = on('grass', [[7, 3]]);
    const m = revive(s, s.monsters[0].id, 7, 3);
    expect(monsterVisible(s, visibleOf(s), m)).toBe(false);
    place(s, s.heroes[0].id, 6, 3);
    expect(monsterVisible(s, visibleOf(s), m)).toBe(true);
  });
  it('fire clears what burns, and oil flares from tile to tile', () => {
    for (const type of ['brambles', 'web', 'grass'] as const) {
      const s = on(type, [[7, 3]]);
      expect(terrainAt(run(s, (ctx) => igniteBarrels(ctx, 7, 3, 0, s.heroes[0].id)).state, 7, 3)).toBeNull();
    }
    const s = on('oil', [[7, 3], [8, 3], [9, 3]]);
    revive(s, s.monsters[0].id, 9, 3);
    const lit = run(s, (ctx) => igniteBarrels(ctx, 7, 3, 0, s.heroes[0].id)).state;
    expect([7, 8, 9].map((x) => terrainAt(lit, x, 3))).toEqual(['embers', 'embers', 'embers']);
    expect(lit.monsters[0].alive).toBe(false);
    let s2 = lit;
    for (let n = 0; n < TERRAIN.oilRounds; n++) s2 = endRound(s2).state;
    expect(terrainAt(s2, 8, 3)).toBeNull();
  });
});

describe('tools of the depths', () => {
  /** The first hero at (4, 3), a tool of that type before them at (5, 3); the other room closed and unseen. */
  const by = (type: ToolType, set: (s: GameState) => void = () => {}) => {
    const s = game(`tool-${type}`, { pieces: [{ type, x: 5, y: 3 }, ...(type === 'ladder' ? [{ type, x: 14, y: 3 }] : [])] });
    // (a crystal is for whoever casts)
    if (type === 'mana_crystal') s.heroes.sort((a, b) => b.schools.length - a.schools.length);
    place(s, s.heroes[0].id, 4, 3, 8);
    s.heroes.slice(1).forEach((o, k) => Object.assign(o, { x: 1 + k, y: 6 }));
    s.doors[0].open = false;
    const { w } = boardOfState(s);
    s.explored.forEach((_, i) => i % w > 10 && (s.explored[i] = 0));
    Object.assign(s.heroes[0], { body: 3, mana: 0, gold: 60 });
    set(s);
    return s;
  };
  const work = (s: GameState) => play(s, { a: 'interact', id: s.pieces[0].id });

  it('each works from beside it, and all but the ladder once', () => {
    for (const type of TOOL_TYPES) {
      const s = by(type);
      expect(interactables(s, s.heroes[0]), type).toContain(s.pieces[0].id);
      const r = work(s);
      expect(of(r.events, 'tool'), type).toMatchObject([{ tool: type }]);
      const again = { ...r.state, active: s.active };
      again.heroes[0].turn.acted = false;
      Object.assign(again.heroes[0], { x: 4, y: 3 });
      expect(interactables(again, again.heroes[0]).includes(s.pieces[0].id), type).toBe(type === 'ladder');
    }
  });
  it('a gong wakes and stuns, a bell stills the undead', () => {
    const gong = work(by('gong', (s) => void (revive(s, s.monsters[0].id, 9, 3).aware = false))).state;
    expect(gong.monsters[0]).toMatchObject({ aware: true, frozen: true });
    const bell = work(by('bell_rope', (s) => s.monsters.forEach((m) => revive(s, m.id)))).state;
    expect(bell.monsters.map((m) => Boolean(m.frozen))).toEqual([true, false]);
  });
  it('a jar spills oil, a mirror shows the next room, a book the map for a rise of the tide', () => {
    expect(work(by('oil_jar')).state.terrain.filter((t) => t === TERRAINS.indexOf('oil') + 1)).toHaveLength(TOOL.oilTiles);
    const { state } = work(by('mirror'));
    const { w } = boardOfState(state);
    expect(state.explored[3 * w + 15]).toBe(1);
    const s = by('bookstand');
    expect(work(s).state.dread).toBe(s.dread + TOOL.bookTide);
  });
  it('a mirror in the open shows the nearest ground nobody has seen, until all of it is', () => {
    for (const id of ['mirrorfield', 'dunes.stargazer@3']) {
      const s = createGame(questById(id), freshParty(), 1);
      const at = s.pieces.findIndex((p) => p.type === 'mirror');
      const { x, y } = s.pieces[at];
      const [dx, dy] = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([a, b]) => standable(s, boardOfState(s), (y + b) * boardOfState(s).w + x + a))!;
      place(s, 'sellsword', x + dx, y + dy, 0);
      const seen = (g: GameState) => g.explored.filter(Boolean).length;
      const turned = step(s, { a: 'interact', id: s.pieces[at].id });
      expect(turned.error, id).toBeUndefined();
      expect(seen(turned.state) - seen(s), id).toBeGreaterThanOrEqual(TOOL.mirrorTiles);
      s.explored.fill(1);
      expect(step(s, { a: 'interact', id: s.pieces[at].id }).error).toBe('err.noDarkRoom');
    }
  });
  it('a mirror with nothing left to show is not used up', () => {
    const s = by('mirror', (o) => void o.explored.fill(1));
    expect(step(s, { a: 'interact', id: s.pieces[0].id }).error).toBe('err.noDarkRoom');
  });
  it('a spring heals, a crystal gives mana, a whetstone a die', () => {
    expect(work(by('spring')).state.heroes[0].body).toBe(3 + TOOL.springHeal);
    expect(work(by('mana_crystal')).state.heroes[0].mana).toBe(TOOL.crystalMana);
    expect(work(by('grindstone')).state.heroes[0].might).toBe(TOOL.whetDice);
  });
  it('steam scalds down its longest line, a bolt flies away from the hero', () => {
    for (const type of ['valve', 'ballista'] as const) {
      const s = by(type, (o) => void Object.assign(revive(o, o.monsters[0].id, 7, 3), { body: 9 }));
      const r = work(s);
      const hits = type === 'valve' ? TOOL.steamDamage : of(r.events, 'tool')[0].n!;
      expect(r.state.monsters[0].body, type).toBe(9 - hits);
    }
  });
  it('a beast bites the nearest, foe or hero', () => {
    const s = work(by('beast_pen', (o) => void Object.assign(revive(o, o.monsters[0].id, 6, 3), { body: 9 }))).state;
    const beast = s.monsters.find((m) => m.feral)!;
    expect(beast.type).toBe('hound');
    s.heroes.forEach((h, k) => Object.assign(h, { x: 1, y: 1 + k }));
    expect(of(endRound(s).events, 'maul')).toMatchObject([{ id: beast.id, target: s.monsters[0].id }]);
    // what it means to do says so: a hero beside it is no prey while a foe is as near
    const plan = () => foePlans(s).find((p) => p.id === beast.id);
    s.heroes[0].x = beast.x - 1;
    s.heroes[0].y = beast.y;
    Object.assign(s.monsters[0], { x: beast.x + 1, y: beast.y, aware: false });
    expect(of(endRound(s).events, 'maul')).toHaveLength(1);
    expect(plan()).toEqual({ id: beast.id, kind: 'approach' });
    s.monsters[0].alive = false;
    expect(plan()).toMatchObject({ kind: 'strike', hero: s.heroes[0].id });
  });
  it('an offering wards the company for good, for its price', () => {
    const s = by('offering');
    let { state } = work(s);
    expect(state.heroes[0].gold).toBe(60 - TOOL.offeringGold);
    state = endRound(state).state;
    expect(state.heroes.every((h) => h.ward >= TOOL.offeringWard)).toBe(true);
    const poor = by('offering', (o) => void (o.heroes[0].gold = 0));
    expect(step(poor, { a: 'interact', id: poor.pieces[0].id }).error).toBe('err.offeringGold');
  });
  it('a coffin holds gold or a skeleton', () => {
    const ends = new Set<string>();
    for (let rng = 1; rng < 30; rng++) {
      const r = work(by('coffin', (o) => void (o.rng = rng * 7919)));
      const foes = r.state.monsters.filter((m) => m.alive).length;
      expect(r.state.heroes[0].gold).toBe(foes ? 60 : 60 + TOOL.coffinGold);
      ends.add(foes ? 'foe' : 'gold');
    }
    expect(ends.size).toBe(2);
  });
  it('a ladder comes out beside the other', () => {
    const { state } = work(by('ladder'));
    expect(state.heroes[0].x).toBeGreaterThan(11);
    expect(reachable(state, state.heroes[0].id).size).toBeGreaterThan(0);
  });
});

describe('where the generator puts them', () => {
  const floors = Array.from({ length: 54 }, (_, n) => generateFloor({ size: n % 2 ? 'vast' : 'long', floors: 4, floor: n % 2, seed: 900 + n }, validateQuest));

  it('every kind turns up, and every floor is valid', () => {
    const traps = new Set(floors.flatMap((q) => q.traps.map((t) => t.type)));
    const tools = new Set(floors.flatMap((q) => (q.pieces ?? []).map((p) => p.type)));
    const ground = new Set(floors.flatMap((q) => (q.terrain ?? []).map((t) => t.type)));
    expect(TRAP_TYPES.filter((t) => !traps.has(t))).toEqual([]);
    expect(TOOL_TYPES.filter((t) => !tools.has(t))).toEqual([]);
    // (oil comes from a jar)
    expect((['mud', 'ice', 'brambles', 'web', 'bones', 'acid', 'grass'] as const).filter((t) => !ground.has(t))).toEqual([]);
    expect(ground.has('oil')).toBe(false);
  });
  it('ladders come in pairs', () => {
    for (const q of floors) expect([0, 2]).toContain((q.pieces ?? []).filter((p) => p.type === 'ladder').length);
  });
  it('the campaign has them too, but for the first quest, which keeps to the simple traps', () => {
    const plain = ['pit', 'spear', 'glyph'];
    for (const q of QUESTS) {
      expect(q.traps.every((t) => plain.includes(t.type)), q.id).toBe(q.id === 'ashgate');
      expect(q.pieces!.some((p) => (TOOL_TYPES as readonly string[]).includes(p.type)), q.id).toBe(true);
    }
  });
  it('every tool and every trap of theirs is met in the campaign', () => {
    const traps = new Set(QUESTS.flatMap((q) => q.traps.map((t) => t.type)));
    const tools = new Set<string>(QUESTS.flatMap((q) => q.pieces!.map((p) => p.type)));
    expect(TRAP_TYPES.filter((t) => !traps.has(t))).toEqual([]);
    expect(TOOL_TYPES.filter((t) => !tools.has(t))).toEqual([]);
  });
});
