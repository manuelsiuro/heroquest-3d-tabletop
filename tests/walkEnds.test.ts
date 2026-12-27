// Nobody ends up where nobody can stand, nor two on one tile: found by the random player (bot/fuzz.ts).
import { describe, expect, it } from 'vitest';
import { questById } from '../src/content/quests';
import { boardOfState, reachable, standable } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame } from '../src/engine/state';
import { enterRoom, eruptVents } from '../src/engine/tide';
import type { GameState, HeroClass } from '../src/engine/types';
import { kitFor } from '../bot/bot';
import { flaws } from '../bot/fuzz';
import { ASHGATE } from './fixtures/quests';
import { hero, ok, of, place, revive, run, sandbox, tile } from './helpers';

describe('a walk cut short on the companion', () => {
  /** The company in the first room of the cartographer's quest, a pit under (3, 2). */
  const inLine = (at: Partial<Record<HeroClass, [number, number]>>, walker: HeroClass) => {
    const s = sandbox(questById('cartographer'));
    s.heroes.forEach((h, k) => ([h.x, h.y] = at[h.id] ?? [1 + k, 3]));
    Object.assign(s.traps[0], { x: 3, y: 2, type: 'pit', found: false, spent: false });
    place(s, walker, ...at[walker]!, 6);
    return s;
  };

  it('the hero who leads them steps back, and they make way', () => {
    const s = inLine({ sellsword: [2, 2], runesmith: [3, 2] }, 'sellsword');
    s.companion = { x: 1, y: 2, freed: true, leader: 'sellsword', escaped: false };
    const r = ok(s, { a: 'move', x: 4, y: 2 });
    expect(of(r.events, 'trap').length).toBe(1);
    expect(hero(r.state, 'sellsword')).toMatchObject({ x: 2, y: 2 });
    expect(flaws(r.state)).toEqual([]);
  });

  it('a hero passing a prisoner in chains does not stay on their tile', () => {
    const s = inLine({ sellsword: [2, 2] }, 'sellsword');
    s.companion = { x: 3, y: 2, freed: false, leader: null, escaped: false };
    const r = ok(s, { a: 'move', x: 4, y: 2 });
    expect(of(r.events, 'trap').length).toBe(1);
    expect(r.state.companion).toMatchObject({ x: 3, y: 2 });
    expect(flaws(r.state)).toEqual([]);
  });
});

describe('a shrine that rises in a room', () => {
  /** A hero one step outside a room nobody has entered, and the tile inside they walk to. */
  function atThreshold(): { s: GameState; to: number; room: number } {
    const s = sandbox(questById('lanterns'), 1, { quietEvents: true });
    const b = boardOfState(s);
    s.traps.forEach((t) => (t.spent = true));
    for (const d of s.doors) {
      const h = place(s, 'sellsword', d.x, d.y, 12);
      if (!standable(s, b, tile(s, d.x, d.y))) continue;
      const out = b.region[tile(s, d.x, d.y)];
      for (const [to, path] of reachable(s, h.id)) {
        const room = b.region[to];
        const around = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => to + dy * b.w + dx));
        if (room > 0 && room !== out && path.length > 2 && around.every((i) => b.region[i] === room && standable(s, b, i))) {
          s.entered = s.entered.filter((r) => r !== room);
          return { s, to, room };
        }
      }
    }
    throw new Error('no room to walk into');
  }

  it('never holds the hero who was walking to its tile', () => {
    const { s, to } = atThreshold();
    const w = boardOfState(s).w;
    let rose = 0;
    for (let rng = 1; rng <= 1500; rng++) {
      const r = step({ ...s, rng }, { a: 'move', x: to % w, y: Math.floor(to / w) });
      if (!r.state.props.some((p) => p.type === 'shrine' && tile(r.state, p.x, p.y) === to)) continue;
      rose++;
      expect(flaws(r.state)).toEqual([]);
    }
    expect(rose).toBeGreaterThan(0);
  });

  it('never rises over the bones of a skeleton that will get up', () => {
    const { s, to, room } = atThreshold();
    const w = boardOfState(s).w;
    s.bones = [{ id: s.monsters[0].id, x: to % w, y: Math.floor(to / w) }];
    let shrines = 0;
    for (let rng = 1; rng <= 1500; rng++) {
      const r = run({ ...s, rng }, (ctx) => enterRoom(ctx, hero(ctx.s, 'sellsword'), room));
      const shrine = r.state.props.find((p) => p.type === 'shrine');
      if (!shrine) continue;
      shrines++;
      expect(tile(r.state, shrine.x, shrine.y)).not.toBe(to);
    }
    expect(shrines).toBeGreaterThan(0);
  });
});

it('fires marked on ground that fell since leave the chasm a chasm', () => {
  const s = sandbox(questById('lanterns'));
  const i = tile(s, s.heroes[0].x, s.heroes[0].y) + 1;
  s.terrain[i] = 3;
  s.vents = [i];
  const r = run(s, eruptVents);
  expect(of(r.events, 'erupt').length).toBe(1);
  expect(r.state.terrain[i]).toBe(3);
});

it('foes who join a delve floor for a well-armed company stand on firm ground', () => {
  for (const id of ['delve-long-2-0-5', 'delve-long-1-0-18', 'delve-long-2-1-51', 'delve-long-3-1-69'])
    for (let seed = 1; seed <= 25; seed++) expect(flaws(createGame(questById(id), kitFor(10, seed), seed)), `${id} ${seed}`).toEqual([]);
});

describe('the way out', () => {
  it('is never set alight by a creature that dies on it', () => {
    const s = sandbox(ASHGATE, 1, { quietEvents: true });
    const [ex, ey] = ASHGATE.exit!;
    const h = place(s, 'sellsword', ex - 1, ey);
    h.body = 1;
    Object.assign(revive(s, 'm1', ex, ey), { type: 'ventneck_wurm', body: 1, maxBody: 1, def: 0 });
    let after = s;
    for (let k = 1; after.monsters.some((m) => m.alive) && k < 200; k++) after = step({ ...s, rng: k * 7919 }, { a: 'attack', target: 'm1' }).state;
    expect(after.monsters.some((m) => m.alive)).toBe(false);
    expect(after.terrain[ey * boardOfState(s).w + ex]).toBe(0);
    // the last step home costs nothing
    const rolled = step(after, { a: 'roll' }).state;
    const out = step(rolled, { a: 'move', x: ex, y: ey }).state;
    expect(hero(out, 'sellsword')).toMatchObject({ alive: true, escaped: true });
  });
});
