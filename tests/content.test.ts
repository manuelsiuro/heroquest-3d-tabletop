import { DELVE_BELT_ITEMS } from '../src/content/delveLoot';
import { describe, expect, it } from 'vitest';
import { HEROES } from '../src/content/heroes';
import { ITEMS, SHOP_ORDER } from '../src/content/items';
import { MONSTERS } from '../src/content/monsters';
import { QUESTS } from '../src/content/quests';
import { SPELLS } from '../src/content/spells';
import { BIOMES } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';

describe('quest content', () => {
  it.each(QUESTS.map((q) => [q.id, q] as const))('%s is valid', (_id, q) => {
    expect(validateQuest(q)).toEqual([]);
  });

  it('quests are in order with unique ids', () => {
    expect(QUESTS.map((q) => q.order)).toEqual(QUESTS.map((_, i) => i));
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
  });

  it('every quest names a known setting', () => {
    for (const q of QUESTS) expect(BIOMES).toContain(q.biome);
  });

  it('rewards grow with the campaign', () => {
    for (let i = 1; i < QUESTS.length; i++) expect(QUESTS[i].reward).toBeGreaterThan(QUESTS[i - 1].reward);
  });

  it('each table entry names its own key, and the Armory sells every item once', () => {
    for (const [k, d] of Object.entries(ITEMS)) expect(d.id).toBe(k);
    for (const [k, d] of Object.entries(SPELLS)) expect(d.id).toBe(k);
    for (const [k, d] of Object.entries(MONSTERS)) expect(d.type).toBe(k);
    for (const [k, d] of Object.entries(HEROES)) expect(d.cls).toBe(k);
    // the Armory sells every item but the Deep Vaults' own belt items (found only down there)
    expect([...SHOP_ORDER, ...DELVE_BELT_ITEMS].sort()).toEqual(Object.keys(ITEMS).sort());
  });
});
