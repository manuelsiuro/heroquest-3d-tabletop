// How the foes play: doors, distance and smoke, the bosses' own moves, and the forecast of what they mean to do.
import { describe, expect, it } from 'vitest';
import { MOVES, moveOf, secondOf } from '../src/content/bosses';
import { DELVE_BOSSES } from '../src/content/delve/spec';
import { QUESTS } from '../src/content/quests';
import { foePlans, runEnemyPhase } from '../src/engine/ai';
import { boardOfState, inSmoke, questOf, visibleOf } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import { DX, DY } from '../src/engine/types';
import { kitFor } from '../bot/bot';
import { LANTERNS } from './fixtures/quests';
import { calm, ctxOf, endRound, hero, kinds, of, place, revive, tile } from './helpers';

describe('how the foes move', () => {
  it('intelligent monsters open unlocked regular doors when chasing a hero', () => {
    const s = calm();
    for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
    const door = s.doors.find((d) => !d.secret && !d.portcullis)!;
    door.open = false;
    place(s, 'sellsword', door.x + DX[door.d] * 2, door.y + DY[door.d] * 2);
    const orc = revive(s, 'm1', door.x, door.y);
    orc.type = 'orc';
    const r = endRound(s);
    expect(r.state.doors.find((d) => d.id === door.id)!.open || of(r.events, 'gate').some((e) => e.id === door.id)).toBe(true);
  });

  it('ranged monsters kite away from adjacent heroes when possible', () => {
    const s = calm();
    for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
    place(s, 'sellsword', 3, 2);
    const cultist = revive(s, 'm1', 4, 2);
    cultist.type = 'cultist';
    const r = endRound(s);
    const mAfter = r.state.monsters.find((m) => m.id === 'm1')!;
    expect(Math.abs(mAfter.x - 3) + Math.abs(mAfter.y - 2)).toBeGreaterThanOrEqual(2);
  });

  it('monsters advance toward smoke without entering it or attacking hidden heroes', () => {
    const s = calm();
    for (const h of s.heroes) if (h.id !== 'sellsword') h.escaped = true;
    place(s, 'sellsword', 2, 2);
    s.smoke.push({ x: 2, y: 2, r: 2, until: s.round });
    const m = revive(s, 'm1', 8, 2);
    m.type = 'orc';
    const r = endRound(s);
    const mAfter = r.state.monsters.find((mm) => mm.id === 'm1')!;
    expect(inSmoke(r.state, mAfter)).toBe(false);
    expect(of(r.events, 'attack')).toHaveLength(0);
  });
});

describe('the bosses', () => {
  it('each has a move of its own', () => {
    const written = QUESTS.flatMap((q) => q.monsters.filter((m) => m.boss));
    expect(written.length).toBeGreaterThan(6);
    for (const m of written) expect(moveOf(m), m.name).toBeDefined();
    for (const b of DELVE_BOSSES) expect(moveOf({ ...b, boss: true }), b.name).toBeDefined();
    // no two of the library's moves do the same
    const moves = Object.values(MOVES).map((m) => JSON.stringify([m.aim, m.mark, m.steps]));
    expect(new Set(moves).size).toBe(moves.length);
    // every one has a second act, with another move
    for (const m of [...written, ...DELVE_BOSSES.map((b) => ({ ...b, boss: true }))]) {
      expect(m.phase2At, m.name).toBeGreaterThan(0);
      expect(secondOf(m), m.name).toBeDefined();
      expect(moveOf({ ...m, phase: 2 }), m.name).not.toBe(moveOf(m));
    }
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
      return kinds(ctx.ev).filter((k) => k === 'signature' || k === 'omen');
    };
    // announced at the end of its turn, fallen at the next one, then it rests
    expect([used(), used(), used()]).toEqual([['omen'], ['signature'], []]);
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
