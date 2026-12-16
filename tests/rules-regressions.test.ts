// Regressions for the rules review: each case was a reproduced bug.
import { describe, expect, it } from 'vitest';
import { ASHGATE } from '../src/content/quests/q0-ashgate';
import { LANTERNS } from '../src/content/quests/q1-lanterns';
import { CARTOGRAPHER } from '../src/content/quests/q2-cartographer';
import { createGame, freshParty } from '../src/engine/state';
import { step } from '../src/engine/reducer';
import { activeHero, boardOfState, reachable, spellTargets, visibleOf } from '../src/engine/queries';
import { GameState } from '../src/engine/types';

const hero = (s: GameState, id: string) => s.heroes.find((h) => h.id === id)!;

describe('rules regressions', () => {
  it('the foes act when the last hero to act falls on their own turn', () => {
    let s = createGame(LANTERNS, freshParty(), 1);
    for (let i = 0; i < 3; i++) s = step(s, { a: 'end' }).state;
    s = structuredClone(s);
    const a = hero(s, 'arcanist');
    a.body = 1;
    a.x = 4;
    a.y = 3;
    s.explored.fill(1);
    s.monsters[0].alive = false;
    s = step(s, { a: 'door', id: 'd1' }).state;
    s = step(s, { a: 'roll' }).state;
    const r = step(s, { a: 'move', x: 6, y: 2 });
    expect(r.events.map((e) => e.t)).toContain('death');
    expect(r.state.phase).toBe('heroes');
    expect(r.state.round).toBe(2);
    expect(activeHero(r.state).alive).toBe(true);
  });

  it('a veiled hero cannot end a walk on a hidden foe', () => {
    let s = createGame(ASHGATE, freshParty(), 1);
    s.explored.fill(1);
    Object.assign(s.monsters[0], { x: 9, y: 4, aware: true });
    Object.assign(hero(s, 'ranger'), { x: 4, y: 2 });
    hero(s, 'sellsword').x = 1;
    s = step(s, { a: 'select', hero: 'ranger' }).state;
    s = step(s, { a: 'door', id: 'd1' }).state;
    s = step(s, { a: 'cast', spell: 'verdant_veil' }).state;
    s = step(s, { a: 'roll' }).state;
    s = structuredClone(s);
    hero(s, 'ranger').turn.moveLeft = 10;
    const r = step(s, { a: 'move', x: 9, y: 4 });
    expect(r.events.map((e) => e.t)).toContain('ambush');
    const rg = hero(r.state, 'ranger');
    expect([rg.x, rg.y]).not.toEqual([9, 4]);
  });

  it('the companion never steps onto an ally', () => {
    let s = createGame(CARTOGRAPHER, freshParty(), 1);
    s.companion = { x: 1, y: 2, freed: true, leader: 'sellsword', escaped: false };
    s = step(s, { a: 'roll' }).state;
    s = step(s, { a: 'move', x: 4, y: 2 }).state;
    const taken = s.heroes.filter((h) => h.alive && !h.escaped).map((h) => `${h.x},${h.y}`);
    expect(taken).not.toContain(`${s.companion!.x},${s.companion!.y}`);
  });

  it('a found trap can be stepped on but not crossed', () => {
    const s = createGame(ASHGATE, freshParty(), 1);
    s.explored.fill(1);
    s.doors.forEach((d) => (d.open = true));
    s.monsters.forEach((m) => (m.alive = false));
    const t = s.traps.find((x) => x.x === 9 && x.y === 5)!;
    t.found = true;
    Object.assign(hero(s, 'sellsword'), { x: 9, y: 3 });
    hero(s, 'sellsword').turn = { ...hero(s, 'sellsword').turn, rolled: 6, moveLeft: 9 };
    const b = boardOfState(s);
    const reach = reachable(s, 'sellsword');
    expect(reach.has(5 * b.w + 9)).toBe(true);
    expect(reach.has(6 * b.w + 9)).toBe(false);
  });

  it('springing a trap still updates what the party sees', () => {
    let s = createGame(ASHGATE, freshParty(), 1);
    Object.assign(s.traps[0], { x: 9, y: 2, type: 'pit' });
    Object.assign(s.monsters[0], { x: 9, y: 8 });
    Object.assign(hero(s, 'sellsword'), { x: 4, y: 2 });
    s = step(s, { a: 'door', id: 'd1' }).state;
    s = step(s, { a: 'roll' }).state;
    s = structuredClone(s);
    hero(s, 'sellsword').turn.moveLeft = 9;
    s = step(s, { a: 'move', x: 9, y: 2 }).state;
    const b = boardOfState(s);
    expect(visibleOf(s)[8 * b.w + 9]).toBe(1);
    expect(s.monsters[0].aware).toBe(true);
  });

  it('Ember Burst does not hit through walls', () => {
    let s = createGame(ASHGATE, freshParty(), 1);
    s.explored.fill(1);
    s.monsters[0].alive = false;
    Object.assign(s.monsters[1], { x: 10, y: 4 });
    Object.assign(s.heroes[3], { x: 9, y: 7 });
    Object.assign(s.heroes[0], { x: 9, y: 3 });
    s = step(s, { a: 'door', id: 'd2' }).state;
    s = step(s, { a: 'select', hero: 'arcanist' }).state;
    const b = boardOfState(s);
    expect(spellTargets(s, activeHero(s), 'ember_burst')).not.toContain(String(5 * b.w + 9));
  });

  it('Tailwind only targets heroes who still have a turn', () => {
    const party = freshParty().map((p) => (p.cls === 'arcanist' ? { ...p, schools: ['storm' as const] } : p));
    let s = createGame(ASHGATE, party, 1);
    s = step(s, { a: 'end' }).state;
    s = step(s, { a: 'select', hero: 'arcanist' }).state;
    expect(spellTargets(s, activeHero(s), 'tailwind')).not.toContain('sellsword');
  });

  it('foes stop hunting a hero who fell earlier in the same enemy phase', () => {
    const base = createGame(ASHGATE, freshParty(), 1);
    base.explored.fill(1);
    const [A, B, C] = base.monsters;
    Object.assign(A, { type: 'orc', x: 11, y: 9, aware: true });
    Object.assign(B, { type: 'hound', x: 10, y: 6, aware: true });
    C.alive = false;
    const pos: Record<string, [number, number]> = { sellsword: [1, 1], runesmith: [1, 4], ranger: [15, 7], arcanist: [10, 9] };
    for (const h of base.heroes) {
      [h.x, h.y] = pos[h.id];
      h.turn.done = h.id !== 'arcanist';
    }
    base.active = 'arcanist';
    base.heroes[3].body = 1;
    let checked = 0;
    for (let seed = 1; seed < 200 && checked < 5; seed++) {
      const s = structuredClone(base);
      s.rng = seed;
      const r = step(s, { a: 'end' });
      if (!r.events.some((e) => e.t === 'death')) continue;
      checked++;
      const hb = r.state.monsters[1];
      expect([hb.x, hb.y]).not.toEqual([10, 9]);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('leading the companion past an ally still springs traps on the way', () => {
    let s = createGame(CARTOGRAPHER, freshParty(), 1);
    s.companion = { x: 1, y: 2, freed: true, leader: 'sellsword', escaped: false };
    Object.assign(s.traps[0], { x: 4, y: 2, type: 'pit' });
    s = step(s, { a: 'roll' }).state;
    const r = step(s, { a: 'move', x: 4, y: 2 });
    expect(r.events.map((e) => e.t)).toContain('trap');
    expect(r.state.traps[0].spent).toBe(true);
  });

  it('a walk that stops on a foe it slipped past steps back to a free tile', () => {
    let s = createGame(ASHGATE, freshParty(), 1);
    s.explored.fill(1);
    s.doors.forEach((d) => (d.open = true));
    const pos: Array<[number, number]> = [[2, 1], [3, 3], [2, 3]];
    s.heroes.filter((h) => h.id !== 'ranger').forEach((h, k) => ([h.x, h.y] = pos[k]));
    Object.assign(hero(s, 'ranger'), { x: 6, y: 2 });
    s.active = 'ranger';
    s.monsters.forEach((m) => Object.assign(m, { x: 0, y: 0, alive: false }));
    s = step(s, { a: 'cast', spell: 'verdant_veil' }).state;
    s = step(s, { a: 'roll' }).state;
    hero(s, 'ranger').turn.moveLeft = 12;
    Object.assign(s.monsters[0], { alive: true, aware: true, x: 9, y: 2 });
    Object.assign(s.monsters[1], { alive: true, aware: true, x: 9, y: 3 });
    const r = step(s, { a: 'move', x: 9, y: 3 });
    const rg = hero(r.state, 'ranger');
    expect(r.state.monsters.some((m) => m.alive && m.x === rg.x && m.y === rg.y)).toBe(false);
  });
});
