import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { setLang } from '../src/i18n';
import { partText, statTotal } from '../src/ui/statParts';
import { HEROES } from '../src/content/heroes';
import { ITEMS } from '../src/content/items';
import { SPELL_NUMBERS } from '../src/content/spells';
import { TRINKET } from '../src/content/trinkets';
import { ASHGATE } from './fixtures/quests';
import { heroAtk, heroDef, heroRanged, heroSpeed, heroStatParts } from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import { TRINKETS, VALUABLES, type Equipment, type HeroState, type ItemDef, type ItemId, type WeaponId } from '../src/engine/types';

const sum = (parts: { n: number }[]) => parts.reduce((a, p) => a + p.n, 0);

// every combination the Armory can sell, worn by every class, with and without spell effects
const weapons: Equipment['weapon'][] = [undefined, ...(Object.keys(ITEMS) as ItemId[]).filter((i): i is WeaponId => ITEMS[i].slot === 'weapon')];
const bodies: Equipment['body'][] = [undefined, ...(Object.keys(ITEMS) as ItemId[]).filter((i): i is 'chain_mail' | 'plate' => ITEMS[i].slot === 'body')];
const gear = (id: ItemId | undefined) => (id ? ITEMS[id] : {}) as Partial<ItemDef>;

describe('inventory stat breakdown', () => {
  it('adds up to the stats the rules use, from the class and the gear worn', () => {
    const s = createGame(ASHGATE, freshParty(), 1);
    let checked = 0;
    for (const base of s.heroes)
      for (const weapon of weapons)
        for (const body of bodies)
          for (const helm of [false, true])
            for (const shield of [false, true])
              for (const kindled of [false, true])
                for (const ward of [0, 1]) {
                  const h: HeroState = {
                    ...base,
                    equipment: { weapon, body, helm, shield },
                    kindled,
                    ward,
                  };
                  const c = HEROES[h.cls];
                  const kindle = kindled ? SPELL_NUMBERS.kindleDice : 0;
                  const shot = Math.max(c.bow ?? 0, gear(weapon).ranged ?? 0);
                  expect(heroAtk(h)).toBe(c.atk + (gear(weapon).atk ?? 0) + kindle);
                  expect(heroDef(h)).toBe(c.def + (helm ? ITEMS.helm.def! : 0) + (shield ? ITEMS.buckler.def! : 0) + (gear(body).def ?? 0) + ward);
                  expect(heroSpeed(h)).toBe(Math.max(1, c.speed + (gear(body).move ?? 0)));
                  expect(heroRanged(h)).toBe(shot ? shot + kindle : 0);
                  const p = heroStatParts(h);
                  expect([sum(p.attack), sum(p.defence), sum(p.speed), sum(p.ranged)]).toEqual([heroAtk(h), heroDef(h), heroSpeed(h), heroRanged(h)]);
                  checked++;
                }
    expect(checked).toBe(s.heroes.length * weapons.length * bodies.length * 2 * 2 * 2 * 2);
  });

  it('adds a trinket’s conditional dice to no total, and says when they count', () => {
    const party = createGame(ASHGATE, freshParty(), 1).heroes;
    for (const base of party)
      for (const trinket of TRINKETS)
        for (const weapon of [undefined, 'crossbow'] as const) {
          const h: HeroState = { ...base, trinket, equipment: { ...base.equipment, weapon } };
          const p = heroStatParts(h);
          expect(statTotal(p.attack)).toBe(heroAtk(h));
          expect(statTotal(p.defence)).toBe(heroDef(h));
          expect(statTotal(p.speed)).toBe(heroSpeed(h));
          expect(statTotal(p.ranged)).toBe(heroRanged(h));
        }
    setLang('en');
    const fang = heroStatParts({ ...party[0], trinket: 'hunters_fang' }).attack.find((x) => x.when)!;
    expect(partText(fang, false)).toBe(`Hunter’s Fang +${TRINKET.fangDice} vs a foe at full Body`);
    const knot = heroStatParts({ ...party[0], trinket: 'iron_knot' }).defence.find((x) => x.when)!;
    expect(partText(knot, false)).toBe(`Iron Knot +${TRINKET.knotDice} vs ranged attacks`);
    expect(partText({ from: 'base', n: 3 }, true)).toBe('Base 3');
  });
});

describe('item pictures', () => {
  it('exist for every Armory item and trinket', () => {
    for (const id of [...(Object.keys(ITEMS) as ItemId[]), ...TRINKETS, ...VALUABLES]) {
      expect(existsSync(join(__dirname, '..', 'public', 'items', `${id}.webp`)), id).toBe(true);
    }
  });
});
