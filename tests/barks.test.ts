// The heroes' lines at the big moments: who speaks, when, and never too often.
import { describe, expect, it } from 'vitest';
import { damageHero } from '../src/engine/combat';
import { HERO_ORDER } from '../src/engine/types';
import { BARKS, barkMoment, bossesInSight, createBarker, startTurn, type Bark, type BarkMoment } from '../src/ui/barks';
import { en } from '../src/i18n/en';
import { ASHGATE, THRONE } from './fixtures/quests';
import { ctxOf, hero, sandbox } from './helpers';

describe('barks', () => {
  it('every moment has its lines for every hero, short enough for a bubble', () => {
    for (const [m, r] of Object.entries(BARKS))
      for (const c of HERO_ORDER)
        for (let n = 1; n <= r.lines; n++) {
          const line = (en as Record<string, string>)[`bark.${m}.${c}.${n}`];
          expect(line, `${m} ${c} ${n}`).toBeDefined();
          expect(line.length).toBeLessThan(64);
        }
  });

  it('at the start the heroes take turns, and every line is heard before one comes again', () => {
    const said = Array.from({ length: 9 }, (_, n) => startTurn(n, HERO_ORDER).join('.'));
    expect(new Set(said.slice(0, 4).map((x) => x.split('.')[0])).size).toBe(4);
    expect(new Set(said.slice(0, 8)).size).toBe(8);
    expect(said[8]).toBe(said[0]);
    const heard: string[] = [];
    createBarker((b) => heard.push(b.key), () => 0, () => 0).speak('start', ...startTurn(5, HERO_ORDER));
    expect(heard).toEqual([`bark.start.${HERO_ORDER[1]}.2`]);
  });

  it('a friend calls out when a hero goes down, never the one who fell', () => {
    const s = sandbox(ASHGATE);
    const ctx = ctxOf(s);
    damageHero(ctx, hero(s, 'ranger'), 99, 'hazard');
    const b = barkMoment(ctx.ev.find((e) => e.t === 'down')!, s, new Set())!;
    expect(b.moment).toBe('down');
    expect(b.hero).not.toBe('ranger');
  });

  it('keeps quiet for a while after a line, but for what is urgent; greets a boss once', () => {
    const s = sandbox(ASHGATE);
    const said: BarkMoment[] = [];
    let now = 0;
    const b = createBarker((x: Bark) => said.push(x.key.split('.')[1] as BarkMoment), () => now, () => 0);
    const kill = { t: 'death', who: { kind: 'monster', id: 'x' }, by: 'ranger', streak: 2 } as const;
    b.hear(kill, s);
    b.hear(kill, s);
    expect(said).toEqual(['streak']);
    b.speak('down', 'ranger');
    expect(said).toEqual(['streak', 'down']);
    now = 60_000;
    b.hear(kill, s);
    expect(said).toHaveLength(3);
    const m = s.monsters[0];
    Object.assign(m, { boss: true, alive: true, lurking: false, x: s.heroes[0].x, y: s.heroes[0].y + 1 });
    s.explored.fill(1);
    for (let k = 0; k < 2; k++) b.hear({ t: 'phase', phase: 'heroes', round: 2 }, s);
    expect(said.filter((x) => x === 'boss')).toHaveLength(1);
  });

  it('a master who speaks answers for the hero, once', () => {
    const s = sandbox(THRONE);
    const said: Bark[] = [];
    const b = createBarker((x) => said.push(x), () => 0, () => 0);
    const king = s.monsters.find((m) => m.boss)!;
    Object.assign(king, { alive: true, lurking: false, x: s.heroes[0].x, y: s.heroes[0].y + 1 });
    s.explored.fill(1);
    for (let k = 0; k < 2; k++) b.hear({ t: 'phase', phase: 'heroes', round: 2 }, s);
    expect(said.map((x) => [x.foe, x.key])).toEqual([[king.id, 'foe.throne.line']]);
    // nor does he say it over when the quest is taken up again before him
    const again = createBarker((x) => said.push(x), () => 0, () => 0, bossesInSight(s));
    again.hear({ t: 'phase', phase: 'heroes', round: 3 }, s);
    expect(said).toHaveLength(1);
  });
});
