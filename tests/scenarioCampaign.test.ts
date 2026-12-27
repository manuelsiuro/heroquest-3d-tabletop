// A pack of several chapters played as one campaign: which chapter comes next, what the company keeps,
// how it is saved, and what a file somebody made may do.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextChapter } from '../src/scenario/nextChapter';
import { parseScenario } from '../src/scenario/parseScenario';
import { LIBRARY_KEYS } from '../src/scenario/library';
import type { ScenarioPack } from '../src/scenario/pack';
import companies from '../src/content/companies.json';
import { activateCustomScenario, deactivateCustomScenario, faultsOf, isPackId, keepPack, listScenarios, PACK_FILE_MAX, readPackFile } from '../src/scenario/customScenarios';
import { questById } from '../src/content/quests';
import { learners, newCampaign } from '../src/engine/campaign';
import { afterScenarioChapter, chapterOf, chapterPrint, hasCamp, newRun, onPack, packPrint, pastOf, type ScenarioRun } from '../src/scenario/run';
import { createGame, freshParty } from '../src/engine/state';
import type { FolkDef, GameState, PartyHero } from '../src/engine/types';
import { t } from '../src/i18n';
import { kitFor } from '../bot/bot';
import { memoryStorage } from './helpers';
import { saveModules } from './saveModules';

const st = await saveModules();

const FILE = readFileSync(new URL('./fixtures/three-mills.json', import.meta.url), 'utf8');
const mills = (change?: (p: ScenarioPack) => void): ScenarioPack => {
  const p = parseScenario(FILE).pack!;
  change?.(p);
  return p;
};
const runOf = (pack: ScenarioPack, past = 0): ScenarioRun => newRun(pack, { party: freshParty(), past }, 'standard', 1000);
/** The run's chapter now, played to this end. */
function ended(pack: ScenarioPack, run: ScenarioRun, change: Partial<GameState> = {}): GameState {
  const quest = questById(activateCustomScenario(pack, chapterOf(pack, run)));
  return { ...createGame(quest, run.campaign.party, 1, { facts: run.facts }), phase: 'won', ...change };
}
const win = (pack: ScenarioPack, run: ScenarioRun, change?: Partial<GameState>) => afterScenarioChapter(pack, run, chapterOf(pack, run), ended(pack, run, change));

beforeEach(() => void memoryStorage());
afterEach(() => deactivateCustomScenario());

describe('the next chapter', () => {
  it('is the first whose condition holds, and none passed over comes back', () => {
    const p = mills();
    expect(nextChapter(p, [], [])).toBe(0);
    expect(nextChapter(p, ['ashgate'], ['won:ashgate'])).toBe(1);
    expect(nextChapter(p, ['ashgate'], ['won:ashgate', 'mill:burned'])).toBe(2);
    expect(nextChapter(p, ['ashgate', 'mill_king'], ['won:ashgate'])).toBe(-1);
    expect(nextChapter(p, ['gone'], [])).toBe(0);
  });
});

describe('a campaign of a pack', () => {
  it('goes on with one company: gold, goods, wares and facts are kept, by the author’s own ids', () => {
    const p = mills();
    let run = runOf(p);
    const end = ended(p, run);
    // the first chapter bears the id of a quest of the game: it plays under another
    expect(end.questId).toBe('custom.ashgate');
    end.heroes[0].gold = 7;
    end.heroes[1].alive = false;
    run = afterScenarioChapter(p, run, 0, end);
    expect(run.campaign.completed).toEqual(['ashgate']);
    expect(run.facts).toEqual(['won:ashgate']);
    expect(run.campaign.party[0].gold).toBe(7 + Math.floor(p.chapters[0].quest.reward / 3));
    expect(run.campaign.party[1].gold).toBe(0);
    expect(run.campaign.market.visit).toBe(1);
    expect(run.campaign.road).toBeUndefined();
    expect(chapterOf(p, run)).toBe(1);
    run = win(p, win(p, run));
    expect(run.over).toBe(true);
    expect(run.tales.map((x) => x.quest)).toEqual(['ashgate', 'mill_cellar', 'mill_king']);
    expect(run.tales[0].fallen).toBe(1);
  });

  it('a defeat changes nothing', () => {
    const p = mills();
    const run = win(p, runOf(p));
    expect(afterScenarioChapter(p, run, 1, ended(p, run, { phase: 'lost' }))).toBe(run);
  });

  it('a chapter passed over is not played, and its fact is not given', () => {
    const p = mills((x) => (x.chapters[1].when = { has: ['nobody:said'] }));
    const run = win(p, runOf(p));
    expect(chapterOf(p, run)).toBe(2);
    const over = win(p, run);
    expect(over).toMatchObject({ over: true, done: ['ashgate', 'mill_cellar', 'mill_king'] });
    expect(over.facts).not.toContain('won:mill_cellar');
  });

  it('what people were told opens the chapter after, and brings others onto its board', () => {
    const folk: FolkDef[] = [{ id: 'reeve', x: 2, y: 4 }];
    const p = mills((x) => {
      Object.assign(x.chapters[0].quest, { folk });
      Object.assign(x.chapters[1].quest, { folk: [{ ...folk[0], when: { has: ['oath:sworn'] } }] });
      x.chapters[1].when = { has: ['oath:sworn'] };
    });
    let run = runOf(p);
    expect(ended(p, run).facts).toEqual([]);
    run = win(p, run, { facts: ['oath:sworn', 'bless:mercy'] });
    expect(chapterOf(p, run)).toBe(1);
    expect(run.campaign.blessing).toBe('mercy');
    expect(run.facts).toEqual(['oath:sworn', 'won:ashgate']);
    expect(ended(p, run).facts).toEqual(run.facts);
  });

  it('a peaceful chapter brings no new wares and leaves the blessing', () => {
    const p = mills((x) => (x.chapters[0].quest.peaceful = true));
    const run = runOf(p);
    run.campaign.blessing = 'calm';
    expect(win(p, run).campaign).toMatchObject({ blessing: 'calm', market: { visit: 0 } });
  });

  it('a trinket offered at the end waits for an answer', () => {
    const p = mills();
    const offer = { hero: 'ranger' as const, options: ['iron_knot' as const], source: 'boss' as const };
    expect(win(p, runOf(p), { offer }).campaign.pendingTrinket).toEqual(offer);
  });

  it('its own company is one of the kits, with as many talents as its victories give', () => {
    companies.forEach((c, i) => expect(c).toEqual(kitFor(i, 0)));
    for (const partyPreset of ['fresh', 'mid', 'veteran', 'chapter'] as const) {
      const p = mills((x) => (x.partyPreset = partyPreset));
      const past = pastOf(p);
      const run = newRun(p, { party: companies[past] as unknown as PartyHero[], past }, 'standard', 1);
      expect(learners(run.campaign), partyPreset).toEqual([]);
    }
    expect(learners(newRun(mills(), { party: freshParty(), past: 3 }, 'standard', 1).campaign)).toHaveLength(4);
  });

  it('the company it copies stays as it was', () => {
    const mine = newCampaign();
    const was = structuredClone(mine);
    const p = mills();
    const run = newRun(p, { party: mine.party, past: 0 }, 'standard', 1);
    run.campaign.party[0].gold = 99;
    win(p, run);
    expect(mine.party).toEqual(was.party);
  });

  it('there is a camp unless its author wants none, never for a single chapter', () => {
    expect(hasCamp(mills())).toBe(true);
    expect(hasCamp(mills((p) => delete p.campaign))).toBe(true);
    expect(hasCamp(mills((p) => (p.campaign!.camp = false)))).toBe(false);
    expect(hasCamp(mills((p) => p.chapters.splice(1)))).toBe(false);
  });

  it('a pack its author changed goes on with what was won', () => {
    const p = mills();
    const run = win(p, runOf(p));
    expect(onPack(p, run)).toBe(run);
    // words are no change
    expect(packPrint(mills((x) => (x.chapters[1].i18n.title.en = 'Below')))).toBe(run.print);
    const cut = mills((x) => x.chapters.splice(1));
    expect(onPack(cut, run)).toMatchObject({ over: true, print: packPrint(cut), done: ['ashgate'] });
    expect(onPack(p, onPack(cut, run)).over).toBeUndefined();
  });
});

describe('on the table', () => {
  it('every chapter is registered, the words of the one played first, and all goes after', () => {
    const p = mills();
    const boss = t('boss.miller', undefined, 'en');
    activateCustomScenario(p, 0);
    expect(t('boss.miller', undefined, 'en')).toBe('Miller’s man');
    expect(questById('mill_king').id).toBe('mill_king');
    activateCustomScenario(p, 2);
    expect(t('boss.miller', undefined, 'fr')).toBe('Le Roi de la farine');
    expect(t('quest.custom.ashgate.title', undefined, 'en')).toBe('The Mill Road');
    expect(questById('ashgate').map).not.toEqual(p.chapters[0].quest.map);
    deactivateCustomScenario();
    expect(() => questById('mill_king')).toThrow();
    expect(t('boss.miller', undefined, 'en')).toBe(boss);
  });

  it('a pack cannot take a creature’s name away', () => {
    const [was, find] = [t('monster.goblin', undefined, 'en'), t('item.oathblade.name', undefined, 'en')];
    const words = { en: 'x', fr: 'x' };
    activateCustomScenario(mills((p) => (p.chapters[0].i18n.messages = { 'monster.goblin': words, 'item.oathblade.name': words, constructor: words })));
    deactivateCustomScenario();
    expect([t('monster.goblin', undefined, 'en'), t('item.oathblade.name', undefined, 'en')]).toEqual([was, find]);
  });

  it('texts never written are blank, not their keys', () => {
    const none = { en: '', fr: '' };
    activateCustomScenario(mills((p) => Object.assign(p.chapters[2].i18n, { title: none, brief: none, goal: none })), 2);
    expect(['title', 'brief', 'goal'].map((x) => t(`quest.mill_king.${x}`, undefined, 'fr'))).toEqual(['mill_king', '', '']);
  });

  it('a chapter named like a place of the vale keeps its own words', () => {
    const id = activateCustomScenario(mills((p) => (p.chapters[0].quest.id = 'vale.alderwick')));
    expect(t(`quest.${id}.title`, undefined, 'en')).toBe('The Mill Road');
  });

  it('faults are found before setting out', () => {
    expect(faultsOf(mills())).toEqual([]);
    expect(faultsOf(mills((p) => delete p.chapters[1].quest.exit))).toEqual([{ chapter: 1, why: 'broken' }]);
    expect(faultsOf(mills((p) => (p.chapters[2].quest.id = 'custom.ashgate')))).toEqual([{ chapter: 2, why: 'twice' }]);
  });
});

describe('a file from the device', () => {
  const raw = () => JSON.parse(FILE) as { chapters: Array<Record<string, unknown>>; campaign?: unknown };

  it('keeps conditions and settings, and joins the list', () => {
    const { pack } = readPackFile(FILE);
    expect(pack!.chapters[1].when).toEqual({ has: ['won:ashgate'], not: ['mill:burned'] });
    expect(pack!.campaign!.epilogue.fr).toContain('pain');
    expect(parseScenario(JSON.stringify(pack)).pack).toEqual(pack);
    expect(keepPack(pack!)).toBe(true);
    expect(listScenarios().find((x) => x.pack.id === 'three_mills')).toMatchObject({ own: true, faults: [] });
  });

  it('an older one has neither', () => {
    const old = raw();
    delete old.campaign;
    delete old.chapters[1].when;
    const pack = parseScenario(JSON.stringify(old)).pack!;
    expect('campaign' in pack).toBe(false);
    expect(pack.chapters.some((c) => 'when' in c)).toBe(false);
  });

  it.each([
    ['nothing', ''],
    ['a page', '<html>'],
    ['a save', '{"version":3,"campaign":null}'],
  ])('refuses %s', (_, text) => expect(readPackFile(text).error).toBe('broken'));

  it('refuses a condition that is none, and names its chapter', () => {
    for (const when of ['won:ashgate', [], { has: 'won:ashgate' }, { not: [3] }, null]) {
      const bad = raw();
      bad.chapters[1].when = when;
      expect(readPackFile(JSON.stringify(bad)), JSON.stringify(when)).toMatchObject({ error: 'broken', detail: expect.stringContaining('Chapter 2') as string });
    }
  });

  it('settings that are none are left out or mended', () => {
    const odd = raw();
    odd.campaign = { camp: 'yes', prologue: 3, epilogue: { en: ['x'], fr: 'Fin' } };
    expect(readPackFile(JSON.stringify(odd)).pack!.campaign).toEqual({ camp: true, prologue: { en: '', fr: '' }, epilogue: { en: '', fr: 'Fin' } });
    odd.campaign = 'camp';
    expect(readPackFile(JSON.stringify(odd)).pack!.campaign).toBeUndefined();
  });

  it('refuses one too big, and one without a chapter to play', () => {
    expect(readPackFile(' '.repeat(PACK_FILE_MAX + 1)).error).toBe('size');
    expect(readPackFile(JSON.stringify(mills((p) => p.chapters.forEach((c) => delete c.quest.exit)))).error).toBe('unplayable');
  });

  it('refuses one made to choke the reader', () => {
    const deep = FILE.replace('"quest": {', `"quest": { "x": ${'['.repeat(200_000)}${']'.repeat(200_000)},`);
    expect(readPackFile(deep).error).toBe('broken');
    const heaped = mills((p) => (p.chapters[0].quest.terrain = Array.from({ length: 1500 }, () => ({ type: 'dark', x: 0, y: 0, w: 256, h: 256 }))));
    expect(readPackFile(JSON.stringify(heaped))).toMatchObject({ error: 'broken', detail: expect.stringContaining('terrain covers') as string });
  });

  it('would take the place of a draft too, though the list leaves it out', () => {
    localStorage.setItem(LIBRARY_KEYS.library, JSON.stringify([mills((p) => p.chapters.forEach((c) => delete c.quest.exit))]));
    expect(listScenarios().some((x) => x.pack.id === 'three_mills')).toBe(false);
    expect(isPackId('three_mills')).toBe(true);
    expect(isPackId('other')).toBe(false);
  });

  it('one with a broken chapter is shown with its fault', () => {
    localStorage.setItem(LIBRARY_KEYS.library, JSON.stringify([mills((p) => delete p.chapters[2].quest.exit)]));
    expect(listScenarios().find((x) => x.pack.id === 'three_mills')!.faults).toEqual([{ chapter: 2, why: 'broken' }]);
  });

  it('says so when there is no room', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(keepPack(mills())).toBe(false);
  });
});

describe('saved', () => {
  const pack = mills();
  const save = (state: GameState) => ({ state, log: [], savedAt: 1 });
  /** A run after its first chapter, the second half played. */
  function halfPlayed(): ScenarioRun {
    const run = win(pack, runOf(pack));
    st.loadRun(pack.id);
    st.saveRun(run);
    st.chapterStore(pack.id, chapterPrint(pack, 1)).save(save({ ...ended(pack, run), phase: 'heroes', round: 4 }));
    return run;
  }

  it('the run and its chapter come back, and the slot’s campaign is not touched', () => {
    st.saveCampaign(newCampaign());
    const own = localStorage.getItem(st.KEYS.campaign);
    const run = halfPlayed();
    expect(st.loadRun(pack.id)).toEqual(run);
    expect(st.listRuns()).toEqual([run]);
    expect(st.loadChapter(pack.id, chapterPrint(pack, 1))?.state.round).toBe(4);
    expect(localStorage.getItem(st.KEYS.campaign)).toBe(own);
    expect(st.loadQuest()).toBeNull();
  });

  it('a chapter its author changed is not gone on with', () => {
    halfPlayed();
    const changed = mills((p) => (p.chapters[1].quest.reward = 1));
    expect(st.loadChapter(pack.id, chapterPrint(changed, 1))).toBeNull();
    // nor one whose pack is not there
    deactivateCustomScenario();
    expect(st.loadChapter(pack.id, chapterPrint(pack, 1))).toBeNull();
    expect(st.chapterUnderWay(pack.id)).toBe(true);
  });

  it('a damaged one is mended, or is none', () => {
    const run = halfPlayed();
    const key = st.KEYS.scenario + pack.id;
    const put = (v: unknown) => localStorage.setItem(key, JSON.stringify(v));
    put({ ...run, done: [3, 'ashgate'], facts: null, tales: [null, { quest: 'ashgate', rounds: 'x' }], over: 'yes' });
    expect(st.loadRun(pack.id)).toMatchObject({ done: ['ashgate'], facts: [], tales: [{ quest: 'ashgate', rounds: 0, slain: 0, fallen: 0 }], campaign: { completed: ['ashgate'] } });
    expect(st.loadRun(pack.id)!.over).toBeUndefined();
    for (const bad of [{ ...run, campaign: null }, { ...run, v: 9 }, { ...run, pack: 'other' }, [], 'x', null]) {
      put(bad);
      expect(st.loadRun(pack.id)).toBeNull();
    }
  });

  it('goes with an exported save, and is wiped with the progress', () => {
    const run = halfPlayed();
    const file = st.exportSaveData();
    st.resetProgress();
    expect(st.listRuns()).toEqual([]);
    expect(st.chapterUnderWay(pack.id)).toBe(false);
    expect(st.importSaveData(file)).toBe('ok');
    expect(st.loadRun(pack.id)).toEqual(run);
    expect(st.loadChapter(pack.id, chapterPrint(pack, 1))?.state.round).toBe(4);
    // an older export knows of none: what is here stays
    const old = JSON.parse(file) as Record<string, unknown>;
    delete old.scenarios;
    expect(st.importSaveData(JSON.stringify(old))).toBe('ok');
    expect(st.importSaveData(JSON.stringify({ ...old, scenarios: [null, 3, { run: 'x' }, { run: { ...run, pack: 'b' }, quest: 5 }] }))).toBe('ok');
    expect(st.listRuns().map((r) => r.pack)).toEqual([pack.id, 'b']);
    st.writeJSON(st.KEYS.version, 1);
    st.dropOldSaves();
    expect(st.listRuns()).toEqual([]);
  });

  it('another tab’s progress is not written over unasked', () => {
    const run = halfPlayed();
    const told: string[] = [];
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    const off = st.onOtherTab((what) => told.push(what));
    localStorage.setItem(st.KEYS.scenario + pack.id, JSON.stringify({ ...run, facts: ['theirs'] }));
    expect(st.saveRun(run)).toBe(false);
    expect(told).toEqual(['scenario']);
    expect(st.loadRun(pack.id)!.facts).toEqual(['theirs']);
    expect(st.saveRun(run)).toBe(true);
    off();
    vi.unstubAllGlobals();
  });

  it('a developer’s sandbox writes nothing of it', () => {
    const run = halfPlayed();
    st.setSandbox(true);
    st.saveRun({ ...run, facts: [] });
    st.forgetRun(pack.id);
    st.setSandbox(false);
    expect(st.loadRun(pack.id)).toEqual(run);
  });
});
