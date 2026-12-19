// Treasure of the Deep Vaults: kinds of chest, valuables, the new belt items and trinkets, loot by depth.
import { describe, expect, it } from 'vitest';
import { CHEST_LOOT, DELVE_BELT, DELVE_BELT_ITEMS, DELVE_TRINKETS, LOCK, VALUABLE_GOLD, consumableTable, delveDepth } from '../src/content/delveLoot';
import { rollLootTable } from '../src/content/delve/loot';
import { generateFloor } from '../src/content/delve/generate';
import { DELVE_SIZES, delveId, type DelveSize } from '../src/content/delve/spec';
import { QUESTS, questById } from '../src/content/quests';
import { TRINKET, offerPool } from '../src/content/trinkets';
import { resolveAttack } from '../src/engine/combat';
import * as dev from '../src/engine/devOps';
import { win } from '../src/engine/outcome';
import { beltTargets, heroAtk, boardOfState, isFree, standable } from '../src/engine/queries';
import { openChestAs } from '../src/engine/reducer';
import { validateQuest } from '../src/engine/validate';
import { CHEST_KINDS, GameState, HeroClass, MonsterState, TRINKETS, VALUABLES } from '../src/engine/types';
import { hero, of, ok, place, revive, run, sandbox } from './helpers';

const FLOOR = delveId({ size: 'long', floors: 3, floor: 1, seed: 7 });

/** A delve floor with everything explored, doors open and no foe standing. */
const delve = (id = FLOOR, seed = 1) => sandbox(questById(id), seed);

/** A free floor tile with `n` free tiles round it (8 neighbours), for setting up a scene. */
function clearing(s: GameState, n = 8): [number, number] {
  const b = boardOfState(s);
  for (let y = 2; y < b.h - 2; y++)
    for (let x = 2; x < b.w - 2; x++) {
      if (!isFree(s, b, x, y) || b.region[y * b.w + x] <= 0) continue;
      let free = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isFree(s, b, x + dx, y + dy)) free++;
      if (free >= n) return [x, y];
    }
  throw new Error('no clearing');
}

/** Puts the party in a clearing, `id` in its middle and active, the others away from it. */
function stage(s: GameState, id: HeroClass = 'sellsword') {
  const [x, y] = clearing(s);
  for (const h of s.heroes) [h.x, h.y] = [-1, -1];
  return { h: place(s, id, x, y), x, y };
}

/** A foe brought back at (x, y), not a boss. */
const foe = (s: GameState, x: number, y: number, k = 0): MonsterState => {
  const m = s.monsters.filter((mm) => !mm.boss)[k];
  return revive(s, m.id, x, y);
};

describe('only on Deep Vaults floors', () => {
  it('no written quest has a chest with a kind, valuables, or a lock', () => {
    for (const q of QUESTS) for (const c of q.chests) expect([c.kind, c.valuables, c.locked, c.gear, c.trinket]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it('a written quest offers only the first ten trinkets; a delve floor offers all', () => {
    expect(offerPool(QUESTS[0].id).some((t) => DELVE_TRINKETS.includes(t))).toBe(false);
    expect(offerPool(QUESTS[0].id).length).toBe(TRINKETS.length - DELVE_TRINKETS.length);
    expect(offerPool(FLOOR)).toEqual(TRINKETS);
    expect(delveDepth(QUESTS[0].id)).toBeNull();
    expect(delveDepth(FLOOR)).toBe(1 + DELVE_SIZES.long.depthBonus);
  });

  it('a slain foe on a written quest never drops a Deep Vaults item', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = sandbox(QUESTS[1], seed);
      const r = run(s, (ctx) => {
        for (const m of ctx.s.monsters) {
          m.alive = true;
          m.elite = 'swift';
        }
        for (const m of ctx.s.monsters) dev.killMonster(m.id)(ctx);
      });
      for (const e of of(r.events, 'loot')) for (const it of e.items ?? []) expect(DELVE_BELT_ITEMS).not.toContain(it);
    }
  });

  it('every floor of every size dresses its chests by kind, holds valuables and stays valid', () => {
    for (const size of Object.keys(DELVE_SIZES) as DelveSize[]) {
      if (size === 'colossal') continue;
      let valuables = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const floors = 3;
        for (let floor = 0; floor < floors; floor++) {
          const q = generateFloor({ size, floors, floor, seed });
          expect(validateQuest(q), q.id).toEqual([]);
          const plain = q.chests.filter((c) => !c.relic);
          expect(plain.every((c) => c.kind !== undefined)).toBe(true);
          valuables += plain.reduce((a, c) => a + (c.valuables?.length ?? 0), 0);
        }
      }
      expect(valuables, size).toBeGreaterThan(0);
    }
  });

  it('the colossal map passes too', () => {
    const q = generateFloor({ size: 'colossal', floors: 1, floor: 0, seed: 3 });
    expect(validateQuest(q)).toEqual([]);
    expect(q.chests.some((c) => c.kind === 'strongbox' || c.kind === 'ornate')).toBe(true);
  });
});

describe('loot tables by depth', () => {
  it('deeper chests pay more gold and more valuables', () => {
    for (const kind of CHEST_KINDS) {
      if (kind === 'rack') continue;
      const shallow = rollLootTable(kind, 0, 400);
      const deep = rollLootTable(kind, 6, 400);
      expect(deep.gold, kind).toBeGreaterThan(shallow.gold);
      const worth = (v: Partial<Record<keyof typeof VALUABLE_GOLD, number>>) =>
        Object.entries(v).reduce((a, [id, n]) => a + VALUABLE_GOLD[id as keyof typeof VALUABLE_GOLD] * n!, 0);
      if (CHEST_LOOT[kind].gem > 0) expect(worth(deep.valuables), kind).toBeGreaterThan(worth(shallow.valuables));
    }
  });

  it('the rarer belt items appear only deeper down', () => {
    const at = (d: number) => new Set(consumableTable(d).map(([id]) => id));
    expect(at(0).has('bull_tonic')).toBe(false);
    expect(at(6).has('bull_tonic')).toBe(true);
    expect(rollLootTable('drop', 6, 500).items.snare_net ?? 0).toBeGreaterThan(rollLootTable('drop', 0, 500).items.snare_net ?? 0);
  });

  it('a trapped chest always holds a trap, a strongbox is always locked, only an ornate chest offers a trinket', () => {
    expect(rollLootTable('trapped', 2, 50).traps).toBe(50);
    expect(rollLootTable('small', 2, 200).trinkets).toBe(0);
    expect(rollLootTable('ornate', 4, 200).trinkets).toBeGreaterThan(0);
  });
});

describe('chests open and pay', () => {
  /** A delve floor with one chest of `kind` next to the active hero. */
  function withChest(kind: (typeof CHEST_KINDS)[number], id: HeroClass = 'sellsword', seed = 1) {
    const s = delve(FLOOR, seed);
    stage(s, id);
    const r = run(s, dev.spawnChests(id, [kind], seed));
    const c = r.state.chests[r.state.chests.length - 1];
    return { s: r.state, c };
  }

  it('a small chest pays its gold and items through the interact action', () => {
    const { s, c } = withChest('small');
    const before = hero(s, 'sellsword').gold;
    const r = ok(s, { a: 'interact', id: c.id });
    const e = of(r.events, 'chest')[0];
    expect(e.gold).toBe(c.gold);
    expect(hero(r.state, 'sellsword').gold).toBe(before + c.gold);
    expect(r.state.chests.find((x) => x.id === c.id)!.opened).toBe(true);
  });

  it("a strongbox's lock needs a roll; each failed try makes the next easier", () => {
    let fails = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { s, c } = withChest('strongbox', 'sellsword', seed);
      let st = s;
      for (let k = 0; k < 8 && !st.chests.find((x) => x.id === c.id)!.opened; k++) {
        hero(st, 'sellsword').turn.acted = false;
        const r = ok(st, { a: 'interact', id: c.id });
        const pick = of(r.events, 'lockpick')[0];
        expect(pick.bonus).toBe(k * LOCK.perTry);
        expect(pick.ok).toBe(pick.die + pick.bonus >= LOCK.need);
        expect(of(r.events, 'chest').length).toBe(pick.ok ? 1 : 0);
        if (!pick.ok) fails++;
        st = r.state;
      }
      const box = st.chests.find((x) => x.id === c.id)!;
      expect(box.opened).toBe(true);
      expect(hero(st, 'sellsword').valuables?.length).toBeGreaterThan(0);
    }
    expect(fails).toBeGreaterThan(0);
  });

  it('a carried door key opens a strongbox without a roll, and stays with the hero', () => {
    const { s, c } = withChest('strongbox');
    hero(s, 'sellsword').keys = ['brass'];
    const r = ok(s, { a: 'interact', id: c.id });
    expect(of(r.events, 'lockpick')[0]).toMatchObject({ ok: true, key: 'brass' });
    expect(of(r.events, 'chest')).toHaveLength(1);
    expect(hero(r.state, 'sellsword').keys).toEqual(['brass']);
  });

  it('a kinded chest holding a door key hands it over, and its opener gains experience', () => {
    const { s, c } = withChest('small');
    s.chests.find((x) => x.id === c.id)!.key = 'iron';
    const r = ok(s, { a: 'interact', id: c.id });
    expect(of(r.events, 'key')[0]).toMatchObject({ hero: 'sellsword', key: 'iron', chest: c.id });
    expect(hero(r.state, 'sellsword').keys).toEqual(['iron']);
    expect(r.state.chests.find((x) => x.id === c.id)!.key).toBeUndefined();
    expect(of(r.events, 'xp')[0]).toMatchObject({ hero: 'sellsword', reason: 'chest' });
  });

  it('the ranger and the picklock ring add to the roll', () => {
    const { s, c } = withChest('strongbox', 'ranger');
    hero(s, 'ranger').trinket = 'picklock_ring';
    const r = ok(s, { a: 'interact', id: c.id });
    expect(of(r.events, 'lockpick')[0].bonus).toBe(LOCK.rangerBonus + LOCK.ringBonus);
  });

  it('a trapped chest hurts, unless its trap was found or the opener wears the picklock ring', () => {
    const open = (prep: (s: GameState) => void) => {
      const { s, c } = withChest('trapped');
      prep(s);
      const r = ok(s, { a: 'interact', id: c.id });
      return { trap: of(r.events, 'chest')[0].trap, hurt: of(r.events, 'damage').filter((e) => e.cause === 'chest').length, c };
    };
    const plain = open(() => {});
    expect(plain.trap).toBe(plain.c.trap);
    expect(plain.trap).toBeGreaterThan(0);
    expect(plain.hurt).toBe(1);
    const searched = open((s) => (s.chests[s.chests.length - 1].trapFound = true));
    expect([searched.trap, searched.hurt]).toEqual([0, 0]);
    const ringed = open((s) => (hero(s, 'sellsword').trinket = 'picklock_ring'));
    expect([ringed.trap, ringed.hurt]).toEqual([0, 0]);
  });

  it('searching for traps finds a trapped chest in the room', () => {
    const { s, c } = withChest('trapped');
    const r = ok(s, { a: 'searchTraps' });
    expect(r.state.chests.find((x) => x.id === c.id)!.trapFound).toBe(true);
  });

  it('a weapon rack gives gear the hero may wear, or its gold', () => {
    let gear = 0;
    let gold = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { s, c } = withChest('rack', seed % 2 ? 'arcanist' : 'sellsword', seed);
      const who = s.active as HeroClass;
      const worn = { ...hero(s, who).equipment };
      const r = ok(s, { a: 'interact', id: c.id });
      const e = of(r.events, 'chest')[0];
      if (e.gear) {
        gear++;
        expect(hero(r.state, who).equipment).not.toEqual(worn);
      } else {
        gold++;
        expect(e.gold).toBeGreaterThan(0);
      }
    }
    expect(gear).toBeGreaterThan(0);
    expect(gear + gold).toBe(8);
  });

  it('an ornate chest with a trinket offers one, from the whole pool', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { s, c } = withChest('ornate', 'sellsword', seed);
      if (!c.trinket) continue;
      const r = ok(s, { a: 'interact', id: c.id });
      expect(of(r.events, 'offer')[0]).toMatchObject({ hero: 'sellsword', source: 'reliquary' });
      return;
    }
    throw new Error('no ornate chest with a trinket in 30 seeds');
  });
});

describe('valuables turn into gold at the end of the floor', () => {
  it('each living hero sells what they carry; the magpie charm adds half', () => {
    const s = delve();
    hero(s, 'sellsword').valuables = ['garnet', 'star_sapphire'];
    hero(s, 'ranger').valuables = ['jade_idol'];
    hero(s, 'ranger').trinket = 'magpie_charm';
    hero(s, 'arcanist').valuables = ['moonstone'];
    hero(s, 'arcanist').alive = false;
    const gold = s.heroes.map((h) => h.gold);
    const r = run(s, (ctx) => win(ctx));
    const sold = of(r.events, 'appraise');
    expect(sold.map((e) => [e.hero, e.gold])).toEqual([
      ['sellsword', VALUABLE_GOLD.garnet + VALUABLE_GOLD.star_sapphire],
      ['ranger', VALUABLE_GOLD.jade_idol + Math.floor(VALUABLE_GOLD.jade_idol * TRINKET.magpieShare)],
    ]);
    expect(hero(r.state, 'sellsword').gold).toBe(gold[0] + VALUABLE_GOLD.garnet + VALUABLE_GOLD.star_sapphire);
    expect(hero(r.state, 'sellsword').valuables).toEqual([]);
    expect(hero(r.state, 'arcanist').valuables).toEqual(['moonstone']);
  });

  it('every valuable has a price, rising from the garnet to the star sapphire', () => {
    const prices = VALUABLES.map((v) => VALUABLE_GOLD[v]);
    expect(prices.every((p) => p > 0)).toBe(true);
    expect(VALUABLE_GOLD.star_sapphire).toBe(Math.max(...prices));
  });
});

describe('the new belt items', () => {
  const give = (s: GameState, id: HeroClass, item: (typeof DELVE_BELT_ITEMS)[number]) => (hero(s, id).belt = { ...hero(s, id).belt, [item]: 1 });

  it('a poultice heals the hero and each ally next to them', () => {
    const s = delve();
    const { h, x, y } = stage(s);
    const ally = hero(s, 'ranger');
    [ally.x, ally.y] = [x + 1, y];
    const far = hero(s, 'arcanist');
    [far.x, far.y] = [x + 3, y];
    for (const a of [h, ally, far]) a.body = 1;
    give(s, 'sellsword', 'poultice');
    const r = ok(s, { a: 'use', item: 'poultice' });
    expect(of(r.events, 'heal').map((e) => [e.to, e.amount])).toEqual([
      ['sellsword', DELVE_BELT.poulticeHeal],
      ['ranger', DELVE_BELT.poulticeHeal],
    ]);
    expect(hero(r.state, 'arcanist').body).toBe(1);
    expect(hero(r.state, 'sellsword').belt?.poultice ?? 0).toBe(0);
  });

  it('a poultice with nobody hurt is refused', () => {
    const s = delve();
    stage(s);
    give(s, 'sellsword', 'poultice');
    expect(beltTargets(s, hero(s, 'sellsword'), 'poultice')).toEqual([]);
  });

  it('glare powder dazzles the foes next to the hero', () => {
    const s = delve();
    const { x, y } = stage(s);
    const a = foe(s, x + 1, y, 0);
    const b = foe(s, x - 1, y, 1);
    const c = foe(s, x + 3, y, 2);
    give(s, 'sellsword', 'glare_powder');
    const r = ok(s, { a: 'use', item: 'glare_powder' });
    expect(
      of(r.events, 'frozen')
        .map((e) => e.id)
        .sort(),
    ).toEqual([a.id, b.id].sort());
    expect(r.state.monsters.find((m) => m.id === c.id)!.frozen).toBeFalsy();
  });

  it('warding salt gives the hero and allies beside them defence dice', () => {
    const s = delve();
    const { x, y } = stage(s);
    const ally = hero(s, 'runesmith');
    [ally.x, ally.y] = [x, y + 1];
    give(s, 'sellsword', 'warding_salt');
    const r = ok(s, { a: 'use', item: 'warding_salt' });
    expect(hero(r.state, 'sellsword').ward).toBe(DELVE_BELT.saltWard);
    expect(hero(r.state, 'runesmith').ward).toBe(DELVE_BELT.saltWard);
  });

  it('a cave flare finds hidden traps within its reach', () => {
    const s = delve();
    const { x, y } = stage(s);
    s.traps.push({ id: 'tx', x: x + 1, y, type: s.traps[0]?.type ?? 'pit', found: false, spent: false });
    give(s, 'sellsword', 'cave_flare');
    const r = ok(s, { a: 'use', item: 'cave_flare' });
    expect(of(r.events, 'flare').length).toBe(1);
    expect(r.state.traps.find((t) => t.id === 'tx')!.found).toBe(true);
    expect(of(r.events, 'found')[0].traps).toBeGreaterThan(0);
  });

  it('a snare net pins a foe within its range in sight', () => {
    const s = delve();
    const { x, y } = stage(s);
    const m = foe(s, x + 2, y);
    give(s, 'sellsword', 'snare_net');
    expect(beltTargets(s, hero(s, 'sellsword'), 'snare_net')).toContain(m.id);
    const r = ok(s, { a: 'use', item: 'snare_net', target: m.id });
    expect(r.state.monsters.find((mm) => mm.id === m.id)!.frozen).toBe(true);
  });

  it('a bull tonic adds attack dice to the next attack only', () => {
    const s = delve();
    const { x, y } = stage(s);
    const m = foe(s, x + 1, y);
    m.body = 99;
    const base = heroAtk(hero(s, 'sellsword'));
    give(s, 'sellsword', 'bull_tonic');
    let r = ok(s, { a: 'use', item: 'bull_tonic' });
    expect(heroAtk(hero(r.state, 'sellsword'))).toBe(base + DELVE_BELT.tonicDice);
    hero(r.state, 'sellsword').turn.acted = false;
    r = ok(r.state, { a: 'attack', target: m.id });
    expect(hero(r.state, 'sellsword').might).toBeUndefined();
    expect(heroAtk(hero(r.state, 'sellsword'))).toBe(base);
  });
});

describe('the new trinkets', () => {
  it('the herb pouch adds to a poultice and a draught', () => {
    const s = delve();
    const { h } = stage(s);
    h.trinket = 'herb_pouch';
    h.body = 1;
    h.belt = { poultice: 1 };
    const r = ok(s, { a: 'use', item: 'poultice' });
    expect(of(r.events, 'heal')[0].amount).toBe(DELVE_BELT.poulticeHeal + TRINKET.herbHeal);
  });

  it('the thorn band bites a foe whose blow wounds the wearer', () => {
    let bitten = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = delve(FLOOR, seed);
      const { h, x, y } = stage(s);
      h.trinket = 'thorn_band';
      const m = foe(s, x + 1, y);
      m.body = 20;
      const r = run(s, (ctx) => resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: 'sellsword' }, 6));
      const wounded = of(r.events, 'attack')[0].damage > 0;
      const bite = of(r.events, 'damage').filter((e) => e.to.kind === 'monster' && e.to.id === m.id);
      expect(bite.length).toBe(wounded ? 1 : 0);
      if (bite.length) {
        expect(bite[0].amount).toBe(TRINKET.thornDamage);
        bitten++;
      }
    }
    expect(bitten).toBeGreaterThan(0);
  });
});

describe('validation and the developer tool', () => {
  it('the validator refuses Deep Vaults loot that does not fit its chest', () => {
    const q = structuredClone(questById(FLOOR));
    const c = q.chests.find((cc) => !cc.relic)!;
    c.kind = 'small';
    c.locked = true;
    c.valuables = ['ruby' as never];
    c.gear = true;
    const errs = validateQuest(q).join('\n');
    expect(errs).toMatch(/only a strongbox is locked/);
    expect(errs).toMatch(/unknown valuable ruby/);
    expect(errs).toMatch(/only a weapon rack holds gear/);
    delete c.kind;
    expect(validateQuest(q).join('\n')).toMatch(/Deep Vaults loot but no kind/);
  });

  it('spawns a chest of each kind by the hero, solid until opened; opens them all at once', () => {
    const s = delve();
    stage(s);
    const n = s.chests.length;
    let r = run(s, dev.spawnChests('sellsword'));
    const spawned = r.state.chests.slice(n);
    expect(spawned.map((c) => c.kind)).toEqual([...CHEST_KINDS]);
    const b = boardOfState(r.state);
    for (const c of spawned) expect(standable(r.state, b, c.y * b.w + c.x)).toBe(false);
    const gold = hero(r.state, 'sellsword').gold;
    hero(r.state, 'sellsword').trinket = 'picklock_ring';
    r = run(r.state, dev.openAllChests('sellsword'));
    // one trinket offer at a time: the other ornate chests wait for its choice
    expect(of(r.events, 'offer')).toHaveLength(1);
    expect(r.state.chests.every((c) => c.opened || c.trinket)).toBe(true);
    expect(hero(r.state, 'sellsword').gold).toBeGreaterThan(gold);
    expect(of(r.events, 'chest').length).toBe(r.state.chests.filter((c) => c.opened).length - s.chests.filter((c) => c.opened).length);
    while (r.state.chests.some((c) => !c.opened)) {
      expect(r.state.offer).not.toBeNull();
      const before = r.state.chests.filter((c) => !c.opened).length;
      r = run(ok(r.state, { a: 'pick', trinket: null }).state, dev.openAllChests('sellsword'));
      expect(r.state.chests.filter((c) => !c.opened).length).toBe(before - 1);
    }
  });

  it('gives a valuable and refuses an unknown one', () => {
    const s = delve();
    const r = run(s, dev.giveValuable('ranger', 'moonstone'));
    expect(hero(r.state, 'ranger').valuables).toEqual(['moonstone']);
    expect(dev.devStep(s, dev.giveValuable('ranger', 'ruby' as never)).error).toBeTruthy();
  });

  it('opening a written chest through the shared path still pays the old way', () => {
    const s = sandbox(QUESTS[1]);
    const c = s.chests[0];
    if (!c) return;
    const h = hero(s, 'sellsword');
    const r = run(s, (ctx) => openChestAs(ctx, h, c.id));
    const e = of(r.events, 'chest')[0];
    expect(e && 'valuables' in e).toBe(false);
  });
});
