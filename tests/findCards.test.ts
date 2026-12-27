// What an item card says of a find: its grade, what a hero gains and loses by wearing it, whom it
// suits better, whether it is new; the order of a long list; what the results screen makes much of.
import { describe, expect, it } from 'vitest';
import { FIND_IDS, FINDS } from '../src/content/finds/finds';
import { GRADES, gradeOf, greatest, isGreat, notable } from '../src/content/finds/grades';
import { slotOf } from '../src/content/finds/powers';
import { campGive, campLook, campWear, holdersOf, newCampaign } from '../src/engine/campaign';
import { gainFind, markNew, newFinds } from '../src/engine/finds/carry';
import { wornChange } from '../src/engine/finds/compare';
import { betterFor, wearGain } from '../src/engine/finds/worth';
import { heroAtk, heroDef } from '../src/engine/stats';
import type { HeroClass, PartyHero } from '../src/engine/types';
import { mendCampaign } from '../src/game/saveCheck';
import { en } from '../src/i18n/en';
import { linesFor } from '../src/ui/chronicle';
import { inOrder } from '../src/ui/finds/order';
import { hero, ok, sandbox } from './helpers';

const party = () => newCampaign().party;
const of = (p: PartyHero[], cls: HeroClass) => p.find((h) => h.cls === cls)!;

describe('grades', () => {
  it('every find has one of the five, each with a name', () => {
    const seen = new Set(FIND_IDS.map(gradeOf));
    expect([...seen].sort()).toEqual([...GRADES]);
    for (const g of GRADES) expect(en[`grade.${g}`]).toBeTruthy();
  });

  it('the best of a heap lights it, if it is great', () => {
    expect(greatest(['cellar_fang', 'oathblade', 'towerfall'])).toBeNull();
    expect(greatest(['cellar_fang', 'swiftfeather', 'threefold_doom'])).toBe('threefold_doom');
    expect(isGreat('towerfall')).toBe(false);
  });

  it('a quest makes much of its prize and the great finds; else of its best fine one', () => {
    expect(notable(['cellar_fang', 'oathblade'], 'oathblade')).toEqual(['oathblade']);
    expect(notable(['cellar_fang', 'swiftfeather', 'towerfall'])).toEqual(['swiftfeather']);
    expect(notable(['cellar_fang', 'towerfall', 'reedcutter'])).toEqual(['towerfall']);
    expect(notable(['cellar_fang', 'oathblade'])).toEqual([]);
  });

  it('the chronicle says the grade of what is gained', () => {
    const s = sandbox();
    s.loot = [{ id: 'l1', x: 2, y: 1, gold: 5, items: [], finds: ['oakhewer'] }];
    const walked = ok(ok(s, { a: 'roll' }).state, { a: 'move', x: 2, y: 1 });
    expect(JSON.stringify(linesFor(walked.events, walked.state))).toContain('"grade":{"k":"grade.2"}');
  });
});

describe('the comparison', () => {
  it('tells the dice as the rules count them, for every find and hero', () => {
    for (const h of party())
      for (const id of FIND_IDS) {
        const d = wornChange(h, { find: id });
        if (!d) continue;
        const after = campWear({ ...newCampaign(), party: [{ ...h, finds: { ...h.finds, spare: [id] } }] }, h.cls, id).party[0];
        expect([id, d.stats.attack ?? 0, d.stats.defence ?? 0]).toEqual([id, heroAtk(after) - heroAtk(h), heroDef(after) - heroDef(h)]);
      }
  });

  it('against what is worn there: the powers it brings and those that go', () => {
    const h = of(party(), 'sellsword');
    h.finds.worn.weapon = 'oathblade';
    expect(wornChange(h, { find: 'hellvein_blade' })).toEqual({ off: 'oathblade', stats: { attack: 1 }, gained: [['sear', 1], ['proof', ['burn']]], lost: [['brink', 1]] });
    // what another find gives already is told as the difference
    h.finds.worn.talisman = 'wyrmcoil_medal';
    expect(wornChange(h, { find: 'threefold_doom' })!.gained).toEqual([['cleave', 2], ['stun', 15]]);
    expect(h.finds.worn.weapon).toBe('oathblade');
  });

  it('says nothing for what they may not wear, a rune apart from its slot, or what is used', () => {
    const h = of(party(), 'arcanist');
    expect(wornChange(h, { find: 'oathblade' })).toBeNull();
    const used = FIND_IDS.find((id) => !slotOf(FINDS[id]))!;
    expect(wornChange(h, { find: used })).toBeNull();
  });

  it('names the companion who gains more, and nobody when the holder gains the most', () => {
    const p = party();
    // a great axe is not for the arcanist
    const best = betterFor(p, of(p, 'arcanist'), 'longmoon_axe');
    expect(best).not.toBeNull();
    expect(betterFor(p, of(p, best!), 'longmoon_axe')).toBeNull();
    expect(wearGain(of(p, 'arcanist'), 'longmoon_axe')).toBe(0);
    expect(betterFor(p, p[0], 'afterglow_rune')).toBeNull();
  });
});

describe('new finds', () => {
  it('are marked until looked at, handed over or bought', () => {
    const s = sandbox();
    const h = hero(s, 'sellsword');
    gainFind({ s, ev: [] } as never, 'sellsword', 'oakhewer');
    expect(newFinds(h)).toEqual(['oakhewer']);
    const c = newCampaign();
    markNew(c.party[0], 'oakhewer');
    c.party[0].finds.spare = ['oakhewer'];
    const cls = c.party[0].cls;
    expect(newFinds(campWear(c, cls, 'oakhewer').party[0])).toEqual([]);
    expect(newFinds(campLook(c, cls, ['oakhewer']).party[0])).toEqual([]);
    expect(campLook(c, cls, ['oakhewer']).party[0].finds).not.toHaveProperty('fresh');
    expect(campGive(c, cls, c.party[1].cls, 'oakhewer').party.flatMap(newFinds)).toEqual([]);

    s.traders = [{ id: 'v1', trader: 'smith', x: 2, y: 1, stock: [{ goods: { find: 'oathblade' }, price: 0, once: true }] }];
    expect(newFinds(hero(ok(s, { a: 'buy', hero: 'sellsword', trader: 'v1', offer: 0 }).state, 'sellsword'))).toEqual(['oakhewer']);
  });

  it('a save keeps the marks of finds it holds, and an older save has none', () => {
    const c = JSON.parse(JSON.stringify(newCampaign()));
    expect(mendCampaign(structuredClone(c))!.party[0].finds).not.toHaveProperty('fresh');
    c.party[0].finds.spare = ['oakhewer'];
    c.party[0].finds.fresh = ['oakhewer', 'towerfall', 'sword_from_the_future', 3];
    expect(mendCampaign(c)!.party[0].finds.fresh).toEqual(['oakhewer']);
    c.party[0].finds.fresh = 'yes';
    expect(newFinds(mendCampaign(c)!.party[0])).toEqual([]);
  });

  it('whoever gained a find comes first among those who have it', () => {
    const p = party();
    p[0].finds.spare = ['oathblade'];
    const after = structuredClone(p);
    after[2].finds.spare = ['oathblade'];
    expect(holdersOf(after, 'oathblade', p)).toEqual([p[2].cls, p[0].cls]);
  });
});

it('a long list goes by kind or by grade, or shows one kind', () => {
  const used = FIND_IDS.find((id) => !slotOf(FINDS[id]))!;
  const rows = [used, 'rough_pelt', 'cellar_fang', 'threefold_doom', 'bastion_plate'].map((id) => ({ id: id as (typeof FIND_IDS)[number] }));
  const ids = (o: Parameters<typeof inOrder>[1]) => inOrder(rows, o).map((r) => r.id);
  expect(ids({ by: 'kind', kind: null })).toEqual(['threefold_doom', 'cellar_fang', 'bastion_plate', 'rough_pelt', used]);
  expect(ids({ by: 'grade', kind: null }).slice(0, 2)).toEqual(['threefold_doom', 'bastion_plate']);
  expect(ids({ by: 'grade', kind: 'armour' })).toEqual(['bastion_plate', 'rough_pelt']);
});
