// The company walking together, heroes who go down and are helped up, the class skills, the bosses'
// own moves and the forecast of what the foes mean to do.
import { describe, expect, it } from 'vitest';
import { BOSS_MOVES, moveOf } from '../src/content/bosses';
import { DOWNED } from '../src/content/downed';
import { DIFFICULTY_DEFS } from '../src/content/difficulty';
import { SKILL } from '../src/content/skills';
import { DELVE_BOSSES } from '../src/content/delve/spec';
import { QUESTS } from '../src/content/quests';
import { foePlans, runEnemyPhase } from '../src/engine/ai';
import { finishQuest, newCampaign } from '../src/engine/campaign';
import { damageHero } from '../src/engine/combat';
import { roundsLeft } from '../src/engine/downed';
import { win } from '../src/engine/outcome';
import { boardOfState, foesInSight, interactTargets, onBoard, questOf, visibleOf } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { skillTargets } from '../src/engine/skills';
import { createGame } from '../src/engine/state';
import { canTravel, travelGoesOn, travelPath } from '../src/engine/travel';
import { pickOutcome } from '../src/ui/screens/game/pick';
import type { GameEvent, GameState, HeroClass } from '../src/engine/types';
import { ASHGATE, LANTERNS } from './fixtures/quests';
import { kitFor } from '../bot/bot';
import { ctxOf, endRound, hero, kinds, of, ok, place, revive, sandbox, tile } from './helpers';

const calm = (q = ASHGATE) => sandbox(q, 1, { quietEvents: true });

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
        if (foesInSight(s)) expect(travelGoesOn(r.events, s, 'sellsword', to)).toBe(false);
        if (!travelGoesOn(r.events, s, 'sellsword', to)) break;
      }
    }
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

describe('a hero at 0 Body', () => {
  const felled = (cls: HeroClass = 'ranger') => {
    const s = calm();
    const ctx = ctxOf(s);
    damageHero(ctx, hero(s, cls), 99, 'hazard');
    return { s, ctx };
  };

  it('is down, not dead: no turn, no blow finds them, and the rounds to reach them follow the difficulty', () => {
    const { s, ctx } = felled();
    const h = hero(s, 'ranger');
    expect(kinds(ctx.ev)).toContain('down');
    expect(kinds(ctx.ev)).not.toContain('death');
    expect(onBoard(h)).toBe(false);
    expect(roundsLeft(s, h)).toBe(DIFFICULTY_DEFS.standard.downRounds);
    expect(s.phase).toBe('heroes');
  });

  it('an ally beside them helps them up for an action', () => {
    const { s } = felled();
    const h = hero(s, 'ranger');
    place(s, 'sellsword', h.x, h.y);
    expect(interactTargets(s, hero(s, 'sellsword'))[0]).toMatchObject({ id: 'ranger', kind: 'fallen' });
    const r = ok(s, { a: 'interact', id: 'ranger' });
    const up = hero(r.state, 'ranger');
    expect(up).toMatchObject({ alive: true, body: DOWNED.body, ward: DOWNED.ward });
    expect(up.downed).toBeUndefined();
    // on a tile of their own, with no turn left this round
    expect([up.x, up.y]).not.toEqual([hero(r.state, 'sellsword').x, hero(r.state, 'sellsword').y]);
    expect(up.turn.done).toBe(true);
    expect(hero(r.state, 'sellsword').turn.acted).toBe(true);
  });

  it('dies when nobody came in time, and a second fall leaves less', () => {
    let { s } = felled();
    const ev: GameEvent[] = [];
    for (let k = 0; k < DIFFICULTY_DEFS.standard.downRounds; k++) {
      expect(hero(s, 'ranger').downed).toBeDefined();
      const r = endRound(s);
      s = r.state;
      ev.push(...r.events);
    }
    expect(of(ev, 'death').map((e) => e.who)).toEqual([{ kind: 'hero', id: 'ranger' }]);
    expect(hero(s, 'ranger').downed).toBeUndefined();

    const again = calm();
    hero(again, 'ranger').falls = 1;
    const ctx = ctxOf(again);
    damageHero(ctx, hero(again, 'ranger'), 99, 'hazard');
    expect(of(ctx.ev, 'down')[0].rounds).toBe(DIFFICULTY_DEFS.standard.downRounds - 1);
  });

  it('is carried home by a won quest with what they held', () => {
    const { s, ctx } = felled();
    hero(s, 'ranger').gold = 80;
    win(ctx);
    expect(hero(s, 'ranger')).toMatchObject({ alive: true, body: DOWNED.carriedBody });
    expect(finishQuest(newCampaign(), s, 0).party.find((p) => p.cls === 'ranger')!.gold).toBe(80);
  });

  it('with nobody left standing the quest is lost', () => {
    const s = calm();
    const ctx = ctxOf(s);
    for (const h of s.heroes) damageHero(ctx, h, 99, 'hazard');
    expect(s.phase).toBe('lost');
  });
});

describe('the class skills', () => {
  it('a pinned foe stays on its tile, and is free again later', () => {
    let s = calm();
    const m = revive(s, s.monsters[0].id, 3, 4);
    Object.assign(m, { body: 9, maxBody: 9 });
    place(s, 'ranger', 2, 2);
    const from = [m.x, m.y];
    expect(skillTargets(s, hero(s, 'ranger'))).toContain(m.id);
    s = ok(s, { a: 'skill', target: m.id }).state;
    const at = () => s.monsters.find((x) => x.id === m.id)!;
    expect(at().body).toBe(9 - SKILL.pinDamage);
    expect(step(s, { a: 'skill', target: m.id }).error).toBeDefined();
    for (const [k, h] of s.heroes.entries()) [h.x, h.y] = [1 + (k % 2), 1 + (k >> 1)];
    for (let k = 0; k < SKILL.pinRounds; k++) {
      s = endRound(s).state;
      expect([at().x, at().y]).toEqual(from);
    }
  });

  it('Ash Step leaves the arcanist on a free tile in sight, warded', () => {
    const s = calm();
    const h = place(s, 'arcanist', 1, 1);
    const [t] = skillTargets(s, h).slice(-1).map(Number);
    const { w } = boardOfState(s);
    const r = ok(s, { a: 'skill', x: t % w, y: Math.floor(t / w) });
    expect(hero(r.state, 'arcanist')).toMatchObject({ x: t % w, y: Math.floor(t / w), ward: SKILL.stepWard, usedSkill: true });
    expect(hero(r.state, 'arcanist').turn.acted).toBe(false);
  });
});

describe('the bosses', () => {
  it('each has a move of its own', () => {
    const written = QUESTS.flatMap((q) => q.monsters.filter((m) => m.boss));
    expect(written.length).toBeGreaterThan(6);
    for (const m of written) expect(moveOf(m), m.name).toBeDefined();
    for (const b of DELVE_BOSSES) expect(moveOf(b), b.name).toBeDefined();
    const moves = Object.values(BOSS_MOVES).map((m) => JSON.stringify([m.aim, m.steps]));
    expect(new Set(moves).size).toBe(moves.length);
    // whoever a boss calls shares its figure, which its quest loads
    for (const q of QUESTS)
      for (const m of q.monsters) for (const st of (m.name && BOSS_MOVES[m.name]?.steps) || []) if (st[0] === 'call') expect(st[1]).toBe(m.type);
  });

  it('uses it with a hero in reach, then not again for a while', () => {
    const s = createGame(LANTERNS, kitFor(1), 3);
    s.explored.fill(1);
    for (const d of s.doors) d.open = true;
    const boss = s.monsters.find((m) => m.boss)!;
    for (const m of s.monsters) if (m !== boss) m.alive = false;
    boss.aware = true;
    [hero(s, 'sellsword').x, hero(s, 'sellsword').y] = [boss.x - 1, boss.y];
    const used = () => {
      const ctx = ctxOf(s);
      runEnemyPhase(ctx);
      s.round++;
      return kinds(ctx.ev).includes('signature');
    };
    const fired = [used(), used(), used()];
    expect(fired.filter(Boolean)).toHaveLength(1);
  });
});

describe('what the foes mean to do', () => {
  it('names whom each foe in sight is after, and changes nothing', () => {
    let hits = 0;
    let named = 0;
    for (const q of QUESTS.slice(0, 5))
      for (let seed = 1; seed <= 4; seed++) {
        const s = createGame(q, kitFor(q.order, seed), seed);
        s.explored.fill(1);
        for (const d of s.doors) if (!d.secret) d.open = true;
        const m = s.monsters.find((x) => !x.boss && !x.lurking);
        if (!m) continue;
        for (const o of s.monsters) if (o !== m) o.alive = false;
        const near = s.heroes[0];
        const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2]].map(([x, y]) => [m.x + x, m.y + y]).find(([x, y]) => boardOfState(s).region[tile(s, x, y)] === boardOfState(s).region[tile(s, m.x, m.y)]);
        if (!spot) continue;
        [near.x, near.y] = spot;
        m.aware = true;
        s.events = s.events.map(() => 0);
        const before = JSON.stringify(s);
        const [plan] = foePlans(s);
        expect(JSON.stringify(s)).toBe(before);
        if (!plan || !visibleOf(s)[tile(s, m.x, m.y)] || (plan.kind !== 'strike' && plan.kind !== 'shoot')) continue;
        named++;
        const ctx = { s, b: boardOfState(s), q: questOf(s), ev: [] as ReturnType<typeof ctxOf>['ev'] };
        runEnemyPhase(ctx);
        if (of(ctx.ev, 'attack').some((e) => e.from.kind === 'monster' && e.to.kind === 'hero' && e.to.id === plan.hero)) hits++;
      }
    expect(named).toBeGreaterThan(6);
    // a forecast: the walk is rolled, so not always, but nearly
    expect(hits / named).toBeGreaterThan(0.8);
  });
});
