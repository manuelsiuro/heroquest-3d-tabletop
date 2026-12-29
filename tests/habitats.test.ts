// The catalogue on the Deep Vaults' floors: every creature has one place, every habitat a floor to
// be met on, a floor stays within what a phone holds and about as hard as it was; finds in chests
// and from the slain; a rune a floor; and the lords as masters. Written quests: casting.test.ts.
import { describe, expect, it } from 'vitest';
import { CREATURE_IDS, type CreatureId } from '../src/content/bestiary/creatures';
import { HABITATS, HABITAT_IDS, LORD_IDS, LORDS, NAMED, type Habitat } from '../src/content/bestiary/habitats';
import { threatOf } from '../src/content/bestiary/threat';
import { companyOf, HAUNT, tierOf, tierWeight } from '../src/content/bestiary/haunting';
import { NEVER_DRAWN } from '../src/content/finds/legends';
import { FIND_LOOT, findTable, runeInChest } from '../src/content/finds/placing';
import { DELVE_BOSSES, delveId } from '../src/content/delve/spec';
import { FINDS, FIND_IDS } from '../src/content/finds/finds';
import { isCreature } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { THRONE } from './fixtures/quests';
import { LOOT } from '../src/content/loot';
import { ownsFind } from '../src/engine/finds/carry';
import { rollDrop, gatherAll } from '../src/engine/loot';
import { win } from '../src/engine/outcome';
import { createGame, freshParty } from '../src/engine/state';
import type { MonsterState, MonsterType } from '../src/engine/types';
import { hasKey, setLang, t } from '../src/i18n';
import { ctxOf, of } from './helpers';

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const floorOf = (floor: number, seed: number) => questById(delveId({ size: 'long', floors: 3, floor, seed }));
const FLOORS = SEEDS.flatMap((seed) => [0, 1, 2].map((floor) => ({ floor, seed, q: floorOf(floor, seed) })));

describe('habitats', () => {
  it('give every creature exactly one place', () => {
    const all = [...HABITAT_IDS.flatMap((id): CreatureId[] => (HABITATS[id] as Habitat).kinds), ...NAMED, ...LORD_IDS];
    expect(all.filter((k, i) => all.indexOf(k) !== i)).toEqual([]);
    expect([...all].sort()).toEqual([...CREATURE_IDS].sort());
  });

  it('are named in both languages, and each may hold the last floor', () => {
    for (const id of HABITAT_IDS) {
      expect(hasKey(`habitat.${id}`), id).toBe(true);
      expect(HABITATS[id].kinds.filter((k) => tierWeight(tierOf(k), 2) >= 1).length, id).toBeGreaterThanOrEqual(3);
    }
    setLang('fr');
    expect(t('habitat.webs')).toBe('Toiles et dards');
    setLang('en');
  });

  it('hold some rooms of every floor, with no more models than a phone can take', () => {
    for (const { q } of FLOORS) {
      const kinds = new Set<MonsterType>();
      for (const m of q.monsters) for (const k of [m.type, ...(m.phase2Summon ?? [])]) if (isCreature(k)) companyOf(k, kinds);
      expect(q.habitats?.length, q.id).toBeGreaterThan(0);
      expect(q.monsters.some((m) => !m.boss && isCreature(m.type)), q.id).toBe(true);
      expect(kinds.size, q.id).toBeLessThanOrEqual(HAUNT.figures);
      expect(q.monsters.filter((m) => (NAMED as readonly string[]).includes(m.type)).length, q.id).toBeLessThanOrEqual(1);
    }
  });

  it('bring the strong ones later', () => {
    const mean = [0, 1, 2].map((floor) => {
      const tiers = FLOORS.filter((f) => f.floor === floor).flatMap((f) => f.q.monsters.filter((m) => !m.boss && isCreature(m.type)).map((m) => tierOf(m.type)));
      return tiers.reduce((a, b) => a + b, 0) / tiers.length;
    });
    expect(mean[0]).toBeLessThan(mean[1]);
    expect(mean[1]).toBeLessThan(mean[2]);
  });
});

describe('masters', () => {
  it('every lord may be one, none much harder than the others', () => {
    for (const id of LORD_IDS) {
      const b = DELVE_BOSSES.find((d) => d.type === id)!;
      expect(b.phase2Summon).toEqual([LORDS[id]]);
      expect(threatOf([b]), id).toBeLessThanOrEqual(52);
      expect(t(b.name)).not.toBe(b.name);
    }
  });
});

describe('finds on the floors', () => {
  it('every one can turn up: in a depth’s table, or as a rune', () => {
    const met = new Set([0, 1, 2].flatMap((d) => findTable(d).map(([id]) => id)));
    for (const { q } of FLOORS) if (q.rune) met.add(q.rune);
    for (let seed = 25; seed < 80; seed++) met.add(floorOf(0, seed).rune!);
    // (but the relics of the lands, which lie in one place each)
    expect(FIND_IDS.filter((id) => !met.has(id) && !NEVER_DRAWN.has(id))).toEqual([]);
  });

  it('lie in chests, none twice on a floor; a rune on every floor but the last', () => {
    let inChests = 0;
    for (const { q, floor, seed } of FLOORS) {
      const ids = q.chests.flatMap((c) => c.finds ?? []);
      inChests += ids.length;
      expect(new Set(ids).size, q.id).toBe(ids.length);
      expect(Boolean(q.rune), q.id).toBe(floor < 2);
      if (q.rune) {
        expect(FINDS[q.rune].kind).toBe('rune');
        expect(runeInChest(q), q.id).toBe(q.objective.kind === 'escape');
      }
      if (floor === 1) expect(q.rune).not.toBe(floorOf(0, seed).rune);
    }
    expect(inChests / FLOORS.length).toBeGreaterThan(1.5);
    expect(inChests / FLOORS.length).toBeLessThan(5);
  });

  it('a rune that is the floor’s prize comes with the victory, to all', () => {
    const q = FLOORS.find((f) => f.q.rune && !runeInChest(f.q))!.q;
    const s = createGame(q, freshParty(), 3);
    win(ctxOf(s));
    for (const h of s.heroes) expect(h.finds.worn.rune).toBe(q.rune);
  });

  it('lie where a boss or a named foe fell, always; where an elite or another foe fell, now and then', () => {
    for (const q of [floorOf(1, 2), THRONE]) {
      const share = (change: (m: MonsterState) => void, sure = true) => {
        let drops = 0;
        let finds = 0;
        for (let seed = 1; seed <= 400; seed++) {
          const s = createGame(q, freshParty(), 3);
          s.rng = seed * 7919;
          // an ordinary foe drops for sure; a boss, a named foe or an elite always does
          s.dry = sure ? 0 : LOOT.pity;
          const m = s.monsters.find((x) => !x.boss)!;
          delete m.elite;
          change(m);
          rollDrop(ctxOf(s), m);
          drops += s.loot.length;
          finds += s.loot.flatMap((l) => l.finds ?? []).length;
        }
        expect(drops).toBe(400);
        return finds / drops;
      };
      expect(share((m) => (m.type = 'scythe_wizard'))).toBe(1);
      expect(share((m) => (m.boss = true))).toBe(1);
      expect(Math.abs(share((m) => (m.elite = 'swift')) - FIND_LOOT.elite)).toBeLessThan(0.08);
      expect(Math.abs(share((m) => (m.type = 'goblin'), false) - FIND_LOOT.foe)).toBeLessThan(0.05);
    }
  });

  it('are gathered with the gold beside them', () => {
    const s = createGame(floorOf(1, 2), freshParty(), 3);
    const ctx = ctxOf(s);
    const m = s.monsters.find((x) => !x.boss)!;
    m.type = 'scythe_wizard';
    rollDrop(ctx, m);
    const [id] = s.loot[0].finds!;
    gatherAll(ctx);
    expect(of(ctx.ev, 'findGain')).toMatchObject([{ id }]);
    expect(s.heroes.filter((h) => ownsFind(h, id))).toHaveLength(1);
  });
});
