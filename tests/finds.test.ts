// The finds (content/finds, engine/finds): every one its own rule, told in both languages; every
// power and every step of a use doing what its text says; worn, set, borne, handed over, and kept
// from quest to quest, by the fallen too.
import { describe, expect, it } from 'vitest';
import { CATALOGUE } from '../src/content/catalogue';
import { delveId } from '../src/content/delve/spec';
import { FINDS, FIND_IDS, type FindId } from '../src/content/finds/finds';
import type { PowerId, Powers, UseStep } from '../src/content/finds/powers';
import { findSum } from '../src/content/finds/sum';
import { MONSTERS } from '../src/content/monsters';
import { questById } from '../src/content/quests';
import { ASHGATE, THRONE } from './fixtures/quests';
import { foundGold, herbHeal } from '../src/content/trinkets';
import { finishQuest, newCampaign } from '../src/engine/campaign';
import { damageHero, resolveAttack, slay } from '../src/engine/combat';
import { downRound } from '../src/engine/downed';
import { previewAttack } from '../src/engine/combatPreview';
import type { Ctx } from '../src/engine/ctx';
import { findDice } from '../src/engine/finds/blow';
import { dawnWard, findRound, gainFind, giveFind, isRune, ownsFind, shedFind, wearFind, wearable } from '../src/engine/finds/carry';
import { canUseFind, findTargets, useRule } from '../src/engine/finds/targets';
import { maxMana, payMana } from '../src/engine/mana';
import { gainXp, spellDice } from '../src/engine/growth';
import { SPELLS } from '../src/content/spells';
import { boardOfState, isFree, meleeTargets, terrainAt, touching } from '../src/engine/queries';
import { heroAtk, heroDef, heroRanged, heroSpeed } from '../src/engine/stats';
import { passable } from '../src/engine/los';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import { setAil } from '../src/engine/traits/passive';
import { win } from '../src/engine/outcome';
import { DX, DY, HERO_ORDER, type GameState, type HeroClass, type MonsterType } from '../src/engine/types';
import { updateVision } from '../src/engine/world';
import { findText } from '../src/ui/findText';
import { setLang } from '../src/i18n';
import { ctxOf, endRound, hero, of, place, revive, sandbox } from './helpers';

const FLOOR = delveId({ size: 'long', floors: 3, floor: 0, seed: 5 });

/** A delve floor with one hero and up to three foes on a straight run of free tiles, `gap` steps away, all in sight. */
function duel(cls: HeroClass = 'sellsword', gap = 1, foes = 1, type: MonsterType = 'orc') {
  const s = createGame(questById(FLOOR), freshParty(), 3);
  const b = boardOfState(s);
  for (const h of s.heroes) if (h.id !== cls) h.escaped = true;
  for (const m of s.monsters) m.alive = false;
  hero(s, cls).x = -9;
  const plain = (x: number, y: number) => isFree(s, b, x, y) && !s.terrain[y * b.w + x];
  const n = gap + foes;
  for (let i = 0; i < b.w * b.h; i++) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const run = Array.from({ length: n + 1 }, (_, k) => [x + k, y] as [number, number]);
    if (!run.every(([tx, ty], k) => plain(tx, ty) && (k === 0 || passable(b, s.doors, run[k - 1][0], ty, 1)))) continue;
    const h = place(s, cls, x, y);
    h.body = h.maxBody = 40;
    const ms = Array.from({ length: foes }, (_, k) => {
      const m = revive(s, s.monsters[k].id, ...run[gap + k]);
      Object.assign(m, { type, body: 30, maxBody: 30, atk: 3, def: 0, mind: MONSTERS[type].mind, aware: true, lurking: false, boss: false });
      return m;
    });
    const ctx: Ctx = ctxOf(s);
    s.explored.fill(1);
    s.entered = [...new Set(b.region.filter((r) => r > 0))];
    updateVision(ctx);
    ctx.ev.length = 0;
    return { s, h, m: ms[0], ms, ctx };
  }
  throw new Error('no lane');
}

/** Gives the hero the plainest find holding power k (worn at once, whoever may wear it). */
function withPower(k: PowerId, plus = true, cls?: HeroClass, gap = 1, foes = 1, type?: MonsterType) {
  const all = FIND_IDS.filter((id) => {
    const r = FINDS[id];
    const v = r.kind !== 'use' && r.powers[k];
    return v !== false && v !== undefined && (typeof v !== 'number' || v > 0 === plus);
  });
  expect(all.length, `nobody holds ${k}`).toBeGreaterThan(0);
  const size = (id: FindId) => {
    const r = FINDS[id];
    return r.kind === 'use' ? 99 : Object.keys(r.powers).length;
  };
  const id = all.sort((a, b) => size(a) - size(b))[0];
  const d = duel(cls ?? HERO_ORDER.find((c) => FINDS[id].kind !== 'worn' || wearable(c, id))!, gap, foes, type);
  const before = { atk: heroAtk(d.h), def: heroDef(d.h), speed: heroSpeed(d.h), mind: d.h.mind, maxBody: d.h.maxBody };
  delete d.h.equipment.weapon;
  expect(gainFind(d.ctx, d.h.id, id)).toBeNull();
  const r = FINDS[id];
  if (r.kind === 'use') throw new Error('unreachable');
  return { ...d, id, powers: r.powers as Powers, before };
}

describe('the finds’ rules', () => {
  it('cover the catalogue, and no two share theirs', () => {
    expect([...FIND_IDS].sort()).toEqual(CATALOGUE.filter((e) => e.kind === 'item').map((e) => e.id).sort());
    const seen = new Map<string, string>();
    for (const id of FIND_IDS) {
      const r = FINDS[id];
      const key = JSON.stringify(Object.entries(r.kind === 'use' ? r.use : r.powers).sort(([a], [b]) => (a < b ? -1 : 1)));
      expect(seen.get(key), `${id} has the rule of ${seen.get(key)}`).toBeUndefined();
      seen.set(key, id);
    }
  });

  it('are told in full in both languages', () => {
    for (const lang of ['en', 'fr'] as const) {
      setLang(lang);
      for (const id of FIND_IDS) expect(findText(id), id).not.toMatch(/[{}|]|undefined|(?:power|use|ail|school|terrain|find)\.[a-z]/);
    }
    setLang('en');
  });

  it('every worn kind has someone to wear it, every bow shoots', () => {
    for (const id of FIND_IDS) if (FINDS[id].kind === 'worn') expect(HERO_ORDER.some((c) => wearable(c, id)), id).toBe(true);
  });
});

describe('powers', () => {
  it('attack, defence, movement, Mind and Body', () => {
    const id: FindId = 'uprooted_trunk';
    const { ctx, h } = duel();
    const base = { speed: heroSpeed(h), max: h.maxBody };
    h.equipment.weapon = 'broadsword';
    const bare = heroAtk({ ...h, equipment: { ...h.equipment, weapon: undefined } });
    gainFind(ctx, h.id, id);
    // it does not take the broadsword's place unasked; worn, it stands in for it
    expect(h.finds.worn.weapon).toBeUndefined();
    wearFind(ctx, h.id, id);
    expect(heroAtk(h)).toBe(bare + 4);
    expect(heroSpeed(h)).toBe(Math.max(1, base.speed - 2));
    expect(h.maxBody).toBe(base.max + 1);
    shedFind(ctx, h.id, 'weapon');
    expect(heroAtk(h)).toBe(bare + 2);
    expect(h.maxBody).toBe(base.max);
    const w = withPower('mind');
    expect(w.h.mind).toBe(w.before.mind + w.powers.mind!);
    const g = withPower('def');
    expect(heroDef(g.h)).toBe(g.before.def + g.powers.def!);
  });

  it('bows shoot, aim adds, reach strikes diagonally', () => {
    const bow = withPower('shot', true, 'sellsword');
    expect(heroRanged(bow.h)).toBe(bow.powers.shot);
    const before = heroRanged(hero(duel('ranger').s, 'ranger'));
    const aim = withPower('aim', true, 'ranger');
    expect(heroRanged(aim.h)).toBe(before + aim.powers.aim!);
    const { h, m, s, ctx } = duel('sellsword', 1, 2);
    const b = boardOfState(s);
    const y = [h.y + 1, h.y - 1].find((ny) => isFree(s, b, h.x + 1, ny));
    if (y !== undefined) {
      m.y = y;
      delete h.equipment.weapon;
      const adjacent = () => meleeTargets(s, h).some((o) => o.id === m.id);
      expect(adjacent()).toBe(false);
      gainFind(ctx, h.id, 'levy_spear');
      expect(adjacent()).toBe(true);
    }
  });

  it('dice against a foe or in a case, in the blow and in the preview', () => {
    const { ctx, s, h, m } = duel();
    const gain = (id: FindId) => ((h.finds.worn = {}), gainFind(ctx, h.id, id), findDice(s, h, m));
    expect(gain('cutthroat_ring')).toBe(0);
    m.body = 5;
    expect(gain('cutthroat_ring')).toBe(1);
    expect(gain('coiled_centipede')).toBe(1);
    m.type = 'skeleton';
    expect(gain('sunbeetle_amulet')).toBe(1);
    m.type = 'sentinel';
    expect(gain('monolith_charm')).toBe(2);
    m.type = 'orc';
    s.dread = 99;
    expect(gain('tidecrescent_pendant')).toBe(1);
    h.body = 5;
    expect(gain('last_breath_charm')).toBe(1);
    const bare = duel();
    const plain = previewAttack(bare.s, 'sellsword', bare.m.id)!.atkDice;
    const c = duel();
    gainFind(c.ctx, c.h.id, 'coiled_centipede');
    const seen = previewAttack(c.s, 'sellsword', c.m.id)!.atkDice;
    expect(seen).toBe(plain + 1);
    const r = step(c.s, { a: 'attack', target: c.m.id });
    expect(of(r.events, 'attack')[0].atk).toHaveLength(seen);
  });

  it('guard and brace', () => {
    const g = withPower('guard');
    expect(heroDef(g.h, true)).toBe(heroDef(g.h) + g.powers.guard!);
    const b = withPower('brace');
    const full = heroDef(b.h);
    b.h.body = 3;
    expect(heroDef(b.h)).toBe(full + b.powers.brace!);
  });

  it('spells: dice, a school, spells kept', () => {
    const spell = SPELLS.cinder_bolt;
    const sp = withPower('spell', true, 'arcanist');
    expect(spellDice(sp.h, spell)).toBe(spell.dice! + sp.powers.spell!);
    const f = duel('arcanist');
    gainFind(f.ctx, 'arcanist', 'snowglint_ring');
    expect(spellDice(f.h, SPELLS.rime_lance)).toBe(SPELLS.rime_lance.dice! + 1);
    expect(spellDice(f.h, spell)).toBe(spell.dice);
    const r = withPower('recall', true, 'arcanist');
    r.h.mana = maxMana(r.h);
    for (let i = 0; i < r.powers.recall!; i++) payMana(r.h, 'kindle');
    expect(r.h.mana).toBe(maxMana(r.h));
    payMana(r.h, 'kindle');
    expect(r.h.mana).toBe(maxMana(r.h) - SPELLS.kindle.mana);
    const plain = maxMana(duel('arcanist').h);
    const well = withPower('mana', true, 'arcanist');
    expect(maxMana(well.h)).toBe(plain + well.powers.mana!);
  });

  it('a wound: sear, stun, leech, cleave, rend, cow', () => {
    const blow = (d: ReturnType<typeof withPower>, dice = 14) => resolveAttack(d.ctx, { kind: 'hero', id: d.h.id }, { kind: 'monster', id: d.m.id }, dice);
    const sear = withPower('sear');
    blow(sear);
    expect(sear.m.body).toBe(30 - of(sear.ctx.ev, 'attack')[0].damage - sear.powers.sear!);
    let stunned = 0;
    for (let i = 1; i <= 150; i++) {
      const d = withPower('stun');
      d.s.rng = i * 7919;
      blow(d);
      if (d.m.frozen) stunned++;
      if (i === 1) expect(d.powers.stun).toBeGreaterThan(0);
    }
    expect(stunned).toBeGreaterThan(0);
    expect(stunned).toBeLessThan(40);
    const leech = withPower('leech');
    leech.h.body = 10;
    blow(leech);
    expect(leech.h.body).toBe(10 + leech.powers.leech!);
    const cl = withPower('cleave', true, 'sellsword', 1, 2);
    // the second foe next to the hero, on the other side
    const b = boardOfState(cl.s);
    const at = [0, 1, 2, 3].map((k) => [cl.h.x + DX[k], cl.h.y + DY[k]] as const).find(([x, y]) => isFree(cl.s, b, x, y));
    if (at) {
      [cl.ms[1].x, cl.ms[1].y] = at;
      updateVision(cl.ctx);
      cl.ctx.ev.length = 0;
      blow(cl);
      const blows = of(cl.ctx.ev, 'attack');
      expect(blows).toHaveLength(2);
      expect(blows[1].atk).toHaveLength(cl.powers.cleave!);
    }
    for (const [k, stat] of [['rend', 'def'], ['cow', 'atk']] as const) {
      const d = withPower(k);
      d.m[stat] = 3;
      d.m.body = d.m.maxBody = 300;
      for (let i = 0; i < 5; i++) blow(d);
      expect(d.m[stat], k).toBe(3 - d.powers[k]!);
    }
  });

  it('a kill: feast, spoils, hush, surge', () => {
    const feast = withPower('feast');
    feast.h.body = 5;
    // no level gained from the kill: it would give a Body of its own
    feast.h.growth!.level = 10;
    slay(feast.ctx, feast.m, feast.h.id, false);
    expect(feast.h.body).toBe(5 + feast.powers.feast!);
    const sp = withPower('spoils');
    const gold = sp.h.gold;
    slay(sp.ctx, sp.m, sp.h.id, false);
    expect(sp.h.gold).toBe(gold + sp.powers.spoils!);
    const hush = withPower('hush');
    hush.s.dread = 5;
    slay(hush.ctx, hush.m, hush.h.id, false);
    expect(hush.s.dread).toBe(5 - hush.powers.hush!);
    const surge = withPower('surge');
    surge.h.turn = { ...surge.h.turn, rolled: 4, moveLeft: 1 };
    slay(surge.ctx, surge.m, surge.h.id, false);
    expect(surge.h.turn.moveLeft).toBe(1 + surge.powers.surge!);
  });

  it('struck: spikes, grit, slip, saver', () => {
    const struck = (d: ReturnType<typeof withPower>) => resolveAttack(d.ctx, { kind: 'monster', id: d.m.id }, { kind: 'hero', id: d.h.id }, 14);
    const spikes = withPower('spikes');
    struck(spikes);
    expect(spikes.m.body).toBe(30 - spikes.powers.spikes!);
    const grit = withPower('grit');
    struck(grit);
    const hit = of(grit.ctx.ev, 'attack')[0];
    expect(hit.damage).toBe(hit.hits - hit.blocks - grit.powers.grit!);
    let missed = 0;
    for (let i = 1; i <= 300; i++) {
      const d = duel();
      gainFind(d.ctx, d.h.id, 'tumblers_charm');
      d.s.rng = i * 104729;
      resolveAttack(d.ctx, { kind: 'monster', id: d.m.id }, { kind: 'hero', id: d.h.id }, 14);
      if (d.h.body === 40) missed++;
    }
    expect(Math.abs(missed / 3 - 10)).toBeLessThan(7);
    const saver = withPower('saver');
    damageHero(saver.ctx, saver.h, 99, 'hazard');
    expect(saver.h.alive).toBe(true);
    expect(saver.h.body).toBe(saver.powers.saver);
    damageHero(saver.ctx, saver.h, 99, 'hazard');
    expect(saver.h.alive).toBe(false);
  });

  it('a power that strikes, drinks or feeds is announced just before what it does', () => {
    const next = (d: ReturnType<typeof withPower>, power: string) => {
      const i = d.ctx.ev.findIndex((e) => e.t === 'findPower' && e.power === power);
      expect(i, power).toBeGreaterThanOrEqual(0);
      return d.ctx.ev[i + 1];
    };
    const hits = (d: ReturnType<typeof withPower>) => resolveAttack(d.ctx, { kind: 'hero', id: d.h.id }, { kind: 'monster', id: d.m.id }, 14);
    const sear = withPower('sear');
    hits(sear);
    expect(next(sear, 'sear')).toMatchObject({ t: 'damage', cause: 'fire' });
    const leech = withPower('leech');
    leech.h.body = 10;
    hits(leech);
    expect(next(leech, 'leech')).toMatchObject({ t: 'heal', cause: 'item' });
    const spikes = withPower('spikes');
    resolveAttack(spikes.ctx, { kind: 'monster', id: spikes.m.id }, { kind: 'hero', id: spikes.h.id }, 14);
    expect(next(spikes, 'spikes')).toMatchObject({ t: 'damage', to: { kind: 'monster' } });
    const feast = withPower('feast');
    feast.h.body = 5;
    slay(feast.ctx, feast.m, feast.h.id, false);
    expect(next(feast, 'feast')).toMatchObject({ t: 'heal' });
    // a hero who needs no healing drinks nothing, and nothing shows
    const full = withPower('leech');
    hits(full);
    expect(of(full.ctx.ev, 'findPower')).toHaveLength(0);
  });

  it('always: ward, proof, free, regen, purse, herbs, lore', () => {
    const ward = withPower('ward');
    expect(dawnWard(ward.h)).toBe(ward.powers.ward);
    const proof = withPower('proof');
    setAil(proof.ctx, proof.h, proof.powers.proof![0], 1, 3);
    expect(proof.h.ails).toBeUndefined();
    const free = withPower('free', true, undefined, 2, 1, 'weaver');
    free.h.mind = 0;
    free.s.phase = 'heroes';
    expect(of(endRound(free.s).events, 'web')).toHaveLength(0);
    const regen = withPower('regen');
    regen.h.body = 5;
    for (let r = 1; r <= regen.powers.regen! * 2; r++) {
      regen.s.round = r;
      findRound(regen.ctx);
    }
    expect(regen.h.body).toBe(7);
    const purse = withPower('purse');
    expect(foundGold(purse.h, 100)).toBe(100 + purse.powers.purse!);
    const herbs = withPower('herbs');
    expect(herbHeal(herbs.h, 4)).toBe(4 + herbs.powers.herbs!);
    const lore = withPower('lore');
    const xp = lore.h.growth!.xp;
    gainXp(lore.ctx, lore.h.id, 100, 'kill');
    expect(lore.h.growth!.xp).toBe(xp + 100 + lore.powers.lore!);
  });

  it('eyes find the hidden traps near a step', () => {
    const { ctx, s, h, id } = withPower('eyes', true, 'sellsword', 3);
    expect(id).toBeDefined();
    s.traps.push({ id: 'tx', x: h.x + 2, y: h.y, type: 'spikes' as never, found: false, spent: false });
    h.turn = { ...h.turn, rolled: 5, moveLeft: 5 };
    const r = step(ctx.s, { a: 'move', x: h.x + 1, y: h.y });
    expect(r.error).toBeUndefined();
    expect(r.state.traps.find((t) => t.id === 'tx')!.found).toBe(true);
  });
});

describe('used finds', () => {
  const USED = FIND_IDS.filter((id) => FINDS[id].kind === 'use');

  it.each(USED)('%s can be used, and does something', (id) => {
    const rule = useRule(id)!;
    const { ctx, s, h, m } = duel('arcanist', 2, rule.steps.some((st) => st[0] === 'shove') ? 1 : 2, 'skeleton');
    // something left to light up
    if (rule.steps.some((st) => st[0] === 'flare')) s.explored.fill(0);
    h.body = 20;
    h.mana = 0;
    h.ails = { slow: { n: 1, left: 2 } };
    s.dread = 6;
    gainFind(ctx, h.id, id);
    const targets = findTargets(s, h, id);
    const w = boardOfState(s).w;
    const spot = rule.steps.some((st) => st[0] === 'blink') ? targets[0] : String(m.y * w + m.x);
    const act = { a: 'useFind' as const, find: id, ...(rule.aim === 'foe' ? { target: m.id } : rule.aim === 'tile' ? { x: Number(spot) % w, y: Math.floor(Number(spot) / w) } : {}) };
    const r = step(s, act);
    expect(r.error).toBeUndefined();
    const plain = (x: GameState) => JSON.stringify({ ...x, rng: 0, heroes: x.heroes.map((o) => ({ ...o, finds: 0, turn: { ...o.turn, acted: false } })) });
    // a throw may miss: then only its dice tell
    if (!of(r.events, 'attack').length) expect(plain(r.state)).not.toBe(plain(s));
    const left = hero(r.state, 'arcanist').finds.pack.find((p) => p.id === id);
    if (rule.every) {
      expect(canUseFind(r.state, { ...hero(r.state, 'arcanist'), turn: h.turn }, id)).toBe('err.findResting');
      r.state.round += rule.every;
      expect(canUseFind(r.state, { ...hero(r.state, 'arcanist'), turn: h.turn }, id)).not.toBe('err.findResting');
    } else expect(left?.left ?? 0).toBe(rule.uses! - 1);
    // used is seen: no mark of something new is left, least of all on one that is spent
    expect(hero(r.state, 'arcanist').finds.fresh).toBeUndefined();
    // the hero acted: no second one this turn
    expect(step(r.state, { a: 'useFind', find: id }).error).toBeDefined();
  });

  it('steps do what they say', () => {
    const go = (id: FindId, setup?: (d: ReturnType<typeof duel>) => void, foes = 2, gap = 2) => {
      const d = duel('sellsword', gap, foes, 'skeleton');
      gainFind(d.ctx, d.h.id, id);
      setup?.(d);
      const rule = useRule(id)!;
      const r = step(d.s, { a: 'useFind', find: id, ...(rule.aim === 'foe' ? { target: d.m.id } : rule.aim === 'tile' ? { x: d.m.x, y: d.m.y } : {}) });
      expect(r.error, id).toBeUndefined();
      return { s: r.state, h: hero(r.state, 'sellsword'), m: r.state.monsters.find((x) => x.id === d.m.id)!, other: r.state.monsters.find((x) => x.id === d.ms[1]?.id), was: d, ev: r.events };
    };
    expect(go('menders_flask', (d) => (d.h.body = 10)).h.body).toBe(14);
    expect(go('barkskin_brew').h.ward).toBe(3);
    expect(go('redmist_flask').h).toMatchObject({ might: 3, body: 39 });
    expect(go('nullwater_phial', (d) => (d.h.ails = { poison: { n: 1, left: 3 } })).h.ails).toBeUndefined();
    expect(go('meadow_scroll', (d) => (d.s.dread = 6)).s.dread).toBe(4);
    expect(go('heirs_writ', (d) => (d.h.gold = 0)).h.gold).toBe(120);
    expect(go('hurling_stone').m.body).toBe(29);
    expect(go('locksteel_wand').m.frozen).toBe(true);
    expect(go('sweetheart_wand').m.atk).toBe(1);
    expect(go('blight_scroll').other!.body).toBe(29);
    const betray = go('turncoat_wand');
    expect([betray.m.body, betray.other!.body]).toEqual([30, 28]);
    const drained = go('haunted_glass', (d) => (d.h.body = 10));
    expect([drained.m.body, drained.h.body]).toEqual([28, 12]);
    expect(go('daybreak_wand').m.body).toBe(27);
    const blast = go('kindling_scroll');
    expect(blast.m.body).toBeLessThanOrEqual(28);
    const hauled = go('lodestone_bottle', undefined, 1, 3);
    expect(Math.abs(hauled.m.x - hauled.h.x) + Math.abs(hauled.m.y - hauled.h.y)).toBe(1);
    const shoved = go('squall_fan', undefined, 1, 1);
    expect(shoved.m.x === shoved.was.m.x && shoved.m.y === shoved.was.m.y ? of(shoved.ev, 'pushed').length : 1).toBe(shoved.m.x === shoved.was.m.x && shoved.m.y === shoved.was.m.y ? 0 : 1);
    expect(terrainAt(go('wishless_lamp').s, blast.m.x, blast.m.y)).toBe('embers');
  });

  it('each step that takes effect is announced, in order', () => {
    const run = (id: FindId, body: number) => {
      const d = duel('sellsword', 2, 2, 'skeleton');
      gainFind(d.ctx, d.h.id, id);
      d.m.body = body;
      return of(step(d.s, { a: 'useFind', find: id, target: d.m.id }).events, 'findStep').map((e) => e.i);
    };
    expect(run('crawling_sack', 30)).toEqual([0, 1, 2]);
    // the foe fell to the first step: nothing is left to weaken
    expect(run('crawling_sack', 1)).toEqual([0]);
    // but what turns on its neighbours still does
    expect(run('menagerie_box', 30)).toEqual([0, 1]);
  });

  it('every step of the vocabulary is held by a find', () => {
    const held = new Set(USED.flatMap((id) => useRule(id)!.steps.map((st: UseStep) => st[0])));
    for (const k of ['blink', 'smoke', 'flare', 'veil', 'freezeAll', 'cowAll', 'wardAll', 'mightAll', 'healAll', 'manaAll', 'lore'] as const) expect(held.has(k), k).toBe(true);
  });
});

describe('carrying them', () => {
  it('a first ring goes on, a second waits; what a class may not wear is handed over', () => {
    const { ctx, s } = duel();
    for (const h of s.heroes) h.escaped = false;
    for (const m of s.monsters) m.aware = false;
    gainFind(ctx, 'arcanist', 'oxblood_band');
    gainFind(ctx, 'arcanist', 'pyre_band');
    gainFind(ctx, 'arcanist', 'towerfall');
    const f = hero(s, 'arcanist').finds;
    expect(f.worn).toEqual({ ring: 'oxblood_band' });
    expect(f.spare).toEqual(['pyre_band', 'towerfall']);
    expect(wearFind(ctx, 'arcanist', 'towerfall')).toBe('err.findForbidden');
    expect(giveFind(ctx, 'arcanist', 'sellsword', 'towerfall')).toBeNull();
    expect(wearFind(ctx, 'sellsword', 'towerfall')).toBeNull();
    const max = hero(s, 'arcanist').maxBody;
    expect(wearFind(ctx, 'arcanist', 'pyre_band')).toBeNull();
    expect(hero(s, 'arcanist').maxBody).toBe(max - 1);
    expect(f.spare).toEqual(['oxblood_band']);
  });

  it('a gem works once set, one at a time; the next waits in the bags', () => {
    const { ctx, h } = duel();
    gainFind(ctx, h.id, 'sevenlight_prism');
    expect(h.finds.worn.gem).toBe('sevenlight_prism');
    expect(findSum(h, 'spell')).toBe(1);
    const other = FIND_IDS.find((id) => FINDS[id].kind === 'gem' && id !== 'sevenlight_prism')!;
    gainFind(ctx, h.id, other);
    expect(h.finds).toMatchObject({ worn: { gem: 'sevenlight_prism' }, spare: [other] });
    expect(shedFind(ctx, h.id, 'gem')).toBeNull();
    expect(findSum(h, 'spell')).toBe(0);
    expect(wearFind(ctx, h.id, other)).toBeNull();
    expect(h.finds).toMatchObject({ worn: { gem: other }, spare: ['sevenlight_prism'] });
  });

  it('a rune is learned by the whole company, the fallen too; each hero bears one, and hands none over', () => {
    const { ctx, s, h } = duel();
    const dead = s.heroes.find((o) => o.id !== h.id)!;
    dead.alive = false;
    dead.body = 0;
    gainFind(ctx, h.id, 'forgewall_rune');
    expect(ctx.ev.filter((e) => e.t === 'findGain')).toHaveLength(1);
    for (const o of s.heroes) {
      expect(o.finds.worn.rune, o.id).toBe('forgewall_rune');
      expect(findSum(o, 'brace'), o.id).toBe(1);
    }
    // bearing it does not raise the dead
    expect(dead).toMatchObject({ alive: false, body: 0 });
    const second = FIND_IDS.find((id) => isRune(id) && id !== 'forgewall_rune')!;
    gainFind(ctx, h.id, second);
    for (const o of s.heroes) expect(o.finds).toMatchObject({ worn: { rune: 'forgewall_rune' }, spare: [second] });
    // won once more, it is not learned twice
    gainFind(ctx, h.id, second);
    for (const o of s.heroes) expect(o.finds.spare).toEqual([second]);
    expect(giveFind(ctx, h.id, s.heroes.find((o) => o.alive && o !== h)!.id, second)).toBe('err.noFind');
  });

  it('are kept from quest to quest, rested: in the campaign, from delve to delve, and between the two', () => {
    const { ctx, h } = duel();
    gainFind(ctx, h.id, 'oxblood_band');
    gainFind(ctx, h.id, 'squall_fan');
    h.finds.pack[0].ready = 40;
    h.finds.saved = ['kindred_tear'];
    h.finds.recalled = 1;
    const won = finishQuest(newCampaign(), { ...ctx.s, phase: 'won' }, 0);
    const kept = won.party.find((p) => p.cls === h.id)!;
    expect(kept.finds).not.toBe(h.finds);
    for (const q of [ASHGATE, THRONE, questById(delveId({ size: 'long', floors: 3, floor: 1, seed: 5 })), questById(delveId({ size: 'long', floors: 3, floor: 1, seed: 6 }))]) {
      const o = hero(createGame(q, won.party, 3), h.id);
      expect(o.finds, q.id).toMatchObject({ worn: { ring: 'oxblood_band' }, spare: [], pack: [{ id: 'squall_fan', left: 1 }] });
      const bare = hero(createGame(q, freshParty(), 3), h.id).maxBody;
      expect([o.maxBody, o.body], q.id).toEqual([bare + 1, bare + 1]);
    }
    // the campaign's own copy is not the game's
    const s = createGame(ASHGATE, won.party, 3);
    hero(s, h.id).finds.spare.push('pyre_band');
    expect(kept.finds.spare).toEqual([]);
  });

  it('a fallen hero keeps their finds and gear, and loses the gold and valuables they carried', () => {
    const s = sandbox();
    const h = hero(s, 'ranger');
    const ctx = ctxOf(s);
    gainFind(ctx, 'ranger', 'oxblood_band');
    gainFind(ctx, 'ranger', 'pyre_band');
    Object.assign(h, { gold: 300, valuables: ['garnet', 'moonstone'], draughts: 2, trinket: 'owl_lens' });
    h.equipment.helm = true;
    Object.assign(hero(s, 'arcanist'), { gold: 40, valuables: ['jade_idol'] });
    damageHero(ctx, h, 99, 'hazard');
    expect(h.alive).toBe(false);
    // nobody helped them up in time
    ctx.s.round += 9;
    downRound(ctx);
    win(ctx);
    const next = finishQuest(newCampaign(), s, 0).party;
    expect(next.find((p) => p.cls === 'ranger')).toMatchObject({
      gold: 0,
      valuables: [],
      draughts: 2,
      trinket: 'owl_lens',
      equipment: { helm: true },
      finds: { worn: { ring: 'oxblood_band' }, spare: ['pyre_band'], pack: [] },
    });
    expect(next.find((p) => p.cls === 'arcanist')).toMatchObject({ gold: 40, valuables: ['jade_idol'] });
  });

  it('a quest lost gives nothing, and takes nothing', () => {
    const s = sandbox();
    gainFind(ctxOf(s), 'ranger', 'oxblood_band');
    const c = newCampaign();
    // (but a lesson: tests/difficulty.test.ts)
    expect(finishQuest(c, { ...s, phase: 'lost' }, 100)).toEqual({ ...c, lessons: 1 });
  });

  it('go to a companion when the chest’s trap fells who opened it', () => {
    const s = sandbox();
    const chest = s.chests[0];
    Object.assign(chest, { trap: 99, finds: ['oxblood_band'] });
    const [x, y] = [0, 1, 2, 3].map((d) => [chest.x + DX[d], chest.y + DY[d]]).find(([tx, ty]) => isFree(s, boardOfState(s), tx, ty) && touching(s, boardOfState(s), tx, ty, chest.x, chest.y))!;
    place(s, 'ranger', x, y);
    const r = step(s, { a: 'interact', id: chest.id });
    expect(r.error).toBeUndefined();
    expect(hero(r.state, 'ranger').alive).toBe(false);
    expect(r.state.heroes.filter((h) => ownsFind(h, 'oxblood_band')).map((h) => h.alive)).toEqual([true]);
  });
});
