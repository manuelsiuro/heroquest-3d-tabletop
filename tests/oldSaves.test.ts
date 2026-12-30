// Saves really written by version 0.19.0 (before the levels, the logbook, the bosses' acts, guard, trophies, bonds
// and the Reckonings), its bot playing: they open whole and are stored again without loss; a quest under way plays on
// to its end where its board is still the same, and is dropped where it is not.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { heroTurn } from '../bot/turn';
import type { BotRun } from '../bot/run';
import { BOND, PAIR_IDS } from '../src/content/bonds';
import { MAX_WOUNDS } from '../src/content/difficulty';
import { CAMPAIGN } from '../src/content/growth';
import { questById, QUESTS } from '../src/content/quests';
import { choose, learners, newCampaign, risen, type Campaign } from '../src/engine/campaign';
import { ledgerWaits, settleLedger } from '../src/engine/ending';
import { nextChoice } from '../src/engine/growth';
import { logbookOf } from '../src/engine/logbook';
import { beginAgain } from '../src/engine/reckoning';
import { newTally } from '../src/engine/tally';
import { recordEnd } from '../src/game/record';
import { mendCampaign } from '../src/game/saveCheck';
import type { QuestSave } from '../src/game/saves';
import { memoryStorage } from './helpers';
import { saveModules } from './saveModules';

const st = await saveModules();
type Old = Record<'firstQuest' | 'vale' | 'delve' | 'archive' | 'boss', { campaign: Campaign; quest: QuestSave }> & Record<'fresh' | 'finished', Campaign>;
const file = readFileSync(new URL('./fixtures/saves-0.19.0.json', import.meta.url), 'utf8');
const old = () => JSON.parse(file) as Old;
const UNDER_WAY = ['vale'] as const;
/** On boards that have changed since (DELVE_GEN, QUEST_GEN). */
const OVER = ['delve', 'firstQuest', 'archive', 'boss'] as const;

let mem: Map<string, string>;
beforeEach(() => {
  mem = memoryStorage();
});

/** Whatever `was` holds, `now` holds the same. */
const keeps = (now: unknown, was: unknown) => expect(now).toMatchObject(was as object);

/** Every choice waiting is made, the first offered each time. */
function learn(c: Campaign): Campaign {
  for (let k = 0; k < 100 && learners(c).length; k++) {
    const [cls] = learners(c);
    c = choose(c, cls, nextChoice(c.party.find((h) => h.cls === cls)!)!.options[0]);
  }
  expect(learners(c)).toEqual([]);
  return c;
}

describe('a save of 0.19.0', () => {
  it('a campaign keeps all it had, and gets the levels it had earned', () => {
    for (const k of ['fresh', 'finished'] as const) {
      mem.set(st.KEYS.campaign, JSON.stringify(old()[k]));
      const c = st.loadCampaign()!;
      keeps(c, old()[k]);
      expect(c.party.map((h) => h.level ?? 1)).toEqual(c.party.map(() => (k === 'fresh' ? 1 : 10)));
      // (told without their days: nobody noted them)
      expect(logbookOf(c).tales.map((x) => x.day)).toEqual(c.completed.map(() => 0));
      st.saveCampaign(learn(c));
      expect(st.loadCampaign()).toEqual(learn(c));
    }
  });

  it('a finished one still has its last choice to make, and may begin again', () => {
    mem.set(st.KEYS.campaign, JSON.stringify(old().finished));
    const c = st.loadCampaign()!;
    expect(c.completed).toHaveLength(QUESTS.length);
    expect(ledgerWaits(c)).toBe(true);
    const again = beginAgain(settleLedger(c, 'kept'), ['scars'], 9);
    st.saveCampaign(again);
    expect(st.loadCampaign()).toEqual(again);
  });

  it.each(UNDER_WAY)('a quest under way opens as it was, plays to its end and is counted: %s', (k) => {
    const { campaign, quest } = old()[k];
    mem.set(st.KEYS.campaign, JSON.stringify(campaign));
    mem.set(st.KEYS.quest, JSON.stringify(quest));
    const c = st.loadCampaign()!;
    const q = st.loadQuest()!;
    keeps(c, campaign);
    keeps(q.state, quest.state);
    st.saveQuest(q);
    expect(st.loadQuest()!.state).toEqual(q.state);
    // (a beaten company tries again from its save: the dice are another's)
    let won: BotRun | undefined;
    for (let seed = 0; seed < 40 && !won; seed++) {
      const run: BotRun = { state: { ...structuredClone(q.state), rng: q.state.rng + seed }, events: [], actions: [] };
      for (let n = 0; n < 3000 && run.state.phase === 'heroes'; n++) heroTurn(run);
      expect(run.state.phase).not.toBe('heroes');
      if (run.state.phase === 'won') won = run;
    }
    const { next } = recordEnd(c, won!.state, { tally: newTally(), gold: 0, now: 1 });
    expect(next.market.visit).toBe(c.market.visit + 1);
    if (QUESTS.some((x) => x.id === quest.state.questId)) expect(next.completed).toContain(quest.state.questId);
    // (it had no trophies to give, and knew of no bonds)
    expect(next.pouch).toBeUndefined();
    expect(next.bonds).toBeUndefined();
    expect(next).toEqual(risen(next));
    // recorded once: the quest is gone
    expect(st.loadQuest()).toBeNull();
    expect(st.loadCampaign()).toEqual(JSON.parse(JSON.stringify(next)));
    expect(questById(quest.state.questId)).toBeDefined();
  });

  it.each(OVER)('a quest under way on a board that has changed is over; the campaign goes on: %s', (k) => {
    const { campaign, quest } = old()[k];
    mem.set(st.KEYS.campaign, JSON.stringify(campaign));
    mem.set(st.KEYS.quest, JSON.stringify(quest));
    expect(st.loadQuest()).toBeNull();
    keeps(st.loadCampaign(), campaign);
    st.saveCampaign(newCampaign());
    expect(st.importSaveData(JSON.stringify({ version: st.SAVE_VERSION, campaign, quest, scenarios: [], book: null, settings: null }))).toBe('ok');
    expect(st.loadQuest()).toBeNull();
    keeps(st.loadCampaign(), campaign);
  });

  it('is taken from an exported file', () => {
    for (const k of UNDER_WAY) {
      const { campaign, quest } = old()[k];
      expect(st.importSaveData(JSON.stringify({ version: st.SAVE_VERSION, campaign, quest, scenarios: [], book: null, settings: null })), k).toBe('ok');
      const kept = [st.loadCampaign(), st.loadQuest()];
      const out = st.exportSaveData();
      st.saveCampaign(newCampaign());
      st.clearQuest();
      expect(st.importSaveData(out)).toBe('ok');
      expect([st.loadCampaign(), st.loadQuest()]).toEqual(kept);
    }
  });
});

describe('damaged fields', () => {
  it('a hero has no more than the game can give', () => {
    const c = old().finished;
    Object.assign(c.party[0], { rises: Array(50).fill('body'), wounds: 900, level: 99 });
    Object.assign(c, { bonds: { points: { [PAIR_IDS[0]]: 5000 }, told: {} } });
    const mended = mendCampaign(c)!;
    expect(mended.party[0].rises).toHaveLength(CAMPAIGN.cap.body);
    expect(mended.party[0].wounds).toBe(MAX_WOUNDS);
    expect(mended.party[0].level).toBe(CAMPAIGN.maxLevel);
    expect(mended.bonds!.points[PAIR_IDS[0]]).toBe(BOND.ranks.at(-1));
  });
});
