// A quest over is written down at once, and two tabs that play one slot never write over each other unasked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { questById } from '../src/content/quests';
import { newCampaign, type Campaign } from '../src/engine/campaign';
import { createGame, freshParty } from '../src/engine/state';
import { newTally } from '../src/engine/tally';
import type { GameState } from '../src/engine/types';
import { memoryStorage } from './helpers';
import { saveModules, type SaveModules } from './saveModules';

type Tab = SaveModules;
let mem: Map<string, string>;
/** What hears a change of the storage: the listeners each tab's window has. */
let windows: Map<string, (e: unknown) => void>[];

/** One browser tab: its own copy of the storage module over the same storage. */
async function tab(): Promise<Tab> {
  vi.resetModules();
  const mine = new Map<string, (e: unknown) => void>();
  windows.push(mine);
  vi.stubGlobal('window', { addEventListener: (t: string, f: (e: unknown) => void) => mine.set(t, f), removeEventListener: (t: string) => mine.delete(t) });
  const st = await saveModules();
  st.onOtherTab(() => void told.set(st, (told.get(st) ?? 0) + 1));
  st.loadCampaign();
  st.loadQuest();
  return st;
}
let told: Map<Tab, number>;

beforeEach(() => {
  mem = memoryStorage();
  windows = [];
  told = new Map();
});
afterEach(() => vi.unstubAllGlobals());

const camp = (gold: number): Campaign => ({ ...newCampaign(), started: 1, party: freshParty().map((h) => ({ ...h, gold })) });
const goldOf = (c: Campaign | null) => c?.party[0].gold;
const game = (round: number, id = 'lanterns'): GameState => ({ ...createGame(questById(id), freshParty(), 1), round });
const save = (round: number) => ({ state: game(round), log: [], savedAt: round });

describe('two tabs on one slot', () => {
  it('the tab left behind is told, and holds its writes back', async () => {
    const [a, b] = [await tab(), await tab()];
    a.saveQuest(save(2));
    a.saveQuest(save(3));
    expect(b.saveQuest(save(1))).toBe(false);
    b.clearQuest();
    expect(b.saveCampaign(camp(5))).toBe(true);
    expect(told.get(b)).toBe(2);
    expect(told.get(a)).toBeUndefined();
    expect(b.questUnderWay()?.round).toBe(3);
    // the one ahead plays on
    expect(a.saveQuest(save(4))).toBe(true);
  });

  it('the browser’s own notice is enough, and a change of another slot is none', async () => {
    const [a, b] = [await tab(), await tab()];
    const [, heard] = windows;
    a.saveCampaign(camp(1), 2);
    heard.get('storage')!({ key: a.slotKeys(2).campaign });
    expect(told.get(b)).toBeUndefined();
    a.saveCampaign(camp(1));
    heard.get('storage')!({ key: a.KEYS.campaign });
    expect(told.get(b)).toBe(1);
  });

  it('the player keeps either', async () => {
    const [a, b] = [await tab(), await tab()];
    a.saveCampaign(camp(10));
    a.saveQuest(save(5));
    b.saveCampaign(camp(20));
    b.saveQuest(save(2));
    // the other tab's
    expect(goldOf(b.takeTheirs())).toBe(10);
    expect(b.loadQuest()?.state.round).toBe(5);
    expect(b.saveQuest(save(6))).toBe(true);
    // its own: what was held back is written now
    expect(a.saveQuest(save(9))).toBe(false);
    a.keepOurs();
    expect(a.loadQuest()?.state.round).toBe(9);
    expect(b.saveQuest(save(7))).toBe(false);
  });

  it('a tab’s own progress that does not fit leaves the other’s stored, and is not forgotten', async () => {
    const [a, b] = [await tab(), await tab()];
    a.saveQuest(save(5));
    b.saveQuest(save(2));
    const set = localStorage.setItem;
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    let warned = 0;
    b.onStorageError(() => warned++);
    b.keepOurs();
    expect(warned).toBe(1);
    expect(a.readQuest(a.KEYS.quest)?.state.round).toBe(5);
    localStorage.setItem = set;
    b.keepOurs();
    expect(b.loadQuest()?.state.round).toBe(2);
  });

  it('a quest dropped in the other tab does not come back', async () => {
    const a = await tab();
    a.saveQuest(save(2));
    const b = await tab();
    a.clearQuest();
    expect(b.saveQuest(save(3))).toBe(false);
    expect(mem.has(b.KEYS.quest)).toBe(false);
  });

  it('starting over, another slot and an import are the player’s own choice', async () => {
    const [a, b] = [await tab(), await tab()];
    a.saveCampaign(camp(3));
    a.saveQuest(save(3));
    expect(b.importSaveData(JSON.stringify({ version: b.SAVE_VERSION, campaign: camp(8), quest: null }))).toBe('ok');
    expect(goldOf(b.loadCampaign())).toBe(8);
    expect(b.loadQuest()).toBeNull();
    a.resetProgress();
    expect(a.saveCampaign(camp(4))).toBe(true);
    expect(told.get(a)).toBeUndefined();
  });
});

describe('two tabs on today’s vault', () => {
  const DAY = '2026-01-02';
  const open = async () => {
    const st = await tab();
    st.loadDaily(DAY);
    return st;
  };

  it('the tab left behind is told of the vault, not of the slot, and either progress can stay', async () => {
    const [a, b] = [await open(), await open()];
    const heard: string[] = [];
    b.onOtherTab((what) => heard.push(what));
    a.dailyStore(DAY).save(save(4));
    b.dailyStore(DAY).save(save(2));
    expect(heard).toEqual(['daily']);
    expect(told.get(a)).toBeUndefined();
    b.keepOurs('daily');
    expect(b.loadDaily(DAY)?.state.round).toBe(2);
    // now the first is behind, and goes on from what the other kept
    a.dailyStore(DAY).save(save(5));
    expect(told.get(a)).toBe(1);
    expect(a.loadDaily(DAY)?.state.round).toBe(2);
    a.dailyStore(DAY).save(save(3));
    expect(b.loadDaily(DAY)?.state.round).toBe(3);
  });

  it('a vault ended in one tab does not come back from the other, nor end the one under way there', async () => {
    const a = await open();
    a.dailyStore(DAY).save(save(2));
    const b = await open();
    a.dailyStore(DAY).clear();
    b.dailyStore(DAY).save(save(3));
    expect(mem.has(b.KEYS.daily)).toBe(false);
    b.keepOurs('daily');
    a.dailyStore(DAY).clear();
    expect(b.loadDaily(DAY)?.state.round).toBe(3);
  });

  it('the browser’s notice names what changed', async () => {
    const [a, b] = [await open(), await open()];
    const what: string[] = [];
    b.onOtherTab((w) => what.push(w));
    a.dailyStore(DAY).save(save(4));
    windows[1].get('storage')!({ key: a.KEYS.daily });
    a.saveCampaign(camp(1));
    windows[1].get('storage')!({ key: a.KEYS.campaign });
    expect(what).toEqual(['daily', 'slot']);
  });
});

describe('a quest over', () => {
  const o = { tally: newTally(), gold: 12, now: 1 };
  /** What a reload finds: the record is made in one go, with nothing left to play. */
  it('won: the campaign has it, the quest is gone, the book tells it', async () => {
    const st = await tab();
    const { recordEnd } = await import('../src/game/record');
    const { loadBook } = await import('../src/game/book');
    st.saveQuest(save(3));
    const { next, written } = recordEnd(camp(0), { ...game(4), phase: 'won', offer: { hero: 'ranger', options: ['bloodstone'], source: 'boss' } }, o);
    expect(st.loadCampaign()).toEqual(JSON.parse(JSON.stringify(next)));
    expect(st.loadCampaign()!.completed).toEqual(['lanterns']);
    expect(st.loadCampaign()!.pendingTrinket?.hero).toBe('ranger');
    expect(st.loadQuest()).toBeNull();
    expect(written).toBeDefined();
    expect(loadBook().quests.lanterns).toMatchObject({ wins: 1 });
  });
  it('won in two tabs, it counts once in the book', async () => {
    const [a, b] = [await tab(), await tab()];
    const { recordEnd } = await import('../src/game/record');
    const { loadBook } = await import('../src/game/book');
    const tally = { ...newTally(), game: 'g1', felled: { ghoul: 2 }, bosses: 1 };
    const won = (round: number) => ({ ...game(round), phase: 'won' as const });
    a.saveQuest(save(3));
    // (lost in one tab, then won in the other, which kept its own progress)
    recordEnd(camp(0), { ...game(3), phase: 'lost' }, { ...o, tally });
    expect(loadBook().quests.lanterns).toBeUndefined();
    b.keepOurs();
    recordEnd(camp(0), won(6), { ...o, tally });
    recordEnd(camp(0), won(4), { ...o, tally });
    expect(loadBook()).toMatchObject({ quests: { lanterns: { wins: 1, rounds: 4 } }, foes: { ghoul: 2 }, bosses: 1 });
    // another game of the same quest is a win of its own
    recordEnd(camp(0), won(5), { ...o, tally: { ...tally, game: 'g2' } });
    expect(loadBook()).toMatchObject({ quests: { lanterns: { wins: 2 } }, foes: { ghoul: 4 }, bosses: 2 });
  });
  it('a trinket still to be chosen from an earlier quest is not lost', async () => {
    const st = await tab();
    const { recordEnd } = await import('../src/game/record');
    const pendingTrinket = { hero: 'ranger' as const, options: ['bloodstone' as const], source: 'boss' as const };
    recordEnd({ ...camp(0), pendingTrinket }, { ...game(4), phase: 'won', offer: null }, o);
    expect(st.loadCampaign()!.pendingTrinket).toEqual(pendingTrinket);
  });
  it('lost: no save of the turn before is left to go back to', async () => {
    const st = await tab();
    const { recordEnd } = await import('../src/game/record');
    st.saveQuest(save(3));
    recordEnd(camp(0), { ...game(4), phase: 'lost' }, o);
    expect(st.loadQuest()).toBeNull();
    expect(st.loadCampaign()!.completed).toEqual([]);
  });
  it('today’s vault leaves the campaign alone', async () => {
    const st = await tab();
    const { recordEnd } = await import('../src/game/record');
    st.saveCampaign(camp(7));
    st.dailyStore('2026-01-02').save(save(3));
    recordEnd(camp(0), { ...game(4), phase: 'won' }, { ...o, day: '2026-01-02' });
    expect(goldOf(st.loadCampaign())).toBe(7);
    expect(st.loadDaily('2026-01-02')).toBeNull();
  });
});

it('a move that can be taken back tells the book and the chronicle nothing', async () => {
  const { tally } = await import('../src/engine/tally');
  const { linesFor, newNarration } = await import('../src/ui/chronicle');
  const s = game(1);
  const steps = [1, 2, 3].map((x) => ({ t: 'step' as const, who: { kind: 'hero' as const, id: s.active }, x, y: 2 }));
  const tl = newTally();
  tally(tl, steps, s);
  expect(tl).toEqual(newTally());
  expect(linesFor(steps, s, 1, newNarration())).toEqual([]);
});
