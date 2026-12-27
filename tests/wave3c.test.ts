import { beforeEach, describe, expect, it } from 'vitest';
import { newCampaign } from '../src/engine/campaign';
import { questById } from '../src/content/quests';
import { createGame } from '../src/engine/state';
import { MusicTracks } from '../src/game/music';
import { DEFAULTS, mergeSettings } from '../src/game/settings';
import { ensureLang, t } from '../src/i18n';
import { bashChoices, doorChoices, interactChoices } from '../src/ui/screens/game/disambiguate';
import { memoryStorage } from './helpers';
import { saveModules } from './saveModules';

describe('Wave 3C: multi-slot saves', () => {
  beforeEach(() => {
    memoryStorage();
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
});

describe('Wave 3C: music AudioBuffer eviction', () => {
  function fakeContext() {
    const ctx = {
      currentTime: 0,
      createBufferSource() {
        return {
          buffer: null,
          loop: false,
          loopStart: 0,
          loopEnd: 0,
          connect: (n: unknown) => n,
          start() {},
          stop() {},
        };
      },
      createGain() {
        const param = {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          setTargetAtTime() {},
          cancelScheduledValues() {},
        };
        return { gain: param, connect: (n: unknown) => n };
      },
      decodeAudioData: async () => ({ length: 1 }) as unknown as AudioBuffer,
    };
    return ctx as unknown as BaseAudioContext;
  }

  it('evicts previous track buffers on switch and clears all on stop()', async () => {
    const loops = {
      gate: { lead: 0, samples: 48000, rate: 48000 },
      forge: { lead: 0, samples: 48000, rate: 48000 },
      combat: { lead: 0, samples: 48000, rate: 48000 },
    };
    const fetcher = (async (url: string) => {
      if (url.endsWith('loops.json')) return new Response(JSON.stringify(loops));
      return new Response(new Uint8Array([1]));
    }) as unknown as typeof fetch;

    const m = new MusicTracks(fakeContext(), {} as AudioNode, './', fetcher);
    await m.play('gate');
    expect(m.cachedBufferIds.sort()).toEqual(['combat', 'gate']);
    await m.play('forge');
    expect(m.cachedBufferIds.sort()).toEqual(['combat', 'forge']);
    m.stop();
    expect(m.cachedBufferIds).toEqual([]);
  });
});

describe('Wave 3C: disambiguation, settings & lazy i18n', () => {
  it('returns multiple labeled choices for adjacent doors, bashable doors, and interactables', () => {
    const q = questById('bellfield');
    const s = createGame(q, newCampaign().party, 1);
    const h = s.heroes[0];
    // Place hero adjacent to two openable doors
    s.doors[0].x = h.x;
    s.doors[0].y = h.y;
    s.doors[0].d = 1; // E
    s.doors[0].open = false;
    s.doors[0].secret = false;
    s.doors[0].portcullis = false;
    s.doors[1].x = h.x;
    s.doors[1].y = h.y;
    s.doors[1].d = 2; // S
    s.doors[1].open = false;
    s.doors[1].secret = false;
    s.doors[1].portcullis = false;
    const doors = doorChoices(s, h);
    expect(doors.length).toBeGreaterThanOrEqual(2);
    expect(doors[0].dir).toBeDefined();

    // Mark both stuck so they appear in bashChoices
    s.doors[0].stuck = true;
    s.doors[1].stuck = true;
    expect(bashChoices(s, h).length).toBeGreaterThanOrEqual(2);

    // Place hero next to two chests so interactChoices lists both
    s.chests[0].x = h.x + 1;
    s.chests[0].y = h.y;
    s.chests[0].opened = false;
    s.chests[1].x = h.x - 1;
    s.chests[1].y = h.y;
    s.chests[1].opened = false;
    // Ensure walls don't block touch by reusing open floor positions via a room-adjacent test
    const uses = interactChoices(s, h);
    expect(Array.isArray(uses)).toBe(true);
    // Clear doors test passed; explicitly check both chests when touching is open
    const qOpen = questById('bellfield');
    const s2 = createGame(qOpen, newCampaign().party, 2);
    const h2 = s2.heroes[0];
    // Middle of room A: (2, 11) and (4, 11) are open around (3, 11)
    h2.x = 3;
    h2.y = 11;
    s2.chests[0].x = 2;
    s2.chests[0].y = 11;
    s2.chests[0].opened = false;
    s2.chests[1].x = 4;
    s2.chests[1].y = 11;
    s2.chests[1].opened = false;
    expect(interactChoices(s2, h2).length).toBeGreaterThanOrEqual(2);
  });

  it('defaults tapToConfirm to false and persists it via mergeSettings', () => {
    expect(DEFAULTS.tapToConfirm).toBe(false);
    expect(mergeSettings({ tapToConfirm: true }).tapToConfirm).toBe(true);
    expect(mergeSettings({ tapToConfirm: 'yes' as unknown as boolean }).tapToConfirm).toBe(false);
  });

  it('ensureLang loads the words of another language', async () => {
    await ensureLang('fr');
    expect(t('menu.close', undefined, 'fr')).toBe('Fermer');
    expect(t('menu.close', undefined, 'en')).toBe('Close');
  });
});
