// Harrow Vale: its boards, its people's words, its roads and what a company does on them.
import { describe, expect, it } from 'vitest';
import { FOLK_IDS } from '../src/content/world/folk';
import { parseWorldId, placeQuestId, wildId, WILDS } from '../src/content/world/ids';
import { PLACE_IDS, PLACES, TRACKS, VALE, type PlaceId } from '../src/content/world/places';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { TALKS } from '../src/content/world/talks';
import { questById, QUESTS } from '../src/content/quests';
import { finishQuest, newCampaign, unlockedQuests, type Campaign } from '../src/engine/campaign';
import { boardId, buyFood, canBuyFood, canSleep, doDeed, flee, fromMap, makeCamp, questHere, setOutOn, sleepAtInn, walkTo, worldOf } from '../src/engine/journey';
import { step } from '../src/engine/reducer';
import { greeting, promises, replies } from '../src/engine/talk';
import { deedReady, newWorld, passTime, tripOf, walkRoad, wayTo, worldAfter, type World } from '../src/engine/vale';
import { validateQuest } from '../src/engine/validate';
import { LANGS, t } from '../src/i18n';
import { createGame, freshParty } from '../src/engine/state';
import { ok, place } from './helpers';

const world = (w: Partial<World>): World => ({ ...newWorld(), ...w });
const company = (w: Partial<World> = {}, gold = 60): Campaign => {
  const c = newCampaign();
  return { ...c, started: 7, party: c.party.map((h) => ({ ...h, gold })), world: world(w) };
};
const ALL = [...PLACE_IDS];
const said = (key: string) => {
  for (const l of LANGS) expect(t(key, { n: 1 }, l), `${l} ${key}`).not.toBe(key);
};

describe('the boards of the vale', () => {
  it('has a sound board for every place, at every level', () => {
    for (const q of WORLD_QUESTS.values())
      for (let l = Math.max(1, q.order); l <= 9; l++) {
        const board = questById(placeQuestId(q.id, l));
        expect(validateQuest(board), board.id).toEqual([]);
      }
  });

  it('makes sound ambushes, the same from the same id', () => {
    for (const land of WILDS)
      for (let seed = 1; seed <= 30; seed++) {
        const id = wildId(land, 1 + (seed % 9), seed);
        expect(validateQuest(questById(id)), id).toEqual([]);
        expect(questById(id).map).toEqual(questById(id).map);
      }
  });

  it('reads its ids, and only its ids', () => {
    expect(parseWorldId('vale.wolves@3')).toEqual({ base: 'vale.wolves', level: 3 });
    expect(parseWorldId('wild.peaks@2.55')).toEqual({ base: 'wild.peaks', level: 2, wild: { land: 'peaks', seed: 55 } });
    for (const id of ['ashgate', 'vale.wolves', 'vale.wolves@3.5', 'wild.sea@1.2', 'wild.forest@1']) expect(parseWorldId(id), id).toBeNull();
  });

  it('names every place, quest and deed in both languages', () => {
    for (const p of PLACE_IDS) {
      said(`place.${p}.name`);
      said(`place.${p}.text`);
      if (PLACES[p].quest || PLACES[p].story) said(`place.${p}.after`);
      if (PLACES[p].deed) said(`vale.deed.${PLACES[p].deed!.id}`);
      if (PLACES[p].quest) expect(WORLD_QUESTS.has(`vale.${PLACES[p].quest}`)).toBe(true);
    }
    for (const id of [...WORLD_QUESTS.keys(), ...WILDS.map((l) => `wild.${l}`)]) for (const part of ['title', 'brief', 'goal']) said(`quest.${id}.${part}`);
  });
});

describe('the talks', () => {
  it('has words for every line and answer, and every answer leads somewhere', () => {
    for (const folk of FOLK_IDS) {
      said(`folk.${folk}.name`);
      for (const n of TALKS[folk]) {
        said(`talk.${folk}.${n.id}`);
        expect(n.replies.length, `${folk}.${n.id}`).toBeGreaterThan(0);
        for (const r of n.replies) {
          said(`talk.${folk}.${n.id}.${r.id}`);
          if (r.to) expect(TALKS[folk].some((x) => x.id === r.to), `${folk}.${n.id}.${r.id}`).toBe(true);
        }
      }
    }
  });

  it('always finds something to say, with a way out, and no line that can never be reached', () => {
    const quests = ['wolves', 'burners', 'sisters', 'barrow', 'pass', 'crown'];
    const met = new Set<string>();
    // every state the company can talk its way into, whatever order it wins the quests in
    const seen = new Set<string>();
    const todo: string[][] = [[]];
    while (todo.length && seen.size < 20000) {
      const facts = todo.pop()!;
      const key = facts.slice().sort().join();
      if (seen.has(key)) continue;
      seen.add(key);
      for (const q of quests) {
        const needs = PLACES[ALL.find((p) => PLACES[p].quest === q)!].needs;
        if (!facts.includes(`won:${q}`) && (!needs || facts.includes(needs)) && facts.filter((f) => f.startsWith('won:')).length < 3) todo.push([...facts, `won:${q}`]);
      }
      for (const folk of FOLK_IDS) {
        let nodes = [greeting(folk, facts)];
        const been = new Set<string>();
        while (nodes.length) {
          const n = nodes.pop()!;
          if (been.has(n.id)) continue;
          been.add(n.id);
          met.add(`${folk}.${n.id}`);
          const open = replies(n, facts);
          expect(open.length, `${folk}.${n.id} with ${key}`).toBeGreaterThan(0);
          for (const r of open) {
            const next = [...new Set([...facts, ...(r.facts ?? [])])];
            if (next.length > facts.length) todo.push(next);
            if (r.to) nodes = [...nodes, TALKS[folk].find((x) => x.id === r.to)!];
          }
        }
      }
    }
    const lines = FOLK_IDS.flatMap((f) => TALKS[f].map((n) => `${f}.${n.id}`));
    // what is said once the beacon burns and the reeve has paid needs four quests won
    expect(lines.filter((l) => !met.has(l))).toEqual([]);
  });

  it('keeps a promise from the asking to the thanks', () => {
    expect(promises([])).toEqual([]);
    expect(promises(['take:wolves'])).toEqual([{ quest: 'wolves', folk: 'shepherd', due: false }]);
    expect(promises(['take:wolves', 'won:wolves'])).toEqual([{ quest: 'wolves', folk: 'shepherd', due: true }]);
    expect(promises(['take:wolves', 'won:wolves', 'paid:wolves'])).toEqual([]);
  });

  it('is heard only from beside the villager, pays once, and stays told', () => {
    const q = questById('vale.alderwick@1');
    let s = createGame(q, freshParty(), 1);
    s.facts = ['take:wolves', 'won:wolves'];
    const cobb = q.folk!.find((f) => f.id === 'shepherd')!;
    const who = s.heroes[0].id;
    const say = { a: 'talk', hero: who, folk: 'shepherd', node: 'wolves.done', reply: 'take' } as const;
    expect(step(s, say).error).toBe('err.noFolk');
    place(s, who, cobb.x - 1, cobb.y, 0);
    const before = s.heroes.reduce((n, h) => n + h.gold, 0);
    s = ok(s, say).state;
    expect(s.heroes.reduce((n, h) => n + h.gold, 0)).toBeGreaterThan(before);
    expect(s.facts).toContain('paid:wolves');
    expect(step(s, say).error).toBe('err.noFolk');
  });

  it('is left whenever the company likes, but a fight is not', () => {
    const gone = ok(createGame(questById('vale.alderwick@1'), freshParty(), 1), { a: 'depart' });
    expect(gone.state.phase).toBe('won');
    expect(gone.events.some((e) => e.t === 'won')).toBe(false);
    expect(step(createGame(questById('vale.wolves@1'), freshParty(), 1), { a: 'depart' }).error).toBeTruthy();
  });
});

describe('the roads', () => {
  it('leads everywhere once everything is known', () => {
    const w = world({ seen: ALL, facts: ['know:barrow', 'won:pass', ...QUESTS.map((q) => `won:${q.id}`)] });
    for (const p of ALL) if (p !== w.at) expect(wayTo(w, p).at(-1), p).toBe(p);
    for (const { a, b } of TRACKS) expect(a).not.toBe(b);
  });

  it('knows only what the company has seen or heard of', () => {
    const w = newWorld();
    expect(w.seen.slice().sort()).toEqual(['alderwick', 'ashgate', 'lastlight', 'mill', 'oak', 'sisters']);
    expect(wayTo(w, 'crown')).toEqual([]);
    expect(wayTo({ ...w, seen: ALL }, 'crown')).toEqual([]);
  });

  it('counts the days, and a meal for each', () => {
    const one = passTime(world({ watch: 3, food: 1 }), 1);
    expect([one.world.day, one.world.watch, one.world.food, one.hungry]).toEqual([2, 0, 0, false]);
    expect(passTime(one.world, 4).hungry).toBe(true);
  });

  it('is more dangerous by night, less with the beacon lit', () => {
    const risk = (w: Partial<World>) => tripOf(world(w), ['oak']).risk;
    expect(risk({ watch: 3 })).toBeGreaterThan(risk({}));
    expect(risk({ facts: ['won:crown'] })).toBeLessThan(risk({}));
    expect(risk({ facts: ['stone:sold'] })).toBeGreaterThan(risk({ facts: ['stone:given'] }));
  });

  it('is ambushed about as often as it says', () => {
    const w = world({ at: 'mill', seen: ALL });
    const { risk } = tripOf(w, ['thornwood']);
    let met = 0;
    for (let luck = 1; luck <= 2000; luck++) if (walkRoad(w, 'thornwood', luck, 1).world.ambush) met++;
    expect(met / 2000).toBeCloseTo(risk, 1);
  });

  it('is fought through to the far end, or fled from a watch later', () => {
    const at = world({ at: 'mill', seen: ALL, ambush: { quest: 'wild.forest@1.5', to: 'thornwood' as PlaceId } });
    const c: Campaign = { ...company(), world: at };
    expect(questHere(c)).toBe('wild.forest@1.5');
    expect(walkTo(c, 'alderwick')).toBe(c);
    const fled = worldOf(flee(c));
    expect([fled.at, fled.watch, fled.ambush]).toEqual(['mill', 1, undefined]);
    const end = createGame(questById('wild.forest@1.5'), c.party, 1);
    expect(worldAfter(at, end)).toBe(at);
    end.phase = 'won';
    expect([worldAfter(at, end).at, worldAfter(at, end).ambush]).toEqual(['thornwood', undefined]);
  });
});

describe('the company on the map', () => {
  it('sleeps and eats at the inn, for gold it has', () => {
    const c = { ...company({ watch: 2, food: 2 }), blessing: 'omen' as const };
    const after = sleepAtInn(c);
    expect([worldOf(after).day, worldOf(after).watch, worldOf(after).food, after.blessing]).toEqual([2, 0, 2, undefined]);
    expect(after.party.reduce((n, h) => n + h.gold, 0)).toBe(240 - VALE.inn);
    expect(canSleep(company({}, 0))).toBe('shop.tooPoor');
    expect(sleepAtInn(company({ at: 'oak' })).party[0].gold).toBe(60);
    expect(worldOf(buyFood(c)).food).toBe(3);
    expect(canBuyFood(company({ food: VALE.maxFood }))).toBe('vale.foodFull');
  });

  it('wakes under an ill omen with nothing to eat', () => {
    expect(makeCamp(company({ food: 0 })).blessing).toBe('omen');
    expect(makeCamp(company({ food: 1 })).blessing).toBeUndefined();
  });

  it('does each place’s deed when it is ready, and not again too soon', () => {
    const mill = doDeed(company({ at: 'mill', food: 1 }));
    expect(worldOf(mill).food).toBe(1 + VALE.forage);
    expect(doDeed(mill)).toBe(mill);
    expect(deedReady({ ...worldOf(mill), day: 1 + PLACES.mill.deed!.days })).toBe(true);
    const oak = doDeed(company({ at: 'oak' }));
    expect(oak.party.reduce((n, h) => n + h.gold, 0)).toBe(240 + VALE.dig);
    expect(deedReady({ ...worldOf(oak), day: 99 })).toBe(false);
    expect(doDeed(company({ at: 'shrine' })).blessing).toBe('calm');
  });

  it('remembers a quest won, and leaves the campaign’s own chapters alone', () => {
    const c = company({ at: 'thornwood', seen: ALL, facts: ['take:wolves'] });
    const id = questHere(c)!;
    expect(id).toBe('vale.wolves@1');
    const end = createGame(questById(id), c.party, 1);
    end.phase = 'won';
    const after = finishQuest(c, end, questById(id).reward);
    expect(worldOf(after).facts).toContain('won:wolves');
    expect(questHere(after)).toBeNull();
    expect(after.completed).toEqual(c.completed);
    expect(promises(worldOf(after).facts)[0].due).toBe(true);
  });

  it('meets harder boards as it comes further, never easier than the place’s own', () => {
    expect(boardId(company(), 'crown')).toBe(`vale.crown@${WORLD_QUESTS.get('vale.crown')!.order}`);
    expect(boardId({ ...company(), completed: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }, 'wolves')).toBe('vale.wolves@7');
  });
});

describe('the campaign’s chapters on the map', () => {
  const won = (n: number) => QUESTS.slice(0, n).map((q) => q.id);
  const ruin = (story: string) => PLACE_IDS.find((p) => PLACES[p].story === story)!;
  const win = (c: Campaign, id: string) => {
    const end = createGame(questById(id), c.party, 1);
    end.phase = 'won';
    return finishQuest(c, end, questById(id).reward);
  };

  it('has one ruin for each, and for nothing else', () => {
    expect(PLACE_IDS.flatMap((p) => PLACES[p].story ?? []).sort()).toEqual(QUESTS.map((q) => q.id).sort());
  });

  it('opens them in the campaign’s order, each with a road that leads there', () => {
    for (let n = 0; n <= QUESTS.length; n++) {
      const c = { ...newCampaign(), completed: won(n) };
      const w = worldOf(c);
      expect(w.seen.flatMap((p) => PLACES[p].story ?? []).sort()).toEqual(unlockedQuests(c).sort());
      for (const p of w.seen) if (p !== w.at) expect(wayTo(w, p).at(-1), `${p} after ${n}`).toBe(p);
      for (const q of QUESTS) {
        const at = { ...c, world: { ...w, at: ruin(q.id) } };
        if (unlockedQuests(c).includes(q.id)) expect(questHere(at), `${q.id} after ${n}`).toBe(c.completed.includes(q.id) ? null : q.id);
      }
    }
  });

  it('knows a company that began before the ruins were on the map', () => {
    const { seen: _, ...old } = world({ at: 'mill' });
    const c = { ...company(), completed: won(3), world: { ...old, seen: ['alderwick', 'mill', 'oak'] as PlaceId[] } };
    expect(worldOf(c).seen).toContain(ruin(QUESTS[3].id));
  });

  it('is the same story from its ruin or from the camp', () => {
    const c = company({ at: ruin(QUESTS[0].id) });
    const id = QUESTS[0].id;
    const onMap = setOutOn(c, id, true);
    expect([fromMap(onMap, id), fromMap(setOutOn(onMap, id, false), id), fromMap(c, id)]).toEqual([true, false, false]);
    const [a, b] = [win(onMap, id), win(c, id)];
    expect(a.completed).toEqual([id]);
    expect({ ...a, world: 0 }).toEqual({ ...b, world: 0 });
    // from the ruin it takes a watch, and the next chapter is not taken for one begun on the map
    expect([worldOf(a).watch, worldOf(b).watch]).toEqual([1, 0]);
    expect(fromMap(a, id)).toBe(false);
    expect(questHere(a)).toBeNull();
  });

  it('leaves a company that never set out without a map', () => {
    const c = newCampaign();
    expect(setOutOn(c, 'ashgate', false)).toBe(c);
    expect(win(c, 'ashgate').world).toBeUndefined();
  });

  it('counts a chapter once towards how hard the vale is', () => {
    expect(boardId({ ...company(), completed: won(4) }, 'wolves')).toBe('vale.wolves@4');
  });
});
