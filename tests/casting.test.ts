// What changes from one game of a quest to the next (engine/casting.ts): its rooms' foes, drawn from
// its habitats about as hard as they were; the finds in its chests; its prize, its wanderer and its
// traders' stock. Its story foes never change, and a delve floor only for a company
// that brings finds.
import { describe, expect, it } from 'vitest';
import type { HabitatId } from '../src/content/bestiary/habitats';
import { HABITATS, HABITAT_IDS, type Habitat } from '../src/content/bestiary/habitats';
import { threatOf } from '../src/content/bestiary/threat';
import { companyOf, HAUNT, tierOf, tierWeight } from '../src/content/bestiary/haunting';
import { FIND_LOOT } from '../src/content/finds/placing';
import { delveId } from '../src/content/delve/spec';
import { MAX_DEPTH, questDepth } from '../src/content/depth';
import { FINDS, FIND_IDS } from '../src/content/finds/finds';
import { DELVE_ANSWER, findsBorne, HARDENED } from '../src/content/elites';
import { isCreature, MONSTERS } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { castQuest } from '../src/engine/casting';
import { receiveFind, stowFind } from '../src/engine/finds/carry';
import { win } from '../src/engine/outcome';
import { createGame, freshParty } from '../src/engine/state';
import { CHEST_KINDS, type ChestDef, type MonsterPlacement, type MonsterType, type QuestDef } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { ARCHIVE, ASHGATE, BELLFIELD, BOARDS, CINDERS, LANTERNS, THRONE } from './fixtures/quests';
import { ctxOf } from './helpers';

/** The habitats with enough kinds to be met at a quest's depth. */
const homesAt = (q: QuestDef): HabitatId[] =>
  HABITAT_IDS.filter((id) => (HABITATS[id] as Habitat).kinds.filter((k) => tierWeight(tierOf(k), questDepth(q)) >= 1).length >= 3);

/** The boards with habitats, three at a time, so that every habitat is tried. */
const HAUNTED = BOARDS.map((q, i): QuestDef => {
  const homes = homesAt(q);
  return { ...q, habitats: [0, 1, 2].map((k) => homes[(i * 3 + k) % homes.length]) };
});
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);
const party = freshParty();
const RUNES = FIND_IDS.filter((id) => FINDS[id].kind === 'rune');
const isStory = (m: MonsterPlacement) => Boolean(m.fixed || m.boss || m.key || m.id);

describe('depth', () => {
  it('comes from the campaign’s order, from the floor, or from the quest itself', () => {
    expect(Array.from({ length: 10 }, (_, order) => questDepth({ id: 'x', order }))).toEqual([0, 0, 0, 1, 1, 1, 1, 2, 2, 2]);
    expect(questDepth({ id: 'x', order: 0, depth: 2 })).toBe(2);
    expect(questDepth({ id: 'x', order: 9, depth: 0 })).toBe(0);
    const floors = [0, 1, 2].map((floor) => questDepth(questById(delveId({ size: 'long', floors: 3, floor, seed: 5 }))));
    expect(floors[0]).toBeLessThan(floors[2]);
    for (const d of floors) expect(d).toBeLessThanOrEqual(MAX_DEPTH);
  });
});

describe('the foes of a written quest', () => {
  it('are the same for the same seed, and others for another; the quest itself is left alone', () => {
    for (const q of HAUNTED) {
      const before = JSON.stringify(q);
      const casts = SEEDS.map((seed) => JSON.stringify(castQuest(q, party, seed).monsters));
      expect(casts.map((_, i) => JSON.stringify(castQuest(q, party, SEEDS[i]).monsters))).toEqual(casts);
      expect(new Set(casts).size, q.id).toBeGreaterThan(SEEDS.length / 2);
      expect(JSON.stringify(q)).toBe(before);
    }
  });

  it('stay as written in a quest without habitats', () => {
    for (const q of BOARDS)
      for (const seed of SEEDS) {
        const cast = castQuest(q, party, seed);
        expect(cast.monsters, q.id).toEqual(q.monsters);
        expect([cast.habitats, cast.wanderer]).toEqual([[], q.wanderer]);
      }
  });

  /** A story foe as a game has it: a boss with the Body it gains as the campaign goes on. */
  const played = (q: QuestDef, m: MonsterPlacement): MonsterPlacement => (m.boss ? { ...m, body: (m.body ?? MONSTERS[m.type].body) + HARDENED.boss[q.order] } : m);

  it('keep the story’s: the fixed ones, bosses, key carriers and those with an id, stats and all', () => {
    const q = structuredClone(HAUNTED[BOARDS.indexOf(CINDERS)]);
    const plain = q.monsters.filter((m) => !isStory(m));
    Object.assign(plain[0], { fixed: true, body: 7, atk: 5 });
    Object.assign(plain[1], { key: 'iron' });
    Object.assign(plain[2], { id: 'the_guide' });
    const kept = q.monsters.filter(isStory);
    expect(kept.length).toBeGreaterThanOrEqual(3);
    for (const seed of SEEDS) for (const m of kept) expect(castQuest(q, party, seed).monsters).toContainEqual(played(q, m));
    for (const h of HAUNTED) for (const m of h.monsters.filter(isStory)) expect(castQuest(h, party, 3).monsters, h.id).toContainEqual(played(h, m));
  });

  it('are the habitats’ own, on the tiles of those they replace; the story foes never move', () => {
    for (const q of HAUNTED) {
      let drawn = 0;
      for (const seed of SEEDS) {
        const cast = castQuest(q, party, seed);
        expect(cast.habitats.length, q.id).toBeGreaterThan(0);
        for (const id of cast.habitats) expect(q.habitats).toContain(id);
        const kinds = cast.habitats.flatMap((id) => (HABITATS[id] as Habitat).kinds as MonsterType[]);
        for (const m of cast.monsters) {
          const was = q.monsters.find((o) => o.x === m.x && o.y === m.y)!;
          expect(was, `${q.id}: nobody stood at ${m.x},${m.y}`).toBeDefined();
          if (m.type === was.type) continue;
          drawn++;
          expect(kinds, q.id).toContain(m.type);
        }
        for (const m of q.monsters) if (isStory(m)) expect(cast.monsters).toContainEqual(played(q, m));
        expect(new Set(cast.monsters.map((m) => `${m.x},${m.y}`)).size).toBe(cast.monsters.length);
      }
      expect(drawn, q.id).toBeGreaterThan(SEEDS.length);
    }
  });

  it('leave the quest valid', () => {
    for (const q of HAUNTED)
      for (const seed of SEEDS) {
        const { monsters, chests, wanderer } = castQuest(q, party, seed);
        expect(validateQuest({ ...q, monsters, chests, wanderer }), `${q.id} ${seed}`).toEqual([]);
      }
  });

  it('are about as hard to beat as those they replace at first, and harder the deeper the campaign goes', () => {
    /** At most so many times as hard, in any game and on average, by depth (the heroes’ levels, guard and shared blows are met too: HARDENED). */
    const MOST = [[1.8, 1.5], [7.5, 6], [11.2, 8.6]];
    const means = [0, 1, 2].map((): number[] => []);
    const loose = (q: QuestDef, ms: MonsterPlacement[]) => {
      const rooms = new Map<string, MonsterPlacement[]>();
      for (const m of ms) if (!isStory(m) && q.map[m.y][m.x] !== '.') rooms.set(q.map[m.y][m.x], [...(rooms.get(q.map[m.y][m.x]) ?? []), m]);
      return [...rooms.values()].reduce((n, band) => n + threatOf(band), 0);
    };
    for (const q of HAUNTED) {
      const was = loose(q, q.monsters);
      const now = SEEDS.map((seed) => loose(q, castQuest(q, party, seed).monsters) / was);
      const [any, average] = MOST[questDepth(q)];
      expect(Math.max(...now), q.id).toBeLessThan(any);
      expect(Math.min(...now), q.id).toBeGreaterThan(0.35);
      const mean = now.reduce((a, b) => a + b, 0) / now.length;
      expect(mean, q.id).toBeGreaterThan(0.65);
      expect(mean, q.id).toBeLessThan(average);
      means[questDepth(q)].push(mean);
    }
    expect(Math.min(...means[1])).toBeGreaterThan(Math.max(...means[0]));
    expect(Math.min(...means[2])).toBeGreaterThan(Math.min(...means[1]));
  });

  it('hit harder and last longer in later quests, up to a point; the tutorial’s never do', () => {
    const plus = (q: QuestDef, order: number) =>
      SEEDS.reduce((n, seed) => n + castQuest({ ...q, order }, party, seed).monsters.reduce((k, m) => (isStory(m) ? k : k + (m.atk ?? MONSTERS[m.type].atk) - MONSTERS[m.type].atk), 0), 0);
    const q = HAUNTED[BOARDS.indexOf(CINDERS)];
    expect(plus(q, 0)).toBe(0);
    expect(plus(q, 5)).toBeGreaterThan(plus(q, 3));
    expect(plus(q, 9)).toBeGreaterThan(plus(q, 5));
    for (const seed of SEEDS) for (const m of castQuest({ ...q, order: 9 }, party, seed).monsters) if (!isStory(m)) expect(m.atk ?? 0).toBeLessThanOrEqual(Math.max(HARDENED.maxAtk, MONSTERS[m.type].atk));
  });

  it('need no more models than a phone can hold', () => {
    for (const q of HAUNTED)
      for (const seed of SEEDS) {
        const { monsters, wanderer } = castQuest(q, party, seed);
        const kinds = new Set<MonsterType>();
        for (const m of monsters) for (const k of [m.type, ...(m.phase2Summon ?? [])]) if (isCreature(k)) companyOf(k, kinds);
        expect(kinds.size, `${q.id} ${seed}`).toBeLessThanOrEqual(HAUNT.figures);
        // the wanderer is one of them, or the quest's own
        expect(wanderer === q.wanderer || kinds.has(wanderer), q.id).toBe(true);
      }
  });

  it('send a wanderer of theirs, not much stronger than the quest’s own', () => {
    let changed = 0;
    for (const q of HAUNTED)
      for (const seed of SEEDS) {
        const { wanderer } = castQuest(q, party, seed);
        if (wanderer !== q.wanderer) changed++;
        expect(threatOf([{ type: wanderer }]), q.id).toBeLessThanOrEqual(threatOf([{ type: q.wanderer }]) * 1.4);
      }
    expect(changed).toBeGreaterThan(20);
  });

  it('are the ones the game plays with', () => {
    const q = HAUNTED[1];
    const cast = castQuest(q, party, 9);
    const s = createGame(q, party, 9);
    expect(s.monsters.map((m) => [m.type, m.x, m.y])).toEqual(cast.monsters.map((m) => [m.type, m.x, m.y]));
    expect([s.wanderer, s.habitats, s.prize, s.traders]).toEqual([cast.wanderer, cast.habitats, cast.prize, cast.traders]);
  });
});

describe('the chests of a written quest', () => {
  const withChest = (patch: Partial<ChestDef>, q: QuestDef = LANTERNS): QuestDef => ({ ...q, chests: q.chests.map((c, i) => (i === 0 ? { ...c, ...patch } : c)) });
  const findsOf = (q: QuestDef, seed: number, who = party) => castQuest(q, who, seed).chests[0].finds ?? [];

  it('hold a find now and then, by their kind; a bounty chest always', () => {
    const many = Array.from({ length: 300 }, (_, i) => i + 1);
    for (const kind of CHEST_KINDS) {
      const share = many.filter((seed) => findsOf(withChest({ kind }), seed).length).length / many.length;
      expect(Math.abs(share - FIND_LOOT.chest[kind]), kind).toBeLessThan(0.1);
    }
    const bounty = many.map((seed) => findsOf(withChest({ bounty: true }), seed));
    expect(bounty.every((f) => f.length === 1)).toBe(true);
    expect(new Set(bounty.flat()).size).toBeGreaterThan(30);
    // never a rune: those are placed by hand
    expect(bounty.flat().some((id) => FINDS[id].kind === 'rune')).toBe(false);
  });

  it('keep the finds their author put in, every game', () => {
    for (const seed of SEEDS) expect(findsOf(withChest({ finds: ['oxblood_band'], bounty: true }), seed)).toEqual(['oxblood_band']);
  });

  it('never surprise in the tutorial, nor where the quest’s relic lies', () => {
    expect(ASHGATE.tutorial).toBe(true);
    for (const seed of SEEDS) {
      for (const c of castQuest(ASHGATE, party, seed).chests) expect(c.finds).toBeUndefined();
      for (const c of castQuest(BELLFIELD, party, seed).chests) if (c.relic) expect(c.finds).toBeUndefined();
    }
  });

  it('hold no find twice in a quest, the prize included', () => {
    const q: QuestDef = { ...ARCHIVE, prize: 'random', chests: ARCHIVE.chests.map((c) => (c.relic ? c : { ...c, bounty: true })) };
    for (const seed of SEEDS) {
      const { chests, prize } = castQuest(q, party, seed);
      const all = [...chests.flatMap((c) => c.finds ?? []), prize!];
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('hold another find in place of a rune the whole company knows', () => {
    const [rune] = RUNES;
    const q = withChest({ finds: [rune] });
    const knows = (n: number) => {
      const p = freshParty();
      p.slice(0, n).forEach((h) => receiveFind(h, rune));
      return p;
    };
    // one hero (a newcomer, say) does not know it yet
    expect(findsOf(q, 1, knows(3))).toEqual([rune]);
    const [other] = findsOf(q, 1, knows(4));
    expect(FINDS[other].kind).not.toBe('rune');
    // known, not only borne
    const carried = freshParty();
    carried.forEach((h) => stowFind(h, rune));
    expect(findsOf(q, 1, carried)).not.toEqual([rune]);
    const p = { ...THRONE, prize: rune };
    expect(castQuest(p, knows(0), 1).prize).toBe(rune);
    expect(FINDS[castQuest(p, knows(4), 1).prize!].kind).not.toBe('rune');
  });
});

describe('the prize', () => {
  it('is the quest’s own, one drawn each game, or none', () => {
    expect(castQuest(THRONE, party, 1).prize).toBeNull();
    for (const seed of SEEDS) expect(castQuest({ ...THRONE, prize: 'oxblood_band' }, party, seed).prize).toBe('oxblood_band');
    const drawn = SEEDS.map((seed) => castQuest({ ...THRONE, prize: 'random' }, party, seed).prize!);
    expect(new Set(drawn).size).toBeGreaterThan(10);
    for (const id of drawn) expect(FINDS[id].kind).not.toBe('rune');
  });

  it('goes to a living hero with the victory; a rune, to all', () => {
    const s = createGame({ ...LANTERNS, prize: 'oxblood_band' }, party, 1);
    s.heroes[0].alive = false;
    win(ctxOf(s));
    expect(s.heroes.map((h) => h.finds.worn.ring)).toEqual([undefined, 'oxblood_band', undefined, undefined]);
    const r = createGame({ ...LANTERNS, prize: RUNES[0] }, party, 1);
    win(ctxOf(r));
    for (const h of r.heroes) expect(h.finds.worn.rune).toBe(RUNES[0]);
  });
});

describe('a delve floor', () => {
  it('is cast as it was generated, for a company that knows none of its runes', () => {
    for (let floor = 0; floor < 3; floor++)
      for (const seed of [1, 2, 3, 4]) {
        const q = questById(delveId({ size: 'long', floors: 3, floor, seed }));
        const a = castQuest(q, party, 1);
        expect([a.monsters, a.chests, a.wanderer, a.habitats, a.prize]).toEqual([q.monsters, q.chests, q.wanderer, q.habitats, q.prize ?? null]);
        expect(castQuest(q, party, 2)).toEqual(a);
      }
  });

  it('answers the finds a company brings, worn or in the bags: more foes, on free tiles, and harder ones', () => {
    const rich = freshParty();
    for (const h of rich) for (const id of ['watchmans_helm', 'oxblood_band', 'porcupine_charm', 'oakheart_amulet', 'lagoon_stone'] as const) receiveFind(h, id);
    const packed = rich.map((h) => ({ ...h, finds: { ...h.finds, worn: {}, spare: Object.values(h.finds.worn) } }));
    expect(findsBorne(party)).toBe(0);
    expect(findsBorne(rich)).toBe(5);
    expect(findsBorne(packed)).toBe(5);
    for (const floor of [0, 2])
      for (const seed of [1, 2, 3, 4]) {
        const q = questById(delveId({ size: 'long', floors: 3, floor, seed }));
        const { monsters, chests } = castQuest(q, rich, 1);
        expect(castQuest(q, packed, 1).monsters).toEqual(monsters);
        expect(monsters.length, q.id).toBeGreaterThan(q.monsters.length);
        expect(monsters.length, q.id).toBeLessThanOrEqual(2 * q.monsters.length);
        expect(validateQuest({ ...q, monsters, chests }), q.id).toEqual([]);
        // the first ones are the floor's own, harder; the others join them
        q.monsters.forEach((m, i) => {
          expect(monsters[i]).toMatchObject({ type: m.type, x: m.x, y: m.y });
          expect(monsters[i].atk!, m.type).toBeGreaterThan(m.atk ?? MONSTERS[m.type].atk);
          expect(monsters[i].atk!).toBeLessThanOrEqual(DELVE_ANSWER.maxAtk);
        });
      }
  });

  it('gives another find for a rune the company won in an earlier run', () => {
    const q = questById(delveId({ size: 'long', floors: 3, floor: 0, seed: 1 }));
    const p = freshParty();
    p.forEach((h) => receiveFind(h, q.rune!));
    const cast = castQuest(q, p, 1);
    expect([...cast.chests.flatMap((c) => c.finds ?? []), cast.prize]).not.toContain(q.rune);
  });
});
