// What a difficulty and a delve's mutators change: Body, dread, wounds, sight, elites and the reward.
import { describe, expect, it } from 'vitest';
import { DIFFICULTY_DEFS, LESSONS, MAX_WOUNDS, MUTATOR_DEFS, rewardMultiplier, WOUND_HEAL_COST } from '../src/content/difficulty';
import { DREAD } from '../src/content/dread';
import { HEROES } from '../src/content/heroes';
import { delveId } from '../src/content/delve/spec';
import { questById } from '../src/content/quests';
import { boardOf } from '../src/engine/board';
import { DEEDS } from '../src/content/deeds';
import { canHealWound, easiestOf, finishQuest, healWound, newCampaign, setDifficulty, type Campaign } from '../src/engine/campaign';
import { tideRound } from '../src/engine/tide';
import { computeVisible } from '../src/engine/los';
import { createGame } from '../src/engine/state';
import type { Difficulty, GameState, QuestDef } from '../src/engine/types';
import { mendCampaign } from '../src/game/saveCheck';
import './fixtures/quests';

describe('difficulty modes', () => {
  it('story mode boosts maxBody, gives a free draught when empty, slows dread, and reduces reward', () => {
    const camp = newCampaign(undefined, 'story');
    expect(camp.difficulty).toBe('story');
    const q = questById('lanterns');
    const party = camp.party.map((h) => ({ ...h, draughts: 0 }));
    const s = createGame(q, party, 11, { difficulty: 'story' });
    expect(s.difficulty).toBe('story');
    for (const h of s.heroes) {
      expect(h.maxBody).toBe(HEROES[h.cls].body + 2);
      expect(h.body).toBe(h.maxBody);
      expect(h.draughts).toBe(1);
    }
    expect(rewardMultiplier('story')).toBeCloseTo(DIFFICULTY_DEFS.story.rewardMult);

    // Dread advances only on even rounds (roundFrom=2, dreadEvery=2)
    s.round = 2;
    s.dread = 0;
    tideRound({ s, b: boardOf(q), q, ev: [] });
    expect(s.dread).toBe(DREAD.round);
    s.round = 3;
    s.dread = 0;
    tideRound({ s, b: boardOf(q), q, ev: [] });
    expect(s.dread).toBe(0);
    s.round = 4;
    s.dread = 0;
    tideRound({ s, b: boardOf(q), q, ev: [] });
    expect(s.dread).toBe(DREAD.round);
  });

  it('standard mode leaves difficulty omitted and reward multiplier at 1', () => {
    const camp = newCampaign();
    expect(camp.difficulty).toBeUndefined();
    const s = createGame(questById('lanterns'), camp.party, 11);
    expect(s.difficulty).toBeUndefined();
    expect(s.mutators).toBeUndefined();
    expect(s.dread).toBe(0);
    expect(rewardMultiplier('standard')).toBe(1);
  });

  it('grimdark starts at dread 2, scales reward +25%, applies wounds on fall, and heals wounds for gold', () => {
    const camp = newCampaign(undefined, 'grimdark');
    const q = questById('lanterns');
    const s = createGame(q, camp.party, 11, { difficulty: 'grimdark' });
    expect(s.difficulty).toBe('grimdark');
    expect(s.dread).toBe(2);
    expect(DIFFICULTY_DEFS.grimdark.allowUndo).toBe(false);

    // Simulate win with one fallen hero
    s.phase = 'won';
    const fallenHero = s.heroes[0];
    fallenHero.alive = false;
    const after = finishQuest(camp, s, 400);
    // 400 * 1.25 = 500 split among 3 survivors -> 166 each
    const survivorGold = Math.floor(Math.round(400 * 1.25) / 3);
    expect(after.party.find((h) => h.cls !== fallenHero.cls)!.gold).toBe(survivorGold);
    const wounded = after.party.find((h) => h.cls === fallenHero.cls)!;
    expect(wounded.wounds).toBe(1);

    // Wound reduces starting maxBody in next quest
    const s2 = createGame(q, after.party, 12, { difficulty: 'grimdark' });
    expect(s2.heroes.find((h) => h.cls === fallenHero.cls)!.maxBody).toBe(HEROES[fallenHero.cls].body - 1);

    // Wounds cap at MAX_WOUNDS
    s2.phase = 'won';
    s2.heroes[0].alive = false;
    const after2 = finishQuest(after, s2, 400);
    const w2 = after2.party.find((h) => h.cls === fallenHero.cls)!;
    expect(w2.wounds).toBe(MAX_WOUNDS);

    // Too poor to heal when gold=0
    expect(canHealWound(w2)).toBe('shop.tooPoor');
    const richParty = after2.party.map((h) => (h.cls === fallenHero.cls ? { ...h, gold: WOUND_HEAL_COST + 20 } : h));
    const richCamp = { ...after2, party: richParty };
    const healed = healWound(richCamp, fallenHero.cls);
    const hw = healed.party.find((h) => h.cls === fallenHero.cls)!;
    expect(hw.gold).toBe(20);
    expect(hw.wounds).toBe(MAX_WOUNDS - 1);

    // No wounds error when healthy
    const healthy = healed.party.find((h) => h.cls !== fallenHero.cls)!;
    expect(canHealWound(healthy)).toBe('shop.noWounds');
  });
});

describe('delve mutators', () => {
  it('stacks reward multipliers cleanly across difficulty and mutators', () => {
    expect(rewardMultiplier('grimdark', ['darker_vaults', 'rising_tide', 'elite_patrols'])).toBeCloseTo(1.25 + 0.15 + 0.15 + 0.2);
    expect(rewardMultiplier('standard', ['darker_vaults', 'darker_vaults'])).toBeCloseTo(1 + MUTATOR_DEFS.darker_vaults.rewardBonus);
  });

  it('darker_vaults caps vision radius to 5 tiles and disables full-room auto-light', () => {
    const q = questById('cinders');
    const b = boardOf(q);
    const s = createGame(q, newCampaign().party, 5, { mutators: ['darker_vaults'] });
    const h = s.heroes[0];
    // Move all heroes to one corner of a room/corridor so we can test distance cap accurately
    for (const hh of s.heroes) {
      hh.x = h.x;
      hh.y = h.y;
    }
    const vis = computeVisible(b, s);
    for (let i = 0; i < vis.length; i++) {
      if (!vis[i]) continue;
      const dist = Math.max(Math.abs((i % b.w) - h.x), Math.abs(Math.floor(i / b.w) - h.y));
      expect(dist).toBeLessThanOrEqual(MUTATOR_DEFS.darker_vaults.visionRange!);
    }
  });

  it('rising_tide accelerates dread gain by +1 and spawns wanderers every 4 rounds', () => {
    const q = questById('lanterns');
    const b = boardOf(q);
    const s = createGame(q, newCampaign().party, 7, { mutators: ['rising_tide'] });
    s.round = 2;
    s.dread = 0;
    tideRound({ s, b, q, ev: [] });
    expect(s.dread).toBe(DREAD.round + 1);

    // At high dread (level >= 2), round 4 spawns a tide wanderer
    s.round = 4;
    s.dread = 12;
    const before = s.monsters.length;
    tideRound({ s, b, q, ev: [] });
    expect(s.monsters.length).toBe(before + 1);
  });

  it('elite_patrols guarantees at least 2 non-boss elites on multi-monster non-tutorial quests', () => {
    const q = questById('lanterns');
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = createGame(q, newCampaign().party, seed, { mutators: ['elite_patrols'] });
      const elites = s.monsters.filter((m) => !m.boss && m.elite);
      expect(elites.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('a difficulty changed at the camp', () => {
  const won = (c: Campaign, id: string) => {
    const s = createGame(questById(id), c.party, 5, { difficulty: c.difficulty });
    return finishQuest(c, { ...s, phase: 'won' }, 100);
  };
  /** Whether felling the king now, on the camp's difficulty, earns the deed. */
  const deed = (c: Campaign) => {
    const s = createGame(questById('throne'), c.party, 5, { difficulty: c.difficulty });
    const end: GameState = { ...s, phase: 'won' };
    return DEEDS.grim_king({ won: true, order: 9, end, campaign: finishQuest(c, end, 100) } as Parameters<(typeof DEEDS)['grim_king']>[0]);
  };

  it('holds from the next quest on: one under way keeps its own, its reward too', () => {
    const c = newCampaign();
    const under = createGame(questById('ashgate'), c.party, 5, { difficulty: c.difficulty });
    const now = setDifficulty(c, 'grimdark');
    expect(now.difficulty).toBe('grimdark');
    expect(finishQuest(now, { ...under, phase: 'won' }, 100).party).toEqual(finishQuest(c, { ...under, phase: 'won' }, 100).party);
  });

  it('changes nothing for a company that has won nothing yet', () => {
    const c = newCampaign();
    expect(easiestOf(c)).toBeNull();
    expect(setDifficulty(setDifficulty(c, 'grimdark'), 'standard')).toEqual(c);
    expect(deed(setDifficulty(c, 'grimdark'))).toBe(true);
  });

  it('is remembered: the grimmest deed wants every victory on Grimdark', () => {
    const grim = won(newCampaign(undefined, 'grimdark'), 'ashgate');
    expect(easiestOf(grim)).toBe('grimdark');
    expect(deed(grim)).toBe(true);
    // a look at another difficulty costs nothing; a quest won on it does
    expect(deed(setDifficulty(setDifficulty(grim, 'story'), 'grimdark'))).toBe(true);
    const eased = setDifficulty(won(setDifficulty(grim, 'story'), 'lanterns'), 'grimdark');
    expect(easiestOf(eased)).toBe('story');
    expect(deed(eased)).toBe(false);
    // one switched to it for the last quest
    expect(deed(setDifficulty(won(newCampaign(), 'ashgate'), 'grimdark'))).toBe(false);
  });

  it('counts a quest begun on an easier one and won after the change', () => {
    const c = won(newCampaign(undefined, 'grimdark'), 'ashgate');
    const easy = createGame(questById('lanterns'), c.party, 5, { difficulty: 'story' });
    expect(easiestOf(finishQuest(c, { ...easy, phase: 'won' }, 100))).toBe('story');
  });

  it('reads an old campaign as won on the difficulty it was begun on, and mends a damaged one', () => {
    const old = { ...newCampaign(undefined, 'grimdark'), completed: ['ashgate'] };
    expect([easiestOf(old), deed(old)]).toEqual(['grimdark', true]);
    const plain = { ...newCampaign(), completed: ['ashgate'] };
    expect([easiestOf(plain), deed(setDifficulty(plain, 'grimdark'))]).toEqual(['standard', false]);
    expect(mendCampaign({ ...old, easiest: 'nightmare' as Difficulty })?.easiest).toBeUndefined();
    expect(mendCampaign({ ...old, easiest: 'story' })?.easiest).toBe('story');
  });

  it('forgets nothing over a peaceful visit, which is no victory', () => {
    const grim = won(newCampaign(undefined, 'grimdark'), 'ashgate');
    const s = createGame(questById('vale.alderwick@1'), grim.party, 5, { difficulty: 'story' });
    expect(easiestOf(finishQuest(grim, { ...s, phase: 'won' }, 0))).toBe('grimdark');
  });
});

describe('hard lessons', () => {
  const lost = (c: Campaign, id: string, difficulty?: Difficulty) => finishQuest(c, { ...createGame(questById(id), c.party, 1, { difficulty }), phase: 'lost' }, 0);

  it('one for each defeat in a chapter not won yet, up to the most; none on Grimdark, in the vale or in the Deep Vaults', () => {
    let c = newCampaign();
    for (let n = 1; n <= LESSONS.most + 1; n++) {
      c = lost(c, 'lanterns');
      expect(c.lessons).toBe(Math.min(LESSONS.most, n));
    }
    expect(mendCampaign(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(mendCampaign({ ...c, lessons: 99 })!.lessons).toBe(LESSONS.most);
    const sworn: Campaign = { ...newCampaign(), cycle: 2, oaths: ['cup'] };
    expect(lost(sworn, 'lanterns')).toBe(sworn);
    expect(lost({ ...sworn, oaths: undefined }, 'lanterns').lessons).toBe(1);
    for (const [id, difficulty, completed] of [['lanterns', 'grimdark', []], ['lanterns', 'standard', ['lanterns']], ['vale.barrow@3', 'standard', []], [delveId({ size: 'long', floors: 1, floor: 0, seed: 1 }), 'standard', []]] as const) {
      const before = { ...newCampaign(), completed: [...completed] };
      expect(lost(before, id, difficulty), id).toBe(before);
    }
  });

  it('foes gain less for each, and less on Story, of their Body, their dice and a boss’s Body', () => {
    // (the fixture has no creatures of its own)
    const throne: QuestDef = { ...questById('throne'), habitats: ['crypts', 'orbhall'] };
    const sum = (opts: { lessons?: number; difficulty?: Difficulty; cycle?: number }) =>
      Array.from({ length: 12 }, (_, seed) => createGame(throne, newCampaign().party, seed + 1, opts).monsters.reduce((n, m) => n + m.maxBody + m.atk, 0)).reduce((a, b) => a + b, 0);
    for (const cycle of [undefined, 2]) {
      const all = [0, 1, LESSONS.most].map((lessons) => sum({ lessons, cycle }));
      expect(all[1]).toBeLessThan(all[0]);
      expect(all[2]).toBeLessThan(all[1]);
      expect(sum({ difficulty: 'story', cycle })).toBeLessThan(all[1]);
    }
    // (more of them are elites there)
    expect(sum({ difficulty: 'grimdark', lessons: 0 })).toBeGreaterThanOrEqual(sum({}));
  });
});
