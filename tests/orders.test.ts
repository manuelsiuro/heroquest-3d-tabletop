// Trophies left by foes, the pouch they go to, the traders' orders, and finds broken down for them.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FINDS, type FindId } from '../src/content/finds/finds';
import { GRADES, gradeOf } from '../src/content/finds/grades';
import { isRelic } from '../src/content/finds/legends';
import { setOf } from '../src/content/finds/sets';
import { MONSTERS } from '../src/content/monsters';
import { ORDER_IDS, ORDERS, orderPrice, ordersOf } from '../src/content/orders';
import { QUESTS } from '../src/content/quests';
import { REGIONS } from '../src/content/world/regions';
import { TRADERS } from '../src/content/traders';
import { fittingsOf, leavesAlways, PART_IDS, TROPHY, TROPHY_IDS, trophyOf, type Parts } from '../src/content/trophies';
import { companyGold, finishQuest, newCampaign, type Campaign } from '../src/engine/campaign';
import { damageMonster } from '../src/engine/combat';
import { ownsFind } from '../src/engine/finds/carry';
import * as dev from '../src/engine/devOps';
import { breakable, breakDown, breakWarnings, cannotOrder, fillOrder, huntOf, needsOf, openOrders, ordersIn, partsReady, pouchOf, setGoal } from '../src/engine/orders';
import { emptyPouch, partsIn, type Pouch } from '../src/engine/pouch';
import { createGame, freshParty } from '../src/engine/state';
import type { GameState, MonsterType } from '../src/engine/types';
import { newWorld } from '../src/engine/vale';
import { mendCampaign, mendGame, soundGame } from '../src/game/saveCheck';
import { hasCamp, newRun } from '../src/scenario/run';
import type { ScenarioPack } from '../src/scenario/pack';
import { betweenQuests, campTurn } from '../bot/botCamp';
import { playQuest } from '../bot/bot';
import { en } from '../src/i18n/en';
import { setLang, t } from '../src/i18n';
import { trophyWords } from '../src/ui/orders/parts';

const KINDS = Object.keys(MONSTERS) as MonsterType[];
const chapter = (n: number, pouch?: Partial<Pouch>, gold = 0): Campaign => ({
  ...newCampaign(),
  started: 7,
  party: freshParty().map((h) => ({ ...h, gold })),
  completed: QUESTS.slice(0, n).map((q) => q.id),
  ...(pouch ? { pouch: { ...emptyPouch(), ...pouch } } : {}),
});
const FULL: Parts = Object.fromEntries(PART_IDS.map((id) => [id, 9]));

/** A game of the lanterns with one foe left, felled at once; `prep` makes of it what the test wants. */
function felled(hunt: number, prep: (s: GameState) => void = () => {}, seed = 1) {
  const s = createGame(QUESTS[1], freshParty(), seed, { hunt });
  return dev.devStep(s, (ctx) => {
    const m = ctx.s.monsters.find((x) => !x.boss && !x.elite)!;
    prep(ctx.s);
    damageMonster(ctx, m, m.body, null);
  });
}
const plain = (s: GameState) => s.monsters.find((x) => !x.boss && !x.elite)!;

describe('trophies', () => {
  it('every kind of foe leaves one of the six, and every one of the six is left by many', () => {
    const by = new Map(TROPHY_IDS.map((id) => [id, 0]));
    for (const k of KINDS) {
      expect(TROPHY_IDS, k).toContain(trophyOf(k));
      by.set(trophyOf(k), by.get(trophyOf(k))! + 1);
    }
    for (const [id, n] of by) expect(n, id).toBeGreaterThan(15);
    expect(['skeleton', 'peatbound_dead', 'fossilwing_dragon'].map((k) => trophyOf(k as MonsterType))).toEqual(['bone', 'bone', 'bone']);
    expect(['orc', 'hound', 'thunderwing', 'cinnabar_imp', 'sentinel'].map((k) => trophyOf(k as MonsterType))).toEqual(['token', 'claw', 'scale', 'ember', 'glass']);
  });

  it('have a picture and their words', () => {
    for (const id of PART_IDS) {
      expect(existsSync(`public/items/trophy_${id}.webp`), id).toBe(true);
      for (const k of [`trophy.${id}`, `trophy.${id}.from`]) expect(k in en, k).toBe(true);
    }
  });

  it('a boss, an elite and a named foe always leave one', () => {
    for (let seed = 1; seed <= 6; seed++) {
      expect(partsIn(felled(12, (s) => (plain(s).boss = true), seed).state.loot.flatMap((l) => l.trophies ?? []).reduce<Parts>((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {}))).toBe(1);
      expect(felled(12, (s) => (plain(s).elite = 'swift'), seed).state.loot[0].trophies).toHaveLength(1);
      expect(felled(12, (s) => (plain(s).type = 'quickgrin_cutpurse'), seed).state.loot[0].trophies).toEqual(['token']);
    }
    expect(leavesAlways('quickgrin_cutpurse') && leavesAlways('thunderwing') && !leavesAlways('goblin')).toBe(true);
  });

  it('an ordinary foe leaves one now and then, and no more than so many a quest', () => {
    let left = 0;
    const n = 400;
    for (let seed = 1; seed <= n; seed++) if (felled(12, (s) => { s.dry = 9; plain(s).type = 'goblin'; }, seed).state.loot[0].trophies) left++;
    expect(left / n).toBeGreaterThan(TROPHY.chance * 0.6);
    expect(left / n).toBeLessThan(TROPHY.chance * 1.4);
    for (let seed = 1; seed <= 40; seed++) expect(felled(12, (s) => { s.dry = 9; plain(s).type = 'goblin'; s.hunt!.common = 0; }, seed).state.loot[0].trophies).toBeUndefined();
  });

  it('none is left once the quest gave all it had, by a foe called up, or where there is no hunt', () => {
    expect(felled(12, (s) => { plain(s).boss = true; s.hunt!.left = 0; }).state.loot[0].trophies).toBeUndefined();
    expect(felled(12, (s) => Object.assign(plain(s), { boss: true, called: true })).state.loot).toEqual([]);
    const none = felled(0, (s) => (plain(s).boss = true)).state;
    expect(none.hunt).toBeUndefined();
    expect(none.loot[0].trophies).toBeUndefined();
  });

  it('change nothing about the dice of the quest', () => {
    const party = freshParty();
    const a = playQuest('ashgate', party, 3);
    const b = playQuest('ashgate', party, 3, 60, undefined, { hunt: 12 });
    expect(b.state.rng).toBe(a.state.rng);
    expect(b.actions).toEqual(a.actions);
  });

  it('are gathered with the heap, and go to the pouch when the quest is won', () => {
    const c = chapter(1);
    let { state: s, events } = felled(huntOf(c, 'lanterns'), (g) => (plain(g).elite = 'swift'));
    const [id] = s.loot[0].trophies!;
    expect(events.find((e) => e.t === 'loot')).toMatchObject({ left: id, trophies: [id] });
    ({ state: s, events } = dev.devStep(s, dev.winQuest()));
    expect(events.some((e) => e.t === 'gather' && e.trophies?.includes(id))).toBe(true);
    expect(s.hunt!.got).toEqual({ [id]: 1 });
    expect(pouchOf(finishQuest(c, s, 100)).held).toEqual({ [id]: 1 });
    // a lost quest keeps nothing
    expect(pouchOf(finishQuest(c, { ...s, phase: 'lost' }, 100))).toEqual(pouchOf(c));
  });
});

describe('nothing can be farmed', () => {
  const won = (questId: string, got: Parts): GameState => ({ ...createGame(QUESTS[1], freshParty(), 1), questId, phase: 'won', hunt: { left: 0, common: 0, got } });

  it('a chapter gives trophies the first time only, today’s vault and a walk never', () => {
    expect(huntOf(chapter(2), 'bellfield')).toBe(TROPHY.quest);
    expect(huntOf(chapter(2), 'lanterns')).toBe(0);
    expect(huntOf(chapter(2), 'vale.alderwick@2')).toBe(0);
  });

  it('a descent gives so many, all its floors together; another one starts anew', () => {
    let c = chapter(3);
    expect(huntOf(c, 'delve-long-3-0-5')).toBe(TROPHY.delve);
    c = finishQuest(c, won('delve-long-3-0-5', { bone: 4 }), 0);
    expect(huntOf(c, 'delve-long-3-1-5')).toBe(TROPHY.delve - 4);
    c = finishQuest(c, won('delve-long-3-1-5', { claw: 2 }), 0);
    expect(huntOf(c, 'delve-long-3-2-5')).toBe(0);
    expect(huntOf(c, 'delve-long-3-0-5')).toBe(0);
    expect(huntOf(c, 'delve-long-3-0-6')).toBe(TROPHY.delve);
    expect(pouchOf(c).held).toEqual({ bone: 4, claw: 2 });
  });

  it('ambushes and return visits share a few, until the next first victory', () => {
    let c: Campaign = { ...chapter(3), world: { ...newWorld(), facts: ['won:wolves'] } };
    expect(huntOf(c, 'vale.burners@3')).toBe(TROPHY.quest);
    expect(huntOf(c, 'vale.wolves@3+')).toBe(TROPHY.road);
    c = finishQuest(c, won('wild.peaks@3.7', { claw: TROPHY.road }), 0);
    expect(huntOf(c, 'wild.peaks@3.8')).toBe(0);
    expect(huntOf(c, 'vale.wolves@3+')).toBe(0);
    // a walk through the village is no victory
    c = finishQuest(c, { ...createGame(QUESTS[1], freshParty(), 1), questId: 'vale.alderwick@3', phase: 'won' }, 0);
    expect(huntOf(c, 'wild.peaks@3.8')).toBe(0);
    c = finishQuest(c, won('cartographer', {}), 0);
    expect(huntOf(c, 'wild.peaks@3.8')).toBe(TROPHY.road);
  });
});

describe('orders', () => {
  it('are 12 to 20 finds of the trader’s own trade, better ones later, for things a company can get', () => {
    expect(ORDER_IDS.length).toBeGreaterThanOrEqual(12);
    expect(ORDER_IDS.length).toBeLessThanOrEqual(20);
    for (const id of ORDER_IDS) {
      const { trader, chapters, parts } = ORDERS[id];
      expect(FINDS[id].kind, id).toBe('worn');
      expect(TRADERS[trader].finds, id).toBeGreaterThan(0);
      expect(isRelic(id), id).toBe(false);
      expect(parts.fitting, id).toBeGreaterThan(0);
      expect(partsIn(parts) - parts.fitting!, id).toBeGreaterThanOrEqual(2);
      expect(chapters, id).toBeLessThan(QUESTS.length);
    }
    // a better grade never opens before a plainer one, and costs more
    for (const a of ORDER_IDS) for (const b of ORDER_IDS) if (gradeOf(a) < gradeOf(b)) {
      expect(ORDERS[a].chapters, `${a} ${b}`).toBeLessThan(ORDERS[b].chapters);
      expect(orderPrice(a)).toBeLessThan(orderPrice(b));
    }
    for (const id of ['smith', 'scribe', 'jeweller'] as const) expect(ordersOf(id).some((o) => ORDERS[o].chapters === 1)).toBe(true);
    expect(ordersOf('peddler')).toEqual([]);
  });

  it('say why one cannot be made', () => {
    expect(cannotOrder(chapter(0, { held: FULL }, 900), 'tidefork')).toBe('order.later');
    expect(ordersIn(chapter(4), 'dawnwing_blade')).toBe(2);
    // (the other lands' eight chapters leap an order: what is told is how many are still to be won)
    const coast = (n: number): Campaign => ({ ...newCampaign(undefined, 'standard', 'coast'), completed: REGIONS.coast.chapters.slice(0, n).map((q) => q.id) });
    expect([0, 5, 6, 7].map((n) => ordersIn(coast(n), 'threefold_doom'))).toEqual([7, 2, 1, 0]);
    expect(cannotOrder(chapter(1, {}, 900), 'tidefork')).toBe('order.missing');
    expect(cannotOrder(chapter(1, { held: FULL }, 0), 'tidefork')).toBe('shop.tooPoor');
    expect(cannotOrder(chapter(1, { held: FULL, filled: ['tidefork'] }, 900), 'tidefork')).toBe('order.made');
    expect(cannotOrder(chapter(1, { held: FULL }, 900), 'tidefork')).toBeNull();
    // a scenario's company counts what it won before
    expect(cannotOrder({ ...chapter(0, { held: FULL }, 900), past: 9 }, 'threefold_doom')).toBeNull();
  });

  it('cost the trophies, the fittings and the company’s gold, once, and settle the goal', () => {
    const c = setGoal(chapter(6, { held: FULL }, 200), 'dawnwing_blade');
    expect(pouchOf(c).goal).toBe('dawnwing_blade');
    const next = fillOrder(c, 'dawnwing_blade', 'sellsword');
    expect(companyGold(c) - companyGold(next)).toBe(orderPrice('dawnwing_blade'));
    expect(ownsFind(next.party.find((h) => h.cls === 'sellsword')!, 'dawnwing_blade')).toBe(true);
    for (const id of PART_IDS) expect(pouchOf(next).held[id] ?? 0).toBe(9 - (ORDERS.dawnwing_blade.parts[id as 'bone'] ?? 0));
    expect(pouchOf(next)).toMatchObject({ filled: ['dawnwing_blade'] });
    expect(pouchOf(next).goal).toBeUndefined();
    expect(fillOrder(next, 'dawnwing_blade', 'ranger')).toBe(next);
    expect(openOrders(next)).not.toContain('dawnwing_blade');
    // another goal stays, and it can be let go
    expect(pouchOf(fillOrder(setGoal(c, 'tidefork'), 'dawnwing_blade', 'ranger')).goal).toBe('tidefork');
    expect(pouchOf(setGoal(c, null)).goal).toBeUndefined();
  });

  it('show what is held, never more than needed', () => {
    expect(needsOf('emberheart_orb', { ember: 5, glass: 0 })).toEqual([
      { part: 'ember', have: 3, need: 3 },
      { part: 'glass', have: 0, need: 1 },
      { part: 'fitting', have: 0, need: 2 },
    ]);
    expect(partsReady('emberheart_orb', FULL)).toBe(true);
  });

  it('a trophy says how near it brings the goal', () => {
    setLang('en');
    const s = createGame(QUESTS[5], freshParty(), 1, { hunt: 9 });
    s.hunt!.got = { ember: 1 };
    s.loot.push({ id: 'l1', x: 1, y: 1, gold: 5, items: [], trophies: ['ember'] });
    expect(trophyWords('ember', s, { held: {}, filled: [], goal: 'emberheart_orb' })).toBe(`Trophy left: Ember heart. 2 of 3 for ${t('item.emberheart_orb.name')}.`);
    expect(trophyWords('bone', s, { held: {}, filled: [], goal: 'emberheart_orb' })).toBe('Trophy left: Grave bone.');
    expect(trophyWords('ember', s)).toBe('Trophy left: Ember heart.');
  });
});

it('some are for pieces of sets', () => expect(ORDER_IDS.filter((id) => setOf(id))).toEqual(['tidefork', 'gatebreaker']));

describe('finds broken down', () => {
  const withFinds = (worn: FindId, spare: FindId[]): Campaign => {
    const c = chapter(2);
    const h = c.party[0];
    h.finds.worn.weapon = worn;
    h.finds.spare = spare;
    return c;
  };

  it('leave fittings by their grade; what is worn, and a rune, cannot be', () => {
    const c = withFinds('hellvein_blade', ['cellar_fang', 'cellar_fang', 'orrery_rune']);
    const { cls } = c.party[0];
    expect(breakable(c.party[0])).toEqual(['cellar_fang']);
    const next = breakDown(c, cls, 'cellar_fang');
    expect(pouchOf(next).held).toEqual({ fitting: fittingsOf(1) });
    expect(next.party[0].finds.spare).toEqual(['cellar_fang', 'orrery_rune']);
    for (const id of ['hellvein_blade', 'orrery_rune', 'tidefork'] as const) expect(breakDown(c, cls, id)).toBe(c);
    for (const g of GRADES.slice(1)) expect(fittingsOf(g)).toBeGreaterThanOrEqual(fittingsOf((g - 1) as 1));
  });

  it('warn of a great find, and of one somebody would wear', () => {
    const c = withFinds('hellvein_blade', ['worldheart_orb']);
    expect(breakWarnings(c.party, 'worldheart_orb')).toEqual(['great', 'better', 'relic']);
    const worse = { ...c.party[0], finds: { worn: { weapon: 'hellvein_blade' as const }, spare: ['cellar_fang' as const], pack: [] } };
    expect(breakWarnings([worse], 'cellar_fang')).toEqual([]);
    // a piece of a set is worth a word once the company has another
    const piece = (...spare: FindId[]) => breakWarnings([{ ...worse, finds: { ...worse.finds, spare } }], 'gatebreaker').includes('set');
    expect([piece('gatebreaker'), piece('gatebreaker', 'rampart_shield')]).toEqual([false, true]);
  });
});

describe('saves', () => {
  it('a campaign without a pouch opens, and one with junk in it is mended', () => {
    const plainOne = JSON.parse(JSON.stringify(chapter(3))) as Campaign;
    expect(mendCampaign(plainOne)!.pouch).toBeUndefined();
    const sound = { ...plainOne, pouch: { held: { bone: 2, fitting: 1 }, filled: ['tidefork'], goal: 'gnarlbow', delve: { run: 'long-3-5', n: 2 }, road: 1 } };
    expect(mendCampaign(sound)!.pouch).toEqual(sound.pouch);
    const junk = { ...plainOne, pouch: { held: { bone: -3, tooth: 4, claw: 'x', ember: 2.7 }, filled: ['tidefork', 'tidefork', 'gone'], goal: 'tidefork', delve: 5, road: 'x' } };
    expect(mendCampaign(junk)!.pouch).toEqual({ held: { bone: 0, ember: 2 }, filled: ['tidefork'] });
    expect(mendCampaign({ ...plainOne, pouch: 7 })!.pouch).toBeUndefined();
  });

  it('a quest under way from before trophies goes on without, and a damaged record is mended', () => {
    const old = JSON.parse(JSON.stringify(createGame(QUESTS[1], freshParty(), 2))) as GameState;
    expect(soundGame(old) && mendGame(old).hunt).toBeUndefined();
    const s = JSON.parse(JSON.stringify(felled(12, (g) => (plain(g).elite = 'swift')).state)) as GameState;
    expect(mendGame(s).hunt).toEqual(s.hunt);
    expect(mendGame(s).loot).toEqual(s.loot);
    const broken = { ...s, hunt: { left: 900, common: null, got: { bone: 1, junk: 2 } }, loot: s.loot.map((l) => ({ ...l, trophies: ['junk', 'bone'] })) } as unknown as GameState;
    expect(mendGame(broken).hunt).toEqual({ left: TROPHY.quest, common: 0, got: { bone: 1 } });
    expect(mendGame(broken).loot[0].trophies).toEqual(['bone']);
  });
});

describe('elsewhere', () => {
  it('a scenario’s chapter gives trophies to its own company; one without a camp has none to give', () => {
    const pack = { id: 'p', chapters: [{ quest: QUESTS[1] }, { quest: QUESTS[2] }], partyPreset: 'fresh', title: { en: 'x', fr: 'x' } } as unknown as ScenarioPack;
    expect(hasCamp(pack)).toBe(true);
    const run = newRun(pack, { party: freshParty(), past: 3 }, 'standard', 1);
    expect(huntOf(run.campaign, QUESTS[1].id)).toBe(TROPHY.quest);
    expect(openOrders(run.campaign).length).toBeGreaterThan(5);
    expect(hasCamp({ ...pack, chapters: pack.chapters.slice(0, 1) })).toBe(false);
  });

  it('the bot has made what helps, and breaks finds down for it', () => {
    const c = campTurn(chapter(6, { held: { ...FULL, fitting: 0 } }, 400));
    const spare = { ...chapter(6, { held: { ...FULL, fitting: 0 } }, 400) };
    spare.party = spare.party.map((h) => ({ ...h, finds: { ...h.finds, spare: ['crooked_hat', 'crooked_hat', 'crooked_hat', 'crooked_hat'] as FindId[] } }));
    const made = betweenQuests(spare);
    expect(pouchOf(made).filled.length).toBeGreaterThan(pouchOf(c).filled.length);
    for (const id of pouchOf(made).filled) expect(made.party.some((h) => ownsFind(h, id)), id).toBe(true);
  });

  it('the developer tool fills the pouch and drops a trophy', () => {
    expect(pouchOf(dev.campaignParts(chapter(2), 5)).held).toEqual(Object.fromEntries(PART_IDS.map((id) => [id, 5])));
    const s = createGame(QUESTS[1], freshParty(), 1);
    const r = dev.devStep(s, dev.dropLoot('ranger', 'scale'));
    expect(r.error).toBeUndefined();
    expect(r.state.loot.at(-1)!.trophies).toEqual(['scale']);
  });
});
