// The campaign's levels: what earns one, the choice each asks for, the two paths of talents and their
// capstones, taking the choices back, old saves; then the talents' rules in play.
import { describe, expect, it } from 'vitest';
import { ADVICE, CAMPAIGN, CAPSTONE_NEEDS, MAX_LEVEL, STAT_CAP_IN_ALL, TALENT, TALENT_PATHS, classTalents } from '../src/content/growth';
import { HEROES } from '../src/content/heroes';
import { delveId } from '../src/content/delve/spec';
import { questById, QUESTS } from '../src/content/quests';
import { SKILL } from '../src/content/skills';
import { SPELLS } from '../src/content/spells';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { foePlans } from '../src/engine/ai';
import { canRetrain, choose, finishQuest, learners, newCampaign, retrain, retrainCost, risen, type Campaign } from '../src/engine/campaign';
import { damageMonster, resolveAttack, type AttackOpts } from '../src/engine/combat';
import { heroActor, monsterActor } from '../src/engine/ctx';
import { castSpell } from '../src/engine/effects';
import { advised, choicesDue, gainOptions, nextChoice, openTalents, talentDice, talentNeeds, talentPierce, wordsMind } from '../src/engine/growth';
import { maxMana } from '../src/engine/mana';
import { win } from '../src/engine/outcome';
import { disarmable } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import { disarmer } from '../src/engine/travel';
import { heroAtk, heroSpeed } from '../src/engine/stats';
import { HERO_ORDER, TALENTS, type HeroClass, type PartyHero, type TalentId } from '../src/engine/types';
import { mendCampaign, mendGame } from '../src/game/saveCheck';
import { makeChoices } from '../bot/botCamp';
import { ASHGATE } from './fixtures/quests';
import { ctxOf, endRound, hero, of, ok, place, revive, sandbox, won } from './helpers';

const at = (chapters: number, facts: string[] = []): Campaign => {
  const c = newCampaign();
  return risen({ ...c, completed: won(chapters), ...(facts.length ? { world: { facts } as unknown as Campaign['world'] } : {}) });
};
const of1 = (c: Campaign, cls: HeroClass): PartyHero => c.party.find((h) => h.cls === cls)!;
const beat = (c: Campaign, id: string): Campaign => {
  const s = createGame(questById(id), c.party, 1);
  win(ctxOf(s));
  return finishQuest(c, s, 0);
};

describe('levels', () => {
  it('one for a chapter won the first time, never for one played again', () => {
    let c = beat(newCampaign(), QUESTS[0].id);
    expect(c.party.map((h) => h.level)).toEqual([2, 2, 2, 2]);
    expect(learners(c)).toEqual(HERO_ORDER);
    c = beat(c, QUESTS[0].id);
    expect(of1(c, 'ranger').level).toBe(2);
    expect(of1(beat(c, QUESTS[1].id), 'ranger').level).toBe(3);
  });

  it('one for two quests of the vale, up to the most there is', () => {
    const facts = [...WORLD_QUESTS.keys()].slice(0, 4).map((id) => id.replace('vale.', 'won:'));
    expect(of1(at(0, facts.slice(0, 1)), 'ranger').level).toBeUndefined();
    expect(of1(at(0, facts.slice(0, 2)), 'ranger').level).toBe(2);
    expect(of1(at(2, facts), 'ranger').level).toBe(5);
    expect(of1(at(QUESTS.length, facts), 'ranger').level).toBe(MAX_LEVEL);
  });

  it('raise a stat, or teach a talent at their levels; each choice is asked once and kept', () => {
    let c = at(4);
    const kinds: string[] = [];
    while (nextChoice(of1(c, 'arcanist'))) {
      const { kind, options, level } = nextChoice(of1(c, 'arcanist'))!;
      kinds.push(`${level}${kind}`);
      c = choose(c, 'arcanist', kind === 'rise' ? 'mind' : options[0]);
    }
    expect(kinds).toEqual(['2rise', '3talent', '4rise', '5talent']);
    const h = of1(c, 'arcanist');
    expect(h).toMatchObject({ rises: ['mind', 'mind'], talents: classTalents('arcanist').slice(0, 2) });
    // no more to choose, nor another class's talent, nor one out of turn
    expect(choose(c, 'arcanist', 'body')).toEqual(c);
    expect(choose(c, 'sellsword', 'keen_eye').party).toEqual(c.party);
    expect(of1(beat(c, QUESTS[4].id), 'arcanist')).toMatchObject({ level: 6, rises: h.rises, talents: h.talents });
  });

  it('count in play: Body, Mind and its mana, movement', () => {
    const party = newCampaign().party.map((h) => ({ ...h, level: 6, rises: ['body', 'mind', 'move'] as PartyHero['rises'] }));
    const plain = hero(createGame(ASHGATE, newCampaign().party, 1), 'arcanist');
    for (const id of [ASHGATE.id, delveId({ size: 'long', floors: 3, floor: 0, seed: 3 })]) {
      const h = hero(createGame(questById(id), party, 1), 'arcanist');
      expect(h.maxBody).toBe(HEROES.arcanist.body + 1);
      expect(h.mind).toBe(HEROES.arcanist.mind + 1);
      expect(maxMana(h)).toBe(maxMana(plain) + 1);
      expect(heroSpeed(h)).toBe(heroSpeed(plain) + 1);
    }
  });

  it('a stat at its most is not offered again', () => {
    const h = { cls: 'ranger' as const, level: 10, talents: [], rises: Array(CAMPAIGN.cap.move).fill('move') };
    expect(nextChoice({ ...h, talents: classTalents('ranger').slice(0, 1) })).toMatchObject({ kind: 'talent' });
    expect(nextChoice({ ...h, talents: classTalents('ranger').slice(0, 4) })!.options).toEqual(['body', 'mind']);
  });
});

describe('choices left waiting', () => {
  it('may be so many; past that a victory has each hero make the oldest alone, and it is told until the next one', () => {
    let c = newCampaign();
    for (const q of QUESTS.slice(0, CAMPAIGN.waits)) c = beat(c, q.id);
    expect(of1(c, 'ranger')).toMatchObject({ level: 1 + CAMPAIGN.waits });
    expect(choicesDue(of1(c, 'ranger'))).toHaveLength(CAMPAIGN.waits);
    expect(c.ownWay).toBeUndefined();
    // one hero's are made: that one is left alone
    c = makeChoices({ ...c, party: c.party.filter((h) => h.cls === 'sellsword') }).party.reduce((all, h) => ({ ...all, party: all.party.map((o) => (o.cls === h.cls ? h : o)) }), c);
    c = beat(c, QUESTS[CAMPAIGN.waits].id);
    expect(c.ownWay).toEqual(HERO_ORDER.filter((cls) => cls !== 'sellsword').map((cls) => ({ cls, gain: ADVICE[cls].rises[0] })));
    expect(of1(c, 'ranger').rises).toEqual([ADVICE.ranger.rises[0]]);
    expect(choicesDue(of1(c, 'ranger'))).toEqual([3, 4]);
    expect(mendCampaign(JSON.parse(JSON.stringify(c)))).toEqual(c);
    c = beat(makeChoices(c), QUESTS[CAMPAIGN.waits + 1].id);
    expect(c.ownWay).toBeUndefined();
  });

  it('each hero’s own way fills every level there is', () => {
    const c = makeChoices({ ...newCampaign(), party: newCampaign().party.map((h) => ({ ...h, level: CAMPAIGN.maxLevel })) });
    for (const h of c.party) {
      expect(nextChoice(h)).toBeNull();
      expect(h.talents).toEqual(ADVICE[h.cls].talents);
    }
  });
});

describe('paths', () => {
  it('two of four for each class, every talent in one', () => {
    const all = HERO_ORDER.flatMap(classTalents);
    expect(all).toHaveLength(32);
    expect([...all].sort()).toEqual([...TALENTS].sort());
  });

  it('a capstone asks for two others of its own path', () => {
    for (const cls of HERO_ORDER)
      for (const [path, other] of [TALENT_PATHS[cls], [...TALENT_PATHS[cls]].reverse()]) {
        const [a, b, , cap] = path.talents;
        expect(talentNeeds({ cls }, cap)).toBe(CAPSTONE_NEEDS);
        expect(talentNeeds({ cls, talents: [a, other.talents[0]] }, cap)).toBe(1);
        expect(openTalents({ cls, talents: [a, other.talents[0]] })).not.toContain(cap);
        expect(openTalents({ cls, talents: [a, b] })).toContain(cap);
      }
  });

  it('a veteran’s delve still offers something at every level, and never past the limits', () => {
    const talents = classTalents('ranger').slice(0, 4) as TalentId[];
    const party = newCampaign().party.map((h) => (h.cls === 'ranger' ? { ...h, level: 10, talents, rises: ['mind', 'mind', 'mind', 'move', 'move'] as PartyHero['rises'] } : h));
    const s = createGame(questById(delveId({ size: 'long', floors: 3, floor: 0, seed: 3 })), party, 1);
    const h = hero(s, 'ranger');
    h.growth!.level = MAX_LEVEL;
    while (h.growth!.picks.length < MAX_LEVEL - 1) {
      const offered = gainOptions(h);
      expect(offered.length).toBeGreaterThan(0);
      expect(offered.some((g) => talents.includes(g as TalentId))).toBe(false);
      h.growth!.picks.push(offered.find((g) => g === 'mind' || g === 'move') ?? offered[0]);
    }
    expect(h.growth!.picks.filter((p) => p === 'mind')).toHaveLength(STAT_CAP_IN_ALL.mind! - 3);
    expect(h.growth!.picks.filter((p) => p === 'move')).toHaveLength(STAT_CAP_IN_ALL.move! - 2);
  });
});

it('a hesitating player is advised something the choice offers, at every level, until nothing is left', () => {
  for (const cls of HERO_ORDER) {
    let c = risen({ ...newCampaign(), past: MAX_LEVEL });
    c = { ...c, party: c.party.map((h) => ({ ...h, level: CAMPAIGN.maxLevel })) };
    const of = () => c.party.find((h) => h.cls === cls)!;
    for (let next = nextChoice(of()); next; next = nextChoice(of())) {
      expect(next.options).toContain(advised(of()));
      c = choose(c, cls, advised(of())!);
    }
    expect(advised(of())).toBeNull();
  }
});

describe('taking the choices back', () => {
  it('costs gold for each, and gives every one again', () => {
    let c = at(4);
    expect(canRetrain(c, of1(c, 'ranger'))).toBe('retrain.nothing');
    c = choose(choose(c, 'ranger', 'move'), 'ranger', 'keen_eye');
    expect(retrainCost(of1(c, 'ranger'))).toBe(2 * CAMPAIGN.retrain);
    of1(c, 'ranger').gold = 2 * CAMPAIGN.retrain - 1;
    expect(canRetrain(c, of1(c, 'ranger'))).toBe('shop.tooPoor');
    expect(retrain(c, 'ranger')).toEqual(c);
    of1(c, 'ranger').gold += 1;
    c = retrain(c, 'ranger');
    expect(of1(c, 'ranger').gold).toBe(0);
    expect(choicesDue(of1(c, 'ranger'))).toEqual([2, 3, 4, 5]);
  });
});

describe('old saves', () => {
  const old = (n: number, talents?: TalentId[]) =>
    JSON.parse(JSON.stringify({ ...newCampaign(), completed: won(n), party: newCampaign().party.map((h) => (h.cls === 'ranger' && talents ? { ...h, talents } : h)) }));

  it('get the levels they had earned; what was learnt stays, the rest waits', () => {
    const c = mendCampaign(old(6, ['fleetfoot', 'keen_eye']))!;
    expect(of1(c, 'ranger')).toMatchObject({ level: 7, talents: ['fleetfoot', 'keen_eye'] });
    expect(choicesDue(of1(c, 'ranger'))).toEqual([2, 4, 6, 7]);
    expect(choicesDue(of1(c, 'arcanist'))).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it('nonsense goes: a talent twice or another class’s, an impossible level', () => {
    const raw = old(2, ['keen_eye', 'keen_eye', 'echo']);
    Object.assign(raw.party[0], { level: 99, rises: ['body', 'luck'] });
    const c = mendCampaign(raw)!;
    expect(of1(c, 'ranger').talents).toEqual(['keen_eye']);
    expect(c.party[0]).toMatchObject({ level: CAMPAIGN.maxLevel, rises: ['body'] });
  });

  it('a quest under way opens and goes on as it was', () => {
    const s = JSON.parse(JSON.stringify(createGame(questById('cartographer'), newCampaign().party, 3)));
    const g = mendGame(s)!;
    expect(hero(g, 'ranger').maxBody).toBe(HEROES.ranger.body);
    expect(endRound(g).state.round).toBe(2);
  });
});

it('the bot makes every choice there is, a capstone among them', () => {
  const c = makeChoices(at(9));
  expect(learners(c)).toEqual([]);
  for (const h of c.party) {
    expect(h.talents).toHaveLength(4);
    expect(TALENT_PATHS[h.cls].some((p) => h.talents!.includes(p.talents[3]))).toBe(true);
  }
});

// ---------------------------------------------------------------- in play

/** An open board with one hero who has learnt these. */
const learnt = (cls: HeroClass, ...talents: TalentId[]) => {
  const s = sandbox(ASHGATE, 1, { quietEvents: true });
  hero(s, cls).talents = talents;
  s.active = cls;
  return s;
};
/** Foe number `i`, standing at x, y with this Body. */
const foe = (s: ReturnType<typeof sandbox>, i: number, x: number, y: number, body = 9) => Object.assign(revive(s, s.monsters[i].id, x, y), { body, maxBody: body, def: 0, boss: false });
const strike = (s: ReturnType<typeof sandbox>, cls: HeroClass, m: { id: string }, opts: AttackOpts = {}) => {
  const ctx = ctxOf(s);
  // enough dice that a foe with no defence is always wounded
  resolveAttack(ctx, heroActor(cls), monsterActor(m.id), 30, opts);
  return ctx.ev;
};

describe('the sellsword', () => {
  it('First Blood and Hard Edge: a die at full Body, a block gone through', () => {
    const h = hero(learnt('sellsword', 'first_blood', 'hard_edge'), 'sellsword');
    const plain = { ...h, talents: [] };
    const m = foe(learnt('sellsword'), 0, 2, 2);
    expect(heroAtk(h, m)).toBe(heroAtk(plain, m) + TALENT.firstDice);
    expect(heroAtk(h, { ...m, body: 1 })).toBe(heroAtk(plain, { ...m, body: 1 }));
    expect(talentPierce(h)).toBe(TALENT.pierce);
    expect(talentPierce(plain)).toBe(0);
  });

  it('Reaping: a strike for every foe felled, where others get one', () => {
    for (const [talents, blows] of [[[], 2], [['reaping'], 3]] as [TalentId[], number][]) {
      let s = learnt('sellsword', ...talents);
      place(s, 'sellsword', 2, 2);
      hero(s, 'sellsword').might = 30;
      const ids = [foe(s, 0, 1, 2, 1), foe(s, 1, 2, 1, 1), foe(s, 2, 2, 3, 1)].map((m) => m.id);
      let n = 0;
      for (const target of ids) {
        const h = hero(s, 'sellsword');
        if (h.turn.acted && h.turn.cleave !== 1) break;
        s = ok(s, { a: 'attack', target }).state;
        n++;
      }
      expect(n).toBe(blows);
    }
  });

  it('Hold the Line: the foe beside her strikes nobody else, unless it is a boss', () => {
    const s = learnt('sellsword', 'hold_the_line');
    place(s, 'sellsword', 1, 1);
    place(s, 'arcanist', 1, 3);
    hero(s, 'arcanist').body = 1;
    const m = foe(s, 0, 1, 2);
    const aimed = () => foePlans(s).find((p) => p.id === m.id);
    expect(aimed()).toMatchObject({ kind: 'strike', hero: 'sellsword' });
    m.boss = true;
    expect(aimed()).toMatchObject({ kind: 'strike', hero: 'arcanist' });
    m.boss = false;
    hero(s, 'sellsword').talents = [];
    expect(aimed()).toMatchObject({ kind: 'strike', hero: 'arcanist' });
  });
});

describe('the runesmith', () => {
  it('Living Wall wards him and those beside him as the round starts', () => {
    const s = learnt('runesmith', 'living_wall');
    place(s, 'runesmith', 1, 1);
    place(s, 'ranger', 1, 2);
    place(s, 'arcanist', 4, 4);
    const next = endRound(s).state;
    expect(HERO_ORDER.map((c) => [c, hero(next, c).ward])).toEqual(expect.arrayContaining([['runesmith', TALENT.stoneWard], ['ranger', TALENT.stoneWard], ['arcanist', 0]]));
  });

  it('Old Grudge, Cracked Plate and Aftershock', () => {
    const s = learnt('runesmith', 'grudge', 'cracked_plate', 'aftershock');
    const h = place(s, 'runesmith', 2, 2);
    const m = foe(s, 0, 2, 1, 99);
    const other = foe(s, 1, 1, 2);
    const far = foe(s, 2, 4, 4);
    expect(talentDice(h, m, false)).toBe(0);
    expect(talentDice(h, { ...m, boss: true }, false)).toBe(TALENT.grudgeDice);
    expect(talentDice(h, { ...m, elite: 'swift' }, false)).toBe(TALENT.grudgeDice);
    m.def = 2;
    strike(s, 'runesmith', m);
    expect([m.def, other.body, far.body]).toEqual([2 - TALENT.crackDice, 9 - TALENT.shockDamage, 9]);
    // the plate cracks once
    strike(s, 'runesmith', m);
    expect(m.def).toBe(2 - TALENT.crackDice);
  });
});

describe('the ranger', () => {
  it('Steady Aim counts until she rolls; Pathfinder needs no kit', () => {
    const s = learnt('ranger', 'steady_aim', 'pathfinder');
    const h = place(s, 'ranger', 1, 1);
    const m = foe(s, 0, 1, 4);
    expect(talentDice(h, m, true)).toBe(TALENT.steadyDice);
    expect(talentDice(h, m, false)).toBe(0);
    h.turn.rolled = 3;
    expect(talentDice(h, m, true)).toBe(0);
    h.trapKits = 0;
    s.traps = [{ id: 't1', type: 'pit', x: 1, y: 2, found: true, spent: false }];
    expect(disarmable(s, h)).toEqual(['t1']);
    // the player is told so, with the runesmith gone too
    expect(disarmer(s)?.id).toBe('runesmith');
    hero(s, 'runesmith').escaped = true;
    for (const o of s.heroes) o.trapKits = 0;
    expect(disarmer(s)?.id).toBe('ranger');
    expect(hero(ok(s, { a: 'disarm', trap: 't1' }).state, 'ranger').trapKits).toBe(0);
    h.talents = [];
    expect(disarmable(s, h)).toEqual([]);
  });

  it('Second Arrow: one more after a shot that fells, once a turn', () => {
    let s = learnt('ranger', 'second_arrow');
    place(s, 'ranger', 1, 1);
    hero(s, 'ranger').might = 30;
    const ids = [foe(s, 0, 1, 4, 1), foe(s, 1, 2, 4, 1), foe(s, 2, 3, 4, 1)].map((m) => m.id);
    s = ok(s, { a: 'attack', target: ids[0] }).state;
    expect(hero(s, 'ranger').turn.cleave).toBe(1);
    s = ok(s, { a: 'attack', target: ids[1] }).state;
    expect(hero(s, 'ranger').turn.cleave).toBe(2);
  });

  it('Hobble holds what her arrows wound, Barbed Shot hurts more', () => {
    const s = learnt('ranger', 'hobble', 'barbed_shot');
    place(s, 'ranger', 1, 1);
    const m = foe(s, 0, 1, 4, 99);
    expect(of(strike(s, 'ranger', m), 'pinned')).toEqual([]);
    expect(of(strike(s, 'ranger', m, { ranged: true }), 'pinned')).toEqual([{ t: 'pinned', id: m.id }]);
    const t = learnt('ranger', 'barbed_shot');
    place(t, 'ranger', 1, 1);
    const n = foe(t, 0, 1, 4);
    expect(ok(t, { a: 'skill', target: n.id }).state.monsters.find((x) => x.id === n.id)!.body).toBe(9 - SKILL.pinDamage - TALENT.barbDamage);
  });
});

describe('the arcanist', () => {
  it('Afterburn and Wildfire: spells burn longer, and the fire spreads', () => {
    const s = learnt('arcanist', 'afterburn', 'wildfire');
    place(s, 'arcanist', 1, 1);
    const m = foe(s, 0, 3, 3, 1);
    const near = foe(s, 1, 3, 4);
    strike(s, 'arcanist', m, { ranged: true, spell: 'cinder_bolt' });
    expect(near.body).toBe(9 - TALENT.wildDamage);
    const alone = foe(s, 2, 1, 4, 99);
    const ev = of(strike(s, 'arcanist', alone, { ranged: true, spell: 'cinder_bolt' }), 'damage');
    expect(ev.at(-1)).toMatchObject({ amount: TALENT.burnDamage });
    // a blow of the staff does neither
    const again = foe(s, 0, 3, 3, 1);
    strike(s, 'arcanist', again);
    expect(near.body).toBe(9 - TALENT.wildDamage);
  });

  it('Wildfire in a burst: a foe the fire has felled is not struck again, nor spreads it again', () => {
    const s = learnt('arcanist', 'wildfire');
    s.heroes.forEach((h) => (h.escaped = h.id !== 'arcanist'));
    const h = place(s, 'arcanist', 1, 1);
    h.schools = ['ember', 'frost'];
    h.mana = 9;
    const first = foe(s, 0, 3, 3, 1);
    const second = foe(s, 1, 3, 4, TALENT.wildDamage);
    const spell = SPELLS.ember_burst;
    const ctx = ctxOf(s);
    for (let tries = 0; first.alive && tries < 50; tries++) {
      second.body = TALENT.wildDamage;
      second.alive = true;
      ctx.ev.length = 0;
      castSpell(ctx, h, spell, undefined, 3, 3);
    }
    expect(second.alive).toBe(false);
    const fell = ctx.ev.findIndex((e) => e.t === 'death' && e.who.kind === 'monster' && e.who.id === second.id);
    expect(ctx.ev.slice(fell).some((e) => e.t === 'attack' && e.to.kind === 'monster' && e.to.id === second.id)).toBe(false);
  });

  it('Heavy Words take a die from what would shake a spell off', () => {
    const s = learnt('arcanist', 'heavy_words');
    const m = foe(s, 0, 1, 4);
    expect(wordsMind(hero(s, 'arcanist'), { ...m, mind: 3 })).toBe(3 - TALENT.wordsDice);
    expect(wordsMind(hero(s, 'arcanist'), { ...m, mind: 0 })).toBe(0);
    expect(wordsMind(hero(s, 'ranger'), { ...m, mind: 3 })).toBe(3);
  });

  it('Ash Walker: the step comes back, for others once a quest', () => {
    for (const [talents, back] of [[[], false], [['ash_walker'], true]] as [TalentId[], boolean][]) {
      let s = learnt('arcanist', ...talents);
      place(s, 'arcanist', 1, 1);
      s = ok(s, { a: 'skill', x: 1, y: 3 }).state;
      const seen: string[] = [];
      for (let i = 0; i < TALENT.walkRounds; i++) {
        expect(hero(s, 'arcanist').usedSkill).toBe(true);
        const r = endRound(s);
        s = r.state;
        seen.push(...of(r.events, 'skillBack').map((e) => e.hero));
      }
      expect(hero(s, 'arcanist').usedSkill).toBe(!back);
      expect(seen).toEqual(back ? ['arcanist'] : []);
    }
  });

  it('a foe felled by nobody’s blow spreads nothing', () => {
    const s = learnt('arcanist', 'wildfire');
    const m = foe(s, 0, 3, 3, 1);
    const near = foe(s, 1, 3, 4);
    damageMonster(ctxOf(s), m, 9, 'fire', 'arcanist');
    expect(near.body).toBe(9);
  });
});
