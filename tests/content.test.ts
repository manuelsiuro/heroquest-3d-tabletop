import { HABITAT_MIN_KINDS, habitatFits } from '../editor/core/catalog';
import { describe, expect, it } from 'vitest';
import { FINDS } from '../src/content/finds/finds';
import { HEROES } from '../src/content/heroes';
import { ITEMS } from '../src/content/items';
import { MONSTERS } from '../src/content/monsters';
import { QUESTS } from '../src/content/quests';
import { SPELLS } from '../src/content/spells';
import { BIOMES } from '../src/engine/types';
import { createGame, freshParty } from '../src/engine/state';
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

  it('each is a board of its kind: ground, braziers, pieces, chests and foes to meet', () => {
    for (const q of QUESTS) {
      expect(q.terrain?.length, q.id).toBeGreaterThan(0);
      expect(q.furniture.filter((f) => f.type === 'brazier').length, q.id).toBeGreaterThanOrEqual(2);
      expect(q.pieces?.length, q.id).toBeGreaterThanOrEqual(1);
      expect(q.chests.length, q.id).toBeGreaterThanOrEqual(1);
      expect(q.monsters.length, q.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('are cast into a playable game, whatever the seed', () => {
    for (const q of QUESTS)
      for (let seed = 1; seed <= 12; seed++) {
        const s = createGame(q, freshParty(), seed);
        // as valid as it was written, with this game's foes and chests on it
        const monsters = s.monsters.map((m) => ({ id: m.id, type: m.type, x: m.x, y: m.y, ...(m.boss ? { boss: true } : {}), ...(m.key ? { key: m.key } : {}) }));
        expect(validateQuest({ ...q, monsters, wanderer: s.wanderer }), `${q.id} ${seed}`).toEqual([]);
        for (const m of q.monsters) if (m.id) expect(s.monsters.some((x) => x.id === m.id && x.type === m.type), `${q.id} ${m.id}`).toBe(true);
        for (const c of s.chests) for (const id of c.finds ?? []) expect(FINDS[id], id).toBeDefined();
        if (s.prize) expect(FINDS[s.prize], s.prize).toBeDefined();
      }
  });

  it('rewards grow with the campaign', () => {
    for (let i = 1; i < QUESTS.length; i++) expect(QUESTS[i].reward).toBeGreaterThan(QUESTS[i - 1].reward);
  });

  it('every habitat a quest names has creatures of its strength', () => {
    for (const q of QUESTS)
      for (const f of habitatFits(q)) if (q.habitats?.includes(f.id)) expect(f.kinds, `${q.id} ${f.id}`).toBeGreaterThanOrEqual(HABITAT_MIN_KINDS);
  });

  it('each table entry names its own key', () => {
    for (const [k, d] of Object.entries(ITEMS)) expect(d.id).toBe(k);
    for (const [k, d] of Object.entries(SPELLS)) expect(d.id).toBe(k);
    for (const [k, d] of Object.entries(MONSTERS)) expect(d.type).toBe(k);
    for (const [k, d] of Object.entries(HEROES)) expect(d.cls).toBe(k);
  });
});
