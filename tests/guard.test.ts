// Standing guard (engine/guard.ts) and the die two heroes on one foe share (engine/finds/blow.ts).
import { describe, expect, it } from 'vitest';
import { GUARD, TOGETHER } from '../src/content/guard';
import { FINDS } from '../src/content/finds/finds';
import { foePlans, runEnemyPhase } from '../src/engine/ai';
import { cloneState } from '../src/engine/clone';
import { previewAttack, previewMet } from '../src/engine/combatPreview';
import { goDown } from '../src/engine/downed';
import { blowDice } from '../src/engine/finds/blow';
import { guardBlock, guardShoots, guardTiles, onGuard } from '../src/engine/guard';
import { boardOfState } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame } from '../src/engine/state';
import type { GameEvent, GameState, HeroClass, MonsterState } from '../src/engine/types';
import { questById } from '../src/content/quests';
import { mendGame, soundGame } from '../src/game/saveCheck';
import { kitFor } from '../bot/bot';
import { calm, ctxOf, endRound, hero, of, ok, place, revive, tile } from './helpers';

/** Only these heroes are on the board. */
function company(...who: HeroClass[]): GameState {
  const s = calm();
  for (const h of s.heroes) if (!who.includes(h.id)) h.escaped = true;
  return s;
}

/** An orc hard to kill at (x, y). */
function orc(s: GameState, id: string, x: number, y: number): MonsterState {
  const m = revive(s, id, x, y);
  Object.assign(m, { type: 'orc', body: 40, maxBody: 40, def: 0, boss: false });
  return m;
}

const guards = (s: GameState, id: HeroClass) => {
  s.active = id;
  return ok(s, { a: 'guard' });
};
/** The hero stands guard and the round plays to its end. */
function guardRound(s: GameState, id: HeroClass) {
  const r = guards(s, id);
  if (r.state.round > s.round) return r;
  const rest = endRound(r.state);
  return { state: rest.state, events: [...r.events, ...rest.events] };
}
const at = (s: GameState, id: string) => {
  const m = s.monsters.find((x) => x.id === id)!;
  return [m.x, m.y];
};
const blowsOf = (ev: GameEvent[], id: HeroClass) => of(ev, 'attack').filter((e) => e.from.kind === 'hero' && e.from.id === id);
const touches = (a: number[], x: number, y: number) => Math.abs(a[0] - x) + Math.abs(a[1] - y) === 1;

describe('standing guard', () => {
  it('is the hero’s action and ends their turn, until the next one', () => {
    const s = company('sellsword', 'arcanist');
    place(s, 'sellsword', 2, 2);
    place(s, 'arcanist', 1, 1);
    const r = guards(s, 'sellsword');
    const h = hero(r.state, 'sellsword');
    expect(h.turn.done && h.turn.acted).toBe(true);
    expect(onGuard(r.state, boardOfState(r.state), h)).toBe(true);
    expect(r.state.active).toBe('arcanist');
    const next = endRound(r.state).state;
    expect(next.round).toBe(s.round + 1);
    expect(hero(next, 'sellsword').guard).toBeUndefined();
  });

  it('is refused to a hero who has acted, and in a peaceful place', () => {
    const s = company('sellsword');
    hero(s, 'sellsword').turn.acted = true;
    expect(step(s, { a: 'guard' }).error).toBe('err.acted');
    const village = createGame(questById('vale.alderwick@1'), kitFor(1), 1);
    expect(guardBlock(village, village.heroes[0])).toBe('err.cannotGuard');
  });

  it('stops the first foe to step beside the guard, and strikes it once', () => {
    const s = company('sellsword', 'arcanist');
    place(s, 'sellsword', 3, 2);
    place(s, 'arcanist', 1, 2);
    hero(s, 'arcanist').body = 1;
    const m = orc(s, 'm1', 6, 2);
    const r = guardRound(s, 'sellsword');
    expect(of(r.events, 'guardMeets')).toEqual([{ t: 'guardMeets', hero: 'sellsword', id: m.id, stops: true }]);
    expect(blowsOf(r.events, 'sellsword')).toHaveLength(1);
    expect(touches(at(r.state, m.id), 3, 2)).toBe(true);
    // it strikes whom it can from there: the guard, not the frail one behind
    expect(of(r.events, 'attack').filter((e) => e.from.kind === 'monster').every((e) => e.to.kind === 'hero' && e.to.id === 'sellsword')).toBe(true);
  });

  it('one blow a round: the second foe walks by, unless the guard Holds the Line', () => {
    for (const holds of [false, true]) {
      const s = company('sellsword');
      place(s, 'sellsword', 2, 2);
      if (holds) hero(s, 'sellsword').talents = ['hold_the_line'];
      orc(s, 'm1', 4, 1);
      orc(s, 'm2', 4, 3);
      const r = guardRound(s, 'sellsword');
      expect(of(r.events, 'guardMeets')).toHaveLength(holds ? 2 : 1);
      expect(blowsOf(r.events, 'sellsword')).toHaveLength(1);
    }
  });

  it('holds a boss like any other hold: its walk, or the move it prepares, then nothing for a while', () => {
    const met = (more: Partial<MonsterState>) => {
      const s = company('sellsword', 'arcanist');
      place(s, 'sellsword', 1, 4);
      // a staff reaches past the door's corner: the boss meets it a step before it can strike
      place(s, 'arcanist', 3, 1).equipment.weapon = 'staff';
      Object.assign(orc(s, 'm1', 6, 2), { boss: true, ...more });
      hero(s, 'arcanist').guard = { at: tile(s, 3, 1) };
      const plan = foePlans(s).find((p) => p.id === 'm1');
      s.phase = 'enemies';
      const ctx = ctxOf(s);
      runEnemyPhase(ctx);
      const [e] = of(ctx.ev, 'guardMeets');
      expect(plan?.met?.stops ?? false).toBe(e.stops ?? false);
      expect(blowsOf(ctx.ev, 'arcanist')).toHaveLength(1);
      return { stops: e.stops, at: at(s, 'm1'), m: s.monsters.find((x) => x.id === 'm1')! };
    };
    const held = met({});
    expect(held.stops).toBe(true);
    expect(held.at).toEqual([4, 2]);
    expect(held.m.steady).toBeGreaterThan(0);
    const steady = met({ steady: 99 });
    expect(steady.stops).toBeUndefined();
    expect(steady.at).not.toEqual([4, 2]);
    const plotting = met({ omen: { due: 99, tiles: [], left: 9 } });
    expect(plotting.stops).toBeUndefined();
    expect(plotting.m.omen).toBeUndefined();
    expect(plotting.at).not.toEqual([4, 2]);
  });

  it('a bow shoots the first foe to come into view and range, and stops nobody', () => {
    const s = company('ranger');
    const b = boardOfState(s);
    const h = place(s, 'ranger', 2, 2);
    expect(guardShoots(h)).toBe(true);
    const tiles = guardTiles(s, b, h);
    expect(tiles.length).toBeGreaterThan(8);
    for (const i of tiles) expect(Math.abs((i % b.w) - 2) + Math.abs(Math.floor(i / b.w) - 2)).toBeLessThanOrEqual(GUARD.range);
    // in view at first: nobody "comes" into view
    orc(s, 'm1', 4, 2);
    expect(of(guardRound(cloneState(s), 'ranger').events, 'guardMeets')).toHaveLength(0);
    // from the corridor behind the door into view
    const m = s.monsters.find((x) => x.id === 'm1')!;
    [m.x, m.y] = [9, 3];
    const r = guardRound(s, 'ranger');
    expect(of(r.events, 'guardMeets')).toEqual([{ t: 'guardMeets', hero: 'ranger', id: 'm1', ranged: true }]);
    expect(blowsOf(r.events, 'ranger')[0].ranged).toBe(true);
    const met = r.events.findIndex((e) => e.t === 'guardMeets');
    expect(of(r.events.slice(met), 'step').length).toBeGreaterThan(0);
  });

  it('ends with a fall, a web, or a move off the tile', () => {
    const s = guards(company('sellsword', 'arcanist'), 'sellsword').state;
    const b = boardOfState(s);
    const broken = (f: (s: GameState) => void) => {
      const c = cloneState(s);
      c.phase = 'enemies';
      c.round = s.round;
      expect(onGuard(c, b, hero(c, 'sellsword'))).toBe(true);
      f(c);
      return !onGuard(c, b, hero(c, 'sellsword'));
    };
    expect(broken((c) => goDown(ctxOf(c), hero(c, 'sellsword')))).toBe(true);
    expect(broken((c) => (hero(c, 'sellsword').webbed = c.round + 1))).toBe(true);
    expect(broken((c) => (hero(c, 'sellsword').x += 1))).toBe(true);
    expect(broken((c) => (hero(c, 'sellsword').body -= 1))).toBe(false);
  });

  it('is in the forecast: who meets the foe, where, and with what odds', () => {
    const s = company('sellsword', 'arcanist');
    place(s, 'sellsword', 3, 2);
    place(s, 'arcanist', 1, 1);
    const m = orc(s, 'm1', 6, 2);
    const g = guards(s, 'sellsword').state;
    const plan = foePlans(g).find((p) => p.id === m.id)!;
    expect(plan.met).toMatchObject({ by: 'sellsword', stops: true, strikes: true });
    expect(plan.met!.tile).toBe(tile(g, 4, 2));
    expect(previewMet(g, m.id, plan.met!)!.atkDice).toBe(blowDice(g, hero(g, 'sellsword'), m, false));
    // a foe after it finds the guard's blow spent
    orc(g, 'm2', 6, 3);
    expect(foePlans(g).filter((p) => p.met)).toHaveLength(1);
  });

  it('is kept in a save under way, and mended', () => {
    const s = guards(company('sellsword', 'arcanist'), 'sellsword').state;
    const back = JSON.parse(JSON.stringify(s)) as GameState;
    expect(soundGame(back)).toBe(true);
    expect(hero(mendGame(back), 'sellsword').guard).toEqual(hero(s, 'sellsword').guard);
    (hero(back, 'sellsword') as { guard: unknown }).guard = 'x';
    expect(hero(mendGame(back), 'sellsword').guard).toBeUndefined();
  });
});

describe('striking together', () => {
  it('gives a blow a die when another standing hero touches the foe, never a shot', () => {
    const s = company('sellsword', 'arcanist', 'ranger');
    const h = place(s, 'sellsword', 2, 2);
    place(s, 'arcanist', 1, 4);
    place(s, 'ranger', 5, 2);
    const m = orc(s, 'm1', 3, 2);
    const alone = blowDice(s, h, m, false);
    expect(previewAttack(s, 'sellsword', m.id)!.beside).toBeUndefined();
    place(s, 'arcanist', 3, 3);
    s.active = 'sellsword';
    expect(blowDice(s, h, m, false)).toBe(alone + TOGETHER.dice);
    expect(previewAttack(s, 'sellsword', m.id)).toMatchObject({ beside: 'arcanist', atkDice: alone + TOGETHER.dice });
    expect(blowDice(s, hero(s, 'ranger'), m, true)).toBe(blowDice({ ...s, heroes: s.heroes.filter((o) => o.id !== 'arcanist') }, hero(s, 'ranger'), m, true));
    const [blow] = of(ok(s, { a: 'attack', target: m.id }).events, 'attack');
    expect(blow.atk).toHaveLength(alone + TOGETHER.dice);
    hero(s, 'arcanist').alive = false;
    expect(blowDice(s, h, m, false)).toBe(alone);
  });

  it(`with the finds that ask for company, never more than ${TOGETHER.most} dice`, () => {
    const s = company('sellsword', 'arcanist');
    const h = place(s, 'sellsword', 2, 2);
    place(s, 'arcanist', 3, 3);
    const m = orc(s, 'm1', 3, 2);
    h.finds.worn.amulet = 'vowkeeper_medal';
    const two = blowDice(s, h, m, false);
    h.finds.worn.talisman = 'moonhowl_medal';
    expect(Object.keys(FINDS)).toContain('moonhowl_medal');
    expect(blowDice(s, h, m, false)).toBe(two);
    hero(s, 'arcanist').escaped = true;
    expect(blowDice(s, h, m, false)).toBe(two - TOGETHER.most);
  });
});
