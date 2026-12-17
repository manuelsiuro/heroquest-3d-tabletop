// 0.6 chronicle lines: belt items, loot, smoke, critical hits, kill streaks and the new treasure cards
// give known keys, and read without a missing key or placeholder in both languages.
import { describe, expect, it } from 'vitest';
import { ASHGATE } from '../src/content/quests/q0-ashgate';
import { createGame, freshParty } from '../src/engine/state';
import { BELT_ITEMS, GameEvent } from '../src/engine/types';
import { BELT_NUMBERS } from '../src/content/items';
import { hasKey, setLang, t, type Lang } from '../src/i18n';
import { beltRule } from '../src/ui/contentText';
import { linesFor, lootGoldOf } from '../src/ui/chronicle';
import { TextRef } from '../src/ui/text';

const s = createGame(ASHGATE, freshParty(), 1);
const goblin = s.monsters[0];

function render(r: TextRef, lang: Lang): string {
  const p: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(r.p ?? {})) p[k] = typeof v === 'object' ? render(v, lang) : v;
  return t(r.k, p, lang);
}

/** Every key a line uses, nested ones included. */
function keysOf(r: TextRef): string[] {
  return [r.k, ...Object.values(r.p ?? {}).flatMap((v) => (typeof v === 'object' ? keysOf(v) : []))];
}

function check(e: GameEvent, expected: string[]) {
  const lines = linesFor([e], s);
  expect(lines.map((l) => l.text.k)).toEqual(expected);
  for (const l of lines) {
    for (const k of keysOf(l.text)) if (!k.startsWith('{')) expect(`${k} ${hasKey(k)}`).toBe(`${k} true`);
    for (const lang of ['en', 'fr'] as const) {
      const text = render(l.text, lang);
      expect(text).not.toMatch(/\{\w+\}/);
      expect(text).not.toContain('nothing');
    }
  }
  return lines;
}

describe('chronicle 0.6', () => {
  it('narrates the belt items', () => {
    expect(check({ t: 'use', hero: 'sellsword', item: 'fire_flask', x: 3, y: 4 }, ['log.use.fire_flask'])[0].tone).toBe('combat');
    check({ t: 'use', hero: 'ranger', item: 'smoke_bomb', target: 'ranger' }, ['log.use.smoke_bomb']);
    expect(check({ t: 'use', hero: 'arcanist', item: 'ember_scroll', target: goblin.id }, ['log.use.ember_scroll'])[0].tone).toBe('magic');
    check({ t: 'smoke', x: 1, y: 1, r: 2 }, ['log.smoke']);
    check({ t: 'smokeFade', x: 1, y: 1 }, ['log.smokeFade']);
    // the flask's burns on foes read as combat, not as danger
    expect(check({ t: 'damage', to: { kind: 'monster', id: goblin.id }, amount: 1, cause: 'fire' }, ['log.damage'])[0].tone).toBe('combat');
  });

  it('narrates drops and gathering, and keeps the gold for the results', () => {
    check({ t: 'loot', id: 'l1', x: 2, y: 2, gold: 25, items: ['fire_flask'], from: goblin.id }, ['log.loot']);
    check({ t: 'loot', id: 'l2', x: 2, y: 2, gold: 25, items: [], from: '' }, ['log.lootFound']);
    const a = check({ t: 'gather', hero: 'sellsword', id: 'l1', gold: 25, items: ['smoke_bomb'] }, ['log.gather']);
    const b = check({ t: 'gather', hero: 'runesmith', id: 'l2', gold: 40, items: [], end: true }, ['log.gatherEnd']);
    expect(a[0].tone).toBe('treasure');
    expect(lootGoldOf([...a, ...b])).toBe(65);
  });

  it('marks critical hits and kill streaks', () => {
    const crit = check(
      {
        t: 'attack',
        from: { kind: 'hero', id: 'sellsword' },
        to: { kind: 'monster', id: goblin.id },
        ranged: false,
        atk: ['blade', 'blade'],
        def: [],
        hits: 2,
        blocks: 0,
        damage: 3,
        crit: true,
      },
      ['log.crit'],
    );
    expect(crit[0].tone).toBe('combat');
    expect(render(crit[0].text, 'en')).toMatch(/^Critical! .*strikes/);
    const kill = check({ t: 'death', who: { kind: 'monster', id: goblin.id }, by: 'sellsword', streak: 2 }, ['log.deathBy', 'log.streak']);
    expect(render(kill[1].text, 'fr')).toContain('2');
    check({ t: 'death', who: { kind: 'monster', id: goblin.id } }, ['log.death']);
  });

  it('says what a treasure card gave', () => {
    expect(render(check({ t: 'card', hero: 'runesmith', card: 'cache', gear: 'helm' }, ['log.cardGear'])[0].text, 'en')).toContain('Helm');
    expect(render(check({ t: 'card', hero: 'runesmith', card: 'cache', gold: 50 }, ['log.cardCacheGold'])[0].text, 'en')).toContain('50');
    check({ t: 'card', hero: 'ranger', card: 'ember_scroll', items: ['ember_scroll'] }, ['log.cardItem']);
    check({ t: 'card', hero: 'ranger', card: 'draught', items: ['draught'] }, ['log.card']);
    check({ t: 'card', hero: 'ranger', card: 'gem', gold: 60 }, ['log.card']);
  });

  it('quotes the belt items’ numbers from the data', () => {
    for (const lang of ['en', 'fr'] as const) {
      setLang(lang);
      for (const id of BELT_ITEMS) expect(beltRule(id)).not.toMatch(/\{\w+\}/);
      expect(beltRule('fire_flask')).toContain(`${BELT_NUMBERS.flaskRange}`);
      expect(beltRule('smoke_bomb')).toContain(`${BELT_NUMBERS.smokeRadius}`);
      expect(beltRule('ember_scroll')).toContain(`${BELT_NUMBERS.scrollDice}`);
    }
    setLang('en');
  });
});
