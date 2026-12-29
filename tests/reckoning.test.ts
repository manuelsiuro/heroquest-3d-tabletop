// Beginning again, harder: what goes along and what does not, the foes' answer, the oaths, the pay.
import { describe, expect, it } from 'vitest';
import { DEEDS, type DeedFacts } from '../src/content/deeds';
import { OPENING_AGAIN } from '../src/content/ending';
import { isGreat } from '../src/content/finds/grades';
import { chestFind } from '../src/content/finds/placing';
import { CAMPAIGN, MAX_LEVEL } from '../src/content/growth';
import { MONSTERS } from '../src/content/monsters';
import { ORDER_IDS } from '../src/content/orders';
import { questById, QUESTS } from '../src/content/quests';
import { sharpness } from '../src/content/elites';
import { answerOf, CUP_DRINKS, DRUMS_REACH, OATH_IDS, OATHS, oathPay, questPay, RECKONING, stepsHarder, type OathId } from '../src/content/reckoning';
import { bless, canBless, canRetrain, choose, finishQuest, newCampaign, retrain, risen, type Campaign } from '../src/engine/campaign';
import { castQuest } from '../src/engine/casting';
import { epilogue, endingFacts, ledgerOf, settleLedger } from '../src/engine/ending';
import { nextChoice } from '../src/engine/growth';
import { worldOf } from '../src/engine/journey';
import { campBuy, campStock } from '../src/engine/market';
import { huntOf, openOrders, pouchOf } from '../src/engine/orders';
import { linkSets } from '../src/engine/finds/sets';
import { trophiesLeft } from '../src/engine/pouch';
import { beginAgain, CAMPAIGN_FATE, goldLeft, HERO_FATE, layDown, mayBeginAgain } from '../src/engine/reckoning';
import { boardOfState } from '../src/engine/queries';
import { startRound } from '../src/engine/rounds';
import { createGame } from '../src/engine/state';
import { newTally } from '../src/engine/tally';
import type { GameState, PartyHero } from '../src/engine/types';
import { mendCampaign, soundGame } from '../src/game/saveCheck';
import { TROPHY } from '../src/content/trophies';
import { rng } from '../src/lib/math';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';
import { kitFor, playQuest } from '../bot/bot';

const NOW = 1_800_000_000_000;
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A company at the end of its story, with something in most fields. */
function ended(more: Partial<Campaign> = {}): Campaign {
  const c = newCampaign(undefined, 'grimdark');
  const party = kitFor(10, 1).map((h) => ({ ...h, gold: 450, wounds: 1 }));
  linkSets(party);
  return settleLedger({
    ...c,
    party,
    started: 5,
    completed: QUESTS.map((q) => q.id),
    past: 1,
    market: { visit: 12, sold: ['smith:helm'] },
    easiest: 'standard',
    blessing: 'fortune',
    roads: ['gallows'],
    world: { ...worldOf(c), day: 31, facts: ['won:burners', 'wendle:told', 'built:roof'] },
    ...more,
  }, 'read');
}
const cast = (id: string, seed: number, cycle?: number, oaths?: OathId[]) => castQuest(questById(id), kitFor(10, seed), seed, { cycle, oaths });
const game = (id: string, seed: number, cycle?: number, oaths?: OathId[], more = {}) => createGame(questById(id), kitFor(10, seed), seed, { cycle, oaths, ...more });
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const mean = (of: number[]) => of.reduce((n, x) => n + x, 0) / of.length;

describe('setting out again', () => {
  it('waits for the king’s fall and the last word on his ledger', () => {
    expect(mayBeginAgain(newCampaign())).toBe(false);
    expect(mayBeginAgain({ ...newCampaign(), completed: QUESTS.map((q) => q.id) })).toBe(false);
    expect(mayBeginAgain(ended())).toBe(true);
    const c = newCampaign();
    expect(beginAgain(c, [], NOW)).toBe(c);
  });

  it('every field of the campaign goes the way it is classed', () => {
    const c = ended();
    const next = beginAgain(c, ['cup', 'stone', 'cup'], NOW);
    const fresh = newCampaign();
    for (const k of Object.keys(CAMPAIGN_FATE) as (keyof Campaign)[]) {
      if (CAMPAIGN_FATE[k] === 'kept') expect(next[k], k).toEqual(c[k]);
      if (CAMPAIGN_FATE[k] === 'afresh') expect(next[k], k).toEqual(fresh[k]);
    }
    // (nothing the campaign holds is left unclassed, whatever wrote it)
    for (const k of Object.keys(c)) expect(CAMPAIGN_FATE, k).toHaveProperty(k);
    expect(next).toMatchObject({ started: NOW, cycle: 2, oaths: ['cup', 'stone'] });
    expect(next.completed).toEqual([]);
    expect(ledgerOf(next)).toBeNull();
    expect(mayBeginAgain(next)).toBe(false);
  });

  it('and every field of a hero: only gold is cut, and wounds are healed', () => {
    const c = ended();
    const next = beginAgain(c, [], NOW);
    expect(goldLeft(c)).toBe(4 * (450 - RECKONING.purse));
    c.party.forEach((h, i) => {
      for (const k of Object.keys(h)) expect(HERO_FATE, k).toHaveProperty(k);
      for (const k of Object.keys(HERO_FATE) as (keyof PartyHero)[]) {
        if (HERO_FATE[k] === 'kept') expect(next.party[i][k], k).toEqual(h[k]);
        if (HERO_FATE[k] === 'afresh') expect(next.party[i][k], k).toBeUndefined();
      }
      expect(next.party[i].gold).toBe(RECKONING.purse);
    });
    const poor = ended({ party: kitFor(10, 1).map((h) => ({ ...h, gold: 7 })) });
    expect(beginAgain(poor, [], NOW).party[0].gold).toBe(7);
    // nothing is shared with the campaign it came from
    const had = c.party[0].finds.spare.length;
    next.party[0].finds.spare.push('watchmans_helm');
    expect(c.party[0].finds.spare).toHaveLength(had);
  });

  it('the story it ended is kept, and its epilogue reads the same', () => {
    const c = ended();
    const once = beginAgain(c, ['lamp'], NOW);
    expect(once.stories).toEqual([expect.objectContaining({ cycle: 1, way: 'read', begun: 5, ended: NOW, days: 31, difficulty: 'standard', oaths: [], vale: 1, works: 1 })]);
    expect(epilogue(once.stories![0].facts)).toEqual(epilogue(endingFacts(c)));
    const twice = beginAgain(settleLedger({ ...once, completed: QUESTS.map((q) => q.id) }, 'burned'), [], NOW + 1);
    expect(twice.cycle).toBe(3);
    expect(twice.stories!.map((s) => [s.cycle, s.way, s.oaths])).toEqual([[1, 'read', []], [2, 'burned', ['lamp']]]);
  });

  it('the heroes remember each other: ranks and talks stay, the last quest’s falls do not', () => {
    const bonds: Campaign['bonds'] = { points: { 'sellsword.ranger': 9 }, told: { 'sellsword.ranger.1': [] } as never, fell: ['ranger'] };
    const next = beginAgain(ended({ bonds }), [], NOW);
    expect(next.bonds).toEqual({ points: bonds.points, told: bonds.told });
    expect(CAMPAIGN_FATE.bonds).toBe('own');
  });

  it('keeps the pouch and every order open; a chapter leaves its trophies once more, and no more than that', () => {
    const pouch: Campaign['pouch'] = { held: { bone: 3, fitting: 2 }, filled: ['tidefork'], goal: 'grudge_orb', road: TROPHY.road };
    const c = ended({ pouch });
    expect(huntOf(c, 'ashgate')).toBe(0);
    const next = beginAgain(c, [], NOW);
    expect(next.pouch).toEqual(pouch);
    expect(openOrders(next)).toEqual(ORDER_IDS.filter((id) => id !== 'tidefork'));
    expect(huntOf(next, 'ashgate')).toBe(TROPHY.quest);
    const end = { ...createGame(questById('ashgate'), next.party, 1, { cycle: next.cycle, hunt: huntOf(next, 'ashgate') }), phase: 'won' as const };
    const won = finishQuest(next, end, 0);
    expect(huntOf(won, 'ashgate')).toBe(0);
    // (a first victory opens the road's own share again, as it did the first time)
    expect(trophiesLeft(pouchOf(won), 'ashgate', false)).toBe(0);
    expect(pouchOf(won).road).toBeUndefined();
  });

  it('is saved and mended; an old campaign and an old quest open as they are', () => {
    const c = json(beginAgain(ended(), ['drums'], NOW));
    expect(mendCampaign(json(c))).toEqual(c);
    const old = json({ ...newCampaign(), easiest: 'standard' as const });
    expect(mendCampaign(json(old))).toEqual(old);
    expect(mendCampaign({ ...json(c), stories: [null, { way: 'sold' }, { way: 'kept' }] })!.stories).toEqual([expect.objectContaining({ way: 'kept', cycle: 1, days: 1, facts: [], oaths: [] })]);
    for (const cycle of ['x', -3, 1]) expect(mendCampaign({ ...json(c), cycle })!.cycle).toBeUndefined();
    expect(mendCampaign({ ...json(c), oaths: ['drums', 'junk', 'drums'] })!.oaths).toEqual(['drums']);
    expect(soundGame(json(game('lanterns', 1)))).toBe(true);
    expect(soundGame(json(game('lanterns', 1, 3, ['cup'])))).toBe(true);
    expect(soundGame(json({ ...game('lanterns', 1, 3), oaths: 'junk' }))).toBe(false);
  });

  it('has its page and its words in both languages', () => {
    const keys = [
      ...OPENING_AGAIN.flatMap((p) => [`opening.${p}`, `opening.${p}.text`]),
      ...OATH_IDS.flatMap((id) => [`oath.${id}`, `oath.${id}.desc`]),
      ...[1, 2, 3, 4].map((n) => `reckoning.name.${n}`),
      ...[2, 3, 4].map((n) => `reckoning.title.${n}`),
    ];
    for (const k of keys) for (const table of [en, fr]) expect(k in table, k).toBe(true);
  });
});

describe('the levels past ten', () => {
  const at = (cycle: number, won: number): Campaign => risen({ ...beginAgain(ended(), [], NOW), cycle, completed: QUESTS.slice(0, won).map((q) => q.id) });

  it('one for every five chapters of a Reckoning, up to the most there is', () => {
    const levels = [[2, 0], [2, 4], [2, 5], [2, 10], [3, 0], [3, 10], [4, 10], [5, 0], [9, 10]].map(([cycle, won]) => at(cycle, won).party[0].level);
    expect(levels).toEqual([10, 10, 11, 12, 12, 14, 16, 16, 16]);
    expect(CAMPAIGN.maxLevel).toBe(16);
  });

  it('the first time through nobody gets past ten', () => {
    expect(risen({ ...newCampaign(), completed: QUESTS.map((q) => q.id), past: 9 }).party[0].level).toBe(MAX_LEVEL);
  });

  it('each asks for a choice there is something left to choose from', () => {
    const top = at(4, 10);
    let c = { ...top, party: top.party.map((h) => ({ ...h, rises: [], talents: [] })) as PartyHero[] };
    for (const { cls } of c.party)
      for (;;) {
        const next = nextChoice(c.party.find((h) => h.cls === cls)!);
        if (!next) break;
        expect(next.options.length, `${cls} ${next.level}`).toBeGreaterThan(0);
        c = choose(c, cls, next.options[0]) as typeof c;
      }
    for (const h of c.party) expect([h.rises!.length, h.talents!.length]).toEqual([8, 7]);
  });
});

describe('the foes’ answer', () => {
  it('a first campaign is cast as ever', () => {
    for (const q of QUESTS) expect(castQuest(q, kitFor(4), 7, {})).toEqual(castQuest(q, kitFor(4), 7));
    expect(answerOf({})).toBeNull();
    expect(answerOf({ cycle: 1 })).toBeNull();
  });

  it('is stronger in each of three, then steady', () => {
    const threat = (cycle: number) => mean(['ashgate', 'lanterns', 'cinders', 'throne'].flatMap((id) => SEEDS.map((seed) => cast(id, seed, cycle).monsters.reduce((n, m) => n + (m.atk ?? MONSTERS[m.type].atk) + (m.body ?? MONSTERS[m.type].body), 0))));
    const [one, two, three, four, five] = [1, 2, 3, 4, 5].map(threat);
    expect(two).toBeGreaterThan(one * 1.3);
    expect(three).toBeGreaterThan(two);
    expect(four).toBeGreaterThan(three);
    expect(five).toBe(four);
    expect([1, 2, 3, 4, 5, 9].map((cycle) => stepsHarder({ cycle }))).toEqual([0, 1, 2, 3, 3, 3]);
  });

  it('brings other kinds, elites and the tide to the first gate, which no longer teaches', () => {
    const kinds = (cycle?: number) => new Set(SEEDS.flatMap((seed) => cast('ashgate', seed, cycle).monsters.map((m) => m.type)));
    expect(kinds(2).size).toBeGreaterThan(kinds().size);
    expect(cast('ashgate', 1, 2).monsters.length).toBeGreaterThan(cast('ashgate', 1).monsters.length);
    const games = SEEDS.map((seed) => game('ashgate', seed, 2));
    expect(games.every((s) => s.events.length > 0)).toBe(true);
    expect(games.some((s) => s.monsters.some((m) => m.elite))).toBe(true);
    expect(SEEDS.every((seed) => !game('ashgate', seed).monsters.some((m) => m.elite) && game('ashgate', seed).events.length === 0)).toBe(true);
  });

  it('never puts two foes on one tile, and raises none past the most dice', () => {
    for (const q of QUESTS)
      for (const seed of SEEDS.slice(0, 4)) {
        const { monsters } = cast(q.id, seed, 4);
        expect(new Set(monsters.map((m) => `${m.x},${m.y}`)).size, q.id).toBe(monsters.length);
        for (const m of monsters) expect(m.atk ?? 0).toBeLessThanOrEqual(Math.max(RECKONING.maxAtk, MONSTERS[m.type].atk));
      }
  });

  it('leaves a village in peace, and the bot can finish a chapter', () => {
    expect(game('vale.alderwick@4', 1, 3).monsters).toHaveLength(0);
    expect(SEEDS.slice(0, 4).some((seed) => playQuest('lanterns', kitFor(10, seed), seed, 60, undefined, { cycle: 2 }).state.phase === 'won')).toBe(true);
  });
});

describe('the oaths', () => {
  const sworn = (...oaths: OathId[]): Campaign => {
    const c = beginAgain(ended(), oaths, NOW);
    return { ...c, blessing: undefined, party: c.party.map((h) => ({ ...h, gold: 5000 })) };
  };

  it('the Lamp, the Water and the Worthy are the Deep Vaults’ own conditions', () => {
    expect(game('lanterns', 1, 2, ['lamp', 'water', 'worthy']).mutators).toEqual(['darker_vaults', 'rising_tide', 'elite_patrols']);
    expect(game('lanterns', 1, 2, ['cup']).mutators).toBeUndefined();
    for (const seed of SEEDS) expect(game('lanterns', seed, 2, ['worthy']).monsters.filter((m) => m.elite).length).toBeGreaterThanOrEqual(2);
  });

  it('the Bare Head: no blessing is sold nor helps, an omen still harms', () => {
    const c = sworn('bare');
    expect(canBless(c, 'vigour')).toBe('oath.bare.why');
    expect(bless(c, 'vigour').blessing).toBeUndefined();
    const [plain, vigour, omen] = [undefined, 'vigour', 'omen'].map((blessing) => game('lanterns', 1, 2, ['bare'], { blessing }));
    expect(vigour).toEqual(plain);
    expect(omen.dread).toBeGreaterThan(plain.dread);
  });

  it('Scars: a fall leaves a wound, on any difficulty, helped up or not', () => {
    const c: Campaign = { ...sworn('scars'), difficulty: 'standard' };
    const end = (oaths?: OathId[]): GameState => {
      const s = game('lanterns', 1, 2, oaths);
      s.phase = 'won';
      s.heroes[0].falls = 1;
      return s;
    };
    expect(finishQuest(c, end(['scars']), 0).party.map((h) => h.wounds ?? 0)).toEqual([1, 0, 0, 0]);
    expect(finishQuest(c, end(), 0).party.map((h) => h.wounds ?? 0)).toEqual([0, 0, 0, 0]);
  });

  it('the Cup: a trader sells one of each drink between two victories, on the map too', () => {
    const drinks = (c: Campaign) => campStock(c, 'apothecary', 1).filter((o) => 'item' in o.goods && CUP_DRINKS.some((d) => d === (o.goods as { item: string }).item));
    let c = sworn('cup');
    expect(drinks(c)).toHaveLength(CUP_DRINKS.length);
    for (const o of drinks(c)) c = campBuy(c, 'ranger', o);
    expect(drinks(c)).toHaveLength(0);
    expect(drinks({ ...c, market: { visit: 5, sold: [] } })).toHaveLength(CUP_DRINKS.length);
    let free = sworn();
    for (const o of drinks(free)) free = campBuy(free, 'ranger', o);
    expect(drinks(free)).toHaveLength(CUP_DRINKS.length);
    const met = SEEDS.flatMap((seed) => QUESTS.flatMap((q) => game(q.id, seed, 2, ['cup']).traders ?? []));
    expect(met.length).toBeGreaterThan(0);
    for (const t of met) for (const o of t.stock) if ('item' in o.goods && o.goods.item === 'draught') expect(o.once).toBe(true);
  });

  it('Stone: the scribe gives nothing back', () => {
    const c = sworn('stone');
    expect(canRetrain(c, c.party[0])).toBe('oath.stone.why');
    expect(retrain(c, c.party[0].cls)).toEqual(c);
    expect(canRetrain(sworn(), c.party[0])).toBeNull();
  });

  it('the Drums: foes near enough wake behind shut doors, those farther or in wait do not', () => {
    const awake = (oaths?: OathId[]) => {
      const s = game('galleries', 3, 2, oaths);
      for (const m of s.monsters) m.aware = false;
      s.monsters[0].lurking = true;
      startRound({ s, b: boardOfState(s), q: questById(s.questId), ev: [] });
      return s.monsters.filter((m) => m.aware);
    };
    expect(awake()).toHaveLength(0);
    const heard = awake(['drums']);
    expect(heard.length).toBeGreaterThan(0);
    const { heroes, monsters } = game('galleries', 3, 2);
    expect(heard.length).toBeLessThan(monsters.length);
    for (const m of heard) {
      expect(m.lurking).toBeFalsy();
      expect(Math.min(...heroes.map((h) => Math.max(Math.abs(h.x - m.x), Math.abs(h.y - m.y))))).toBeLessThanOrEqual(DRUMS_REACH);
    }
  });

  it('each hardens the foes a little too, whatever its rule', () => {
    const power = (oaths: OathId[]) => Array.from({ length: 12 }, (_, seed) => game('throne', seed, 2, oaths).monsters.filter((m) => !m.elite).reduce((n, m) => n + m.atk, 0)).reduce((a, b) => a + b, 0);
    for (const id of OATH_IDS) expect(sharpness({ cycle: 2, oaths: [id] }), id).toBeGreaterThan(sharpness({ cycle: 2 }));
    expect(power(['stone', 'cup', 'bare', 'scars'])).toBeGreaterThan(power([]));
  });

  it('each pays once; one laid down pays no more', () => {
    for (const id of OATH_IDS) {
      expect(OATHS[id].pay).toBeGreaterThan(0);
      expect(questPay(1000, { cycle: 2, oaths: [id] })).toBe(Math.round(1000 * (1 + RECKONING.pay + oathPay([id]))));
      // (a quest under way holds the condition an oath brought too)
      expect(questPay(1000, { ...game('lanterns', 1, 2, [id]), difficulty: 'standard' })).toBe(questPay(1000, { cycle: 2, oaths: [id] }));
    }
    const c = sworn('lamp', 'cup');
    expect(layDown(c, 'lamp').oaths).toEqual(['cup']);
    expect(layDown(layDown(c, 'lamp'), 'cup').oaths).toBeUndefined();
    expect(layDown(c, 'stone')).toBe(c);
  });

  it('luck brings great finds oftener, as much as it says', () => {
    const share = (luck: number) => {
      const r = rng(5);
      const found = Array.from({ length: 6000 }, () => chestFind('ornate', 1, r, new Set(), luck)).filter((id) => id !== null);
      return found.filter(isGreat).length / found.length;
    };
    const plain = share(0);
    expect(plain).toBeGreaterThan(0.02);
    expect(share(0.5) / plain).toBeGreaterThan(1.3);
    expect(share(0.5) / plain).toBeLessThan(1.7);
  });

  it('the king’s fall earns the deed of the Reckoning and of each oath held', () => {
    const facts = (cycle?: number, oaths?: OathId[], won = true): DeedFacts => ({ won, end: game('throne', 1, cycle, oaths), tally: newTally(), campaign: newCampaign(), order: 9, delveDone: false, floors: 0, days: 0, kinds: 0, slain: 0, finds: 0, bosses: 0, lands: 0 });
    expect([2, 3, 4, 5].map((n) => [DEEDS.reckoning_2, DEEDS.reckoning_3, DEEDS.reckoning_4].map((d) => d(facts(n))))).toEqual([[true, false, false], [false, true, false], [false, false, true], [false, false, true]]);
    expect(DEEDS.reckoning_2(facts())).toBe(false);
    for (const id of OATH_IDS) {
      expect(DEEDS[`oath_${id}`](facts(2, [id])), id).toBe(true);
      expect(DEEDS[`oath_${id}`](facts(2, [id], false)), id).toBe(false);
      expect(DEEDS[`oath_${id}`](facts(2)), id).toBe(false);
    }
  });
});
