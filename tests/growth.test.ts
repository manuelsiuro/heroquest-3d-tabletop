// Experience and levels in the Deep Vaults: the worth of a foe, the thresholds, levels and their
// choice, the run's growth going down the stair (and never into the campaign or a written quest),
// the talents, the bot's choices and the developer's cheats.
import { maxMana } from '../src/engine/mana';
import { describe, expect, it } from 'vitest';
import { FOE_MATCH, LEVEL_BODY, MAX_LEVEL, STAT_CAP, TALENT, TALENT_LEVELS, XP, XP_FOR_LEVEL, levelForXp, monsterXp } from '../src/content/growth';
import { HEROES } from '../src/content/heroes';
import { MONSTERS } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { BOARDS } from './fixtures/quests';
import { SPELLS } from '../src/content/spells';
import { delveId } from '../src/content/delve/spec';
import { finishQuest, newCampaign } from '../src/engine/campaign';
import { slay } from '../src/engine/combat';
import * as dev from '../src/engine/devOps';
import { gainOptions, gainXp, matchFoes, openTalents, pendingPicks, spellDice, talentDice } from '../src/engine/growth';
import { heroAtk, heroDef, heroRanged, heroSpeed } from '../src/engine/stats';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import { MONSTER_TYPES, type Gain, type GameState, type HeroClass, type HeroGrowth, type PartyHero } from '../src/engine/types';
import { kitFor, playQuest } from '../bot/bot';
import { botGain } from '../bot/turn';
import { endRound, hero, of, ok, run } from './helpers';

const FLOOR = (floor: number, seed = 3, floors = 3) => delveId({ size: 'long', floors, floor, seed });
const delve = (floor = 0, party: PartyHero[] = freshParty(), seed = 3) => createGame(questById(FLOOR(floor, seed)), party, 1);

/** A game where `id` has reached `level` with these gains chosen (the rest wait). */
function grown(id: HeroClass, level: number, picks: Gain[] = [], floor = 0): GameState {
  let s = delve(floor);
  s = run(s, (ctx) => gainXp(ctx, id, XP_FOR_LEVEL[level - 1], 'dev')).state;
  for (const gain of picks) s = ok(s, { a: 'grow', hero: id, gain }).state;
  return s;
}

describe('experience (the Deep Vaults)', () => {
  it('a foe is worth its strength; a boss three times as much', () => {
    expect(monsterXp({ maxBody: 1, atk: 2, def: 1, boss: false })).toBe(1 * XP.bodyWeight + 3);
    expect(monsterXp({ maxBody: 5, atk: 4, def: 3, boss: true })).toBe((5 * XP.bodyWeight + 7) * XP.bossTimes);
    // every monster type is worth something, and a tougher one more
    const worth = (t: (typeof MONSTER_TYPES)[number]) => monsterXp({ maxBody: MONSTERS[t].body, atk: MONSTERS[t].atk, def: MONSTERS[t].def, boss: false });
    for (const t of MONSTER_TYPES) expect(worth(t)).toBeGreaterThan(0);
    expect(worth('sentinel')).toBeGreaterThan(worth('revenant'));
    expect(worth('revenant')).toBeGreaterThan(worth('goblin'));
  });

  it('levels 1 to 10, each further away than the last', () => {
    expect(XP_FOR_LEVEL.length).toBe(MAX_LEVEL);
    expect(XP_FOR_LEVEL[0]).toBe(0);
    for (let i = 2; i < XP_FOR_LEVEL.length; i++) expect(XP_FOR_LEVEL[i] - XP_FOR_LEVEL[i - 1]).toBeGreaterThan(XP_FOR_LEVEL[i - 1] - XP_FOR_LEVEL[i - 2]);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(XP_FOR_LEVEL[1] - 1)).toBe(1);
    expect(levelForXp(XP_FOR_LEVEL[1])).toBe(2);
    expect(levelForXp(XP_FOR_LEVEL[4] + 1)).toBe(5);
    expect(levelForXp(1e9)).toBe(MAX_LEVEL);
  });

  it('a delve floor starts every hero at level 1; a written quest gives none', () => {
    for (const h of delve().heroes) expect(h.growth).toEqual({ run: 'long-3-3', xp: 0, level: 1, picks: [] });
    for (const h of createGame(BOARDS[0], freshParty(), 1).heroes) expect('growth' in h).toBe(false);
  });

  it('the slayer gains the foe’s worth, the others half; a level gives Body and a choice', () => {
    const s0 = delve();
    const m = s0.monsters.find((x) => !x.boss && MONSTERS[x.type].rises !== true)!;
    const r = run(s0, (ctx) =>
      slay(
        ctx,
        ctx.s.monsters.find((x) => x.id === m.id)!,
        'sellsword',
        false,
      ),
    );
    const worth = monsterXp(m);
    const xp = of(r.events, 'xp');
    expect(xp.find((e) => e.hero === 'sellsword')).toMatchObject({ amount: worth, reason: 'kill' });
    expect(xp.filter((e) => e.reason === 'assist').map((e) => e.amount)).toEqual([0, 0, 0].map(() => Math.floor(worth * XP.assist)).filter((n) => n > 0));
    // two levels at once
    const r2 = run(s0, (ctx) => gainXp(ctx, 'ranger', XP_FOR_LEVEL[2], 'dev'));
    expect(of(r2.events, 'levelUp').map((e) => e.level)).toEqual([2, 3]);
    const ranger = hero(r2.state, 'ranger');
    expect(ranger.maxBody).toBe(HEROES.ranger.body + 2 * LEVEL_BODY);
    expect(ranger.body).toBe(ranger.maxBody);
    expect(pendingPicks(ranger)).toBe(2);
    // the party: every living hero
    const r3 = run(s0, (ctx) => gainXp(ctx, 'party', 7, 'dev'));
    expect(of(r3.events, 'xp').length).toBe(4);
  });

  it('a written quest gains nothing from the same calls', () => {
    const s = createGame(BOARDS[1], freshParty(), 1);
    const r = run(s, (ctx) => {
      gainXp(ctx, 'party', 500, 'dev');
      slay(ctx, ctx.s.monsters[0], 'sellsword', false);
    });
    expect(of(r.events, 'xp')).toEqual([]);
    expect(r.state.heroes.every((h) => !('growth' in h))).toBe(true);
    expect(step(s, { a: 'grow', hero: 'sellsword', gain: 'atk' }).error).toBe('err.noGrowth');
  });

  it('a choice: the four stats, and the talents the class may learn at levels 3, 6 and 9', () => {
    let s = grown('runesmith', 3);
    expect(gainOptions(hero(s, 'runesmith'))).toEqual(['atk', 'def', 'mind', 'move']);
    s = ok(s, { a: 'grow', hero: 'runesmith', gain: 'atk' }).state;
    // the level-3 choice
    expect(gainOptions(hero(s, 'runesmith'))).toEqual([...openTalents(hero(s, 'runesmith')), 'atk', 'def', 'mind', 'move']);
    expect(TALENT_LEVELS).toEqual([3, 6, 9]);
    s = ok(s, { a: 'grow', hero: 'runesmith', gain: 'rune_breaker' }).state;
    expect(pendingPicks(hero(s, 'runesmith'))).toBe(0);
    expect(step(s, { a: 'grow', hero: 'runesmith', gain: 'def' }).error).toBe('err.badGain');
    // another class's talent is never offered
    const r = grown('ranger', 3, ['atk']);
    expect(step(r, { a: 'grow', hero: 'ranger', gain: 'blood_rush' }).error).toBe('err.badGain');
  });

  it('the stats a gain changes, and its cap', () => {
    const s0 = grown('ranger', 6);
    const before = hero(s0, 'ranger');
    let s = s0;
    for (const gain of ['atk', 'def', 'mind', 'move'] as const) s = ok(s, { a: 'grow', hero: 'ranger', gain }).state;
    const after = hero(s, 'ranger');
    expect(heroAtk(after)).toBe(heroAtk(before) + 1);
    expect(heroRanged(after)).toBe(heroRanged(before) + 1);
    expect(heroDef(after)).toBe(heroDef(before) + 1);
    expect(heroSpeed(after)).toBe(heroSpeed(before) + 1);
    expect(after.mind).toBe(before.mind + 1);
    // movement only twice
    s = grown('sellsword', MAX_LEVEL, ['move', 'move']);
    expect(gainOptions(hero(s, 'sellsword'))).not.toContain('move');
    expect(STAT_CAP.move).toBe(2);
  });

  it('the run’s growth goes down the stair, and is applied there', () => {
    const c = newCampaign();
    let s = grown('sellsword', 4, ['atk', 'blood_rush', 'mind']);
    s = { ...s, phase: 'won' };
    const next = finishQuest(c, s, 0);
    const g = next.party.find((p) => p.cls === 'sellsword')!.growth!;
    expect(g).toMatchObject({ run: 'long-3-3', level: 4, picks: ['atk', 'blood_rush', 'mind'] });
    // the next floor of the same delve
    const s1 = createGame(questById(FLOOR(1)), next.party, 1);
    const h = hero(s1, 'sellsword');
    expect(h.growth).toEqual(g);
    expect(h.maxBody).toBe(HEROES.sellsword.body + 3 * LEVEL_BODY);
    expect(h.body).toBe(h.maxBody);
    expect(h.mind).toBe(HEROES.sellsword.mind + 1);
    expect(heroAtk(h)).toBe(HEROES.sellsword.atk + 1);
    // the campaign keeps its chapters
    expect(next.completed).toEqual([]);
  });

  it('a new delve starts again from level 1; the last floor and written quests drop it', () => {
    const won = { ...grown('arcanist', 3, ['def']), phase: 'won' as const };
    const party = finishQuest(newCampaign(), won, 0).party;
    // the first floor of a delve (this one again, or another), or a floor of another delve
    for (const id of [FLOOR(0), FLOOR(0, 9), FLOOR(1, 9)]) {
      const a = hero(createGame(questById(id), party, 1), 'arcanist');
      expect(a.growth!.level).toBe(1);
      expect(a.maxBody).toBe(HEROES.arcanist.body);
    }
    // a written quest: no growth, the class's own numbers
    const w = createGame(BOARDS[2], party, 1);
    expect(w.heroes.every((h) => !('growth' in h))).toBe(true);
    expect(hero(w, 'arcanist').maxBody).toBe(HEROES.arcanist.body);
    expect(finishQuest(newCampaign(), { ...w, phase: 'won' }, 0).party.every((p) => !('growth' in p))).toBe(true);
    // the last floor of the delve: the run is over
    const last = { ...createGame(questById(FLOOR(2)), party, 1), phase: 'won' as const };
    expect(finishQuest(newCampaign(), last, 0).party.every((p) => !('growth' in p))).toBe(true);
  });

  it('written quests play exactly as before, whatever the party carried from a delve', () => {
    const won = { ...grown('sellsword', 5, ['atk', 'iron_hide', 'def', 'move']), phase: 'won' as const };
    const carried = finishQuest(newCampaign(), won, 0).party;
    expect(carried.some((p) => p.growth)).toBe(true);
    const plain = carried.map(({ growth: _g, ...p }) => p);
    for (const q of BOARDS) expect(JSON.stringify(createGame(q, carried, 7))).toBe(JSON.stringify(createGame(q, plain, 7)));
  });
});

describe('talents', () => {
  const g = (picks: Gain[]): HeroGrowth => ({ run: 'x', xp: 0, level: picks.length + 1, picks });

  it('Rune Breaker, Deep Well, Keen Eye, Iron Hide', () => {
    const s = delve();
    const rs = { ...hero(s, 'runesmith'), growth: g(['atk', 'rune_breaker']) };
    const skel = { ...s.monsters[0], type: 'skeleton' as const };
    const gob = { ...s.monsters[0], type: 'goblin' as const };
    expect(talentDice(rs, skel, false)).toBe(TALENT.breakerDice);
    expect(talentDice(rs, gob, false)).toBe(0);
    const ar = { ...hero(s, 'arcanist'), growth: g(['atk', 'deep_well']) };
    expect(spellDice(ar, SPELLS.cinder_bolt)).toBe(SPELLS.cinder_bolt.dice! + TALENT.wellDice);
    expect(spellDice(hero(s, 'arcanist'), SPELLS.cinder_bolt)).toBe(SPELLS.cinder_bolt.dice);
    const rg = { ...hero(s, 'ranger'), growth: g(['def', 'keen_eye']) };
    expect(heroRanged(rg)).toBe(heroRanged(hero(s, 'ranger')) + TALENT.eyeDice);
    const ss = { ...hero(s, 'sellsword'), growth: g(['def', 'iron_hide']) };
    const base = heroDef(ss);
    expect(heroDef({ ...ss, body: Math.floor(ss.maxBody / 2) })).toBe(base + TALENT.hideDice);
  });

  it('Stoneward starts every round warded; Echo keeps the first spell of the floor', () => {
    let s = grown('runesmith', 3, ['def', 'stoneward']);
    expect(hero(s, 'runesmith').ward).toBe(TALENT.stoneWard);
    s = endRound(s).state;
    expect(hero(s, 'runesmith').ward).toBe(TALENT.stoneWard);
    const a = grown('arcanist', 3, ['def', 'echo']);
    a.active = 'arcanist';
    const cast = (st: GameState) => {
      const hh = hero(st, 'arcanist');
      hh.turn.acted = false;
      return ok(st, { a: 'cast', spell: 'kindle', target: 'arcanist' }).state;
    };
    let t = cast(a);
    expect(hero(t, 'arcanist').mana).toBe(maxMana(hero(t, 'arcanist')));
    t = cast(t);
    expect(hero(t, 'arcanist').mana).toBe(maxMana(hero(t, 'arcanist')) - SPELLS.kindle.mana);
  });

  it('Blood Rush heals a kill; Fleetfoot keeps the better of two dice', () => {
    const s = grown('sellsword', 3, ['def', 'blood_rush']);
    hero(s, 'sellsword').body = 2;
    const r = run(s, (ctx) => slay(ctx, ctx.s.monsters[0], 'sellsword', false));
    expect(of(r.events, 'heal')).toEqual([{ t: 'heal', to: 'sellsword', amount: TALENT.rushHeal, cause: 'talent' }]);
    // the same game rolled with and without the talent: never lower, sometimes higher
    let higher = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const plain = createGame(questById(FLOOR(0)), freshParty(), seed);
      const fleet = grown('ranger', 3, ['move', 'fleetfoot']);
      Object.assign(fleet, { rng: plain.rng, active: 'ranger' });
      plain.active = 'ranger';
      const dieOf = (st: GameState) => of(ok(st, { a: 'roll' }).events, 'roll')[0].die;
      const a = dieOf(plain);
      const b = dieOf(fleet);
      expect(b).toBeGreaterThanOrEqual(a);
      if (b > a) higher++;
    }
    expect(higher).toBeGreaterThan(0);
  });
});

describe('the bot and the developer tool', () => {
  it('the bot takes a talent when offered, else its stats in turn', () => {
    const s = grown('sellsword', 4, ['atk']);
    expect(botGain(hero(s, 'sellsword'))).toBe('blood_rush');
    const t = grown('arcanist', 3);
    expect(botGain(hero(t, 'arcanist'))).toBe('def');
    expect(botGain(hero(ok(t, { a: 'grow', hero: 'arcanist', gain: 'def' }).state, 'arcanist'))).toBe('deep_well');
  });

  it('the bot grows on a floor it plays', () => {
    const id = FLOOR(0, 2);
    const end = playQuest(id, kitFor(questById(id).order), 2, 80).state;
    expect(end.heroes.some((h) => h.growth!.level > 1)).toBe(true);
    for (const h of end.heroes) if (h.alive) expect(h.growth!.picks.length).toBeGreaterThanOrEqual(h.growth!.level - 2);
  });

  it('give experience, set a level up and down', () => {
    let s = delve();
    s = run(s, dev.giveXp('ranger', XP_FOR_LEVEL[1])).state;
    expect(hero(s, 'ranger').growth!.level).toBe(2);
    s = run(s, dev.setLevel('all', 5)).state;
    expect(s.heroes.every((h) => h.growth!.level === 5 && h.maxBody === HEROES[h.cls].body + 4 * LEVEL_BODY)).toBe(true);
    s = ok(s, { a: 'grow', hero: 'ranger', gain: 'mind' }).state;
    s = ok(s, { a: 'grow', hero: 'ranger', gain: 'atk' }).state;
    s = run(s, dev.setLevel('ranger', 2)).state;
    const r = hero(s, 'ranger');
    expect(r.growth).toMatchObject({ level: 2, xp: XP_FOR_LEVEL[1], picks: ['mind'] });
    expect(r.maxBody).toBe(HEROES.ranger.body + LEVEL_BODY);
    expect(dev.devStep(createGame(BOARDS[0], freshParty(), 1), dev.giveXp('all', 10)).error).toMatch(/Deep Vaults/);
  });
});

describe('the depths answer the company’s levels', () => {
  it('foes not met yet gain Body as the mean level climbs; met ones, and written quests, never', () => {
    let s = delve();
    const w = questById(FLOOR(0)).map[0].length;
    const unseen = s.monsters.find((m) => m.alive && !m.aware && !s.explored[m.y * w + m.x])!;
    const seen = s.monsters.find((m) => m.alive && s.explored[m.y * w + m.x]);
    const body = unseen.maxBody;
    // level 1: nothing
    s = run(s, matchFoes).state;
    expect(s.monsters.find((m) => m.id === unseen.id)!.maxBody).toBe(body);
    // every hero at level 3: the mean is 2 levels above 1, the most tiers there are
    s = run(s, dev.setLevel('all', 3)).state;
    s = run(s, matchFoes).state;
    const tiers = Math.min(FOE_MATCH.maxTier, Math.floor(2 / FOE_MATCH.levelsPerTier));
    expect(s.monsters.find((m) => m.id === unseen.id)).toMatchObject({ maxBody: body + tiers * FOE_MATCH.body, body: body + tiers * FOE_MATCH.body, matched: tiers });
    // matched once is enough: running it again adds nothing
    s = run(s, matchFoes).state;
    expect(s.monsters.find((m) => m.id === unseen.id)!.maxBody).toBe(body + tiers * FOE_MATCH.body);
    if (seen) expect(s.monsters.find((m) => m.id === seen.id)!.matched).toBeUndefined();
    // a written quest has no growth: nothing changes
    const written = createGame(BOARDS[0], freshParty(), 1);
    expect(run(written, matchFoes).state.monsters).toEqual(written.monsters);
  });
});
