// A blow's critical hits, and the Mind that shakes off webs, chills and whispers.
import { describe, expect, it } from 'vitest';
import { damageMonster, mindResist, resolveAttack } from '../src/engine/combat';
import { afterBlow, castWeb } from '../src/engine/foeWays';
import { ASHGATE, SUNKEN } from './fixtures/quests';
import { calm, hero, of, place, revive, run } from './helpers';

describe('monotonic crit rule (3+ dice, 3+ Blades, all Blades or with a Star)', () => {
  it('never crits on 2 dice even if all faces are Blades', () => {
    const s = calm();
    Object.assign(s.monsters[0], { body: 20, maxBody: 20, def: 0 });
    let sawCrit = false;
    for (let seed = 1; seed <= 80; seed++) {
      const t = structuredClone(s);
      t.rng = seed;
      const r = run(t, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'sellsword' }, { kind: 'monster', id: 'm1' }, 2));
      if (of(r.events, 'attack').some((e) => e.crit)) sawCrit = true;
    }
    expect(sawCrit).toBe(false);
  });

  it('crits on 3+ dice when hits >= 3 and (all Blades or paired with a Star)', () => {
    const s = calm();
    Object.assign(s.monsters[0], { body: 40, maxBody: 40, def: 0 });
    let checkedAll = 0;
    let checkedStar = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const t = structuredClone(s);
      t.rng = seed;
      const r = run(t, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'sellsword' }, { kind: 'monster', id: 'm1' }, 4));
      const ev = of(r.events, 'attack')[0];
      const expected = ev.hits >= 3 && (ev.hits === ev.atk.length || ev.atk.includes('star'));
      expect(Boolean(ev.crit)).toBe(expected);
      if (ev.crit && ev.hits === ev.atk.length) checkedAll++;
      if (ev.crit && ev.hits < ev.atk.length && ev.atk.includes('star')) checkedStar++;
    }
    expect(checkedAll).toBeGreaterThan(0);
    expect(checkedStar).toBeGreaterThan(0);
  });
});

describe('Mind saves across web, chill, glyph, whispers, and boss Phase 2', () => {
  it('mindResist tells of a save when it holds, and only then', () => {
    let saved = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = calm(ASHGATE, seed);
      const h = hero(s, 'arcanist');
      h.mind = 2;
      let held = false;
      const r = run(s, (ctx) => (held = mindResist(ctx, hero(ctx.s, 'arcanist'), 'whispers')));
      expect(of(r.events, 'mindSave')).toMatchObject(held ? [{ hero: 'arcanist', cause: 'whispers' }] : []);
      if (held) saved++;
    }
    expect(saved).toBeGreaterThan(0);
    expect(saved).toBeLessThan(40);
  });

  it('weaver web checks Mind save and wraith chill checks Mind save', () => {
    let webSaved = 0;
    let chillSaved = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const s = calm(ASHGATE, seed);
      const h = place(s, 'arcanist', 3, 2);
      h.mind = 5;
      const m = revive(s, 'm1', 5, 2);
      m.type = 'weaver';
      const r1 = run(s, (ctx) => castWeb(ctx, ctx.s.monsters[0]));
      if (of(r1.events, 'mindSave').some((e) => e.cause === 'web')) {
        webSaved++;
        expect(hero(r1.state, 'arcanist').webbed).toBeUndefined();
      }

      const s2 = calm(ASHGATE, seed);
      const h2 = place(s2, 'arcanist', 3, 2);
      h2.mind = 5;
      h2.body = 3;
      const w = revive(s2, 'm1', 4, 2);
      w.type = 'wraith';
      const r2 = run(s2, (ctx) => afterBlow(ctx, ctx.s.monsters[0], hero(ctx.s, 'arcanist'), 4));
      if (of(r2.events, 'mindSave').some((e) => e.cause === 'chill')) {
        chillSaved++;
        expect(hero(r2.state, 'arcanist').mind).toBe(5);
      }
    }
    expect(webSaved).toBeGreaterThan(0);
    expect(chillSaved).toBeGreaterThan(0);
  });

  it('sunken reeve is flagged as a boss and Phase 2 triggers dread + adjacent Mind check', () => {
    expect(SUNKEN.monsters.find((m) => m.id === 'reeve')?.boss).toBe(true);
    const s = calm(SUNKEN, 2);
    const b = s.monsters.find((m) => m.id === 'reeve')!;
    b.alive = true;
    b.aware = true;
    b.phase2At = 2;
    b.body = 3;
    const h = place(s, 'sellsword', b.x - 1, b.y);
    h.mind = 0;
    const dread0 = s.dread;
    const body0 = h.body;
    const r = run(s, (ctx) => damageMonster(ctx, ctx.s.monsters.find((m) => m.id === 'reeve')!, 1, 'spell'));
    expect(of(r.events, 'bossPhase')).toHaveLength(1);
    expect(r.state.dread).toBeGreaterThan(dread0);
    expect(hero(r.state, 'sellsword').body).toBe(body0 - 1);
  });
});
