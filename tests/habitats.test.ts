// The catalogue on the Deep Vaults' floors: every creature has one place, every habitat a floor to
// be met on, a floor stays within what a phone holds and about as hard as it was; finds in chests,
// from named foes, at the merchant's; a rune a floor; and the lords as masters.
import { describe, expect, it } from 'vitest';
import { CREATURE_IDS, type CreatureId } from '../src/content/bestiary/creatures';
import { HABITATS, HABITAT_IDS, LORD_IDS, LORDS, NAMED, type Habitat } from '../src/content/bestiary/habitats';
import { threatOf } from '../src/content/bestiary/threat';
import { companyOf, HAUNT, tierOf, tierWeight } from '../src/content/delve/creatures';
import { FIND_LOOT, findTable, runeInChest } from '../src/content/delve/finds';
import { buyFind, merchantFinds } from '../src/content/delve/merchant';
import { DELVE_BOSSES, delveId } from '../src/content/delve/spec';
import { FINDS, FIND_IDS } from '../src/content/finds/finds';
import { isCreature } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { ASHGATE } from '../src/content/quests/ashgate';
import { newCampaign } from '../src/engine/campaign';
import { rollDrop, gatherAll } from '../src/engine/loot';
import { win } from '../src/engine/outcome';
import { createGame, freshParty } from '../src/engine/state';
import type { MonsterType } from '../src/engine/types';
import { hasKey, setLang, t } from '../src/i18n';
import { ctxOf, hero } from './helpers';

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
    expect(FIND_IDS.filter((id) => !met.has(id))).toEqual([]);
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
    for (const h of s.heroes) expect(h.finds?.runes).toEqual([q.rune]);
  });

  it('a named foe leaves one, gathered with its gold', () => {
    const s = createGame(floorOf(1, 2), freshParty(), 3);
    const ctx = ctxOf(s);
    const m = s.monsters.find((x) => !x.boss)!;
    m.type = 'scythe_wizard';
    rollDrop(ctx, m);
    expect(s.loot[0].finds).toHaveLength(1);
    gatherAll(ctx);
    expect(ctx.ev.filter((e) => e.t === 'findGain')).toHaveLength(1);
  });

  it('nothing of it in a written quest', () => {
    expect(ASHGATE.habitats ?? ASHGATE.rune).toBeUndefined();
    const s = createGame(ASHGATE, freshParty(), 3);
    for (const m of s.monsters) rollDrop(ctxOf(s), m);
    expect(s.loot.every((l) => !l.finds)).toBe(true);
  });
});

describe('the merchant’s finds', () => {
  it('are bought for the floor to come, worn or carried', () => {
    const id = delveId({ size: 'long', floors: 3, floor: 1, seed: 7 });
    const offers = merchantFinds(id);
    expect(offers).toHaveLength(FIND_LOOT.offers);
    expect(merchantFinds(id)).toEqual(offers);
    const c = newCampaign();
    const poor = buyFind({ ...c, party: c.party.map((h) => ({ ...h, gold: 0 })) }, 'sellsword', id, offers[0]);
    expect(poor.party[0].finds).toBeUndefined();
    const rich = buyFind({ ...c, party: c.party.map((h) => ({ ...h, gold: 500 })) }, 'sellsword', id, { find: 'oxblood_band', price: 60 });
    expect(rich.party.find((h) => h.cls === 'sellsword')).toMatchObject({ gold: 440, finds: { worn: { ring: 'oxblood_band' } } });
    const s = createGame(questById(id), rich.party, 3);
    const bare = createGame(questById(id), freshParty(), 3);
    expect(hero(s, 'sellsword').maxBody).toBe(hero(bare, 'sellsword').maxBody + 1);
    expect(merchantFinds('ashgate')).toEqual([]);
  });

  it('never take an Armory piece’s place unasked', () => {
    const id = delveId({ size: 'long', floors: 3, floor: 1, seed: 7 });
    const c = newCampaign();
    const armed = c.party.map((h) => ({ ...h, gold: 500, equipment: { ...h.equipment, weapon: 'broadsword' as const } }));
    const h = buyFind({ ...c, party: armed }, 'sellsword', id, { find: 'cellar_fang', price: 60 }).party.find((p) => p.cls === 'sellsword')!;
    expect(h.finds).toMatchObject({ worn: {}, spare: ['cellar_fang'] });
  });
});
