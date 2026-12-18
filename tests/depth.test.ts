// 0.8: trinkets, elite monsters, things to use in a room, and monsters that behave differently.
import { describe, expect, it } from 'vitest';
import { ELITE, eliteChance } from '../src/content/elites';
import { ROOM_WEIGHTS } from '../src/content/events';
import { LOOT } from '../src/content/loot';
import { MONSTERS } from '../src/content/monsters';
import { BEHAVIOUR, PIECE } from '../src/content/pieces';
import { QUESTS } from '../src/content/quests';
import { ASHGATE } from '../src/content/quests/q0-ashgate';
import { LANTERNS } from '../src/content/quests/q1-lanterns';
import { CARTOGRAPHER } from '../src/content/quests/q2-cartographer';
import { CINDERS } from '../src/content/quests/q3-cinders';
import { ARCHIVE } from '../src/content/quests/q4-archive';
import { THRONE } from '../src/content/quests/q5-throne';
import { TRINKET, foundGold } from '../src/content/trinkets';
import { finishQuest, newCampaign, pendingOffer } from '../src/engine/campaign';
import * as dev from '../src/engine/devOps';
import { lineOfSight } from '../src/engine/los';
import {
  adjacentDoors,
  barrelBlast,
  boardOfState,
  chandelierVictims,
  heroAtk,
  heroById,
  heroDef,
  heroRanged,
  heroSpeed,
  heroStatParts,
  interactables,
  interactTargets,
  monsterVisible,
  pieceTargets,
  rangedTargets,
  reachable,
  standable,
  terrainAt,
  visibleOf,
} from '../src/engine/queries';
import { damageHero, damageMonster, resolveAttack } from '../src/engine/combat';
import type { Ctx } from '../src/engine/ctx';
import { step } from '../src/engine/reducer';
import { createGame, freshParty, upgradeState } from '../src/engine/state';
import { spawnOutOfSight } from '../src/engine/spawn';
import { Action, ELITE_TRAITS, EliteTrait, GameEvent, GameState, HeroClass, QuestDef, TERRAINS, TRINKETS, TrinketId } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { kitFor, playQuest } from './bot';

const hero = heroById;
const W = (s: GameState) => boardOfState(s).w;
const tile = (s: GameState, x: number, y: number) => y * W(s) + x;
const ok = (s: GameState, a: Action) => {
  const r = step(s, a);
  expect(r.error).toBeUndefined();
  return r;
};
const of = <T extends GameEvent['t']>(ev: GameEvent[], t: T) => ev.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);
const kinds = (ev: GameEvent[]) => ev.map((e) => e.t);

/** Everything explored, ordinary doors open (portcullises down), every monster gone (revive the ones a test needs). */
function sandbox(q: QuestDef = ASHGATE, seed = 1): GameState {
  const s = createGame(q, freshParty(), seed);
  s.explored.fill(1);
  for (const d of s.doors) if (!d.secret && !d.portcullis) d.open = true;
  for (const m of s.monsters) {
    m.alive = false;
    delete m.elite;
    delete m.lurking;
  }
  return s;
}
const mon = (s: GameState, id: string) => s.monsters.find((m) => m.id === id)!;
const revive = (s: GameState, id: string, x?: number, y?: number) => {
  const m = mon(s, id);
  const def = MONSTERS[m.type];
  Object.assign(m, { alive: true, aware: true, body: m.boss ? m.maxBody : def.body, maxBody: m.boss ? m.maxBody : def.body, def: m.boss ? m.def : def.def });
  if (x !== undefined) [m.x, m.y] = [x, y!];
  return m;
};
const place = (s: GameState, id: HeroClass, x: number, y: number, steps?: number) => {
  const h = hero(s, id);
  [h.x, h.y] = [x, y];
  s.active = id;
  if (steps !== undefined) {
    h.turn.rolled = steps;
    h.turn.moveLeft = steps;
  }
  return h;
};
const wear = (s: GameState, id: HeroClass, t: TrinketId) => (hero(s, id).trinket = t);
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
/** Runs `fn` on a working copy like an action (the developer tool's runner). */
function run(s: GameState, fn: (ctx: Ctx) => unknown) {
  const r = dev.devStep(s, (ctx) => {
    fn(ctx);
  });
  expect(r.error).toBeUndefined();
  return r;
}
/** Temporarily changes content numbers. */
function withContent<T extends object>(obj: T, patch: Partial<T>, fn: () => void) {
  const old = { ...obj };
  Object.assign(obj, patch);
  try {
    fn();
  } finally {
    Object.assign(obj, old);
  }
}

// ---------------------------------------------------------------- trinkets

describe('trinkets', () => {
  it('ten of them, each with a picture and a name', async () => {
    const { existsSync } = await import('fs');
    const { join } = await import('path');
    const { en } = await import('../src/i18n/en');
    expect(TRINKETS.length).toBe(10);
    for (const id of TRINKETS) {
      expect(existsSync(join(__dirname, '..', 'public', 'items', `${id}.webp`)), id).toBe(true);
      expect(`item.${id}.name` in en && `item.${id}.desc` in en, id).toBe(true);
    }
  });

  it('wayfarer buckle: one more square of movement, on the roll too', () => {
    const s = sandbox();
    const base = heroSpeed(hero(s, 'sellsword'));
    wear(s, 'sellsword', 'wayfarer_buckle');
    expect(heroSpeed(hero(s, 'sellsword'))).toBe(base + TRINKET.buckleMove);
    const roll = of(ok(s, { a: 'roll' }).events, 'roll')[0];
    expect(roll.base).toBe(base + 1);
    expect(roll.total).toBe(base + 1 + roll.die);
    expect(heroSpeed({ cls: 'sellsword', equipment: {}, trinket: 'wayfarer_buckle' })).toBe(base + 1);
  });

  it('bloodstone: heals the wearer when they fell a foe', () => {
    const s = sandbox();
    wear(s, 'sellsword', 'bloodstone');
    hero(s, 'sellsword').body = 3;
    revive(s, 'm1', 7, 2);
    const r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'm1'), 5, null, 'sellsword'));
    expect(of(r.events, 'heal')).toEqual([{ t: 'heal', to: 'sellsword', amount: TRINKET.bloodstoneHeal, cause: 'trinket' }]);
    expect(hero(r.state, 'sellsword').body).toBe(4);
  });

  it('owl lens: hidden traps within 2 squares in sight are found at the end of a step, and the walk stops', () => {
    const s = sandbox();
    // the corridor's spear trap at (9, 5)
    place(s, 'sellsword', 6, 2, 8);
    wear(s, 'sellsword', 'owl_lens');
    const r = ok(s, { a: 'move', x: 9, y: 4 });
    expect(of(r.events, 'found')).toEqual([{ t: 'found', traps: 1, secrets: 0, hero: 'sellsword' }]);
    expect(r.state.traps[0]).toMatchObject({ found: true, spent: false });
    const h = hero(r.state, 'sellsword');
    expect(Math.max(Math.abs(h.x - 9), Math.abs(h.y - 5))).toBe(TRINKET.owlRange);
    expect(of(r.events, 'trap')).toEqual([]);
    // without the lens the walk goes on to the trap's neighbour unaware
    const s2 = sandbox();
    place(s2, 'sellsword', 6, 2, 8);
    const r2 = ok(s2, { a: 'move', x: 9, y: 4 });
    expect(r2.state.traps[0].found).toBe(false);
    expect(hero(r2.state, 'sellsword')).toMatchObject({ x: 9, y: 4 });
  });

  it('iron knot: one more defence die against ranged attacks only', () => {
    const s = sandbox();
    const h = hero(s, 'runesmith');
    const d = heroDef(h);
    wear(s, 'runesmith', 'iron_knot');
    expect(heroDef(h)).toBe(d);
    expect(heroDef(h, true)).toBe(d + TRINKET.knotDice);
    revive(s, 'm1', 7, 2);
    const shot = run(s, (ctx) => resolveAttack(ctx, { kind: 'monster', id: 'm1' }, { kind: 'hero', id: 'runesmith' }, 2, { ranged: true }));
    expect(of(shot.events, 'attack')[0].def.length).toBe(d + 1);
    const blow = run(s, (ctx) => resolveAttack(ctx, { kind: 'monster', id: 'm1' }, { kind: 'hero', id: 'runesmith' }, 2));
    expect(of(blow.events, 'attack')[0].def.length).toBe(d);
  });

  it('cinder ring: attacks ignore one block against the undead, not against the living', () => {
    for (const [id, undead] of [
      ['m3', true],
      ['m1', false],
    ] as const) {
      let seen = 0;
      for (let k = 1; k < 200 && seen < 10; k++) {
        const s = sandbox();
        s.rng = k;
        wear(s, 'sellsword', 'cinder_ring');
        const m = revive(s, id, 12, 8);
        m.body = 9;
        m.maxBody = 9;
        const a = of(run(s, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'sellsword' }, { kind: 'monster', id }, 3)).events, 'attack')[0];
        if (a.crit || a.blocks === 0) continue;
        seen++;
        expect(a.damage).toBe(Math.max(0, a.hits - Math.max(0, a.blocks - (undead ? TRINKET.ringPierce : 0))));
      }
      expect(seen).toBe(10);
    }
  });

  it('gambler’s coin: half as much gold again from chests, cards and loot', () => {
    expect(foundGold({ trinket: 'gamblers_coin' }, 25)).toBe(37);
    expect(foundGold({}, 25)).toBe(25);
    // the gatehouse cell's chest holds 30
    const s = sandbox();
    wear(s, 'ranger', 'gamblers_coin');
    place(s, 'ranger', 13, 1);
    const r = ok(s, { a: 'interact', id: 'c1' });
    expect(of(r.events, 'chest')[0].gold).toBe(45);
    expect(hero(r.state, 'ranger').gold).toBe(45);
    // loot gathered on the way
    const s2 = sandbox();
    wear(s2, 'sellsword', 'gamblers_coin');
    s2.loot.push({ id: 'l99', x: 5, y: 2, gold: 21, items: [] });
    place(s2, 'sellsword', 4, 2, 3);
    const r2 = ok(s2, { a: 'move', x: 6, y: 2 });
    expect(of(r2.events, 'gather')[0].gold).toBe(31);
    expect(hero(r2.state, 'sellsword').gold).toBe(31);
    // a treasure card's coins
    for (let k = 1; k < 100; k++) {
      const s3 = sandbox();
      wear(s3, 'sellsword', 'gamblers_coin');
      s3.rng = k;
      s3.deck = [2]; // a pouch of coins (25)
      place(s3, 'sellsword', 12, 7);
      const r3 = ok(s3, { a: 'searchTreasure' });
      expect(of(r3.events, 'card')[0].gold).toBe(37);
      expect(hero(r3.state, 'sellsword').gold).toBe(37);
      break;
    }
  });

  it('ward sigil: once per quest, a killing blow leaves the wearer at 1 Body', () => {
    const s = sandbox();
    wear(s, 'arcanist', 'ward_sigil');
    let r = run(s, (ctx) => damageHero(ctx, hero(ctx.s, 'arcanist'), 99, 'trap'));
    expect(hero(r.state, 'arcanist')).toMatchObject({ body: TRINKET.sigilBody, alive: true, sigilUsed: true });
    expect(kinds(r.events)).toEqual(['damage', 'sigil']);
    r = run(r.state, (ctx) => damageHero(ctx, hero(ctx.s, 'arcanist'), 99, 'trap'));
    expect(hero(r.state, 'arcanist').alive).toBe(false);
    expect(createGame(ASHGATE, freshParty(), 1).heroes.every((h) => h.sigilUsed === false)).toBe(true);
  });

  it('hunter’s fang: one more attack die against a foe at full Body', () => {
    const s = sandbox();
    const m = revive(s, 'm3', 12, 8);
    m.body = m.maxBody = 2;
    const h = hero(s, 'ranger');
    const a = heroAtk(h, m);
    const r = heroRanged(h, m);
    wear(s, 'ranger', 'hunters_fang');
    expect(heroAtk(h, m)).toBe(a + TRINKET.fangDice);
    expect(heroRanged(h, m)).toBe(r + TRINKET.fangDice);
    m.body = 1;
    expect(heroAtk(h, m)).toBe(a);
    expect(heroRanged(h, m)).toBe(r);
    expect(heroAtk(h)).toBe(a);
  });

  it('lantern shard: each foe the wearer fells lowers the tide by one', () => {
    const s = sandbox();
    s.dread = 5;
    wear(s, 'sellsword', 'lantern_shard');
    revive(s, 'm1', 7, 2);
    const r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'm1'), 5, null, 'sellsword'));
    expect(of(r.events, 'dread')).toEqual([{ t: 'dread', value: 4, delta: TRINKET.shardTide, level: 0, cause: 'kill' }]);
  });

  it('quickdraw glove: one more ranged die, only for a hero who can shoot', () => {
    const s = sandbox();
    const r = heroRanged(hero(s, 'ranger'));
    wear(s, 'ranger', 'quickdraw_glove');
    wear(s, 'sellsword', 'quickdraw_glove');
    expect(heroRanged(hero(s, 'ranger'))).toBe(r + TRINKET.gloveDice);
    expect(heroRanged(hero(s, 'sellsword'))).toBe(0);
  });

  it('the inventory breakdown lists trinket parts; conditional ones are marked and left out of the sum', () => {
    const s = sandbox();
    const sum = (p: { n: number; when?: string }[]) => p.filter((x) => !x.when).reduce((a, x) => a + x.n, 0);
    for (const t of TRINKETS) {
      for (const h of s.heroes) {
        h.trinket = t;
        const p = heroStatParts(h);
        expect(sum(p.attack)).toBe(heroAtk(h));
        expect(sum(p.defence)).toBe(heroDef(h));
        expect(sum(p.speed)).toBe(heroSpeed(h));
        expect(sum(p.ranged)).toBe(heroRanged(h));
      }
    }
    const ranger = hero(s, 'ranger');
    ranger.trinket = 'quickdraw_glove';
    expect(heroStatParts(ranger).ranged).toContainEqual({ from: 'quickdraw_glove', n: 1 });
    ranger.trinket = 'wayfarer_buckle';
    expect(heroStatParts(ranger).speed).toContainEqual({ from: 'wayfarer_buckle', n: 1 });
    ranger.trinket = 'hunters_fang';
    expect(heroStatParts(ranger).attack).toContainEqual({ from: 'hunters_fang', n: 1, when: 'fullBody' });
    ranger.trinket = 'iron_knot';
    expect(heroStatParts(ranger).defence).toContainEqual({ from: 'iron_knot', n: 1, when: 'ranged' });
  });
});

// ---------------------------------------------------------------- offers

describe('trinket offers', () => {
  it('a fallen boss offers its killer three trinkets they do not wear; the quest may end at once', () => {
    const s = sandbox(LANTERNS);
    wear(s, 'sellsword', 'bloodstone');
    revive(s, 'matron');
    const r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'matron'), 99, null, 'sellsword'));
    const offer = of(r.events, 'offer')[0];
    expect(offer).toMatchObject({ hero: 'sellsword', source: 'boss' });
    expect(offer.options.length).toBe(TRINKET.offer);
    expect(new Set(offer.options).size).toBe(3);
    expect(offer.options).not.toContain('bloodstone');
    expect(r.state.offer).toEqual({ hero: 'sellsword', options: offer.options, source: 'boss' });
    expect(r.state.phase).toBe('won');
    expect(step(r.state, { a: 'pick', trinket: offer.options[0] }).error).toBe('err.over');
    // the camp applies the choice
    expect(pendingOffer(r.state)).toEqual(r.state.offer);
    const c = newCampaign();
    const took = finishQuest(c, r.state, 100, offer.options[1]);
    expect(took.party.find((p) => p.cls === 'sellsword')!.trinket).toBe(offer.options[1]);
    expect(took.party.find((p) => p.cls === 'ranger')!.trinket).toBeUndefined();
    const declined = finishQuest(c, r.state, 100, null);
    expect(declined.party.find((p) => p.cls === 'sellsword')!.trinket).toBe('bloodstone');
    const cheat = finishQuest(
      c,
      r.state,
      100,
      TRINKETS.find((t) => !offer.options.includes(t))!,
    );
    expect(cheat.party.find((p) => p.cls === 'sellsword')!.trinket).toBe('bloodstone');
  });

  it('a boss felled by no hero offers to the nearest living one', () => {
    const s = sandbox(LANTERNS);
    revive(s, 'matron');
    place(s, 'arcanist', 17, 3);
    const r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'matron'), 99, 'hazard'));
    expect(r.state.offer?.hero).toBe('arcanist');
  });

  it('pick: wears the trinket (replacing the old one) or declines, costs no action, other actions stay open', () => {
    // the warden's death does not end the crown quest
    const s = sandbox(CINDERS);
    revive(s, 'warden');
    const r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'warden'), 99, null, 'ranger'));
    expect(r.state.phase).toBe('heroes');
    const opts = r.state.offer!.options;
    expect(step(r.state, { a: 'pick', trinket: TRINKETS.find((t) => !opts.includes(t))! }).error).toBe('err.badTarget');
    // other actions are still allowed while the choice waits
    const rolled = ok(r.state, { a: 'roll' }).state;
    expect(rolled.offer).not.toBeNull();
    wear(rolled, 'ranger', 'iron_knot');
    const p = ok(rolled, { a: 'pick', trinket: opts[2] });
    expect(p.events).toEqual([{ t: 'pick', hero: 'ranger', trinket: opts[2] }]);
    expect(hero(p.state, 'ranger').trinket).toBe(opts[2]);
    expect(p.state.offer).toBeNull();
    expect(hero(p.state, 'sellsword').turn.acted).toBe(false);
    expect(step(p.state, { a: 'pick', trinket: null }).error).toBe('err.noOffer');
    const d = ok(rolled, { a: 'pick', trinket: null });
    expect(d.events).toEqual([{ t: 'pick', hero: 'ranger', trinket: null }]);
    expect(hero(d.state, 'ranger').trinket).toBe('iron_knot');
    // and a later quest starts with it
    const c = finishQuest(newCampaign(), { ...p.state, phase: 'won' }, 0);
    expect(createGame(LANTERNS, c.party, 1).heroes.find((h) => h.id === 'ranger')!.trinket).toBe(opts[2]);
  });

  it('a reliquary room offers the hero who steps in a choice', () => {
    const saved = ROOM_WEIGHTS.splice(0, ROOM_WEIGHTS.length, ['reliquary', 1]);
    try {
      const s = sandbox(LANTERNS);
      place(s, 'sellsword', 5, 12, 6);
      const r = ok(s, { a: 'move', x: 5, y: 10 });
      expect(of(r.events, 'room')[0]).toMatchObject({ hero: 'sellsword', kind: 'reliquary' });
      expect(of(r.events, 'offer')[0]).toMatchObject({ hero: 'sellsword', source: 'reliquary' });
      expect(r.state.offer?.options.length).toBe(3);
    } finally {
      ROOM_WEIGHTS.splice(0, ROOM_WEIGHTS.length, ...saved);
    }
    expect(ROOM_WEIGHTS.find(([k]) => k === 'reliquary')?.[1]).toBe(5);
    expect(ROOM_WEIGHTS.find(([k]) => k === 'quiet')?.[1]).toBe(45);
  });
});

// ---------------------------------------------------------------- elites

describe('elite monsters', () => {
  it('appear by chance after the tutorial, never as bosses, with one more Body', () => {
    expect(eliteChance(0)).toBe(0);
    for (let i = 1; i < QUESTS.length; i++) expect(eliteChance(i)).toBeGreaterThanOrEqual(eliteChance(i - 1));
    let elites = 0;
    for (let seed = 1; seed <= 30; seed++) {
      expect(createGame(ASHGATE, freshParty(), seed).monsters.some((m) => m.elite)).toBe(false);
      const s = createGame(THRONE, freshParty(), seed);
      for (const m of s.monsters) {
        if (!m.elite) continue;
        elites++;
        expect(m.boss).toBe(false);
        expect(ELITE_TRAITS).toContain(m.elite);
        const def = MONSTERS[m.type];
        expect(m.maxBody).toBe(def.body + ELITE.body);
        expect(m.def).toBe(def.def + (m.elite === 'armoured' ? ELITE.armouredDef : 0));
      }
    }
    expect(elites).toBeGreaterThan(10);
  });

  const elite = (trait: EliteTrait, id = 'm1') => {
    const s = sandbox();
    revive(s, id, 7, 2);
    return run(s, dev.makeElite(id, trait)).state;
  };

  it('armoured: one more defence die', () => {
    const s = elite('armoured');
    expect(mon(s, 'm1').def).toBe(MONSTERS.goblin.def + 1);
    const a = of(run(s, (ctx) => resolveAttack(ctx, { kind: 'hero', id: 'sellsword' }, { kind: 'monster', id: 'm1' }, 3)).events, 'attack')[0];
    expect(a.def.length).toBe(MONSTERS.goblin.def + 1);
  });

  it('burning: a blow that lands deals one more damage', () => {
    let seen = 0;
    for (let k = 1; k < 200 && seen < 8; k++) {
      const s = elite('burning');
      s.rng = k;
      hero(s, 'sellsword').body = hero(s, 'sellsword').maxBody = 30;
      const a = of(run(s, (ctx) => resolveAttack(ctx, { kind: 'monster', id: 'm1' }, { kind: 'hero', id: 'sellsword' }, 3)).events, 'attack')[0];
      const plain = Math.max(0, a.hits - a.blocks);
      expect(a.damage).toBe(plain > 0 ? plain + ELITE.burningDamage : 0);
      if (plain > 0) seen++;
    }
    expect(seen).toBe(8);
  });

  it('vampiric: heals one Body whenever it deals damage', () => {
    for (let k = 1; k < 200; k++) {
      const s = elite('vampiric');
      s.rng = k;
      mon(s, 'm1').body = 1;
      hero(s, 'sellsword').body = hero(s, 'sellsword').maxBody = 30;
      const r = run(s, (ctx) => resolveAttack(ctx, { kind: 'monster', id: 'm1' }, { kind: 'hero', id: 'sellsword' }, 3));
      if (of(r.events, 'attack')[0].damage === 0) {
        expect(of(r.events, 'drain')).toEqual([]);
        continue;
      }
      expect(of(r.events, 'drain')).toEqual([{ t: 'drain', id: 'm1', amount: ELITE.vampiricHeal }]);
      expect(mon(r.state, 'm1').body).toBe(2);
      return;
    }
    throw new Error('never hit');
  });

  it('swift: walks three squares further', () => {
    const s = elite('swift');
    const roll = of(endRound(s).events, 'monsterRoll').find((e) => e.id === 'm1')!;
    expect(roll.total).toBe(MONSTERS.goblin.speed + roll.die + ELITE.swiftMove);
  });

  it('always drops loot with an item, and felling one lowers the tide', () => {
    const s = elite('armoured');
    s.dread = 5;
    s.dry = 0;
    const r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'm1'), 99, null, 'sellsword'));
    expect(of(r.events, 'loot')[0].items.length).toBe(1);
    expect(of(r.events, 'dread')).toEqual([{ t: 'dread', value: 4, delta: ELITE.tide, level: 0, cause: 'kill' }]);
  });

  it('a wanderer the tide brings at its last level may be an elite (named on the spawn event)', () => {
    withContent(ELITE, { tideChance: 1 }, () => {
      const s = sandbox(LANTERNS);
      s.dread = 17;
      const r = run(s, (ctx) => void spawnOutOfSight(ctx, 'skeleton', 'tide'));
      const sp = of(r.events, 'spawn')[0];
      expect(ELITE_TRAITS).toContain(sp.elite);
      expect(mon(r.state, sp.id).elite).toBe(sp.elite);
      const s2 = sandbox(LANTERNS);
      s2.dread = 12;
      expect(of(run(s2, (ctx) => void spawnOutOfSight(ctx, 'skeleton', 'tide')).events, 'spawn')[0].elite).toBeUndefined();
    });
  });
});

// ---------------------------------------------------------------- pieces

describe('barrels', () => {
  /** The gatehouse cell: its barrel at (13, 4), a goblin on each side. */
  const cell = () => {
    const s = sandbox();
    revive(s, 'm2', 12, 3);
    revive(s, 'm1', 14, 4);
    return s;
  };

  it('fill their tile until they blow; a shot from afar sets one off, burning every figure around it', () => {
    const s = cell();
    const b = boardOfState(s);
    expect(standable(s, b, tile(s, 13, 4))).toBe(false);
    place(s, 'ranger', 10, 2);
    expect(pieceTargets(s, hero(s, 'ranger'))).toEqual(['s1']);
    expect(
      barrelBlast(s, 's1')
        .monsters.map((m) => m.id)
        .sort(),
    ).toEqual(['m1', 'm2']);
    const r = ok(s, { a: 'attack', target: 's1' });
    expect(r.events[0]).toEqual({ t: 'explode', id: 's1', x: 13, y: 4 });
    expect(of(r.events, 'damage').map((e) => [e.to, e.amount, e.cause])).toEqual([
      [{ kind: 'monster', id: 'm1' }, PIECE.barrelDamage, 'fire'],
      [{ kind: 'monster', id: 'm2' }, PIECE.barrelDamage, 'fire'],
    ]);
    expect(of(r.events, 'death').map((e) => e.by)).toEqual(['ranger', 'ranger']);
    expect(r.state.pieces[0].gone).toBe(true);
    expect(standable(r.state, b, tile(s, 13, 4))).toBe(true);
    expect(hero(r.state, 'ranger').turn.acted).toBe(true);
    expect(step(r.state, { a: 'attack', target: 's1' }).error).toBe('err.acted');
  });

  it('a blow next to it burns the hero too', () => {
    const s = cell();
    place(s, 'sellsword', 13, 3);
    const r = ok(s, { a: 'attack', target: 's1' });
    expect(of(r.events, 'damage').find((e) => e.to.kind === 'hero')).toEqual({ t: 'damage', to: { kind: 'hero', id: 'sellsword' }, amount: 2, cause: 'fire' });
    expect(hero(r.state, 'sellsword').body).toBe(hero(s, 'sellsword').body - 2);
  });

  it('out of reach and out of line it is no target', () => {
    const s = cell();
    place(s, 'sellsword', 10, 2);
    expect(pieceTargets(s, hero(s, 'sellsword'))).toEqual([]);
    expect(step(s, { a: 'attack', target: 's1' }).error).toBe('err.badTarget');
  });

  it('set each other off in a chain', () => {
    const s = cell();
    s.pieces.push({ id: 's8', type: 'barrel', x: 12, y: 4 }, { id: 's9', type: 'barrel', x: 11, y: 4 });
    place(s, 'ranger', 10, 1);
    const r = ok(s, { a: 'attack', target: 's1' });
    expect(of(r.events, 'explode').map((e) => e.id)).toEqual(['s1', 's8', 's9']);
    expect(r.state.pieces.every((p) => p.gone)).toBe(true);
    // every blast is announced before its own damage
    const i = kinds(r.events).indexOf('explode', 1);
    expect(kinds(r.events).slice(1, i)).toContain('damage');
  });

  it('fire sets one off: a fire flask or an ember burst landing near it', () => {
    const s = cell();
    place(s, 'sellsword', 10, 3);
    hero(s, 'sellsword').belt = { fire_flask: 1 };
    const r = ok(s, { a: 'use', item: 'fire_flask', x: 13, y: 2 });
    expect(of(r.events, 'explode').map((e) => e.id)).toEqual([]);
    const r2 = ok(s, { a: 'use', item: 'fire_flask', x: 12, y: 2 + 1 });
    expect(of(r2.events, 'explode').map((e) => e.id)).toEqual(['s1']);

    const s2 = sandbox();
    place(s2, 'arcanist', 10, 2);
    const r3 = ok(s2, { a: 'cast', spell: 'ember_burst', x: 13, y: 3 });
    expect(of(r3.events, 'explode').map((e) => e.id)).toEqual(['s1']);
  });
});

describe('chandeliers', () => {
  /** The matron's crypt: its chandelier at (17, 4); a hero in the corridor below the door. */
  const crypt = () => {
    const s = sandbox(LANTERNS);
    revive(s, 'm2', 17, 3);
    revive(s, 'm8', 16, 4);
    revive(s, 'm11', 15, 3);
    place(s, 'sellsword', 17, 6);
    return s;
  };

  it('a hero in sight within 6 squares brings one down on its tile and the four next to it', () => {
    const s = crypt();
    expect(interactables(s, hero(s, 'sellsword'))).toContain('s1');
    expect(
      chandelierVictims(s, 's1')
        .monsters.map((m) => m.id)
        .sort(),
    ).toEqual(['m2', 'm8']);
    const r = ok(s, { a: 'interact', id: 's1' });
    expect(r.events[0]).toEqual({ t: 'chandelier', id: 's1', x: 17, y: 4 });
    expect(of(r.events, 'damage').map((e) => [e.to, e.amount, e.cause])).toEqual([
      [{ kind: 'monster', id: 'm2' }, PIECE.chandelierDamage, 'hazard'],
      [{ kind: 'monster', id: 'm8' }, PIECE.chandelierDamage, 'hazard'],
    ]);
    expect(mon(r.state, 'm11').alive).toBe(true);
    expect(r.state.pieces[0].gone).toBe(true);
    expect(hero(r.state, 'sellsword').turn.acted).toBe(true);
    expect(interactables(r.state, hero(r.state, 'ranger'))).not.toContain('s1');
  });

  it('heroes under it are hurt too; too far or out of sight it cannot be reached', () => {
    const s = crypt();
    place(s, 'ranger', 17, 5);
    place(s, 'sellsword', 17, 6);
    const r = ok(s, { a: 'interact', id: 's1' });
    expect(of(r.events, 'damage').filter((e) => e.to.kind === 'hero')).toEqual([{ t: 'damage', to: { kind: 'hero', id: 'ranger' }, amount: 2, cause: 'hazard' }]);
    const far = crypt();
    place(far, 'sellsword', 6, 6);
    expect(interactables(far, hero(far, 'sellsword'))).not.toContain('s1');
    const shut = crypt();
    shut.doors[2].open = false;
    place(shut, 'sellsword', 17, 6);
    expect(interactables(shut, hero(shut, 'sellsword'))).not.toContain('s1');
  });
});

describe('levers and portcullises', () => {
  /** The cartographer's prison: its portcullis d8 down, the lever s2 in the guardroom. */
  const prison = () => {
    const s = sandbox(CARTOGRAPHER);
    revive(s, 'm16', 12, 14);
    return s;
  };

  it('a portcullis blocks the way but not the sight, arrows or spells, and no hand can open it', () => {
    const s = prison();
    const d8 = s.doors.find((d) => d.id === 'd8')!;
    expect(d8).toMatchObject({ portcullis: true, open: false });
    const h = place(s, 'ranger', 11, 12, 6);
    expect(reachable(s, 'ranger').has(tile(s, 11, 13))).toBe(false);
    expect(adjacentDoors(s, h)).not.toContain('d8');
    expect(step(s, { a: 'door', id: 'd8' }).error).toBe('err.gate');
    const b = boardOfState(s);
    expect(lineOfSight(b, s.doors, 11, 12, 11, 14)).toBe(true);
    expect(visibleOf(s)[tile(s, 12, 14)]).toBe(1);
    expect(monsterVisible(s, visibleOf(s), mon(s, 'm16'))).toBe(true);
    expect(rangedTargets(s, h).map((m) => m.id)).toContain('m16');
  });

  it('its lever, touched, raises it and lowers it again', () => {
    let s = prison();
    place(s, 'ranger', 11, 12, 6);
    place(s, 'sellsword', 11, 10);
    expect(interactables(s, hero(s, 'sellsword'))).toContain('s2');
    let r = ok(s, { a: 'interact', id: 's2' });
    expect(r.events.slice(0, 2)).toEqual([
      { t: 'lever', id: 's2', on: true },
      { t: 'gate', id: 'd8', open: true },
    ]);
    s = r.state;
    s.active = 'ranger';
    expect(reachable(s, 'ranger').has(tile(s, 11, 13))).toBe(true);
    hero(s, 'runesmith').x = 10;
    hero(s, 'runesmith').y = 11;
    s.active = 'runesmith';
    r = ok(s, { a: 'interact', id: 's2' });
    expect(r.events.slice(0, 2)).toEqual([
      { t: 'lever', id: 's2', on: false },
      { t: 'gate', id: 'd8', open: false },
    ]);
  });
});

describe('statues', () => {
  it('a push moves one a square straight on; into a chasm it sinks and leaves rubble', () => {
    const s = sandbox(CARTOGRAPHER);
    place(s, 'sellsword', 18, 3);
    expect(interactables(s, hero(s, 'sellsword'))).toContain('s4');
    const r = ok(s, { a: 'interact', id: 's4' });
    expect(r.events.slice(0, 2)).toEqual([
      { t: 'shove', id: 's4', x: 20, y: 3, filled: true },
      { t: 'terrain', tiles: [tile(s, 20, 3)], terrain: 'rubble' },
    ]);
    expect(r.state.pieces[3]).toMatchObject({ x: 20, y: 3, gone: true });
    expect(terrainAt(r.state, 20, 3)).toBe('rubble');
    expect(standable(r.state, boardOfState(s), tile(s, 19, 3))).toBe(true);

    const s2 = sandbox(CARTOGRAPHER);
    place(s2, 'sellsword', 19, 4);
    const r2 = ok(s2, { a: 'interact', id: 's4' });
    expect(r2.events[0]).toEqual({ t: 'shove', id: 's4', x: 19, y: 2 });
    expect(standable(r2.state, boardOfState(s2), tile(s2, 19, 2))).toBe(false);
    expect(standable(r2.state, boardOfState(s2), tile(s2, 19, 3))).toBe(true);
  });

  it('does not move into a wall, a figure or a doorway', () => {
    const s = sandbox(CARTOGRAPHER);
    s.pieces[3].x = 16;
    s.pieces[3].y = 2;
    place(s, 'sellsword', 17, 2);
    expect(interactables(s, hero(s, 'sellsword'))).not.toContain('s4');
    expect(step(s, { a: 'interact', id: 's4' }).error).toBe('err.cannotInteract');
    const s2 = sandbox(CARTOGRAPHER);
    place(s2, 'sellsword', 19, 4);
    revive(s2, 'm4', 19, 2);
    expect(interactables(s2, hero(s2, 'sellsword'))).not.toContain('s4');
    // (16, 4) opens onto the corridor through door d3
    const s3 = sandbox(CARTOGRAPHER);
    s3.pieces[3].x = 17;
    s3.pieces[3].y = 4;
    place(s3, 'sellsword', 18, 4);
    expect(interactables(s3, hero(s3, 'sellsword'))).not.toContain('s4');
  });
});

describe('bridges', () => {
  it('stand over the chasm as bridge terrain, after the older terrains', () => {
    expect(TERRAINS.indexOf('bridge')).toBe(TERRAINS.length - 1);
    const s = sandbox(CARTOGRAPHER);
    expect(terrainAt(s, 20, 2)).toBe('bridge');
    expect(s.pieces[2]).toEqual({ id: 's3', type: 'bridge', x: 20, y: 2, tiles: [tile(s, 20, 2)] });
    expect(standable(s, boardOfState(s), tile(s, 20, 2))).toBe(true);
  });

  it('cut, its tiles turn to chasm and the foes on it fall', () => {
    const s = sandbox(CARTOGRAPHER);
    revive(s, 'm5', 20, 2);
    place(s, 'sellsword', 19, 2);
    expect(interactTargets(s, hero(s, 'sellsword'))).toContainEqual({ id: 's3', kind: 'bridge', tiles: [tile(s, 20, 2)] });
    const r = ok(s, { a: 'interact', id: 's3' });
    expect(r.events.slice(0, 4)).toEqual([
      { t: 'cut', id: 's3', tiles: [tile(s, 20, 2)] },
      { t: 'terrain', tiles: [tile(s, 20, 2)], terrain: 'chasm' },
      { t: 'fall', id: 'm5' },
      { t: 'death', who: { kind: 'monster', id: 'm5' }, by: 'sellsword' },
    ]);
    expect(terrainAt(r.state, 20, 2)).toBe('chasm');
    expect(r.state.pieces[2].gone).toBe(true);
    expect(of(r.events, 'loot')).toEqual([]);
  });

  it('cannot be cut while a hero stands on it', () => {
    const s = sandbox(CARTOGRAPHER);
    place(s, 'ranger', 20, 2);
    place(s, 'sellsword', 19, 2);
    expect(step(s, { a: 'interact', id: 's3' }).error).toBe('err.onBridge');
  });
});

describe('pieces in the quests', () => {
  it('every quest has one to four, of the kinds its setting calls for', () => {
    const types = (q: QuestDef) => (q.pieces ?? []).map((p) => p.type).sort();
    for (const q of QUESTS) expect((q.pieces ?? []).length, q.id).toBeGreaterThanOrEqual(1);
    for (const q of QUESTS) expect((q.pieces ?? []).length, q.id).toBeLessThanOrEqual(4);
    expect(types(ASHGATE)).toEqual(['barrel']);
    expect(types(LANTERNS)).toContain('chandelier');
    expect(types(CARTOGRAPHER)).toEqual(['barrel', 'bridge', 'lever', 'statue']);
    expect(types(CINDERS)).toContain('barrel');
    expect(types(ARCHIVE)).toContain('statue');
    expect(types(THRONE)).toEqual(['chandelier', 'chandelier', 'lever']);
    expect(CARTOGRAPHER.doors.filter((d) => d.portcullis).length).toBe(1);
    expect(THRONE.doors.filter((d) => d.portcullis).length).toBe(1);
  });

  const bad = (patch: (q: QuestDef) => void) => {
    const q = structuredClone(CARTOGRAPHER);
    patch(q);
    return validateQuest(q);
  };

  it('validation: on the floor, not overlapping, levers work portcullises', () => {
    expect(bad(() => {})).toEqual([]);
    expect(bad((q) => q.pieces!.push({ type: 'barrel', x: 0, y: 0 }))).toContain('piece s5 barrel at (0,0) is not on a floor tile');
    expect(bad((q) => q.pieces!.push({ type: 'barrel', x: 19, y: 3 })).some((e) => e.includes('overlaps'))).toBe(true);
    expect(bad((q) => q.pieces!.push({ type: 'barrel', x: 22, y: 1 })).some((e) => e.includes('overlaps chest'))).toBe(true);
    expect(bad((q) => (q.pieces![1].door = 'd1'))).toEqual(expect.arrayContaining(['piece s2 lever works no portcullis (d1)', 'portcullis d8 has 0 levers']));
    expect(bad((q) => q.pieces!.push({ type: 'statue', x: 6, y: 3 }))).toContain('piece s5 statue is not in a room');
  });

  it('validation: the quest stays winnable with the bridge cut and the portcullises down', () => {
    // the lever behind its own portcullis: the cartographer cannot be freed
    expect(bad((q) => Object.assign(q.pieces![1], { x: 10, y: 15 }))).toContain('companion is unreachable');
    // a gate out of the start hall: its lever must be on the company's side
    const gate = (x: number, y: number) =>
      bad((q) => {
        q.doors[0].portcullis = true;
        q.pieces!.push({ type: 'lever', x, y, door: 'd1' });
      });
    expect(gate(6, 1)).toContain('companion is unreachable');
    expect(gate(1, 2)).toEqual([]);
    // the cartographer chained beyond the plank bridge: cut, the way is lost
    expect(bad((q) => (q.companion = { x: 21, y: 2 }))).toEqual(['companion is unreachable']);
  });
});

// ---------------------------------------------------------------- monster ways

describe('skeletons rise once', () => {
  const crypt = () => {
    const s = sandbox();
    revive(s, 'm3', 12, 8);
    return s;
  };

  it('a skeleton felled by a blow leaves its bones, which rise next enemy phase with 1 Body', () => {
    const s = crypt();
    let r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'm3'), 5, null, 'sellsword'));
    expect(kinds(r.events)).toEqual(['death', 'bones']);
    expect(r.state.bones).toEqual([{ id: 'm3', x: 12, y: 8 }]);
    expect(of(r.events, 'loot')).toEqual([]);
    r = endRound(r.state);
    expect(of(r.events, 'rise')).toEqual([{ t: 'rise', id: 'm3', x: 12, y: 8 }]);
    // it rises before the vents erupt and acts in the same phase
    expect(kinds(r.events).indexOf('rise')).toBe(kinds(r.events).indexOf('phase') + 1);
    expect(mon(r.state, 'm3')).toMatchObject({ alive: true, risen: true, body: BEHAVIOUR.riseBody, aware: true });
    expect(r.state.bones).toEqual([]);
    // the second death is final
    r = run(r.state, (ctx) => damageMonster(ctx, mon(ctx.s, 'm3'), 5, null, 'sellsword'));
    expect(of(r.events, 'bones')).toEqual([]);
    expect(endRound(r.state).state.monsters.find((m) => m.id === 'm3')!.alive).toBe(false);
  });

  it('a hero standing on the bones when they stir crushes them for good, and the loot drops then', () => {
    const s = crypt();
    s.dry = LOOT.pity;
    let r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'm3'), 5, null));
    place(r.state, 'sellsword', 12, 8);
    r = endRound(r.state);
    expect(of(r.events, 'crush')).toEqual([{ t: 'crush', id: 'm3', hero: 'sellsword' }]);
    expect(of(r.events, 'rise')).toEqual([]);
    expect(of(r.events, 'loot')[0]).toMatchObject({ from: 'm3', x: 12, y: 8 });
    expect(of(r.events, 'gather')[0]).toMatchObject({ hero: 'sellsword' });
    expect(r.state.bones).toEqual([]);
  });

  it('another figure on the bones keeps them down a round longer', () => {
    const s = crypt();
    let r = run(s, (ctx) => damageMonster(ctx, mon(ctx.s, 'm3'), 5, null));
    revive(r.state, 'm2', 12, 8);
    mon(r.state, 'm2').frozen = true;
    r = endRound(r.state);
    expect(of(r.events, 'rise')).toEqual([]);
    expect(r.state.bones.length).toBe(1);
  });

  it('fire and holy water fell them for good', () => {
    const fire = run(crypt(), (ctx) => damageMonster(ctx, mon(ctx.s, 'm3'), 5, 'fire', 'sellsword'));
    expect(fire.state.bones).toEqual([]);
    const bolt = run(crypt(), (ctx) => {
      mon(ctx.s, 'm3').body = 1;
      for (let i = 0; i < 50 && mon(ctx.s, 'm3').alive; i++) resolveAttack(ctx, { kind: 'hero', id: 'arcanist' }, { kind: 'monster', id: 'm3' }, 4, { spell: 'cinder_bolt' });
    });
    expect(mon(bolt.state, 'm3').alive).toBe(false);
    expect(bolt.state.bones).toEqual([]);
    const s = crypt();
    place(s, 'runesmith', 12, 7);
    hero(s, 'runesmith').holyWater = 1;
    const holy = ok(s, { a: 'holyWater', target: 'm3' });
    expect(of(holy.events, 'death').length).toBe(1);
    expect(holy.state.bones).toEqual([]);
    // a kindled hero's blow burns
    for (let k = 1; k < 300; k++) {
      const t = crypt();
      t.rng = k;
      place(t, 'sellsword', 12, 7);
      hero(t, 'sellsword').kindled = true;
      const r = ok(t, { a: 'attack', target: 'm3' });
      if (mon(r.state, 'm3').alive) continue;
      expect(r.state.bones).toEqual([]);
      return;
    }
    throw new Error('never felled');
  });
});

describe('ghouls lurk', () => {
  it('a ghoul by a sarcophagus starts hidden, unseen even in plain sight', () => {
    const s = createGame(ARCHIVE, freshParty(), 1);
    const g = mon(s, 'm6');
    expect(g).toMatchObject({ type: 'ghoul', x: 12, y: 13, lurking: true, aware: false });
    expect(s.monsters.filter((m) => m.lurking).map((m) => m.id)).toEqual(['m6']);
    expect(
      createGame(LANTERNS, freshParty(), 1)
        .monsters.filter((m) => m.lurking)
        .map((m) => m.type),
    ).toEqual(['ghoul']);
    const t = sandbox(ARCHIVE);
    Object.assign(mon(t, 'm6'), { alive: true, lurking: true, aware: false });
    place(t, 'sellsword', 15, 14);
    expect(visibleOf(t)[tile(t, 12, 13)]).toBe(1);
    expect(monsterVisible(t, visibleOf(t), mon(t, 'm6'))).toBe(false);
  });

  it('bursts out when a hero ends a step next to it, strikes at once, and the walk stops', () => {
    const s = sandbox(ARCHIVE);
    Object.assign(mon(s, 'm6'), { alive: true, lurking: true, aware: false });
    hero(s, 'sellsword').body = hero(s, 'sellsword').maxBody = 30;
    place(s, 'sellsword', 14, 12, 6);
    const r = ok(s, { a: 'move', x: 12, y: 14 });
    expect(of(r.events, 'lurk')).toEqual([{ t: 'lurk', id: 'm6', hero: 'sellsword' }]);
    const atk = of(r.events, 'attack')[0];
    expect(atk.from).toEqual({ kind: 'monster', id: 'm6' });
    expect(atk.to).toEqual({ kind: 'hero', id: 'sellsword' });
    expect(hero(r.state, 'sellsword')).toMatchObject({ x: 13, y: 13 });
    expect(mon(r.state, 'm6')).toMatchObject({ lurking: false, aware: true });
    expect(monsterVisible(r.state, visibleOf(r.state), mon(r.state, 'm6'))).toBe(true);
  });
});

describe('hounds hunt in packs', () => {
  /** The cinder throne hall: a hound in the middle, the Sellsword alone, the Runesmith held by a goblin. */
  const hall = () => {
    const s = sandbox(CINDERS);
    revive(s, 'm1', 12, 7);
    revive(s, 'm5', 15, 9);
    mon(s, 'm5').frozen = true;
    place(s, 'sellsword', 10, 8);
    place(s, 'runesmith', 14, 9);
    s.active = 'sellsword';
    return s;
  };

  it('a hound goes for the prey a packmate already holds, and bites with one more die', () => {
    const r = endRound(hall());
    expect(mon(r.state, 'm1')).toMatchObject({ x: 14, y: 8 });
    const bite = of(r.events, 'attack').find((e) => e.from.kind === 'monster' && e.from.id === 'm1')!;
    expect(bite.to).toEqual({ kind: 'hero', id: 'runesmith' });
    expect(bite.atk.length).toBe(MONSTERS.hound.atk + BEHAVIOUR.packDice);
  });

  it('alone, it bites with its own dice', () => {
    const s = hall();
    mon(s, 'm5').alive = false;
    mon(s, 'm1').x = 10;
    mon(s, 'm1').y = 7;
    const bite = of(endRound(s).events, 'attack').find((e) => e.from.kind === 'monster' && e.from.id === 'm1')!;
    expect(bite.atk.length).toBe(MONSTERS.hound.atk);
  });
});

describe('cultists perform rituals', () => {
  /** The cinders library: a cultist the Ranger sees from across the room. */
  const library = () => {
    const s = sandbox(CINDERS);
    revive(s, 'm6', 16, 2);
    place(s, 'ranger', 14, 4);
    hero(s, 'ranger').body = hero(s, 'ranger').maxBody = 30;
    return s;
  };

  it('begins one in place of acting, and completes it next turn: a skeleton rises and the tide rises by 2', () => {
    withContent(BEHAVIOUR, { ritualChance: 1 }, () => {
      let r = endRound(library());
      expect(of(r.events, 'ritual')).toEqual([{ t: 'ritual', id: 'm6', stage: 'begin' }]);
      expect(r.events.some((e) => (e.t === 'attack' || e.t === 'monsterRoll') && 'from' in e && e.from.kind === 'monster')).toBe(false);
      expect(mon(r.state, 'm6').ritual).toBe(1);
      const dread = r.state.dread;
      r = endRound(r.state);
      expect(of(r.events, 'ritual')).toEqual([{ t: 'ritual', id: 'm6', stage: 'done' }]);
      const sp = of(r.events, 'spawn')[0];
      expect(sp).toMatchObject({ type: 'skeleton', cause: 'ritual' });
      const sk = mon(r.state, sp.id);
      expect(Math.abs(sk.x - 16) + Math.abs(sk.y - 2)).toBe(1);
      expect(of(r.events, 'dread')[0]).toMatchObject({ delta: BEHAVIOUR.ritualTide, cause: 'event' });
      expect(r.state.dread).toBeGreaterThanOrEqual(dread + BEHAVIOUR.ritualTide);
      // only so many rituals: then it fights as before
      r = endRound(r.state);
      expect(of(r.events, 'ritual')).toEqual([]);
    });
  });

  it('a wound breaks it', () => {
    withContent(BEHAVIOUR, { ritualChance: 1 }, () => {
      const s = library();
      mon(s, 'm6').body = mon(s, 'm6').maxBody = 3;
      let r = endRound(s);
      r = run(r.state, (ctx) => damageMonster(ctx, mon(ctx.s, 'm6'), 1, 'spell', 'ranger'));
      expect(of(r.events, 'ritual')).toEqual([{ t: 'ritual', id: 'm6', stage: 'broken' }]);
      expect(mon(r.state, 'm6').ritual).toBeUndefined();
      r = endRound(r.state);
      expect(of(r.events, 'ritual').map((e) => e.stage)).toEqual(['begin']);
      expect(of(r.events, 'spawn')).toEqual([]);
    });
  });

  it('never with a hero next to it, nor unseen', () => {
    withContent(BEHAVIOUR, { ritualChance: 1 }, () => {
      const s = library();
      place(s, 'sellsword', 16, 3);
      expect(of(endRound(s).events, 'ritual')).toEqual([]);
      const t = sandbox(CINDERS);
      revive(t, 'm6', 16, 2);
      expect(of(endRound(t).events, 'ritual')).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------- saves, cheats, determinism

describe('0.8 saves, cheats and determinism', () => {
  it('upgradeState fills the 0.8 fields of an older save', () => {
    const s = createGame(CARTOGRAPHER, freshParty(), 1);
    s.doors[7].open = true;
    s.terrain[tile(s, 20, 2)] = 0;
    hero(s, 'sellsword').x = 11;
    hero(s, 'sellsword').y = 5;
    const raw = s as Partial<GameState>;
    delete raw.offer;
    delete raw.pieces;
    delete raw.bones;
    for (const d of s.doors) delete (d as Partial<typeof d>).portcullis;
    for (const h of s.heroes) delete h.sigilUsed;
    const up = upgradeState(s);
    expect(up.offer).toBeNull();
    expect(up.bones).toEqual([]);
    expect(up.doors.map((d) => d.portcullis)).toEqual(CARTOGRAPHER.doors.map((d) => Boolean(d.portcullis)));
    expect(up.heroes.every((h) => h.sigilUsed === false)).toBe(true);
    expect(up.pieces.map((p) => p.id)).toEqual(['s1', 's2', 's3', 's4']);
    // the barrel would have landed on the Sellsword: left out; the lever matches its open gate
    expect(up.pieces[0].gone).toBe(true);
    expect(up.pieces[1].on).toBe(true);
    expect(terrainAt(up, 20, 2)).toBe('bridge');
    expect(step(up, { a: 'roll' }).error).toBeUndefined();
  });

  it('a save without the new door gets it back', () => {
    const s = createGame(THRONE, freshParty(), 1);
    s.doors.pop();
    expect(upgradeState(s).doors.length).toBe(THRONE.doors.length);
  });

  it('developer cheats: trinkets, offers, elites, the campaign', () => {
    const s = sandbox();
    let r = dev.devStep(s, dev.giveTrinket('ranger', 'owl_lens'));
    expect(hero(r.state, 'ranger').trinket).toBe('owl_lens');
    r = dev.devStep(r.state, dev.giveTrinket('ranger', null));
    expect(hero(r.state, 'ranger').trinket).toBeUndefined();
    expect(dev.devStep(s, dev.giveTrinket('ranger', 'nope' as TrinketId)).error).toBe('no such trinket');
    r = dev.devStep(s, dev.offerTrinkets('arcanist'));
    expect(r.state.offer).toMatchObject({ hero: 'arcanist', source: 'reliquary' });
    expect(of(r.events, 'offer').length).toBe(1);
    revive(s, 'm1', 7, 2);
    r = dev.devStep(s, dev.makeElite('m1', 'armoured'));
    expect(mon(r.state, 'm1')).toMatchObject({ elite: 'armoured', body: 2, maxBody: 2, def: MONSTERS.goblin.def + 1 });
    r = dev.devStep(r.state, dev.makeElite('m1', 'swift'));
    expect(mon(r.state, 'm1')).toMatchObject({ elite: 'swift', body: 2, maxBody: 2, def: MONSTERS.goblin.def });
    expect(dev.devStep(s, dev.makeElite('m2', 'swift')).error).toBe('no such monster');
    const c = dev.campaignTrinket(newCampaign(), 'runesmith', 'iron_knot');
    expect(c.party.find((p) => p.cls === 'runesmith')!.trinket).toBe('iron_knot');
    expect(dev.campaignTrinket(c, 'runesmith', null).party.find((p) => p.cls === 'runesmith')!.trinket).toBeUndefined();
    // the dev kill leaves no bones
    const k = sandbox();
    revive(k, 'm3');
    expect(dev.devStep(k, dev.killMonster('m3')).state.bones).toEqual([]);
  });

  it('the same seed and actions give the same game, with elites, rituals and pieces', () => {
    const a = playQuest('throne', kitFor(5), 3);
    const b = playQuest('throne', kitFor(5), 3);
    expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events));
    let s = createGame(THRONE, kitFor(5), 3);
    for (const act of a.actions) s = ok(s, act).state;
    expect(s).toEqual(a.state);
  });

  it('the bot takes what it is offered and pulls the levers it needs', () => {
    const run2 = playQuest('cartographer', kitFor(2), 1);
    expect(run2.state.phase).toBe('won');
    expect(of(run2.events, 'lever').length).toBeGreaterThan(0);
    let picked = 0;
    for (let seed = 1; seed <= 10; seed++) picked += of(playQuest('cinders', kitFor(3), seed).events, 'pick').length;
    expect(picked).toBeGreaterThan(0);
  });
});
