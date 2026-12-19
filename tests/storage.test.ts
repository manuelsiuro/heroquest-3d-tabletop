import { beforeEach, describe, expect, it } from 'vitest';

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

describe('storage', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: MemStorage }).localStorage = new MemStorage();
  });

  it('round-trips a campaign and a quest save, and resets only progress', async () => {
    const st = await import('../src/game/storage');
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
    const st = await import('../src/game/storage');
    localStorage.setItem(st.KEYS.campaign, '{not json');
    expect(st.loadCampaign()).toBeNull();
  });

  it('settings keep only well-typed fields', async () => {
    const { mergeSettings, DEFAULTS } = await import('../src/game/settings');
    const s = mergeSettings({ music: 'loud' as unknown as number, muted: true });
    expect(s.music).toBe(DEFAULTS.music);
    expect(s.muted).toBe(true);
  });

  it('migrates v1 settings so reduced motion follows the system again', async () => {
    const st = await import('../src/game/storage');
    localStorage.setItem(st.KEYS.version, '1');
    localStorage.setItem('ashenvaults.settings', JSON.stringify({ lang: 'fr', reducedMotion: false, music: 0.4 }));
    st.migrate();
    expect(JSON.parse(localStorage.getItem('ashenvaults.settings')!)).toEqual({ lang: 'fr', music: 0.4 });
    expect(localStorage.getItem(st.KEYS.version)).toBe(String(st.SAVE_VERSION));
  });

  it('keeps the real save untouched while the developer sandbox is on', async () => {
    const st = await import('../src/game/storage');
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
    const st = await import('../src/game/storage');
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
    // a written quest's save needs no generation
    st.saveQuest({ state: createGame(questById('ashgate'), freshParty(), 1), log: [], savedAt: 1 });
    expect(JSON.parse(localStorage.getItem(st.KEYS.quest)!).delveGen).toBeUndefined();
    expect(st.loadQuest()?.state.questId).toBe('ashgate');
  });
});
