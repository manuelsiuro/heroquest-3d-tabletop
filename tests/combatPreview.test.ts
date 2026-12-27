// The odds the interface shows before a blow are those of the blow, finds and creatures' ways included.
import { describe, expect, it } from 'vitest';
import type { FindId } from '../src/content/finds/finds';
import { questById } from '../src/content/quests';
import { attackOdds, blastTiles, previewAttack, previewSpell } from '../src/engine/combatPreview';
import { step } from '../src/engine/reducer';
import type { MonsterType } from '../src/engine/types';
import { ASHGATE } from './fixtures/quests';
import { calm, of, place, revive } from './helpers';

const GAMES = 4000;

it.each<[string, MonsterType, FindId | null]>([
  ['a plain foe', 'orc', null],
  ['a find that sears each wound', 'orc', 'wyrmcoil_medal'],
  ['a foe that gets up once', 'rustblade_champion', null],
  ['both', 'rustblade_champion', 'wyrmcoil_medal'],
])('%s', (_, type, find) => {
  const s = calm(questById('ashgate'));
  const h = place(s, 'sellsword', 3, 2);
  if (find) h.finds.worn.talisman = find;
  const m = Object.assign(revive(s, s.monsters[0].id, 4, 2), { type, body: 3, maxBody: 3, def: 1 });
  const shown = previewAttack(s, 'sellsword', m.id)!;
  let [fell, hurt] = [0, 0];
  for (let k = 1; k <= GAMES; k++) {
    const { events } = step({ ...s, rng: k * 7919 }, { a: 'attack', target: m.id });
    fell += of(events, 'death').length;
    for (const e of events) if ((e.t === 'attack' && e.to.kind === 'monster') || (e.t === 'damage' && e.to.kind === 'monster')) hurt += e.t === 'attack' ? e.damage : e.amount;
  }
  expect(fell / GAMES).toBeCloseTo(shown.killChance, 1);
  expect(Math.abs(fell / GAMES - shown.killChance)).toBeLessThan(0.03);
  expect(Math.abs(hurt / GAMES - shown.avgDamage)).toBeLessThan(0.1);
});

describe('the preview of a blow', () => {
  it('matches analytical binomial bounds and zero crit on 2 dice', () => {
    const two = attackOdds(2, 1, 2);
    expect(two.critChance).toBe(0);
    expect(two.avgDamage).toBeGreaterThan(0);

    const three = attackOdds(3, 0, 2);
    expect(three.critChance).toBeCloseTo((1 / 2) ** 3, 6);
    expect(three.killChance).toBeGreaterThan(0.4);
  });

  it('computes attack preview, AoE blastTiles, and spell preview without mutating RNG', () => {
    const s = calm(ASHGATE, 42);
    const rngBefore = s.rng;
    const m = revive(s, 'm1', 4, 2);
    place(s, 'sellsword', 3, 2);
    const atk = previewAttack(s, 'sellsword', m.id)!;
    expect(atk.atkDice).toBeGreaterThanOrEqual(2);
    expect(atk.defDice).toBe(m.def);

    const blast = blastTiles(s, 4, 2, 1);
    expect(blast.length).toBeGreaterThan(1);

    const freeze = previewSpell(s, 'arcanist', 'frostbind', m.id)!;
    expect(freeze.landChance).toBeGreaterThan(0);
    expect(freeze.landChance).toBeLessThanOrEqual(1);
    expect(s.rng).toBe(rngBefore);
  });
});
