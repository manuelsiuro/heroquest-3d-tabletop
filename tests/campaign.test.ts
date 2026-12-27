import { describe, expect, it } from 'vitest';
import { ASHGATE } from './fixtures/quests';
import { questPay } from '../src/content/reckoning';
import { QUESTS } from '../src/content/quests';
import { TRADE } from '../src/content/traders';
import { ITEMS } from '../src/content/items';
import { finishQuest, newCampaign, resolvePendingTrinket, setHeroSchools, transferGold, unlockedQuests } from '../src/engine/campaign';
import { buy, canBuy, tradeInRefund } from '../src/engine/gear';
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
    const paid = questPay(200, { difficulty: 'grimdark', mutators: ['rising_tide'] });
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

  it('pays the smith’s price in trade-in on replacing weapon/body and dropping buckler for war_axe', () => {
    const c = newCampaign();
    const ss = { ...c.party[0], gold: 1000 };
    const withBroad = buy(ss, 'broadsword');
    const withShield = buy(withBroad, 'buckler');
    const refund = Math.floor(ITEMS.broadsword.price * TRADE.known) + Math.floor(ITEMS.buckler.price * TRADE.known);
    expect(tradeInRefund(withShield, 'war_axe')).toBe(refund);
    const beforeGold = withShield.gold;
    const withAxe = buy(withShield, 'war_axe');
    expect(withAxe.equipment.weapon).toBe('war_axe');
    expect(withAxe.equipment.shield).toBe(false);
    expect(beforeGold - withAxe.gold).toBe(ITEMS.war_axe.price - refund);
  });

  it('blocks trap_kit for Runesmith, transfers gold, and respecs caster schools', () => {
    let c = newCampaign();
    const rs = { ...c.party.find((h) => h.cls === 'runesmith')!, gold: 500 };
    expect(canBuy(rs, 'trap_kit')).toBe('shop.forbidden');

    c = { ...c, party: c.party.map((h) => (h.cls === 'sellsword' ? { ...h, gold: 200 } : h.cls === 'arcanist' ? { ...h, gold: 20 } : h)) };
    c = transferGold(c, 'sellsword', 'arcanist', 75);
    expect(c.party.find((h) => h.cls === 'sellsword')!.gold).toBe(125);
    expect(c.party.find((h) => h.cls === 'arcanist')!.gold).toBe(95);

    c = setHeroSchools(c, 'arcanist', ['storm', 'grove']);
    expect(c.party.find((h) => h.cls === 'arcanist')!.schools).toEqual(['storm', 'grove']);
    // keeps limit
    c = setHeroSchools(c, 'ranger', ['frost', 'ember']);
    expect(c.party.find((h) => h.cls === 'ranger')!.schools).not.toHaveLength(2);
  });

  it('clears pendingTrinket when finishQuest completes', () => {
    const c = { ...newCampaign(), pendingTrinket: { hero: 'sellsword' as const, options: ['bloodstone' as const], source: 'boss' as const } };
    const g = createGame(ASHGATE, c.party, 1);
    g.phase = 'won';
    expect(finishQuest(c, g, 100).pendingTrinket).toBeUndefined();
  });

  it('resolvePendingTrinket equips valid trinket, handles decline, and clears pendingTrinket', () => {
    const base = {
      ...newCampaign(),
      pendingTrinket: { hero: 'sellsword' as const, options: ['bloodstone' as const], source: 'boss' as const },
    };
    const picked = resolvePendingTrinket(base, 'bloodstone');
    expect(picked.pendingTrinket).toBeUndefined();
    expect(picked.party.find((h) => h.cls === 'sellsword')?.trinket).toBe('bloodstone');

    const declined = resolvePendingTrinket(base, null);
    expect(declined.pendingTrinket).toBeUndefined();
    expect(declined.party.find((h) => h.cls === 'sellsword')?.trinket).toBeUndefined();
  });
});
