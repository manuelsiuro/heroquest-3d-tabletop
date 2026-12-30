// Damaged, partial and hand-edited saves; two tabs; storage that is full or blocked.
import { beforeEach, describe, expect, it } from 'vitest';
import { QUEST_GEN, questById, QUESTS } from '../src/content/quests';
import { campDepth, companyGold, finishQuest, learners, newCampaign, type Campaign } from '../src/engine/campaign';
import { wayTo } from '../src/engine/vale';
import { worldOf } from '../src/engine/journey';
import { campStock, sellable } from '../src/engine/market';
import { linkSets } from '../src/engine/finds/sets';
import { heroSpeed } from '../src/engine/stats';
import { step } from '../src/engine/reducer';
import { heroSpells } from '../src/engine/spells';
import { createGame } from '../src/engine/state';
import type { GameState } from '../src/engine/types';
import { kindsIn, loadBook, slainIn } from '../src/game/book';
import { mendCampaign, mendGame, soundGame } from '../src/game/saveCheck';
import { mergeSettings } from '../src/game/settings';
import { rng } from '../src/lib/math';
import { kitFor } from '../bot/bot';
import { memoryStorage } from './helpers';
import { randomAction } from '../bot/fuzz';
import { saveModules } from './saveModules';

const st = await saveModules();

let mem: Map<string, string>;
beforeEach(() => {
  mem = memoryStorage();
});

const campaign = (n: number): Campaign => {
  const party = kitFor(n, n);
  linkSets(party);
  const c = { ...newCampaign(), started: 5, party, completed: QUESTS.slice(0, n).map((q) => q.id) };
  return JSON.parse(JSON.stringify({ ...c, world: { ...worldOf(c), at: 'mill' } })) as Campaign;
};
const game = (id: string, n = 5): GameState => JSON.parse(JSON.stringify(createGame(questById(id), kitFor(n, n), n))) as GameState;
const IDS = ['cartographer', 'throne', 'delve-long-2-0-5', 'vale.burners@5', 'vale.alderwick@4', 'wild.peaks@3.7'];

/** What the screens between quests ask of a campaign. */
function useCampaign(c: Campaign) {
  campDepth(c);
  learners(c);
  expect(Number.isFinite(companyGold(c))).toBe(true);
  for (const h of c.party) sellable(h);
  campStock(c, 'peddler', 1);
  wayTo(worldOf(c), 'alderwick');
  const s = createGame(questById('lanterns'), c.party, 3);
  for (const h of s.heroes) expect(Number.isFinite(heroSpeed(h) + heroSpells(h).length)).toBe(true);
  finishQuest(c, { ...s, phase: 'won' }, 100);
}

/** One random thing inside `v` is lost, emptied or replaced; says which. */
function damage(v: object, r: () => number): string {
  let at = v as Record<string, unknown>;
  let path = '';
  for (;;) {
    const keys = Object.keys(at);
    const k = keys[Math.floor(r() * keys.length)];
    if (k === undefined) return path;
    path += `.${k}`;
    const x = at[k];
    if (x !== null && typeof x === 'object' && Object.keys(x).length && r() < 0.75) {
      at = x as Record<string, unknown>;
      continue;
    }
    const how = Math.floor(r() * 6);
    if (how === 0) delete at[k];
    else at[k] = [null, 'junk', -5, {}, []][how - 1];
    return `${path} (${how})`;
  }
}

describe('a damaged save', () => {
  it('a sound campaign and a sound game are taken as they are', () => {
    for (let n = 0; n <= 10; n++) expect(mendCampaign(campaign(n))).toEqual(campaign(n));
    for (const id of IDS) {
      const s = game(id);
      expect(soundGame(s), id).toBe(true);
      st.saveQuest({ state: s, log: [], savedAt: 1 });
      expect(st.loadQuest()?.state).toEqual(s);
    }
  });

  it('a campaign from before the belt, or with unknown goods, goes on without them', () => {
    const c = campaign(6);
    const [a, b] = c.party as unknown as Array<Record<string, unknown>>;
    delete a.belt;
    delete (c as Partial<Campaign>).market;
    a.trinket = 'crown_of_nothing';
    (b.finds as { spare: string[] }).spare.push('sword_from_the_future');
    c.completed.push('no_such_quest');
    st.saveCampaign(c);
    const back = st.loadCampaign()!;
    useCampaign(back);
    expect(back.party[0].belt).toEqual({});
    expect(back.party[0].gold).toBe(a.gold);
    expect(back.completed).toEqual(campaign(6).completed);
  });

  it('whatever is broken in a campaign, the camp opens or there is no campaign', () => {
    const r = rng(71);
    for (let k = 0; k < 600; k++) {
      const c = campaign(1 + (k % 9));
      const what = damage(c, r);
      const back = mendCampaign(c);
      if (back)
        try {
          useCampaign(back);
        } catch (e) {
          throw new Error(`${what}: ${(e as Error).stack}`);
        }
    }
  });

  it('whatever is broken in a game, it goes on or there is no game', () => {
    const r = rng(72);
    let taken = 0;
    for (let k = 0; k < 400; k++) {
      const s = game(IDS[k % IDS.length], 1 + (k % 9));
      const what = damage(s, r);
      mem.set(st.KEYS.quest, JSON.stringify({ state: s, log: [], savedAt: 1, delveGen: 4, wildGen: 1, questGen: QUEST_GEN }));
      let on = st.loadQuest()?.state;
      if (!on) continue;
      taken++;
      try {
        for (let i = 0; i < 12 && on.phase === 'heroes'; i++) on = step(on, randomAction(on, r)!).state;
      } catch (e) {
        throw new Error(`${what}: ${(e as Error).stack}`);
      }
    }
    expect(taken).toBeGreaterThan(50);
  });

  it('a game that is only a shell, or of an unknown quest, is no game, and the campaign stays', () => {
    st.saveCampaign(campaign(3));
    for (const state of [{ v: 2, questId: 'lanterns' }, { ...game('lanterns'), questId: 'gone' }, { ...game('lanterns'), explored: [1] }, null]) {
      mem.set(st.KEYS.quest, JSON.stringify({ state, log: [], savedAt: 1, questGen: QUEST_GEN }));
      expect(st.loadQuest()).toBeNull();
    }
    expect(st.loadCampaign()).toEqual(campaign(3));
  });

  it('a book with junk in it keeps the rest', () => {
    mem.set(st.KEYS.book, JSON.stringify({ foes: { goblin: 3, nobody: 4, orc: 'many' }, finds: ['nothing', 7, 'oathblade'], quests: { lanterns: { wins: 2 }, ashgate: null }, days: { today: 5 }, bosses: -1 }));
    const b = loadBook();
    expect(b).toMatchObject({ foes: { goblin: 3 }, quests: { lanterns: { wins: 2 } }, days: {}, bosses: 0 });
    expect([kindsIn(b), slainIn(b)]).toEqual([1, 3]);
  });

  it('a volume stays between silence and full', () => {
    expect(mergeSettings({ music: 40, sfx: -3 })).toMatchObject({ music: 1, sfx: 0 });
  });

  it('a quest whose board has changed since is dropped, and the campaign stays', () => {
    st.saveCampaign(campaign(3));
    mem.set(st.KEYS.quest, JSON.stringify({ state: game('lanterns'), log: [], savedAt: 1, questGen: QUEST_GEN - 1 }));
    expect(st.loadQuest()).toBeNull();
    mem.set(st.KEYS.quest, JSON.stringify({ state: game('lanterns'), log: [], savedAt: 1 }));
    expect(st.loadQuest()).toBeNull();
    expect(st.loadCampaign()).toEqual(campaign(3));
  });

  it('a chronicle keeps only the lines that can be read', () => {
    const good = { id: 1, round: 1, text: { k: 'log.round', p: { n: 1 } }, tone: 'info' };
    const log = [good, { ...good, id: 2, text: null }, { ...good, id: 3, text: { p: {} } }, null];
    mem.set(st.KEYS.quest, JSON.stringify({ state: game('ashgate'), savedAt: 1, log, questGen: QUEST_GEN }));
    expect(st.loadQuest()!.log).toEqual([good]);
  });
});

describe('the relics and sets of a save', () => {
  it('an old campaign has no deeds, and its shared sets work from the first look', () => {
    const c = JSON.parse(JSON.stringify(newCampaign()));
    c.party[0].finds.worn = { amulet: 'kindred_tear' };
    c.party[1].finds.worn = { amulet: 'vowkeeper_medal' };
    const m = mendCampaign(c)!;
    expect(m.party[0].finds).toMatchObject({ kin: ['vowkeeper_medal'] });
    expect(m.party[1].finds).toMatchObject({ kin: ['kindred_tear'] });
    expect(m.party.some((h) => 'deeds' in h.finds)).toBe(false);
    expect(mendCampaign(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });

  it('deeds that make no sense are dropped or held to what is needed', () => {
    const c = JSON.parse(JSON.stringify(newCampaign()));
    c.party[0].finds = { worn: {}, spare: ['oathblade', 'bellbreaker', 'yewsong'], pack: [], deeds: { oathblade: 99, bellbreaker: 'x', yewsong: 2.6, threethroat: 2, spoon: 1 }, kin: 'no' };
    expect(mendCampaign(c)!.party[0].finds).toMatchObject({ deeds: { oathblade: 3, yewsong: 2 } });
    expect(mendCampaign(c)!.party[0].finds.kin).toBeUndefined();
  });

  it('a quest under way from before them goes on', () => {
    const s = game('lanterns');
    for (const h of s.heroes) delete h.finds.kin;
    expect(soundGame(s)).toBe(true);
    expect(step(s, { a: 'roll' }).error).toBeUndefined();
    // the pieces of a shared set worn in it count from then on
    for (const h of s.heroes) h.finds.worn = {};
    s.heroes[0].finds.worn = { amulet: 'kindred_tear' };
    s.heroes[1].finds.worn = { amulet: 'vowkeeper_medal' };
    expect(mendGame(s).heroes.map((h) => h.finds.kin)).toEqual([['vowkeeper_medal'], ['kindred_tear'], ['kindred_tear', 'vowkeeper_medal'], ['kindred_tear', 'vowkeeper_medal']]);
  });
});

describe('two tabs', () => {
  it('a tab goes on writing to its own slot when another tab changes the slot', () => {
    st.setActiveSlot(0);
    st.saveCampaign(campaign(2));
    // the other tab picks the second slot, where another company waits
    mem.set(st.slotKeys(1).campaign, JSON.stringify(campaign(7)));
    mem.set(st.KEYS.activeSlot, '1');
    st.saveCampaign(campaign(3));
    expect(st.loadCampaign(1)).toEqual(campaign(7));
    expect(st.loadCampaign(0)).toEqual(campaign(3));
  });
});

describe('a storage that refuses', () => {
  const exported = () => JSON.stringify({ version: st.SAVE_VERSION, campaign: campaign(8), quest: { state: game('throne'), log: [], savedAt: 1 }, book: { bosses: 9 }, settings: { muted: true } });

  it('an import that does not fit changes nothing and says so', () => {
    st.saveCampaign(campaign(2));
    st.saveQuest({ state: game('lanterns'), log: [], savedAt: 1 });
    const before = new Map(mem);
    const set = localStorage.setItem;
    localStorage.setItem = (k, v) => {
      if (k === st.KEYS.book) throw new Error('QuotaExceededError');
      set(k, v);
    };
    expect(st.importSaveData(exported())).toBe('full');
    expect(new Map(mem)).toEqual(before);
    // nor when the campaign itself cannot be written any more
    localStorage.setItem = (k, v) => {
      if (k === st.KEYS.campaign) throw new Error('QuotaExceededError');
      set(k, v);
    };
    expect(st.importSaveData(exported())).toBe('full');
    expect(new Map(mem)).toEqual(before);
    localStorage.setItem = set;
    expect(st.importSaveData(exported())).toBe('ok');
    expect(st.loadCampaign()).toEqual(campaign(8));
  });

  it('what an import replaced goes back even when all of it beside what came would not fit', () => {
    const size = () => [...mem].reduce((n, [k, v]) => n + k.length + v.length, 0);
    const long = (by: number) => ({ note: 'x'.repeat(by) });
    // (a company with much to tell, a short quest and an empty book: the file has them the other way round)
    st.saveCampaign({ ...campaign(2), ...long(5000) });
    st.saveQuest({ state: game('lanterns'), log: [], savedAt: 1 });
    const before = new Map(mem);
    const file = JSON.stringify({ version: st.SAVE_VERSION, campaign: campaign(2), quest: { ...st.marked({ state: game('lanterns'), log: [], savedAt: 1 }), ...long(5000) }, book: long(5000), settings: long(1e6) });
    const room = size() + 5500;
    const set = localStorage.setItem;
    localStorage.setItem = (k, v) => {
      if (size() - (mem.get(k)?.length ?? -k.length) + v.length > room) throw new Error('QuotaExceededError');
      set(k, v);
    };
    expect(st.importSaveData(file)).toBe('full');
    expect(new Map(mem)).toEqual(before);
    localStorage.setItem = set;
  });

  it('starting over takes a damaged scenario too, and a chapter left without its run', () => {
    mem.set(`${st.KEYS.scenario}one`, '{broken');
    mem.set(`${st.KEYS.scenarioQuest}two`, '{}');
    st.resetProgress();
    expect(st.scenarioKeys()).toEqual([]);
  });

  it('with no storage at all the player is told, once', () => {
    let told = 0;
    const off = st.onStorageError(() => told++);
    (globalThis as { localStorage?: unknown }).localStorage = undefined;
    expect(st.saveCampaign(campaign(1))).toBe(false);
    st.saveCampaign(campaign(1));
    off();
    expect(told).toBe(1);
  });

  it('a file that is no save is refused', () => {
    for (const raw of ['null', '[]', '3', '"x"', '{', JSON.stringify({ version: st.SAVE_VERSION, campaign: 'x' }), JSON.stringify({ version: st.SAVE_VERSION, campaign: { v: 2, party: [{}], completed: [] } })]) expect(st.importSaveData(raw), raw).toBe('broken');
  });
});
