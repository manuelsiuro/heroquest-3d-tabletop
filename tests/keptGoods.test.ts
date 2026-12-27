// Nothing gained by moving things about, nothing lost: finds put on and taken off, a second one of
// a kind, piles sold and handed over, a forged rune wherever its gear goes.
import { describe, expect, it } from 'vitest';
import { delveId } from '../src/content/delve/spec';
import { FINDS, type FindId } from '../src/content/finds/finds';
import { questById } from '../src/content/quests';
import { TRADE } from '../src/content/traders';
import { SPELLS } from '../src/content/spells';
import { campBuy, campSell, offerCost, sellable, sellGoods, sellPrice } from '../src/engine/market';
import { takeCache } from '../src/engine/chests';
import { type Campaign, campGive, findsGained, forgeUpgrade, newCampaign } from '../src/engine/campaign';
import { damageHero } from '../src/engine/combat';
import { previewAttack } from '../src/engine/combatPreview';
import { findSaver } from '../src/engine/finds/blow';
import { gainFind, giveFind, receiveFind, shedFind, stowFind, wearFind } from '../src/engine/finds/carry';
import { buy, canForge, forgeCost, tradeInRefund, wearFree } from '../src/engine/gear';
import { boardOfState, isFree, touching } from '../src/engine/queries';
import { heroAtk, heroDef, heroRanged } from '../src/engine/stats';
import { rollDrop } from '../src/engine/loot';
import { addMonster } from '../src/engine/spawn';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import type { Offer, PartyHero } from '../src/engine/types';
import { spellDice } from '../src/engine/growth';
import { ctxOf, hero, of, ok, place, revive, sandbox } from './helpers';

/** What a rune on plain gear costs. */
const RUNE_FORGE_COST = 400;

const DELVE = delveId({ size: 'long', floors: 3, floor: 0, seed: 5 });
const company = (change: (h: PartyHero) => void): Campaign => {
  const c = newCampaign();
  change(c.party[0]);
  return c;
};

describe('a find that gives Body or Mind', () => {
  it('heals nobody by being taken off and put on again', () => {
    const s = sandbox();
    const h = hero(s, 'sellsword');
    const ctx = ctxOf(s);
    gainFind(ctx, h.id, 'worldheart_orb');
    gainFind(ctx, h.id, 'ironwill_signet');
    const [max, mind] = [h.maxBody, h.mind];
    h.body = 5;
    h.mind = mind - 1;
    for (const [slot, id] of [['offhand', 'worldheart_orb'], ['ring', 'ironwill_signet']] as const) {
      expect(shedFind(ctx, h.id, slot)).toBeNull();
      expect(wearFind(ctx, h.id, id)).toBeNull();
    }
    expect([h.body, h.maxBody, h.mind]).toEqual([5, max, mind - 1]);
  });

  it('stays on a hero it alone keeps standing', () => {
    const s = sandbox();
    const h = hero(s, 'sellsword');
    const ctx = ctxOf(s);
    gainFind(ctx, h.id, 'worldheart_orb');
    h.body = 2;
    const before = JSON.stringify(h);
    ctx.ev.length = 0;
    expect(shedFind(ctx, h.id, 'offhand')).toBe('err.findNeeded');
    expect(JSON.stringify(h)).toBe(before);
    expect(ctx.ev).toEqual([]);
    // a lesser one does not take its place either; one as good does
    gainFind(ctx, h.id, 'riot_orb');
    expect(wearFind(ctx, h.id, 'riot_orb')).toBe('err.findNeeded');
    expect(h.finds).toMatchObject({ worn: { offhand: 'worldheart_orb' }, spare: ['riot_orb'] });
    h.body = 3;
    expect(wearFind(ctx, h.id, 'riot_orb')).toBeNull();
    expect(h.body).toBe(1);
  });

  it('that takes Body away is not put on by a hero with none to spare', () => {
    const s = sandbox();
    const h = hero(s, 'arcanist');
    const ctx = ctxOf(s);
    h.body = 1;
    gainFind(ctx, h.id, 'hairline_globe');
    expect(h.finds).toMatchObject({ worn: {}, spare: ['hairline_globe'] });
    expect([h.body, h.alive]).toEqual([1, true]);
  });
});

describe('a second one of a kind', () => {
  const evoker: FindId = 'squall_fan';

  it('of an evoker is kept, and can be sold', () => {
    const h = newCampaign().party[0];
    receiveFind(h, evoker);
    receiveFind(h, evoker);
    expect(sellable(h).filter((x) => 'find' in x.goods)).toEqual([{ goods: { find: evoker }, n: 2 }]);
    sellGoods(h, 'scribe', { find: evoker });
    expect(h.finds.pack).toEqual([{ id: evoker, left: 1 }]);
    sellGoods(h, 'scribe', { find: evoker });
    expect(h.finds.pack).toEqual([]);
  });

  it('of an evoker is not used up, and both rest together', () => {
    const s = sandbox();
    const ctx = ctxOf(s);
    const id: FindId = 'pocket_ziggurat';
    gainFind(ctx, 'sellsword', id);
    gainFind(ctx, 'sellsword', id);
    const r = ok(s, { a: 'useFind', find: id }).state;
    const every = (FINDS[id] as { use: { every: number } }).use.every;
    expect(hero(r, 'sellsword').finds.pack).toEqual([{ id, left: 2, ready: r.round + every }]);
    // nor does it wake by changing hands
    const given = ctxOf(r);
    giveFind(given, 'sellsword', 'ranger', id);
    expect(hero(r, 'ranger').finds.pack).toEqual([{ id, left: 2, ready: r.round + every }]);
  });

  it('of a wand is sold on its own, the one begun first; a quest that brought it says so', () => {
    const wand: FindId = 'cinder_wand';
    const c = company((h) => {
      h.gold = 0;
      stowFind(h, wand);
      h.finds.pack[0].left = 2;
    });
    const more = structuredClone(c);
    stowFind(more.party[0], wand);
    expect(findsGained(c.party, more.party)).toEqual([wand]);
    expect(findsGained(more.party, campGive(more, 'sellsword', 'ranger', wand).party)).toEqual([]);
    expect(sellable(more.party[0])).toContainEqual({ goods: { find: wand }, n: 2 });
    const once = campSell(more, 'sellsword', 'scribe', { find: wand });
    expect(once.party[0].finds.pack).toEqual([{ id: wand, left: 3 }]);
    const twice = campSell(once, 'sellsword', 'scribe', { find: wand });
    expect(twice.party[0].finds.pack).toEqual([]);
    expect(twice.party[0].gold).toBe(2 * once.party[0].gold);
  });
});

describe('a find that saves its wearer once a quest', () => {
  it('does not start afresh on the next hero', () => {
    const s = sandbox();
    const ctx = ctxOf(s);
    gainFind(ctx, 'sellsword', 'kindred_tear');
    const h = hero(s, 'sellsword');
    expect(findSaver(h)).not.toBeNull();
    damageHero(ctx, h, 99, 'hazard');
    expect(h.alive).toBe(true);
    const slot = Object.keys(h.finds.worn)[0] as 'amulet';
    h.body = h.maxBody;
    expect(shedFind(ctx, 'sellsword', slot)).toBeNull();
    expect(giveFind(ctx, 'sellsword', 'ranger', 'kindred_tear')).toBeNull();
    expect(wearFind(ctx, 'ranger', 'kindred_tear')).toBeNull();
    expect(findSaver(hero(s, 'ranger'))).toBeNull();
  });
});

describe('a rune forged on gear', () => {
  const forged = (): PartyHero => ({ ...newCampaign().party[0], gold: 1000, equipment: { weapon: 'short_sword', weaponRune: 1, body: 'chain_mail', armorRune: 1 } });

  it('counts in its price, sold or traded in alike', () => {
    const h = forged();
    const axe: Offer = { goods: { item: 'war_axe' }, price: 450 };
    const paid = sellPrice(h, 'smith', { item: 'short_sword' });
    expect(paid).toBe(Math.floor((150 + RUNE_FORGE_COST) * TRADE.known));
    expect(offerCost(h, axe)).toBe(450 - paid);
    expect(sellPrice(h, 'smith', { item: 'chain_mail' })).toBe(Math.floor((350 + RUNE_FORGE_COST) * TRADE.known));
    // the same sword off the shelf has none
    expect(sellPrice(h, 'smith', { item: 'broadsword' })).toBe(Math.floor(300 * TRADE.known));
    const gold = h.gold;
    expect(sellGoods(h, 'smith', { item: 'short_sword' })).toBe(paid);
    expect(h.gold).toBe(gold + paid);
    expect(h.equipment).toEqual({ weapon: undefined, body: 'chain_mail', armorRune: 1 });
  });

  it('goes with a two-handed weapon a buckler puts away', () => {
    const h = wearFree({ ...forged(), equipment: { weapon: 'war_axe', weaponRune: 1 } }, 'buckler');
    expect(h.equipment.weaponRune).toBeUndefined();
    expect(tradeInRefund(h, 'broadsword')).toBe(0);
  });

  it('is not thrown away for a plain weapon found in a cache', () => {
    const s = sandbox(undefined, 1);
    const h = hero(s, 'sellsword');
    h.equipment = { weapon: 'short_sword', helm: true, shield: true, body: 'chain_mail' };
    const ctx = ctxOf(s);
    const forged = structuredClone(h);
    forged.equipment.weaponRune = 1;
    expect(takeCache(ctx, forged)).toBeNull();
    // the blade it replaces is paid for
    expect(takeCache(ctx, h)).toEqual({ gear: 'broadsword', gold: tradeInRefund({ ...h, equipment: { weapon: 'short_sword' } }, 'broadsword') });
    expect(h.equipment.weapon).toBe('broadsword');
  });

  it('nothing changes hands while foes are awake', () => {
    const s = sandbox(undefined, 1);
    const ctx = ctxOf(s);
    stowFind(hero(s, 'sellsword'), 'kindred_tear');
    const foe = s.monsters[0];
    Object.assign(foe, { alive: true, aware: true });
    expect(giveFind(ctx, 'sellsword', 'ranger', 'kindred_tear')).toBe('err.findFight');
    foe.aware = false;
    expect(giveFind(ctx, 'sellsword', 'ranger', 'kindred_tear')).toBeNull();
  });

  it('a foe called up by another leaves nothing, not even a named one', () => {
    const s = sandbox(undefined, 1);
    const ctx = ctxOf(s);
    s.dry = 99;
    rollDrop(ctx, addMonster(ctx, 'goblin', 5, 5, 'ritual'));
    expect(s.loot).toEqual([]);
    rollDrop(ctx, addMonster(ctx, 'goblin', 5, 5, 'tide'));
    expect(s.loot.length).toBe(1);
  });

  it('forges a rune on a weapon, on armour and on a caster’s focus, and at least half its price comes back in trade', () => {
    const camp = newCampaign();
    const funded = {
      ...camp,
      party: camp.party.map((h) =>
        h.cls === 'sellsword'
          ? { ...h, gold: 1200, equipment: { ...h.equipment, weapon: 'broadsword' as const, body: 'chain_mail' as const } }
          : h.cls === 'arcanist'
            ? { ...h, gold: 500 }
            : h
      ),
    };
    const ss0 = funded.party.find((h) => h.cls === 'sellsword')!;
    const baseAtk = heroAtk(ss0);
    const baseDef = heroDef(ss0);
    expect(canForge(ss0, 'focus')).toBe('shop.forbidden');

    let next = forgeUpgrade(funded, 'sellsword', 'weaponRune');
    next = forgeUpgrade(next, 'sellsword', 'armorRune');
    const ss1 = next.party.find((h) => h.cls === 'sellsword')!;
    expect(ss1.gold).toBe(1200 - forgeCost(ss0, 'weaponRune') - forgeCost(ss0, 'armorRune'));
    expect(heroAtk(ss1)).toBe(baseAtk + 1);
    expect(heroDef(ss1)).toBe(baseDef + 1);
    expect(canForge(ss1, 'weaponRune')).toBe('shop.owned');
    expect(tradeInRefund(ss1, 'war_axe')).toBeGreaterThanOrEqual(Math.floor(forgeCost(ss0, 'weaponRune') / 2));

    const replaced = buy({ ...ss1, gold: 1000 }, 'war_axe');
    expect(replaced.equipment.weaponRune).toBeUndefined();

    const arcCamp = forgeUpgrade(next, 'arcanist', 'focus');
    const arc = arcCamp.party.find((h) => h.cls === 'arcanist')!;
    expect(arc.gold).toBe(500 - forgeCost(next.party.find((h) => h.cls === 'arcanist')!, 'focus'));
    const s = createGame(questById('lanterns'), arcCamp.party, 1);
    const hArc = s.heroes.find((h) => h.id === 'arcanist')!;
    expect(spellDice(hArc, SPELLS.cinder_bolt)).toBe(SPELLS.cinder_bolt.dice! + 1);
  });
});

describe('the company’s own Body goes down with it', () => {
  it('a delve keeps the difficulty’s bonus and the wounds', () => {
    const party = freshParty();
    party[1].wounds = 2;
    const q = questById(DELVE);
    const plain = createGame(q, freshParty(), 1).heroes;
    const story = createGame(q, freshParty(), 1, { difficulty: 'story' }).heroes;
    story.forEach((h, i) => expect([h.maxBody, h.body]).toEqual([plain[i].maxBody + 2, plain[i].maxBody + 2]));
    expect(createGame(q, party, 1, { difficulty: 'grimdark' }).heroes[1].maxBody).toBe(plain[1].maxBody - 2);
  });
});

describe('the preview of a shot', () => {
  it('at a foe diagonally next to an archer is of the bow, as the shot is', () => {
    const s = sandbox();
    const b = boardOfState(s);
    const h = hero(s, 'ranger');
    for (const o of s.heroes) if (o !== h) o.escaped = true;
    outer: for (let y = 1; y < b.h - 1; y++)
      for (let x = 1; x < b.w - 1; x++) {
        const free = (tx: number, ty: number) => isFree(s, b, tx, ty);
        if (!free(x, y) || !free(x + 1, y) || !free(x + 1, y + 1) || !touching(s, b, x, y, x + 1, y) || !touching(s, b, x + 1, y, x + 1, y + 1)) continue;
        place(s, 'ranger', x, y);
        revive(s, s.monsters[0].id, x + 1, y + 1);
        break outer;
      }
    const m = s.monsters[0];
    const p = previewAttack(s, 'ranger', m.id)!;
    const shot = of(step(s, { a: 'attack', target: m.id }).events, 'attack')[0];
    expect(shot.ranged).toBe(true);
    expect(p).toMatchObject({ ranged: true, atkDice: heroRanged(h, m) });
    expect(shot.atk).toHaveLength(p.atkDice);
  });
});

describe('buying a find twice', () => {
  it('gives two', () => {
    let c = company((h) => (h.gold = 2000));
    for (const key of ['a', 'b']) c = campBuy(c, 'sellsword', { goods: { find: 'squall_fan' }, price: 140, once: true, key });
    expect(sellable(c.party[0]).find((x) => 'find' in x.goods)?.n).toBe(2);
    expect(buy(c.party[0], 'short_sword').finds).toEqual(c.party[0].finds);
  });
});
