import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS, mergeSettings } from '../src/game/settings';
import { newCampaign } from '../src/engine/campaign';
import { memoryStorage } from './helpers';
import { saveModules } from './saveModules';

describe('storage', () => {
  beforeEach(() => {
    memoryStorage();
  });

  it('round-trips a campaign and a quest save, and resets only progress', async () => {
    const st = await saveModules();
    const { newCampaign } = await import('../src/engine/campaign');
    const { createGame, freshParty } = await import('../src/engine/state');
    const { QUESTS } = await import('../src/content/quests');
    const c = newCampaign();
    st.saveCampaign(c);
    expect(st.loadCampaign()?.party.length).toBe(4);
    st.saveQuest({ state: createGame(QUESTS[0], freshParty(), 1), log: [], savedAt: 1 });
    expect(st.loadQuest()?.state.questId).toBe('ashgate');
    st.writeJSON(st.KEYS.settings, { muted: true });
    st.resetProgress();
    expect(st.loadCampaign()).toBeNull();
    expect(st.loadQuest()).toBeNull();
    expect(st.readJSON(st.KEYS.settings, {})).toEqual({ muted: true });
  });

  it('never throws on garbage and falls back to the right shape', async () => {
    const st = await saveModules();
    localStorage.setItem(st.KEYS.campaign, '{not json');
    expect(st.loadCampaign()).toBeNull();
  });

  it('settings keep only well-typed fields', async () => {
    const { mergeSettings, DEFAULTS } = await import('../src/game/settings');
    const s = mergeSettings({ music: 'loud' as unknown as number, muted: true });
    expect(s.music).toBe(DEFAULTS.music);
    expect(s.muted).toBe(true);
  });

  it('drops the progress another version saved, in every slot, and keeps the settings', async () => {
    const st = await saveModules();
    const { newCampaign } = await import('../src/engine/campaign');
    const fill = () => {
      for (const slot of [0, 1, 2]) st.saveCampaign(newCampaign(), slot);
      localStorage.setItem(st.slotKeys(1).quest, '{}');
      st.writeJSON(st.KEYS.settings, { lang: 'fr' });
    };
    // no version at all, then an older one
    for (const version of [null, String(st.SAVE_VERSION - 1)]) {
      fill();
      if (version) localStorage.setItem(st.KEYS.version, version);
      st.dropOldSaves();
      for (const slot of [0, 1, 2]) for (const key of Object.values(st.slotKeys(slot))) expect(localStorage.getItem(key), key).toBeNull();
      expect(st.loadSettingsRaw()).toEqual({ lang: 'fr' });
      expect(st.readJSON(st.KEYS.version, 0)).toBe(st.SAVE_VERSION);
    }
    // this version's own stay
    fill();
    st.dropOldSaves();
    expect(st.loadCampaign(2)).not.toBeNull();
  });

  it('an exported save comes back whole; one from another version, or broken, changes nothing', async () => {
    const st = await saveModules();
    const { newCampaign, risen } = await import('../src/engine/campaign');
    const { createGame, freshParty } = await import('../src/engine/state');
    const { questById } = await import('../src/content/quests');
    const mine = risen({ ...newCampaign(), completed: ['ashgate'] });
    st.saveCampaign(mine);
    st.saveQuest({ state: createGame(questById('delve-long-1-0-1'), freshParty(), 1), log: [], savedAt: 1 });
    st.saveSettingsRaw({ muted: true });
    st.writeJSON(st.KEYS.book, { bosses: 4 });
    const raw = st.exportSaveData();
    const quest = st.loadQuest();
    st.writeJSON(st.KEYS.book, {});
    st.resetProgress();
    st.saveSettingsRaw({});
    expect(st.importSaveData(raw)).toBe('ok');
    expect(st.readJSON(st.KEYS.book, null)).toEqual({ bosses: 4 });
    expect(st.loadCampaign()).toEqual(mine);
    expect(st.loadQuest()).toEqual(quest);
    expect(st.loadSettingsRaw()).toEqual({ muted: true });
    const data = JSON.parse(raw);
    const other = { ...newCampaign(), completed: ['lanterns'] };
    for (const bad of [
      { ...data, version: st.SAVE_VERSION - 1, campaign: other },
      { ...data, version: undefined, campaign: other },
      { ...data, campaign: { ...other, party: undefined } },
      { ...data, campaign: other, quest: { state: { v: 1 } } },
      // a floor of another generator
      { ...data, campaign: other, quest: { ...data.quest, delveGen: 0 } },
    ])
      expect(st.importSaveData(JSON.stringify(bad))).toBe(bad.version === st.SAVE_VERSION - 1 ? 'version' : 'broken');
    expect(st.importSaveData('{not json')).toBe('broken');
    expect(st.loadCampaign()).toEqual(mine);
    expect(st.loadQuest()).toEqual(quest);
  });

  it('keeps the real save untouched while the developer sandbox is on', async () => {
    const st = await saveModules();
    const { newCampaign } = await import('../src/engine/campaign');
    const real = newCampaign();
    st.saveCampaign(real);
    st.setSandbox(true);
    try {
      st.saveCampaign({ ...real, completed: ['ashgate'] });
      st.resetProgress();
      st.writeJSON(st.KEYS.settings, { muted: true });
    } finally {
      st.setSandbox(false);
    }
    expect(st.loadCampaign()).toEqual(real);
    expect(st.readJSON(st.KEYS.settings, {})).toEqual({ muted: true });
  });

  it("drops a delve save made by another floor generator (its map would not be the save's)", async () => {
    const st = await saveModules();
    const { createGame, freshParty } = await import('../src/engine/state');
    const { questById } = await import('../src/content/quests');
    const { DELVE_GEN } = await import('../src/content/delve/spec');
    const state = createGame(questById('delve-long-1-0-1'), freshParty(), 1);
    st.saveQuest({ state, log: [], savedAt: 1 });
    expect(JSON.parse(localStorage.getItem(st.KEYS.quest)!).delveGen).toBe(DELVE_GEN);
    expect(st.loadQuest()?.state.questId).toBe('delve-long-1-0-1');
    // an older generation, or a save from before generations were kept
    localStorage.setItem(st.KEYS.quest, JSON.stringify({ state, log: [], savedAt: 1, delveGen: DELVE_GEN - 1 }));
    expect(st.loadQuest()).toBeNull();
    localStorage.setItem(st.KEYS.quest, JSON.stringify({ state, log: [], savedAt: 1 }));
    expect(st.loadQuest()).toBeNull();
    // the same for an ambush on the road, whose board is made from its id too
    const wild = createGame(questById('wild.forest@3.37'), freshParty(), 1);
    st.saveQuest({ state: wild, log: [], savedAt: 1 });
    expect(st.loadQuest()?.state.questId).toBe('wild.forest@3.37');
    localStorage.setItem(st.KEYS.quest, JSON.stringify({ state: wild, log: [], savedAt: 1 }));
    expect(st.loadQuest()).toBeNull();
    // a written quest's save needs no generation
    st.saveQuest({ state: createGame(questById('ashgate'), freshParty(), 1), log: [], savedAt: 1 });
    expect(JSON.parse(localStorage.getItem(st.KEYS.quest)!).delveGen).toBeUndefined();
    expect(st.loadQuest()?.state.questId).toBe('ashgate');
  });

  it('keeps slot 0 on legacy keys, isolates slots 1-2, lists and deletes cleanly', async () => {
    const st = await saveModules();
    const c0 = { ...newCampaign(), completed: ['ashgate'] };
    const c1 = { ...newCampaign(), completed: ['ashgate', 'lanterns'] };

    st.saveCampaign(c0);
    expect(localStorage.getItem(st.KEYS.campaign)).not.toBeNull();
    expect(st.getActiveSlot()).toBe(0);

    st.setActiveSlot(1);
    expect(st.getActiveSlot()).toBe(1);
    expect(st.loadCampaign()).toBeNull();
    st.saveCampaign(c1);
    expect(st.loadCampaign(0)?.completed).toEqual(['ashgate']);
    expect(st.loadCampaign(1)?.completed).toEqual(['ashgate', 'lanterns']);
    expect(st.loadCampaign(2)).toBeNull();

    const list = st.listSaveSlots();
    expect(list.length).toBe(st.SAVE_SLOTS);
    expect(list[0].campaign?.completed).toEqual(['ashgate']);
    expect(list[1].campaign?.completed).toEqual(['ashgate', 'lanterns']);
    expect(list[2].campaign).toBeNull();

    st.deleteSaveSlot(1);
    expect(st.loadCampaign(1)).toBeNull();
    expect(st.loadCampaign(0)?.completed).toEqual(['ashgate']);
  });

  it('sandbox mode protects all save slots and activeSlot', async () => {
    const st = await saveModules();
    const real = newCampaign();
    st.saveCampaign(real, 0);
    st.saveCampaign(real, 2);
    st.setActiveSlot(0);
    st.setSandbox(true);
    try {
      st.setActiveSlot(2);
      st.deleteSaveSlot(0);
      st.saveCampaign({ ...real, completed: ['ashgate'] }, 2);
    } finally {
      st.setSandbox(false);
    }
    expect(st.getActiveSlot()).toBe(0);
    expect(st.loadCampaign(0)).toEqual(real);
    expect(st.loadCampaign(2)).toEqual(real);
  });

  it('keeps the taps to confirm and the text size, and drops a value it does not know', () => {
    expect(DEFAULTS.tapToConfirm).toBe(false);
    expect(mergeSettings({ tapToConfirm: true }).tapToConfirm).toBe(true);
    expect(DEFAULTS.strikeConfirm).toBe(true);
    expect(mergeSettings({ strikeConfirm: false }).strikeConfirm).toBe(false);
    expect(mergeSettings({ textSize: 'huge' as never }).textSize).toBe('normal');
    expect(mergeSettings({ textSize: 'large' }).textSize).toBe('large');
    expect(mergeSettings({ tapToConfirm: 'yes' as unknown as boolean }).tapToConfirm).toBe(false);
  });
});
