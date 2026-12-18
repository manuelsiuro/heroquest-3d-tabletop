// 0.6: the richer treasure deck, monster loot, belt items, smoke, critical hits and kill streaks.
import { describe, expect, it } from 'vitest';
import { ITEMS, SHOP_ORDER } from '../src/content/items';
import { DROP_CHANCE, LOOT } from '../src/content/loot';
import { QUESTS } from '../src/content/quests';
import { ASHGATE } from '../src/content/quests/q0-ashgate';
import { CACHE_GOLD, CACHE_POOL, CARDS } from '../src/content/treasure';
import { buy, canBuy, finishQuest, newCampaign } from '../src/engine/campaign';
import * as dev from '../src/engine/devOps';
import { beltTargets, boardOfState, canUse, heroById, inSmoke, spellTargets } from '../src/engine/queries';
import { damageMonster, resolveAttack } from '../src/engine/combat';
import { step } from '../src/engine/reducer';
import { createGame, freshParty, upgradeState } from '../src/engine/state';
import { BeltItem, GameEvent, GameState, HeroClass, HeroTurn, ItemId, MonsterType } from '../src/engine/types';

/** The tutorial with everything explored, the first door open, and only the first goblin left standing. */
function sandbox(): GameState {
  const s = createGame(ASHGATE, freshParty(), 1);
  s.explored.fill(1);
  s.doors[0].open = true;
  s.monsters[1].alive = false;
  s.monsters[2].alive = false;
  return s;
}

const hero = heroById;
const give = (s: GameState, id: HeroClass, item: BeltItem, n = 1) => (hero(s, id).belt = { ...hero(s, id).belt, [item]: n });
const ok = (s: GameState, a: Parameters<typeof step>[1]) => {
  const r = step(s, a);
  expect(r.error).toBeUndefined();
  return r;
};
const kinds = (ev: GameEvent[]) => ev.map((e) => e.t);
/** Ends every hero's turn: the foes act and the next round starts. */
function endRound(s: GameState) {
  const ev: GameEvent[] = [];
  const round = s.round;
  while (s.round === round && s.phase === 'heroes') {
    const r = ok(s, { a: 'end' });
    s = r.state;
    ev.push(...r.events);
  }
  return { state: s, events: ev };
}
/** Kills a monster outside any action (no hero gets the kill), like the developer tool. */
function kill(s: GameState, id: string, prep?: (s: GameState) => void) {
  const r = dev.devStep(s, (ctx) => {
    prep?.(ctx.s);
    const m = ctx.s.monsters.find((mm) => mm.id === id)!;
    damageMonster(ctx, m, m.body, null);
  });
  expect(r.error).toBeUndefined();
  return r;
}

describe('treasure deck', () => {
  it('has 24 cards, at most two blanks, and the agreed mix', () => {
    expect(CARDS.length).toBe(24);
    expect(CARDS.filter((c) => c.empty).length).toBeLessThanOrEqual(2);
    const count = (id: string) => CARDS.filter((c) => c.id === id).length;
    expect(CARDS.filter((c) => c.gold).length).toBe(10);
    expect([count('coins_small'), count('coins'), count('purse'), count('gem'), count('jewel'), count('relic_shard')]).toEqual([2, 3, 2, 1, 1, 1]);
    expect([count('draught'), count('holy_water'), count('fire_flask'), count('smoke_bomb'), count('ember_scroll')]).toEqual([2, 1, 1, 1, 1]);
    expect([count('cache'), count('ash_vent'), count('falling_stones'), count('wanderer'), count('nothing')]).toEqual([2, 1, 1, 2, 2]);
    for (const c of CARDS.filter((cc) => cc.item)) expect(c.id).toBe(c.item);
  });

  const draw = (s: GameState, card: string) => {
    s.deck = [CARDS.findIndex((c) => c.id === card)];
    return ok(s, { a: 'searchTreasure' });
  };

  it('an item card puts the item on the belt', () => {
    const r = draw(sandbox(), 'smoke_bomb');
    expect(r.events.find((e) => e.t === 'card')).toMatchObject({ card: 'smoke_bomb', items: ['smoke_bomb'] });
    expect(hero(r.state, 'sellsword').belt?.smoke_bomb).toBe(1);
  });

  it('a cache gives a free upgrade the hero may wear, or gold', () => {
    const cases: Array<[HeroClass, Partial<GameState['heroes'][number]['equipment']>]> = [
      ['sellsword', {}],
      ['sellsword', { weapon: 'broadsword', helm: true }],
      ['ranger', { weapon: 'staff', shield: true }],
      ['arcanist', {}],
      ['runesmith', { weapon: 'war_axe' }],
    ];
    for (const [cls, equipment] of cases) {
      for (let seed = 1; seed <= 12; seed++) {
        const s = sandbox();
        s.rng = seed;
        s.active = cls;
        const h = hero(s, cls);
        h.equipment = { ...equipment };
        const before = structuredClone(h);
        const r = draw(s, 'cache');
        const ev = r.events.find((e) => e.t === 'card')!;
        const after = hero(r.state, cls);
        if (ev.t !== 'card') throw new Error();
        expect(ev.card).toBe('cache');
        if (ev.gear) {
          const def = ITEMS[ev.gear];
          expect(CACHE_POOL).toContain(ev.gear);
          expect(canBuy({ ...before, gold: 1e9 }, ev.gear)).toBeNull();
          if (def.slot === 'weapon') {
            expect(!before.equipment.weapon || ITEMS[before.equipment.weapon].price < def.price).toBe(true);
            expect(after.equipment.weapon).toBe(ev.gear);
          } else if (def.slot === 'body') {
            expect(before.equipment.body).toBeUndefined();
            expect(after.equipment.body).toBe(ev.gear);
          } else if (def.slot === 'helm') {
            expect(before.equipment.helm).toBeFalsy();
            expect(after.equipment.helm).toBe(true);
          } else {
            expect(before.equipment.shield).toBeFalsy();
            expect(after.equipment.shield).toBe(true);
          }
          expect(after.gold).toBe(before.gold);
        } else {
          expect(ev.gold).toBe(CACHE_GOLD);
          expect(after.gold).toBe(before.gold + CACHE_GOLD);
          expect(after.equipment).toEqual(before.equipment);
        }
      }
    }
  });

  it('a cache with nothing better gives gold', () => {
    const s = sandbox();
    s.active = 'arcanist';
    hero(s, 'arcanist').equipment = { weapon: 'short_sword', helm: true };
    const r = draw(s, 'cache');
    expect(r.events.find((e) => e.t === 'card')).toMatchObject({ card: 'cache', gold: CACHE_GOLD });
    expect(r.events.find((e) => e.t === 'card')).not.toHaveProperty('gear');
  });
});

describe('monster drops', () => {
  it('drop with the chance of their type, and gold by their size', () => {
    let drops = 0;
    const n = 1500;
    for (let seed = 1; seed <= n; seed++) {
      const r = kill(sandbox(), 'm1', (s) => (s.rng = seed * 7919));
      const ev = r.events.find((e) => e.t === 'loot');
      if (ev && ev.t === 'loot') {
        drops++;
        expect(ev.gold).toBeGreaterThanOrEqual(LOOT.goldPerBody * 2);
        expect(ev.gold).toBeLessThanOrEqual(LOOT.goldPerBody * 2 + LOOT.goldStep * LOOT.goldSteps);
        expect(ev.items.length).toBeLessThanOrEqual(1);
        expect(r.state.dry).toBe(0);
        expect(r.state.loot).toEqual([{ id: ev.id, x: 7, y: 2, gold: ev.gold, items: ev.items }]);
      } else {
        expect(r.state.dry).toBe(1);
        expect(r.state.loot).toEqual([]);
      }
    }
    expect(Math.abs(drops / n - DROP_CHANCE.goblin)).toBeLessThan(0.05);
  });

  it('three dry kills in a row make the next drop certain', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const r = kill(sandbox(), 'm1', (s) => {
        s.rng = seed;
        s.dry = LOOT.pity;
      });
      expect(kinds(r.events)).toContain('loot');
      expect(r.state.dry).toBe(0);
    }
  });

  it('a boss always drops, with more gold and an item', () => {
    for (const type of ['goblin', 'hollow_king'] as MonsterType[]) {
      const r = kill(sandbox(), 'm1', (s) => {
        s.monsters[0].boss = true;
        s.monsters[0].type = type;
      });
      const ev = r.events.find((e) => e.t === 'loot');
      expect(ev && ev.t === 'loot' && ev.gold).toBeGreaterThanOrEqual(LOOT.goldPerBody * 2 + LOOT.bossGold);
      expect(ev && ev.t === 'loot' && ev.items.length).toBe(1);
    }
  });

  it('merges into loot already on the tile', () => {
    let s = kill(sandbox(), 'm1', (st) => (st.dry = LOOT.pity)).state;
    const first = s.loot[0];
    s = structuredClone(s);
    Object.assign(s.monsters[1], { alive: true, x: 7, y: 2 });
    const r = kill(s, 'm2', (st) => (st.dry = LOOT.pity));
    const ev = r.events.find((e) => e.t === 'loot')!;
    expect(r.state.loot.length).toBe(1);
    expect(ev).toMatchObject({ id: first.id, x: 7, y: 2, from: 'm2' });
    expect(ev.t === 'loot' && ev.gold).toBe(r.state.loot[0].gold);
    expect(r.state.loot[0].gold).toBeGreaterThan(first.gold);
    expect(r.state.loot[0].items.slice(0, first.items.length)).toEqual(first.items);
  });

  it('a hero gathers loot on the way without stopping', () => {
    const s = sandbox();
    s.monsters[0].alive = false;
    s.loot = [{ id: 'l9', x: 6, y: 2, gold: 20, items: ['fire_flask', 'draught'] }];
    const h = hero(s, 'sellsword');
    h.turn = { ...h.turn, rolled: 10, moveLeft: 10 };
    const r = ok(s, { a: 'move', x: 8, y: 2 });
    const after = hero(r.state, 'sellsword');
    expect([after.x, after.y]).toEqual([8, 2]);
    expect(r.events.find((e) => e.t === 'gather')).toEqual({ t: 'gather', hero: 'sellsword', id: 'l9', gold: 20, items: ['fire_flask', 'draught'] });
    expect(after.gold).toBe(20);
    expect(after.belt?.fire_flask).toBe(1);
    expect(after.draughts).toBe(h.draughts + 1);
    expect(r.state.loot).toEqual([]);
  });

  it('at victory every pile goes to the nearest living hero', () => {
    const s = sandbox();
    s.loot = [
      { id: 'la', x: 4, y: 4, gold: 10, items: [] },
      { id: 'lb', x: 1, y: 1, gold: 5, items: ['smoke_bomb'] },
      { id: 'lc', x: 15, y: 8, gold: 7, items: [] },
    ];
    hero(s, 'arcanist').alive = false; // nearest to la, but fallen
    Object.assign(hero(s, 'ranger'), { x: 15, y: 9, escaped: true });
    const r = dev.devStep(s, dev.winQuest());
    const gathers = r.events.filter((e) => e.t === 'gather');
    expect(gathers).toEqual([
      { t: 'gather', hero: 'runesmith', id: 'la', gold: 10, items: [], end: true },
      { t: 'gather', hero: 'sellsword', id: 'lb', gold: 5, items: ['smoke_bomb'], end: true },
      { t: 'gather', hero: 'ranger', id: 'lc', gold: 7, items: [], end: true },
    ]);
    expect(kinds(r.events).at(-1)).toBe('won');
    expect(r.state.loot).toEqual([]);
    expect(hero(r.state, 'sellsword').belt?.smoke_bomb).toBe(1);
  });

  it('the killing blow of a slay quest leaves nothing behind', () => {
    const throne = QUESTS[QUESTS.length - 1];
    const s = createGame(throne, freshParty(), 3);
    const boss = s.monsters.find((m) => m.boss)!;
    const r = dev.devStep(s, dev.killMonster(boss.id));
    const loot = r.events.find((e) => e.t === 'loot')!;
    const gather = r.events.find((e) => e.t === 'gather')!;
    expect(loot.t === 'loot' && gather.t === 'gather' && gather.id === loot.id && gather.end).toBe(true);
    expect(r.state.phase).toBe('won');
    expect(r.state.loot).toEqual([]);
  });
});

describe('belt items', () => {
  it('cannot be used without one, twice, or without a target', () => {
    const s = sandbox();
    const h = hero(s, 'sellsword');
    expect(canUse(s, h, 'fire_flask')).toBe('err.noItem');
    expect(step(s, { a: 'use', item: 'fire_flask', x: 6, y: 2 }).error).toBe('err.noItem');
    const t = sandbox();
    give(t, 'sellsword', 'ember_scroll');
    t.monsters[0].alive = false;
    expect(canUse(t, hero(t, 'sellsword'), 'ember_scroll')).toBe('err.noTarget');
    const u = sandbox();
    give(u, 'sellsword', 'smoke_bomb', 2);
    const used = ok(u, { a: 'use', item: 'smoke_bomb' }).state;
    expect(step(used, { a: 'use', item: 'smoke_bomb' }).error).toBe('err.acted');
  });

  it('a fire flask burns every foe in the square it lands on, not the heroes', () => {
    const s = sandbox();
    give(s, 'sellsword', 'fire_flask', 2);
    // inside the square but behind the corridor's wall: the fire does not go through stone
    Object.assign(s.monsters[1], { alive: true, x: 6, y: 3 });
    Object.assign(s.monsters[2], { alive: true, type: 'goblin', x: 6, y: 2, body: 1, maxBody: 1 });
    Object.assign(hero(s, 'runesmith'), { x: 5, y: 2 });
    const b = boardOfState(s);
    const targets = beltTargets(s, hero(s, 'sellsword'), 'fire_flask');
    expect(targets).toContain(String(2 * b.w + 6));
    expect(targets).not.toContain(String(2 * b.w + 7)); // 5 tiles away
    expect(step(s, { a: 'use', item: 'fire_flask', x: 7, y: 2 }).error).toBe('err.badTarget');
    expect(step(s, { a: 'use', item: 'fire_flask' }).error).toBe('err.noTarget');

    const r = ok(s, { a: 'use', item: 'fire_flask', x: 6, y: 2 });
    expect(r.events[0]).toEqual({ t: 'use', hero: 'sellsword', item: 'fire_flask', target: undefined, x: 6, y: 2 });
    const burnt = r.events.filter((e) => e.t === 'damage' && e.cause === 'fire').map((e) => e.t === 'damage' && e.to.kind === 'monster' && e.to.id);
    expect(burnt.sort()).toEqual(['m1', 'm3']);
    expect(hero(r.state, 'runesmith').body).toBe(hero(s, 'runesmith').body);
    expect(hero(r.state, 'sellsword').belt?.fire_flask).toBe(1);
    expect(hero(r.state, 'sellsword').turn.acted).toBe(true);
    // two kills in one turn: a streak
    const deaths = r.events.filter((e) => e.t === 'death');
    expect(deaths).toEqual([
      { t: 'death', who: { kind: 'monster', id: 'm1' }, by: 'sellsword' },
      { t: 'death', who: { kind: 'monster', id: 'm3' }, by: 'sellsword', streak: 2 },
    ]);
    expect(hero(r.state, 'sellsword').turn.kills).toBe(2);
    expect(endRound(r.state).state.heroes.every((h) => h.turn.kills === 0)).toBe(true);
  });

  it('an ember scroll looses a 4-dice bolt at a foe in sight', () => {
    const s = sandbox();
    give(s, 'sellsword', 'ember_scroll');
    s.monsters[0].body = 9;
    s.monsters[1].alive = true; // behind a closed door: out of sight
    const h = hero(s, 'sellsword');
    expect(beltTargets(s, h, 'ember_scroll')).toEqual(spellTargets(s, h, 'cinder_bolt'));
    expect(beltTargets(s, h, 'ember_scroll')).toEqual(['m1']);
    expect(step(s, { a: 'use', item: 'ember_scroll', target: 'm2' }).error).toBe('err.badTarget');
    const r = ok(s, { a: 'use', item: 'ember_scroll', target: 'm1' });
    expect(r.events[0]).toMatchObject({ t: 'use', hero: 'sellsword', item: 'ember_scroll', target: 'm1' });
    const atk = r.events.find((e) => e.t === 'attack')!;
    expect(atk).toMatchObject({ from: { kind: 'hero', id: 'sellsword' }, to: { kind: 'monster', id: 'm1' }, spell: 'cinder_bolt' });
    expect(atk.t === 'attack' && atk.atk.length).toBe(4);
    expect(hero(r.state, 'sellsword').belt?.ember_scroll).toBe(0);
  });

  describe('smoke bomb', () => {
    /** Party in the first room; a goblin and a cultist wait in the corridor; arcanist optionally out in the open. */
    function ambush(arcanistOut: boolean) {
      const s = sandbox();
      Object.assign(s.monsters[0], { aware: true, x: 7, y: 2 });
      Object.assign(s.monsters[1], { alive: true, aware: true, type: 'cultist', x: 8, y: 2, atk: 1, def: 1, mind: 3 });
      if (arcanistOut) Object.assign(hero(s, 'arcanist'), { x: 5, y: 2 });
      give(s, 'sellsword', 'smoke_bomb');
      return s;
    }

    it('hides the party: no shots, no hunting, then it fades', () => {
      // without smoke the foes come and fight
      const plain = endRound(ambush(false));
      expect(kinds(plain.events)).toContain('attack');

      const r = ok(ambush(false), { a: 'use', item: 'smoke_bomb' });
      expect(r.events).toEqual([
        { t: 'use', hero: 'sellsword', item: 'smoke_bomb', target: 'sellsword', x: undefined, y: undefined },
        { t: 'smoke', x: 2, y: 2, r: 2 },
      ]);
      expect(r.state.smoke).toEqual([{ x: 2, y: 2, r: 2, until: 1 }]);
      expect(r.state.heroes.every((h) => inSmoke(r.state, h))).toBe(true);
      const next = endRound(r.state);
      expect(kinds(next.events)).not.toContain('attack');
      expect(kinds(next.events)).not.toContain('monsterRoll');
      expect(next.state.monsters.slice(0, 2).map((m) => [m.x, m.y])).toEqual([
        [7, 2],
        [8, 2],
      ]);
      expect(next.events.filter((e) => e.t === 'smokeFade')).toEqual([{ t: 'smokeFade', x: 2, y: 2 }]);
      expect(next.state.smoke).toEqual([]);
    });

    it('the foes go for a hero outside the cloud instead', () => {
      const r = ok(ambush(true), { a: 'use', item: 'smoke_bomb' });
      const next = endRound(r.state);
      const attacks = next.events.filter((e) => e.t === 'attack');
      expect(attacks.length).toBeGreaterThan(0);
      for (const a of attacks) expect(a.t === 'attack' && a.to).toEqual({ kind: 'hero', id: 'arcanist' });
    });

    it('a foe already beside a hidden hero still strikes', () => {
      const s = ambush(false);
      Object.assign(s.monsters[0], { x: 4, y: 2 }); // next to the runesmith at (3, 2)
      const r = ok(s, { a: 'use', item: 'smoke_bomb' });
      const next = endRound(r.state);
      const attacks = next.events.filter((e) => e.t === 'attack' && e.from.kind === 'monster');
      expect(attacks).toHaveLength(1);
      expect(attacks[0]).toMatchObject({ from: { kind: 'monster', id: 'm1' }, to: { kind: 'hero', id: 'runesmith' } });
    });
  });
});

describe('critical hits and streaks', () => {
  /** One attack with the rng set to `seed`, against a tough goblin. */
  function attack(seed: number, dice: number, def = 1, from: 'hero' | 'monster' = 'hero') {
    const s = sandbox();
    Object.assign(s.monsters[0], { body: 20, maxBody: 20, def });
    const r = dev.devStep(s, (ctx) => {
      ctx.s.rng = seed;
      if (from === 'hero') resolveAttack(ctx, { kind: 'hero', id: 'sellsword' }, { kind: 'monster', id: 'm1' }, dice);
      else resolveAttack(ctx, { kind: 'monster', id: 'm1' }, { kind: 'hero', id: 'sellsword' }, dice);
    });
    const e = r.events.find((ev) => ev.t === 'attack')!;
    if (e.t !== 'attack') throw new Error();
    return e;
  }

  it('every die a hit, with two dice or more: one more damage, at least 2', () => {
    let crits = 0;
    let blocked = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const e = attack(seed, 3, 4);
      const allHit = e.hits === 3;
      expect(Boolean(e.crit)).toBe(allHit);
      if (allHit) {
        crits++;
        expect(e.damage).toBe(Math.max(1, e.hits - e.blocks) + 1);
        if (e.blocks >= e.hits) blocked++;
      } else {
        expect(e).not.toHaveProperty('crit');
        expect(e.damage).toBe(Math.max(0, e.hits - e.blocks));
      }
    }
    expect(crits).toBeGreaterThan(10);
    expect(blocked).toBeGreaterThan(0); // fully blocked crits still deal 2
  });

  it('never with one die, never by a monster', () => {
    for (let seed = 1; seed <= 100; seed++) {
      expect(attack(seed, 1).crit).toBeUndefined();
      expect(attack(seed, 3, 1, 'monster').crit).toBeUndefined();
    }
  });

  it('a kill names the hero; a kill outside a hero’s action does not', () => {
    const s = sandbox();
    Object.assign(s.monsters[0], { x: 3, y: 2, body: 1 });
    Object.assign(hero(s, 'runesmith'), { x: 5, y: 2 });
    let r = step(s, { a: 'attack', target: 'm1' });
    for (let seed = 2; !r.events.some((e) => e.t === 'death'); seed++) {
      s.rng = seed;
      r = step(s, { a: 'attack', target: 'm1' });
    }
    expect(r.events.find((e) => e.t === 'death')).toEqual({ t: 'death', who: { kind: 'monster', id: 'm1' }, by: 'sellsword' });
    expect(hero(r.state, 'sellsword').turn.kills).toBe(1);
    expect(kill(sandbox(), 'm1').events.find((e) => e.t === 'death')).toEqual({ t: 'death', who: { kind: 'monster', id: 'm1' } });
  });
});

describe('saves and the campaign', () => {
  it('upgradeState fills what an older save lacks', () => {
    const s = createGame(ASHGATE, freshParty(), 1);
    const raw = s as Partial<GameState>;
    delete raw.loot;
    delete raw.dry;
    delete raw.smoke;
    for (const h of s.heroes) {
      delete h.belt;
      delete (h.turn as Partial<HeroTurn>).kills;
    }
    const up = upgradeState(s);
    expect(up).toBe(s);
    expect([up.loot, up.dry, up.smoke]).toEqual([[], 0, []]);
    for (const h of up.heroes) {
      expect(h.belt).toEqual({});
      expect(h.turn.kills).toBe(0);
    }
    // and the game goes on
    expect(step(up, { a: 'roll' }).error).toBeUndefined();
  });

  it('a quest save without the new fields loads upgraded', async () => {
    const mem = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => mem.set(k, v),
      removeItem: (k: string) => mem.delete(k),
    };
    const st = await import('../src/game/storage');
    const old = JSON.parse(JSON.stringify(createGame(ASHGATE, freshParty(), 1)));
    delete old.loot;
    delete old.dry;
    delete old.smoke;
    for (const h of old.heroes) {
      delete h.belt;
      delete h.turn.kills;
    }
    mem.set(st.KEYS.quest, JSON.stringify({ state: old, log: [], savedAt: 1 }));
    const loaded = st.loadQuest()!;
    expect(loaded.state.loot).toEqual([]);
    expect(loaded.state.smoke).toEqual([]);
    expect(loaded.state.dry).toBe(0);
    expect(loaded.state.heroes[0].belt).toEqual({});
  });

  it('the Armory sells belt items to any class, and they carry over', () => {
    for (const item of ['fire_flask', 'smoke_bomb', 'ember_scroll'] as ItemId[]) {
      expect(SHOP_ORDER.indexOf(item)).toBeGreaterThan(SHOP_ORDER.indexOf('holy_water'));
      expect(ITEMS[item].slot).toBe('consumable');
    }
    const c = newCampaign();
    const old = { ...c.party[3], gold: 500 };
    delete old.belt; // a campaign saved before 0.6
    let p = buy(old, 'fire_flask');
    p = buy(p, 'fire_flask');
    p = buy(p, 'ember_scroll');
    expect(p.gold).toBe(500 - 2 * ITEMS.fire_flask.price - ITEMS.ember_scroll.price);
    expect(p.belt).toEqual({ fire_flask: 2, ember_scroll: 1 });

    const party = c.party.map((q, i) => (i === 3 ? p : q));
    const s = createGame(ASHGATE, party, 1);
    expect(hero(s, 'arcanist').belt).toEqual({ fire_flask: 2, ember_scroll: 1 });
    const legacy = createGame(ASHGATE, [{ ...c.party[0], belt: undefined }], 1);
    expect(hero(legacy, 'sellsword').belt).toEqual({});

    s.phase = 'won';
    hero(s, 'arcanist').belt!.smoke_bomb = 1;
    const next = finishQuest(c, s, 100);
    const a = next.party.find((q) => q.cls === 'arcanist')!;
    expect(a.belt).toEqual({ fire_flask: 2, ember_scroll: 1, smoke_bomb: 1 });
    hero(s, 'arcanist').belt!.fire_flask = 0;
    expect(a.belt!.fire_flask).toBe(2); // a copy
  });
});
