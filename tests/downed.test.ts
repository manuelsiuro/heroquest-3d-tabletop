// Heroes who go down at 0 Body: helped up, bled out or carried home.
import { describe, expect, it } from 'vitest';
import { DOWNED } from '../src/content/downed';
import { DIFFICULTY_DEFS } from '../src/content/difficulty';
import { finishQuest, newCampaign } from '../src/engine/campaign';
import { damageHero } from '../src/engine/combat';
import { roundsLeft } from '../src/engine/downed';
import { win } from '../src/engine/outcome';
import { interactTargets, onBoard } from '../src/engine/queries';
import type { GameEvent, HeroClass } from '../src/engine/types';
import { calm, ctxOf, endRound, hero, kinds, of, ok, place } from './helpers';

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

