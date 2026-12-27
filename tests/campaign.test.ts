import { describe, expect, it } from 'vitest';
import { paidReward } from '../src/content/difficulty';
import { QUESTS } from '../src/content/quests';
import { finishQuest, newCampaign, unlockedQuests } from '../src/engine/campaign';
import { buy, canBuy } from '../src/engine/gear';
import { createGame } from '../src/engine/state';
import { SITES } from '../src/render/menuStages';
import { playQuest } from '../bot/bot';

describe('campaign', () => {
  it('unlocks quests one at a time', () => {
    const c = newCampaign();
    expect(unlockedQuests(c)).toEqual([QUESTS[0].id]);
    expect(unlockedQuests({ ...c, completed: [QUESTS[0].id] })).toEqual([QUESTS[0].id, QUESTS[1].id]);
    const all = QUESTS.map((q) => q.id);
    expect(unlockedQuests({ ...c, completed: all })).toEqual(all);
  });

  it('a won quest pays the reward to survivors and keeps their finds', () => {
    const c = newCampaign();
    const run = playQuest('ashgate', c.party, 1);
    expect(run.state.phase).toBe('won');
    const next = finishQuest(c, run.state, 100);
    expect(next.completed).toEqual(['ashgate']);
    const found = run.state.heroes.reduce((t, h) => t + h.gold, 0);
    expect(next.party.reduce((t, p) => t + p.gold, 0)).toBe(found + 100);
  });

  it('the reward told is the one paid, with the difficulty and the mutators', () => {
    const c = newCampaign(undefined, 'grimdark');
    const end = createGame(QUESTS[1], c.party, 3, { difficulty: 'grimdark', mutators: ['rising_tide'] });
    end.phase = 'won';
    const paid = paidReward(200, 'grimdark', ['rising_tide']);
    expect(paid).toBe(280);
    expect(finishQuest(c, end, 200).party.reduce((n, h) => n + h.gold, 0)).toBe(paid);
  });

  it('the shop respects gold, classes and slots', () => {
    const p = { ...newCampaign().party[3], gold: 1000 }; // arcanist
    expect(canBuy(p, 'broadsword')).toBe('shop.forbidden');
    expect(canBuy({ ...p, gold: 10 }, 'staff')).toBe('shop.tooPoor');
    const after = buy(p, 'staff');
    expect(after.gold).toBe(900);
    expect(after.equipment.weapon).toBe('staff');
    const sell = { ...newCampaign().party[0], gold: 1000, equipment: { shield: true } };
    expect(buy(sell, 'war_axe').equipment.shield).toBe(false);
    expect(canBuy(buy(sell, 'war_axe'), 'buckler')).toBe('shop.twoHanded');
  });

  it('has a spot on the war-table map for every quest', () => {
    expect(SITES.length).toBe(QUESTS.length);
  });
});
