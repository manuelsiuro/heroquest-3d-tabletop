// The relics and the sets (content/finds/legends.ts, sets.ts): every table sound and told in both languages, each
// relic sure to be found and one of a kind, the deeds counted and kept, the powers that wake, the shared
// sets, and luck that leans toward a set begun.
import { describe, expect, it } from 'vitest';
import { bestWear, useless } from '../bot/botCamp';
import { FINDS, FIND_IDS, type FindId } from '../src/content/finds/finds';
import { gradeOf } from '../src/content/finds/grades';
import { LAND_RELICS, RELIC_IDS, RELICS, isRelic, relicIn, type Relic } from '../src/content/finds/legends';
import { FIND_LOOT, findTable, tableFor } from '../src/content/finds/placing';
import { slotOf, type Powers } from '../src/content/finds/powers';
import { SET_IDS, setOf, setRule } from '../src/content/finds/sets';
import { activePowers, findSum, isAwake } from '../src/content/finds/sum';
import { questById, QUESTS } from '../src/content/quests';
import { campGive, campWear, finishQuest, newCampaign, type Campaign } from '../src/engine/campaign';
import { castQuest } from '../src/engine/casting';
import { slay } from '../src/engine/combat';
import { wornChange } from '../src/engine/finds/compare';
import { countDeeds, wokenSince } from '../src/engine/finds/deeds';
import { gainFind, giveFind, shedFind, startFinds, stowFind, wearable, wearFind } from '../src/engine/finds/carry';
import { leanOf } from '../src/engine/finds/sets';
import { worth } from '../src/engine/finds/worth';
import { boardId, withWorld, worldOf } from '../src/engine/journey';
import { logbookOf, noted } from '../src/engine/logbook';
import { campStock, sellGoods } from '../src/engine/market';
import { win } from '../src/engine/outcome';
import { createGame, freshParty } from '../src/engine/state';
import type { GameEvent, GameState, HeroClass, PartyHero } from '../src/engine/types';
import { cycleOf } from '../src/content/reckoning';
import { beginAgain } from '../src/engine/reckoning';
import type { TalkNode } from '../src/content/world/talks';
import { replies, talkFacts } from '../src/engine/talk';
import { LANGS, t } from '../src/i18n';
import type { Ctx } from '../src/engine/ctx';
import { calm, ctxOf, hero, of, place, revive, run } from './helpers';
import { REGIONS } from '../src/content/world/regions';
import { REGION_IDS } from '../src/content/world/region';
import { TALKS } from '../src/content/world/regions/vale/talks';

const HOMES: Array<[string, FindId]> = RELIC_IDS.map((id) => [RELICS[id].home.includes('.') ? `${RELICS[id].home}@3` : RELICS[id].home, id]);
/** The game's own board (the shared fixtures stand in for some). */
const written = (quest: string) => QUESTS.find((q) => q.id === quest) ?? questById(quest);
const cast = (quest: string, party: PartyHero[], seed: number) => castQuest(written(quest), party, seed);
const lies = (s: ReturnType<typeof cast>, id: FindId) => s.prize === id || s.chests.some((c) => c.finds?.includes(id));
const holding = (cls: HeroClass, ...ids: FindId[]): PartyHero[] => {
  const party = freshParty();
  party.find((h) => h.cls === cls)!.finds.spare.push(...ids);
  return party;
};

/** Runs engine functions on `s` itself. */
const on = (s: GameState, fn: (ctx: Ctx) => void) => fn(ctxOf(s));

/** A quiet board where a hero wears a find. */
function wears(cls: HeroClass, ...ids: FindId[]): GameState {
  const s = calm();
  on(s, (ctx) => {
    for (const id of ids) {
      gainFind(ctx, cls, id);
      if (!Object.values(hero(s, cls).finds.worn).includes(id)) wearFind(ctx, cls, id);
    }
  });
  expect(Object.values(hero(s, cls).finds.worn)).toEqual(expect.arrayContaining(ids));
  return s;
}

describe('the tables', () => {
  const bad = (p: Powers, keys: Array<keyof Powers>) => keys.filter((k) => k in p);

  it('a relic wakes nothing that a fight cannot take in its stride, and has its words', () => {
    for (const id of RELIC_IDS) {
      const { wakes, deed, n }: Relic = RELICS[id];
      expect(FINDS[id].kind, id).not.toBe('use');
      expect(bad(wakes, ['body', 'mind', 'mana', 'saver']), id).toEqual([]);
      for (const l of LANGS) for (const k of [`tale.woke.${id}`, `relic.deed.${deed}`]) expect(t(k, { n }, l), k).not.toBe(k);
    }
  });

  it('every relic and every find of the highest grade has a legend of a line or two', () => {
    const told = FIND_IDS.filter((id) => gradeOf(id) === 5);
    expect(told).toHaveLength(25);
    for (const id of new Set([...told, ...RELIC_IDS])) {
      for (const l of LANGS) {
        const text = t(`legend.${id}`, undefined, l);
        expect(text, id).not.toBe(`legend.${id}`);
        expect(text.length, id).toBeLessThan(190);
      }
    }
  });

  it('a set is two or three finds that can be worn at once, each in no other', () => {
    const all = SET_IDS.flatMap((id) => [...setRule(id).pieces]);
    expect(new Set(all).size).toBe(all.length);
    expect(SET_IDS.filter((id) => setRule(id).shared).length).toBeGreaterThanOrEqual(2);
    for (const id of SET_IDS) {
      const { pieces, two, three, shared } = setRule(id);
      expect([2, 3], id).toContain(pieces.length);
      expect(Boolean(three), id).toBe(pieces.length === 3);
      expect(bad({ ...two, ...three }, ['body', 'mind', 'saver', ...(shared ? (['mana'] as const) : [])]), id).toEqual([]);
      // one hero for a set of one hero; a shared one can be worn by the company
      if (!shared) {
        expect(new Set(pieces.map((p) => slotOf(FINDS[p]))).size, id).toBe(pieces.length);
        expect(freshParty().some((h) => pieces.every((p) => wearable(h.cls, p))), id).toBe(true);
      }
      for (const l of LANGS) expect(t(`set.${id}.name`, undefined, l)).not.toMatch(/^set\./);
    }
  });
});

describe('where they lie', () => {
  it.each(HOMES)('%s holds %s, and somebody tells of it', (quest, id) => {
    expect(relicIn(quest)).toBe(id);
    for (const seed of [1, 2, 3]) expect(lies(cast(quest, freshParty(), seed), id)).toBe(true);
    const { teller } = RELICS[id as keyof typeof RELICS];
    const said = REGIONS[REGION_IDS.find((r) => (LAND_RELICS[r] as readonly string[]).includes(id))!].talks as Partial<Record<string, TalkNode[]>>;
    expect(said[teller]!.some((n) => n.replies.some((r) => r.facts?.includes(`heard:${teller}.relic.${id}`)))).toBe(true);
    expect(said[teller]!.some((n) => n.id === `relic.${id}`)).toBe(true);
  });

  it.each(HOMES)('%s holds something else for a company that has %s', (quest, id) => {
    const s = cast(quest, holding('ranger', id), 1);
    expect(lies(s, id)).toBe(false);
    if (written(quest).prize) expect(s.prize).toBeTruthy();
    else expect(s.chests.flatMap((c) => c.finds ?? []).length).toBeGreaterThan(0);
  });

  it('new foes in the vale still guard it, for who missed it', () => {
    expect(lies(cast('vale.crown@5+', freshParty(), 1), 'moonhowl_medal')).toBe(true);
    expect(lies(cast('vale.barrow@5+', freshParty(), 1), 'unblinking_ring')).toBe(true);
  });

  it('no draw and no trader gives a second one', () => {
    const c = { ...newCampaign(), party: holding('ranger', ...RELIC_IDS) };
    const luck = leanOf(c.party);
    for (let d = 0; d <= 9; d++) expect(tableFor(findTable(d), luck).filter(([id]) => id in RELICS)).toEqual([]);
    for (let visit = 0; visit < 40; visit++)
      for (const trader of ['smith', 'jeweller', 'scribe', 'peddler'] as const)
        for (const o of campStock({ ...c, market: { visit, sold: [] } }, trader, 5)) expect('find' in o.goods && o.goods.find in RELICS).toBe(false);
  });

  it('the lands’ own lie in one place each: no draw gives even the first', () => {
    const own = RELIC_IDS.filter((id) => !LAND_RELICS.vale.includes(id));
    expect(own).toHaveLength(12);
    for (let d = 0; d <= 9; d++) expect(findTable(d).filter(([id]) => (own as string[]).includes(id))).toEqual([]);
    for (const r of REGION_IDS) expect(REGIONS[r].leads.filter((l) => l.id.startsWith('relic.')).map((l) => l.id.slice(6)), r).toEqual(LAND_RELICS[r]);
  });

  it('a clue stands in the logbook until the relic is in the bags', () => {
    const c = newCampaign();
    const told = withWorld(c, { ...worldOf(c), facts: ['heard:keeper.relic.oathblade'] });
    expect(logbookOf(told).leads).toMatchObject([{ id: 'relic.oathblade', who: 'keeper', struck: false }]);
    expect(logbookOf({ ...told, party: holding('ranger', 'oathblade') }).leads).toMatchObject([{ struck: true }]);
  });

  let party = freshParty();
  it('they are told of one at a time, once their quest can be reached, and never one the company has', () => {
    const asked = (...facts: string[]) => {
      const c = { ...newCampaign(), party, completed: ['ashgate', 'lanterns'] };
      const s = createGame(questById(boardId(c, 'lastlight')), c.party, 1, { facts: ['met:keeper', 'won:ashgate', 'won:lanterns', ...facts] });
      return replies(TALKS.keeper.find((n) => n.id === 'bowls')!, talkFacts(s)).filter((r) => r.id === 'relic').map((r) => r.to);
    };
    expect(asked()).toEqual(['relic.watchmans_helm']);
    expect(asked('heard:keeper.relic.watchmans_helm')).toEqual(['relic.oathblade']);
    expect(asked('heard:keeper.relic.watchmans_helm', 'heard:keeper.relic.oathblade')).toEqual(['relic.bellbreaker']);
    expect(asked('heard:keeper.relic.watchmans_helm', 'heard:keeper.relic.oathblade', 'heard:keeper.relic.bellbreaker')).toEqual([]);
    party = holding('ranger', 'watchmans_helm', 'oathblade');
    expect(asked()).toEqual(['relic.bellbreaker']);
  });

  it('in a later campaign the company keeps its relics, with their deeds, and finds another thing in their place', () => {
    const first: Campaign = { ...newCampaign(), party: holding('ranger', ...RELIC_IDS), completed: QUESTS.map((q) => q.id) };
    first.party.find((h) => h.cls === 'ranger')!.finds.deeds = { yewsong: RELICS.yewsong.n, oathblade: 1 };
    const w = worldOf(first);
    const again = beginAgain(withWorld(first, { ...w, facts: [...w.facts, 'ledger:burned'] }), [], 9);
    expect(cycleOf(again)).toBe(2);
    expect(again.party.find((h) => h.cls === 'ranger')!.finds.deeds).toEqual({ yewsong: RELICS.yewsong.n, oathblade: 1 });
    for (const id of RELIC_IDS) {
      const home = HOMES.find(([, x]) => x === id)![0];
      for (let seed = 1; seed <= 6; seed++) {
        const s = createGame(written(home), again.party, seed, { cycle: 2 });
        const there = [...s.chests.flatMap((ch) => ch.finds ?? []), ...(s.prize ? [s.prize] : [])];
        expect(there.length, id).toBeGreaterThan(0);
        expect(there.some((x) => isRelic(x)), id).toBe(false);
      }
    }
  });
});

describe('the deeds', () => {
  const count = (s: GameState, ev: GameEvent[]) => {
    const ctx = { ...ctxOf(s), ev: [...ev] };
    countDeeds(ctx);
    return ctx.ev.slice(ev.length);
  };
  const progress = (s: GameState, cls: HeroClass, id: FindId) => hero(s, cls).finds.deeds?.[id] ?? 0;
  const fell = (by: HeroClass, foe: string, more: object = {}): GameEvent => ({ t: 'death', who: { kind: 'monster', id: foe }, by, ...more }) as GameEvent;

  it('count for the hero who wears the relic, and for nobody else', () => {
    const s = wears('ranger', 'yewsong');
    const foe = s.monsters[0].id;
    count(s, [fell('sellsword', foe)]);
    expect(progress(s, 'ranger', 'yewsong')).toBe(0);
    count(s, [fell('ranger', foe)]);
    expect(progress(s, 'ranger', 'yewsong')).toBe(1);
    on(s, (ctx) => shedFind(ctx, 'ranger', 'weapon'));
    count(s, [fell('ranger', foe)]);
    expect(progress(s, 'ranger', 'yewsong')).toBe(1);
  });

  it('wake the relic once, and its power is at work from then on', () => {
    const s = wears('ranger', 'yewsong');
    hero(s, 'ranger').finds.deeds = { yewsong: RELICS.yewsong.n - 1 };
    expect(findSum(hero(s, 'ranger'), 'aim')).toBe(0);
    const ev = count(s, [fell('ranger', s.monsters[0].id), fell('ranger', s.monsters[1].id)]);
    expect(ev).toEqual([{ t: 'relicWake', hero: 'ranger', id: 'yewsong' }]);
    expect(isAwake(hero(s, 'ranger'), 'yewsong')).toBe(true);
    expect(findSum(hero(s, 'ranger'), 'aim')).toBe(1);
    expect(count(s, [fell('ranger', s.monsters[0].id)])).toEqual([]);
  });

  it('each kind knows its own', () => {
    const one = (cls: HeroClass, id: FindId, setup: (s: GameState, foe: string) => GameEvent[], n = 1) => {
      const s = wears(cls, id);
      const foe = revive(s, s.monsters[0].id, 2, 2);
      count(s, setup(s, foe.id));
      expect(progress(s, cls, id), id).toBe(n);
    };
    const type = (s: GameState, id: string, t: string) => Object.assign(s.monsters.find((m) => m.id === id)!, { type: t, boss: false });
    one('sellsword', 'oathblade', (s, f) => ((hero(s, 'sellsword').body = 1), [fell('sellsword', f)]));
    one('sellsword', 'oathblade', (_, f) => [fell('sellsword', f)], 0);
    one('sellsword', 'bellbreaker', (s, f) => (type(s, f, 'skeleton'), [fell('sellsword', f)]));
    one('sellsword', 'bellbreaker', (s, f) => (type(s, f, 'goblin'), [fell('sellsword', f)]), 0);
    one('sellsword', 'hellvein_blade', (s, f) => (Object.assign(type(s, f, 'goblin'), { boss: true }), [fell('sellsword', f)]));
    one('sellsword', 'hellvein_blade', (s, f) => (type(s, f, 'goblin'), [fell('sellsword', f)]), 0);
    one('ranger', 'threethroat', (_, f) => [fell('ranger', f, { streak: 2 }), fell('ranger', f, { streak: 3 })]);
    one('sellsword', 'moonhowl_medal', (s, f) => (place(s, 'ranger', 3, 3), place(s, 'sellsword', 1, 2), [fell('sellsword', f)]));
    one('sellsword', 'kindred_tear', () => [{ t: 'raise', hero: 'ranger', by: 'sellsword', body: 1, x: 1, y: 1 }]);
  });

  it('those who come home are counted when the quest is won', () => {
    const s = wears('sellsword', 'watchmans_helm');
    const ctx = ctxOf(s);
    win(ctx);
    expect(s.phase).toBe('won');
    countDeeds(ctx);
    expect(progress(s, 'sellsword', 'watchmans_helm')).toBe(4);
  });

  it('are counted by the engine itself, in the step they are done', () => {
    const s = wears('ranger', 'yewsong');
    hero(s, 'ranger').finds.deeds = { yewsong: RELICS.yewsong.n - 1 };
    const foe = revive(s, s.monsters[0].id).id;
    const r = run(s, (ctx) => slay(ctx, ctx.s.monsters.find((m) => m.id === foe)!, 'ranger', false));
    expect(of(r.events, 'relicWake')).toEqual([{ t: 'relicWake', hero: 'ranger', id: 'yewsong' }]);
    expect(isAwake(hero(r.state, 'ranger'), 'yewsong')).toBe(true);
  });

  it('stay with the relic from hand to hand, and through the bags; a sale forgets them', () => {
    const s = wears('ranger', 'yewsong');
    hero(s, 'ranger').finds.deeds = { yewsong: 7 };
    on(s, (ctx) => {
      place(s, 'ranger', 2, 2);
      place(s, 'sellsword', 2, 3);
      expect(shedFind(ctx, 'ranger', 'weapon')).toBeNull();
      expect(giveFind(ctx, 'ranger', 'sellsword', 'yewsong')).toBeNull();
    });
    expect(hero(s, 'ranger').finds.deeds).toBeUndefined();
    expect(progress(s, 'sellsword', 'yewsong')).toBe(7);

    let c: Campaign = { ...newCampaign(), party: holding('sellsword', 'oathblade') };
    c.party.find((h) => h.cls === 'sellsword')!.finds.deeds = { oathblade: 3 };
    c = campWear(campGive(c, 'sellsword', 'ranger', 'oathblade'), 'ranger', 'oathblade');
    const ranger = c.party.find((h) => h.cls === 'ranger')!;
    expect(isAwake(ranger, 'oathblade')).toBe(true);
    const h = holding('ranger', 'oathblade').find((x) => x.cls === 'ranger')!;
    h.finds.deeds = { oathblade: 3 };
    sellGoods(h, 'smith', { find: 'oathblade' });
    expect(h.finds.deeds).toBeUndefined();
  });

  it('come home with the company, and the logbook writes of a relic that woke', () => {
    const c = newCampaign();
    const s = createGame(questById('ashgate'), c.party, 1);
    const h = hero(s, 'ranger');
    stowFind(h, 'yewsong');
    h.finds.deeds = { yewsong: RELICS.yewsong.n };
    const after = finishQuest(c, { ...s, phase: 'won' }, 0);
    expect(wokenSince(c.party, after.party)).toEqual([{ id: 'yewsong', hero: 'ranger', worn: false }]);
    expect(wokenSince(after.party, after.party)).toEqual([]);
    const log = noted(after);
    expect(logbookOf(log).tales.map((x) => x.id)).toContain('woke:yewsong');
    // sold since: it is still written
    expect(logbookOf({ ...log, party: freshParty() }).tales.map((x) => x.id)).toContain('woke:yewsong');
  });
});

describe('the sets', () => {
  const total = (h: Parameters<typeof activePowers>[0], set: string) => activePowers(h).filter((p) => p.id === set).length;

  it('give one bonus with two pieces, both with three, and nothing with one', () => {
    for (const [n, k] of [[1, 0], [2, 1], [3, 2]]) {
      const pieces = setRule('night_watch').pieces.slice(0, n) as FindId[];
      expect(total(hero(wears('sellsword', ...pieces), 'sellsword'), 'night_watch')).toBe(k);
    }
  });

  it('a shared one counts what companions wear, only for who wears a piece, and only while it is worn', () => {
    const s = wears('sellsword', 'kindred_tear');
    on(s, (ctx) => {
      gainFind(ctx, 'ranger', 'vowkeeper_medal');
      if (!hero(s, 'ranger').finds.worn.amulet) wearFind(ctx, 'ranger', 'vowkeeper_medal');
    });
    const active = () => s.heroes.map((h) => total(h, 'sworn_kin'));
    expect(active().reduce((a, b) => a + b)).toBe(2);
    expect(total(hero(s, 'arcanist'), 'sworn_kin')).toBe(0);
    on(s, (ctx) => shedFind(ctx, 'ranger', 'amulet'));
    expect(active().reduce((a, b) => a + b)).toBe(0);
  });

  it('are known at the start of a quest and at the camp', () => {
    let c: Campaign = { ...newCampaign(), party: holding('sellsword', 'kindred_tear', 'vowkeeper_medal') };
    c = campWear(campWear(campGive(c, 'sellsword', 'ranger', 'vowkeeper_medal'), 'ranger', 'vowkeeper_medal'), 'sellsword', 'kindred_tear');
    expect(c.party.map((h) => total(h, 'sworn_kin')).filter(Boolean)).toEqual([1, 1]);
    const party = structuredClone(c.party);
    for (const h of party) delete h.finds.kin;
    const s = createGame(questById('lanterns'), party, 1);
    expect(s.heroes.map((h) => total(h, 'sworn_kin')).filter(Boolean)).toEqual([1, 1]);
    for (const h of s.heroes) delete h.finds.kin;
    startFinds(s.heroes);
    expect(s.heroes.map((h) => total(h, 'sworn_kin')).filter(Boolean)).toEqual([1, 1]);
  });

  it('their bonus and a woken power are gained or lost in the comparison, and are worth something', () => {
    const [h] = holding('sellsword').filter((x) => x.cls === 'sellsword');
    h.finds = { worn: { weapon: 'oathblade', offhand: 'duellists_targe' }, spare: ['bellbreaker'], pack: [], deeds: { oathblade: 3 } };
    const change = wornChange(h, { find: 'bellbreaker' })!;
    expect(change.lost.map(([k]) => k)).toEqual(expect.arrayContaining(['solo', 'feast']));
    const asleep = { ...h, finds: { ...h.finds, deeds: undefined } };
    expect(worth(h)).toBeGreaterThan(worth(asleep));
    const alone = { ...h, finds: { ...h.finds, worn: { weapon: h.finds.worn.weapon } } };
    const plain = { ...h, finds: { ...h.finds, worn: { offhand: h.finds.worn.offhand } } };
    const none = { ...h, finds: { ...h.finds, worn: {} } };
    expect(worth(h) - worth(none)).toBeGreaterThan(worth(alone) - worth(none) + worth(plain) - worth(none));
  });
});

describe('luck', () => {
  it('leans toward the missing pieces of a set begun, as far as the depth holds them, and no further', () => {
    for (const set of SET_IDS)
      for (let depth = 0; depth <= 9; depth++) {
        const [first, ...missing] = setRule(set).pieces;
        const luck = leanOf(holding('sellsword', first));
        expect([...luck.toward].sort()).toEqual([...missing].sort());
        const table = findTable(depth);
        const leaning = tableFor(table, luck);
        const share = (rows: typeof table) => rows.filter(([id]) => missing.includes(id)).reduce((n, [, w]) => n + w, 0) / rows.reduce((n, [, w]) => n + w, 0);
        if (!share(table)) expect(share(leaning)).toBe(0);
        else expect(share(leaning)).toBeCloseTo(Math.max(FIND_LOOT.set, share(table)), 1);
        // whole numbers, and nothing new in it
        expect(leaning.every(([, w]) => Number.isInteger(w))).toBe(true);
        expect(leaning.every(([id]) => table.some(([k]) => k === id))).toBe(true);
      }
  });

  it('a company with no set begun draws as before', () => {
    expect(tableFor(findTable(4), leanOf(freshParty()))).toEqual(findTable(4));
  });
});

describe('the bot', () => {
  it('puts on two pieces that are only worth it together, and stops there', () => {
    let c: Campaign = { ...newCampaign(), party: holding('sellsword', 'kindred_tear', 'vowkeeper_medal') };
    for (let w = bestWear(c.party), k = 0; w && k < 6; w = bestWear(c.party), k++) c = campWear(campGive(c, w.from, w.to, w.find), w.to, w.find);
    const { party } = c;
    expect(party.filter((h) => h.finds.worn.amulet)).toHaveLength(2);
    expect(bestWear(party)).toBeNull();
  });

  it('keeps a relic and a set begun', () => {
    const h = holding('sellsword', 'oathblade', 'duellists_targe', 'sentrys_bill').find((x) => x.cls === 'sellsword')!;
    h.finds.worn = { weapon: 'threefold_doom' };
    const sold = useless(h).flatMap((g) => ('find' in g ? [g.find] : []));
    expect(sold).not.toContain('oathblade');
    expect(sold).not.toContain('duellists_targe');
    expect(setOf('sentrys_bill')).toBe('night_watch');
  });
});
