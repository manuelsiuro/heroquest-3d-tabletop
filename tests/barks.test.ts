// The heroes' lines at the big moments: who speaks, when, and never too often.
import { describe, expect, it } from 'vitest';
import { damageHero } from '../src/engine/combat';
import { HERO_ORDER } from '../src/engine/types';
import { BARKS, barkMoment, createBarker, type Bark, type BarkMoment } from '../src/ui/barks';
import { en } from '../src/i18n/en';
import { ASHGATE } from './fixtures/quests';
import { questWords } from '../src/ui/text';
import { ctxOf, hero, sandbox } from './helpers';

/** Texts the game does not have (yet), for the time of a test. */
function withTexts(keys: string[], run: () => void) {
  const table = en as Record<string, string>;
  for (const k of keys) table[k] ??= 'x';
  try {
    run();
  } finally {
    for (const k of keys) if (table[k] === 'x') delete table[k];
  }
}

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

  it('a quest’s master speaks first, once, and a hero answers; without words for it only the hero does', () => {
    const s = sandbox(ASHGATE);
    const m = s.monsters[0];
    Object.assign(m, { boss: true, alive: true, lurking: false, x: s.heroes[0].x, y: s.heroes[0].y + 1 });
    s.explored.fill(1);
    const meet = () => {
      const said: Bark[] = [];
      const b = createBarker((x) => said.push(x), () => 0, () => 0);
      for (let k = 0; k < 2; k++) b.hear({ t: 'phase', phase: 'heroes', round: 2 }, s);
      return said;
    };
    expect(meet().map((x) => [x.who.split(':')[0], x.then])).toEqual([['hero', undefined]]);
    const key = `foe.${s.questId}.line`;
    withTexts([key], () => {
      const said = meet();
      expect(said).toHaveLength(1);
      expect(said[0]).toMatchObject({ who: `monster:${m.id}`, key, then: { who: `hero:${s.active}` } });
      expect(said[0].then!.key).toMatch(/^bark\.boss\./);
    });
  });

  it('a quest’s words are found by the place’s name, never for a return visit, an ambush or a quest without any', () => {
    const keys = ['foe.wolves.line', 'result.vale.pass.spoken'];
    withTexts(keys, () => {
      expect(questWords('vale.wolves@3', 'foe', 'line')).toBe('foe.wolves.line');
      expect(questWords('vale.pass@4', 'result', 'spoken')).toBe('result.vale.pass.spoken');
      for (const id of ['vale.wolves@5+', 'wild.forest@3.12345', 'vale.crown@3', 'nowhere']) expect(questWords(id, 'foe', 'line'), id).toBeNull();
    });
  });
});
