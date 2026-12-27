import { describe, expect, it } from 'vitest';
import { ASHGATE } from './fixtures/quests';
import { buildBoard, EDGE_OPEN, EDGE_WALL } from '../src/engine/board';
import { countBlocks, countHits, rollRunes } from '../src/engine/dice';
import { lineOfSight } from '../src/engine/los';
import { heroById, nearestHero, reachable, visibleOf } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { d6 } from '../src/engine/rng';
import { createGame, freshParty } from '../src/engine/state';
import { QuestDef } from '../src/engine/types';

import { ok, sandbox } from './helpers';

const game = (seed = 1, q: QuestDef = ASHGATE) => createGame(q, freshParty(), seed);

describe('board', () => {
  const b = buildBoard(ASHGATE);
  it('puts thin walls between regions and opens edges inside them', () => {
    expect(b.edge[(2 * b.w + 1) * 4 + 1]).toBe(EDGE_OPEN); // A(1,2) → A(2,2)
    expect(b.edge[(1 * b.w + 4) * 4 + 1]).toBe(EDGE_WALL); // A(4,1) → rock
    expect(b.edge[(2 * b.w + 4) * 4 + 1]).toBe(0); // door 0 between A and the corridor
  });
  it('links every edge both ways', () => {
    for (let i = 0; i < b.w * b.h; i++) {
      for (let d = 0; d < 4; d++) {
        const x = i % b.w;
        const y = Math.floor(i / b.w);
        const nx = x + [0, 1, 0, -1][d];
        const ny = y + [-1, 0, 1, 0][d];
        if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) continue;
        expect(b.edge[i * 4 + d]).toBe(b.edge[(ny * b.w + nx) * 4 + ((d + 2) % 4)]);
      }
    }
  });
});

describe('dice', () => {
  it('match the rune faces over many rolls', () => {
    const h = { rng: 42 };
    const faces = rollRunes(h, 60000);
    expect(countHits(faces) / 60000).toBeCloseTo(0.5, 1);
    expect(countBlocks(faces, 'hero') / 60000).toBeCloseTo(1 / 3, 1);
    expect(countBlocks(faces, 'foe') / 60000).toBeCloseTo(1 / 3, 1);
  });
  it('d6 covers 1..6', () => {
    const h = { rng: 7 };
    const seen = new Set(Array.from({ length: 200 }, () => d6(h)));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('vision and doors', () => {
  it('a closed door blocks sight, an open one lets the corridor be seen', () => {
    let s = game();
    const b = buildBoard(ASHGATE);
    expect(lineOfSight(b, s.doors, 3, 2, 7, 2)).toBe(false);
    expect(s.monsters.find((m) => m.x === 7)!.aware).toBe(false);
    // walk to the door and open it
    s = ok(s, { a: 'roll' }).state;
    s = ok(s, { a: 'move', x: 4, y: 2 }).state;
    const r = ok(s, { a: 'door', id: 'd1' });
    expect(r.events.some((e) => e.t === 'spotted')).toBe(true);
    expect(visibleOf(r.state)[2 * b.w + 7]).toBe(1);
  });
  it('rooms are lit: seeing one tile shows the whole room', () => {
    const s = game();
    const b = buildBoard(ASHGATE);
    const vis = visibleOf(s);
    for (const i of b.roomTiles[1]) expect(vis[i]).toBe(1);
  });

  it('nearestHero: the nearest living hero, the first in order on a tie, none when all fell', () => {
    const s = sandbox();
    const [a, b2] = s.heroes;
    [a.x, a.y] = [5, 5];
    [b2.x, b2.y] = [7, 5];
    for (const o of s.heroes.slice(2)) [o.x, o.y] = [30, 30];
    expect(nearestHero(s, 6, 5)!.id).toBe(a.id);
    expect(nearestHero(s, 7, 6)!.id).toBe(b2.id);
    for (const o of s.heroes) o.alive = false;
    expect(nearestHero(s, 6, 5)).toBeUndefined();
  });
});

describe('turn rules', () => {
  it('movement needs a roll and spends steps', () => {
    let s = game();
    expect(step(s, { a: 'move', x: 1, y: 1 }).error).toBe('err.rollFirst');
    s = ok(s, { a: 'roll' }).state;
    const h = heroById(s, 'sellsword');
    expect(h.turn.rolled).toBeGreaterThanOrEqual(4);
    const before = h.turn.moveLeft;
    s = ok(s, { a: 'move', x: 1, y: 4 }).state;
    expect(heroById(s, 'sellsword').turn.moveLeft).toBe(before - 3);
    expect(step(s, { a: 'roll' }).error).toBe('err.rolled');
  });
  it('heroes pass through allies but cannot stop on them', () => {
    let s = ok(game(), { a: 'roll' }).state;
    const reach = reachable(s, 'sellsword');
    const b = buildBoard(ASHGATE);
    expect(reach.has(2 * b.w + 3)).toBe(false); // the Runesmith stands there
    expect(reach.has(2 * b.w + 4)).toBe(true); // reached through the ally
    s = ok(s, { a: 'end' }).state;
    expect(s.active).toBe('runesmith');
  });
  it('tailwind cast before the roll is added to it', () => {
    let s = createGame(ASHGATE, freshParty().map((p) => (p.cls === 'arcanist' ? { ...p, schools: ['storm'] } : p)), 3);
    s = ok(s, { a: 'select', hero: 'arcanist' }).state;
    s = ok(s, { a: 'cast', spell: 'tailwind', target: 'arcanist' }).state;
    const r = ok(s, { a: 'roll' });
    const roll = r.events.find((e) => e.t === 'roll');
    expect(roll && roll.t === 'roll' && roll.total).toBe(3 + (roll as { die: number }).die + 5);
  });
  it('ending every hero turn runs the enemies and starts a new round', () => {
    let s = game();
    for (let i = 0; i < 4; i++) s = ok(s, { a: 'end' }).state;
    expect(s.round).toBe(2);
    expect(s.phase).toBe('heroes');
    expect(s.heroes.every((h) => !h.turn.done)).toBe(true);
  });
  it('the same seed and actions give the same game', () => {
    const play = () => {
      let s = game(99);
      const evs: string[] = [];
      for (const a of [{ a: 'roll' }, { a: 'move', x: 4, y: 2 }, { a: 'door', id: 'd1' }, { a: 'end' }, { a: 'end' }, { a: 'end' }, { a: 'end' }] as const) {
        const r = step(s, a);
        s = r.state;
        evs.push(...r.events.map((e) => JSON.stringify(e)));
      }
      return evs.join('\n');
    };
    expect(play()).toBe(play());
  });
});
