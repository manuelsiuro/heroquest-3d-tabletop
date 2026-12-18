import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { ASHGATE } from '../src/content/quests/ashgate';
import { newCampaign, unlockedQuests } from '../src/engine/campaign';
import * as dev from '../src/engine/devOps';
import { boardOfState, heroById, isFree, visibleOf } from '../src/engine/queries';
import { damageHero, resolveAttack } from '../src/engine/combat';
import type { Ctx } from '../src/engine/ctx';
import { createGame, freshParty } from '../src/engine/state';
import { ITEMS } from '../src/content/items';
import { GameState, HERO_ORDER } from '../src/engine/types';

const game = (q = ASHGATE) => createGame(q, freshParty(), 1);
const run = (s: GameState, fn: (ctx: Ctx) => string | void) => {
  const r = dev.devStep(s, fn);
  expect(r.error).toBeUndefined();
  return r;
};

describe('developer cheats', () => {
  it('never change the state they are given', () => {
    const s = game();
    const before = structuredClone(s);
    run(s, dev.addGold('all', 100));
    expect(s).toEqual(before);
  });

  it('add, set and floor gold', () => {
    let s = run(game(), dev.addGold('all', 100)).state;
    expect(s.heroes.every((h) => h.gold === 100)).toBe(true);
    s = run(s, dev.addGold('ranger', -500)).state;
    expect(heroById(s, 'ranger').gold).toBe(0);
    s = run(s, dev.setGold('arcanist', 42)).state;
    expect(heroById(s, 'arcanist').gold).toBe(42);
  });

  it('heal, change Body and give belt items', () => {
    let s = game();
    heroById(s, 'sellsword').body = 2;
    s = run(s, dev.healFull('sellsword')).state;
    expect(heroById(s, 'sellsword').body).toBe(heroById(s, 'sellsword').maxBody);
    s = run(s, dev.changeBody('sellsword', -99)).state;
    expect(heroById(s, 'sellsword').body).toBe(1);
    s = run(s, dev.giveConsumable('all', 'holy_water', 2)).state;
    expect(s.heroes.every((h) => h.holyWater === 2)).toBe(true);
  });

  it('give and take belt items (fire flask, smoke bomb, ember scroll)', () => {
    let s = run(game(), dev.giveConsumable('all', 'fire_flask', 2)).state;
    expect(s.heroes.every((h) => h.belt?.fire_flask === 2)).toBe(true);
    s = run(s, dev.giveConsumable('ranger', 'fire_flask', -5)).state;
    expect(heroById(s, 'ranger').belt?.fire_flask).toBe(0);
    s = run(s, dev.giveConsumable('ranger', 'ember_scroll', 1)).state;
    expect(heroById(s, 'ranger').belt).toEqual({ fire_flask: 0, ember_scroll: 1 });
    const c = dev.campaignConsumable(newCampaign(), 'arcanist', 'smoke_bomb', 2);
    expect(c.party.find((p) => p.cls === 'arcanist')!.belt).toEqual({ smoke_bomb: 2 });
    expect(c.party.find((p) => p.cls === 'ranger')!.belt).toEqual({});
  });

  it('equip with the Armory rules, for free', () => {
    let s = game();
    s = run(s, dev.equip('sellsword', 'buckler')).state;
    s = run(s, dev.equip('sellsword', 'war_axe')).state;
    const h = heroById(s, 'sellsword');
    expect(h.equipment.weapon).toBe('war_axe');
    expect(h.equipment.shield).toBe(false); // two-handed
    expect(h.gold).toBe(0);
    s = run(s, dev.equip('sellsword', 'plate')).state;
    s = run(s, dev.equip('sellsword', 'chain_mail')).state;
    expect(heroById(s, 'sellsword').equipment.body).toBe('chain_mail');
    s = run(s, dev.equip('arcanist', 'plate')).state; // forbidden: ignored
    expect(heroById(s, 'arcanist').equipment.body).toBeUndefined();
    for (const cls of HERO_ORDER) {
      const gear = dev.allowedGear(cls);
      expect(gear.length).toBeGreaterThan(0);
      for (const id of gear) expect(ITEMS[id].slot !== 'consumable' && !ITEMS[id].forbidden?.includes(cls), `${cls} ${id}`).toBe(true);
    }
    expect(dev.allowedGear('arcanist')).not.toContain('plate');
    s = run(s, dev.unequipSlot('sellsword', 'weapon')).state;
    expect(heroById(s, 'sellsword').equipment.weapon).toBeUndefined();
  });

  it('drop a loot pile next to a hero, one pile per tile', () => {
    let s = game();
    const h = heroById(s, 'sellsword');
    const r = run(s, dev.dropLoot('sellsword'));
    s = r.state;
    expect(s.loot).toHaveLength(1);
    const pile = s.loot[0];
    expect(Math.abs(pile.x - h.x) + Math.abs(pile.y - h.y)).toBe(1);
    expect(pile.gold).toBe(25);
    expect(r.events).toContainEqual({ t: 'loot', id: pile.id, x: pile.x, y: pile.y, gold: 25, items: pile.items, from: '' });
    s = run(s, dev.dropLoot('sellsword')).state;
    expect(new Set(s.loot.map((l) => `${l.x},${l.y}`)).size).toBe(s.loot.length);
  });

  it('take a campaign hero’s gear off', () => {
    let c = dev.campaignEquip(newCampaign(), 'sellsword', 'helm');
    c = dev.campaignUnequip(c, 'sellsword', 'helm');
    expect(c.party.find((p) => p.cls === 'sellsword')!.equipment.helm).toBe(false);
  });

  it('extra movement and a fresh action', () => {
    let s = run(game(), dev.extraMove('sellsword', 6)).state;
    const h = heroById(s, 'sellsword');
    expect(h.turn.rolled).toBe(0);
    expect(h.turn.moveLeft).toBe(6);
    heroById(s, 'sellsword').turn.acted = true;
    s = run(s, dev.freshAction('sellsword')).state;
    expect(heroById(s, 'sellsword').turn.acted).toBe(false);
  });

  it('teleports onto free floor only, and explores what the hero then sees', () => {
    const s = game();
    const b = boardOfState(s);
    let far = -1;
    const vis = visibleOf(s);
    for (let i = b.w * b.h - 1; i >= 0; i--)
      if (!vis[i] && isFree(s, b, i % b.w, Math.floor(i / b.w))) {
        far = i;
        break;
      }
    expect(far).toBeGreaterThan(-1);
    const r = run(s, dev.teleport('ranger', far % b.w, Math.floor(far / b.w)));
    expect(heroById(r.state, 'ranger').x).toBe(far % b.w);
    expect(r.state.explored[far]).toBe(1);
    expect(dev.devStep(s, dev.teleport('ranger', 0, 0)).error).toBeTruthy();
  });

  it('kills a monster, and a boss through its second phase, winning a slay quest', () => {
    const throne = QUESTS[QUESTS.length - 1];
    const s = game(throne);
    const boss = s.monsters.find((m) => m.boss)!;
    const r = run(s, dev.killMonster(boss.id));
    expect(r.state.monsters.find((m) => m.id === boss.id)!.alive).toBe(false);
    expect(r.events.some((e) => e.t === 'death')).toBe(true);
    const all = run(game(), dev.killAll()).state;
    expect(all.monsters.every((m) => !m.alive)).toBe(true);
  });

  it('skips the enemy turn, wins and loses', () => {
    const s = game();
    const next = run(s, dev.skipEnemyTurn()).state;
    expect(next.round).toBe(s.round + 1);
    expect(next.monsters.map((m) => [m.x, m.y])).toEqual(s.monsters.map((m) => [m.x, m.y]));
    expect(run(s, dev.winQuest()).state.phase).toBe('won');
    const lost = run(s, dev.loseQuest());
    expect(lost.state.phase).toBe('lost');
    expect(lost.events).toEqual([{ t: 'lost' }]);
  });

  it('invulnerable heroes take no damage', () => {
    const s = run(game(), dev.setInvulnerable(true)).state;
    const r = dev.devStep(s, (ctx) => damageHero(ctx, heroById(ctx.s, 'arcanist'), 99, 'trap'));
    expect(heroById(r.state, 'arcanist').alive).toBe(true);
    expect(heroById(r.state, 'arcanist').body).toBe(heroById(s, 'arcanist').body);
    // an attack shows no damage either (the chronicle reads the attack event)
    const hit = dev.devStep(s, (ctx) => {
      resolveAttack(ctx, { kind: 'monster', id: ctx.s.monsters[0].id }, { kind: 'hero', id: 'arcanist' }, 12);
    });
    const ev = hit.events.find((e) => e.t === 'attack');
    expect(ev && ev.t === 'attack' && ev.damage).toBe(0);
    expect(heroById(hit.state, 'arcanist').body).toBe(heroById(s, 'arcanist').body);
  });

  it('campaign cheats: gold, unlock everything, gear', () => {
    const start = newCampaign();
    let c = dev.campaignGold(start, 250);
    expect(c.party.map((p) => p.gold)).toEqual(start.party.map((p) => p.gold + 250));
    c = dev.unlockAll(c);
    expect(unlockedQuests(c)).toEqual(QUESTS.map((q) => q.id));
    c = dev.campaignEquip(c, 'runesmith', 'plate');
    expect(c.party.find((p) => p.cls === 'runesmith')!.equipment.body).toBe('plate');
    expect(c.party.find((p) => p.cls === 'runesmith')!.gold).toBe(start.party.find((p) => p.cls === 'runesmith')!.gold + 250);
    const d = dev.campaignConsumable(c, 'all', 'draught', 3);
    expect(d.party.map((p) => p.draughts)).toEqual(c.party.map((p) => p.draughts + 3));
  });
});
