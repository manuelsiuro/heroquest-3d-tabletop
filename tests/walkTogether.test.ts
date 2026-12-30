// The company walking together, without a roll, until a foe shows.
import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { TERRAIN } from '../src/content/terrain';
import { lineOfSight } from '../src/engine/los';
import { boardOfState, foesInSight, interactTargets } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame } from '../src/engine/state';
import { canTravel, travelGoesOn, travelPath } from '../src/engine/travel';
import { TERRAINS, type GameState } from '../src/engine/types';
import { pickOutcome } from '../src/ui/screens/game/pick';
import { kitFor } from '../bot/bot';
import { calm, hero, kinds, of, ok, revive, tile } from './helpers';

describe('walking together', () => {
  it('takes the company to a far place, round after round, without a roll', () => {
    let s = calm();
    s.traps = [];
    const goal = Array.from(s.explored, (_, i) => i)
      .map((i) => ({ i, n: travelPath(s, hero(s, 'sellsword'), i)?.length ?? 0 }))
      .sort((a, b) => b.n - a.n)[0];
    expect(goal.n).toBeGreaterThan(8);
    const { w } = boardOfState(s);
    const a = { a: 'travel' as const, hero: 'sellsword' as const, x: goal.i % w, y: Math.floor(goal.i / w) };
    for (let k = 0; ; k++) {
      expect(k).toBeLessThan(20);
      const r = ok(s, a);
      expect(kinds(r.events)).not.toContain('roll');
      s = r.state;
      if (!travelGoesOn(r.events, s, 'sellsword', goal.i)) break;
    }
    const h = hero(s, 'sellsword');
    expect([h.x, h.y]).toEqual([a.x, a.y]);
    // the others kept close, each on a tile of their own
    const at = s.heroes.map((o) => tile(s, o.x, o.y));
    expect(new Set(at).size).toBe(4);
    for (const o of s.heroes) expect(Math.abs(o.x - h.x) + Math.abs(o.y - h.y)).toBeLessThan(12);
    expect(s.round).toBeGreaterThan(1);
  });

  it('is refused with a foe in sight, and to unknown or trapped ground', () => {
    const s = calm();
    s.traps = [{ id: 't', type: 'pit', x: 2, y: 4, found: true, spent: false }] as GameState['traps'];
    expect(step(s, { a: 'travel', hero: 'sellsword', x: 2, y: 4 }).error).toBe('err.unreachable');
    s.explored[tile(s, 1, 4)] = 0;
    expect(step(s, { a: 'travel', hero: 'sellsword', x: 1, y: 4 }).error).toBe('err.unreachable');
    revive(s, s.monsters[0].id, 3, 2);
    expect(canTravel(s)).toBe(false);
    expect(step(s, { a: 'travel', hero: 'sellsword', x: 1, y: 3 }).error).toBe('err.foesInSight');
  });

  it('stops the moment a foe shows', () => {
    let shown = 0;
    for (const q of QUESTS.slice(0, 4)) {
      const s0 = createGame(q, kitFor(q.order), 3);
      s0.explored.fill(1);
      for (const d of s0.doors) if (!d.secret && !d.portcullis) d.open = true;
      let s = s0;
      const goal = Array.from(s.explored, (_, i) => i).filter((i) => (travelPath(s, hero(s, 'sellsword'), i)?.length ?? 0) > 12);
      if (!canTravel(s) || !goal.length) continue;
      const to = goal[goal.length >> 1];
      const { w } = boardOfState(s);
      for (let k = 0; k < 20; k++) {
        const r = step(s, { a: 'travel', hero: 'sellsword', x: to % w, y: Math.floor(to / w) });
        if (r.error) break;
        s = r.state;
        if (foesInSight(s)) {
          shown++;
          expect(travelGoesOn(r.events, s, 'sellsword', to)).toBe(false);
        }
        if (!travelGoesOn(r.events, s, 'sellsword', to)) break;
      }
    }
    expect(shown).toBeGreaterThan(0);
  });

  it('stops where bones crack and wake a foe nobody sees', () => {
    /** Who walked in a leg to `goal`, over bones, with or without a sleeper near them. */
    const go = (sleeper: boolean) => {
      for (const q of QUESTS) {
        const s = calm(q);
        s.traps = [];
        const b = boardOfState(s);
        const xy = (i: number) => [i % b.w, Math.floor(i / b.w)] as const;
        const near = (i: number, j: number) => Math.max(Math.abs(xy(i)[0] - xy(j)[0]), Math.abs(xy(i)[1] - xy(j)[1])) <= TERRAIN.boneNoise;
        const floor = Array.from(s.explored, (_, i) => i).filter((i) => b.region[i] >= 0);
        for (const goal of floor) {
          const path = travelPath(s, hero(s, 'sellsword'), goal) ?? [];
          if (path.length !== 6) continue;
          const bones = path[2];
          const sight = [...path, ...s.heroes.map((h) => tile(s, h.x, h.y))];
          const spot = floor.find((i) => near(i, bones) && !sight.some((p) => lineOfSight(b, s.doors, ...xy(p), ...xy(i))));
          if (spot === undefined) continue;
          s.terrain[bones] = 1 + TERRAINS.indexOf('bones');
          if (sleeper) revive(s, s.monsters[0].id, ...xy(spot)).aware = false;
          const [x, y] = xy(goal);
          const { events } = ok(s, { a: 'travel', hero: 'sellsword', x, y });
          return { cracked: kinds(events).includes('crack'), seen: kinds(events).includes('spotted'), walked: new Set(of(events, 'step').map((e) => (e.who.kind === 'hero' ? e.who.id : ''))).size };
        }
      }
      throw new Error('no such place on any board');
    };
    const quiet = go(false);
    expect(quiet.cracked).toBe(false);
    expect(quiet.walked).toBeGreaterThan(1);
    expect(go(true)).toEqual({ cracked: true, seen: false, walked: 1 });
  });

  it('a tap out of reach sends them; a tap in reach is this hero’s own walk', () => {
    const s = calm();
    s.traps = [];
    const far = tile(s, 1, 4);
    const tap = (st: GameState) => pickOutcome(st, null, [], { figure: null, door: null, tile: far });
    expect(tap(s)).toEqual({ dispatch: { a: 'travel', hero: 'sellsword', x: 1, y: 4 } });
    const rolled = ok(s, { a: 'roll' }).state;
    hero(rolled, 'sellsword').turn.moveLeft = 8;
    expect(tap(rolled)).toEqual({ dispatch: { a: 'move', x: 1, y: 4 } });
  });

  it('a tap on a fallen hero in reach walks there, where they can be helped up', () => {
    const s = ok(calm(), { a: 'roll' }).state;
    s.traps = [];
    hero(s, 'sellsword').turn.moveLeft = 8;
    Object.assign(hero(s, 'arcanist'), { x: 1, y: 4, body: 0, alive: false, downed: s.round + 2 });
    const move = { a: 'move', x: 1, y: 4 } as const;
    expect(pickOutcome(s, null, [], { figure: 'hero:arcanist', door: null, tile: tile(s, 1, 4) })).toEqual({ dispatch: move });
    const there = ok(s, move).state;
    expect(interactTargets(there, hero(there, 'sellsword')).map((t) => t.id)).toContain('arcanist');
  });
});
