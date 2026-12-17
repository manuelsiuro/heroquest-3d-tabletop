import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHOP_ORDER } from '../src/content/items';
import { ASHGATE } from '../src/content/quests/q0-ashgate';
import { heroAtk, heroDef, heroRanged, heroSpeed, heroStatParts } from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import type { Equipment, HeroState } from '../src/engine/types';

const sum = (parts: { n: number }[]) => parts.reduce((a, p) => a + p.n, 0);

// every combination the Armory can sell, worn by every class, with and without spell effects
const weapons: Equipment['weapon'][] = [undefined, 'short_sword', 'staff', 'broadsword', 'war_axe', 'crossbow'];
const bodies: Equipment['body'][] = [undefined, 'chain_mail', 'plate'];

describe('inventory stat breakdown', () => {
  it('adds up to the stats the rules use', () => {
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
                  const p = heroStatParts(h);
                  expect(sum(p.attack)).toBe(heroAtk(h));
                  expect(sum(p.defence)).toBe(heroDef(h));
                  expect(sum(p.speed)).toBe(heroSpeed(h));
                  expect(sum(p.ranged)).toBe(heroRanged(h));
                  checked++;
                }
    expect(checked).toBe(4 * 6 * 3 * 2 * 2 * 2 * 2);
  });
});

// The 0.6 belt items have no Blender picture yet (blender/items.py): remove them from here once rendered.
const PICTURE_PENDING: string[] = ['fire_flask', 'smoke_bomb', 'ember_scroll'];

describe('item pictures', () => {
  it('exist for every Armory item', () => {
    for (const id of SHOP_ORDER) {
      if (PICTURE_PENDING.includes(id)) continue;
      expect(existsSync(join(__dirname, '..', 'public', 'items', `${id}.webp`)), id).toBe(true);
    }
  });
});
