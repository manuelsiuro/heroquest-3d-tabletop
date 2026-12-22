// Rules no other suite walks: chain lightning's jump and what the previews of spells promise, a
// trap disarmed, the treasure deck running out, bones and heroes on ground that falls, a lone
// guard made an elite, what the camp refuses, and every mistake the validator should catch.
import { describe, expect, it } from 'vitest';
import { DIFFICULTY_DEFS, WOUND_HEAL_COST } from '../src/content/difficulty';
import { SPELL_NUMBERS, SPELLS } from '../src/content/spells';
import { CARDS } from '../src/content/treasure';
import { forgeUpgrade, healWound, newCampaign, setHeroSchools, transferGold } from '../src/engine/campaign';
import { collapseRound } from '../src/engine/collapse';
import { attackOdds, previewSpell } from '../src/engine/combatPreview';
import { spellDice } from '../src/engine/growth';
import { boardOfState } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { createGame, freshParty } from '../src/engine/state';
import type { QuestDef } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { ASHGATE, FALLINGHALL, THRONE } from './fixtures/quests';
import { ctxOf, hero, of, ok, place, revive, sandbox, tile } from './helpers';

/** Room C of the tutorial, empty but for the arcanist and two goblins. */
function hallOfTwo() {
  const s = sandbox();
  const h = place(s, 'arcanist', 11, 7);
  for (const o of s.heroes) if (o !== h) o.escaped = true;
  h.schools = ['storm', 'grove', 'frost'];
  const [a, b] = [revive(s, 'm1', 14, 7), revive(s, 'm2', 15, 8)];
  for (const m of [a, b]) Object.assign(m, { body: 9, maxBody: 9, mind: 2 });
  return { s, h, a, b };
}

describe('spells', () => {
  it('chain lightning jumps from its target to the nearest other foe, and no further than it can', () => {
    const { s, h, a, b } = hallOfTwo();
    const cast = { a: 'cast', spell: 'chain_lightning', target: a.id } as const;
    const struck = (r: ReturnType<typeof step>) => of(r.events, 'attack').map((e) => e.to.kind === 'monster' && e.to.id);
    const both = ok(s, cast);
    expect(struck(both)).toEqual([a.id, b.id]);
    for (const e of of(both.events, 'attack')) expect(e.atk).toHaveLength(spellDice(h, SPELLS.chain_lightning));
    [a.x, a.y] = [12, 7];
    [b.x, b.y] = [12 + SPELL_NUMBERS.chainJump, 7];
    expect(struck(ok(s, cast))).toEqual([a.id, b.id]);
    // the target is struck even with nobody to jump to
    b.alive = false;
    expect(struck(ok(s, cast))).toEqual([a.id]);
  });

  it('are previewed as they are cast', () => {
    const { s, h, a } = hallOfTwo();
    const lance = previewSpell(s, 'arcanist', 'rime_lance', a.id);
    const attack = of(ok(s, { a: 'cast', spell: 'rime_lance', target: a.id }).events, 'attack')[0];
    expect(lance).toMatchObject({ atkDice: attack.atk.length, defDice: attack.def.length, pierce: SPELLS.rime_lance.pierce });
    expect(lance).toMatchObject(attackOdds(spellDice(h, SPELLS.rime_lance), a.def, a.body, 1));
    // a foe of Mind 2 shakes a binding off when either die is one of two faces in six
    expect(previewSpell(s, 'arcanist', 'frostbind', a.id)!.landChance).toBeCloseTo((4 / 6) ** 2);
    expect(previewSpell(s, 'arcanist', 'mending_bloom', a.id)).toBeNull();
  });
});

describe('traps and treasure', () => {
  it('a found trap is disarmed with a kit, by the runecrafter without; not twice, nor from afar', () => {
    const s = sandbox();
    const trap = s.traps[0];
    const act = { a: 'disarm', trap: trap.id } as const;
    const h = place(s, 'ranger', trap.x, trap.y + 1);
    h.trapKits = 1;
    expect(step(s, act).error).toBe('err.cannotDisarm');
    trap.found = true;
    const r = ok(s, act);
    expect(of(r.events, 'disarm')).toEqual([{ t: 'disarm', hero: 'ranger', trap: trap.id, kit: true }]);
    expect(r.state.traps[0].spent).toBe(true);
    expect(hero(r.state, 'ranger')).toMatchObject({ trapKits: 0, turn: { acted: true } });
    h.trapKits = 0;
    expect(step(s, act).error).toBe('err.cannotDisarm');
    h.y += 40;
    place(s, 'runesmith', trap.x, trap.y + 1).trapKits = 0;
    expect(of(ok(s, act).events, 'disarm')[0].kit).toBe(false);
    hero(s, 'runesmith').y += 1;
    expect(step(s, act).error).toBe('err.cannotDisarm');
  });

  it('the treasure deck is shuffled anew when it runs out', () => {
    const s = sandbox();
    place(s, 'sellsword', 12, 3);
    s.deck = [];
    const r = ok(s, { a: 'searchTreasure' });
    expect(r.state.deck).toHaveLength(CARDS.length - 1);
    expect(new Set(r.state.deck).size).toBe(CARDS.length - 1);
  });
});

describe('the ground that falls', () => {
  it('takes bones for good, and throws a hero to free ground, hurt', () => {
    const s = sandbox(FALLINGHALL);
    const b = boardOfState(s);
    s.collapse = { from: s.round };
    const [x, y] = FALLINGHALL.exit!;
    const m = s.monsters.find((o) => !o.boss)!;
    const bare = (tx: number, ty: number) => b.region[tile(s, tx, ty)] >= 0 && !b.solid[tile(s, tx, ty)] && !s.terrain[tile(s, tx, ty)];
    const free = Array.from({ length: b.w * b.h }, (_, i) => [i % b.w, Math.floor(i / b.w)]).filter(([tx, ty]) => bare(tx, ty) && Math.abs(tx - x) + Math.abs(ty - y) > 6 && !s.pieces.some((p) => p.x === tx && p.y === ty));
    const [grave, stand] = [free[0], free.at(-1)!];
    s.bones = [{ id: m.id, x: grave[0], y: grave[1] }];
    s.cracks = [tile(s, grave[0], grave[1]), tile(s, stand[0], stand[1])];
    const h = place(s, 'sellsword', stand[0], stand[1]);
    const body = h.body;
    const ctx = ctxOf(s);
    collapseRound(ctx);
    expect(s.bones).toEqual([]);
    expect(of(ctx.ev, 'tumble')).toEqual([{ t: 'tumble', hero: 'sellsword', x: h.x, y: h.y }]);
    expect([h.x, h.y]).not.toEqual(stand);
    expect(h.body).toBe(body - 2);
    expect(b.solid[tile(s, h.x, h.y)]).toBe(0);
  });
});

describe('the camp', () => {
  it('refuses what a hero cannot pay for or has not, and returns the campaign it was given', () => {
    const c = newCampaign();
    const h = c.party[0];
    h.gold = WOUND_HEAL_COST;
    expect(healWound(c, h.cls)).toBe(c);
    expect(healWound({ ...c, party: [{ ...h, wounds: 1 }] }, h.cls).party[0]).toEqual({ ...h, gold: 0 });
    expect(healWound({ ...c, party: [{ ...h, gold: 9999, wounds: 2 }] }, h.cls).party[0].wounds).toBe(1);
    expect(forgeUpgrade(c, 'arcanist', 'weaponRune')).toBe(c);
    for (const n of [0, -5, NaN]) expect(transferGold(c, 'sellsword', 'ranger', n)).toBe(c);
    expect(transferGold(c, 'sellsword', 'sellsword', 5)).toBe(c);
    expect(transferGold(c, 'sellsword', 'ranger', 1e6).party[0].gold).toBe(0);
    expect(setHeroSchools(c, 'sellsword', ['ember'])).toBe(c);
    expect(setHeroSchools(c, 'arcanist', ['ember', 'ember', 'ember'])).toBe(c);
  });
});

describe('a story game', () => {
  it('gives its heroes the Body and the draught it promises', () => {
    const s = createGame(THRONE, freshParty(), 1, { difficulty: 'story' });
    const plain = createGame(THRONE, freshParty(), 1);
    s.heroes.forEach((h, i) => {
      expect(h.maxBody).toBe(plain.heroes[i].maxBody + DIFFICULTY_DEFS.story.heroBodyBonus);
      expect(h.draughts).toBe(Math.max(1, plain.heroes[i].draughts));
    });
  });
});

describe('the validator says what is wrong', () => {
  const bad: Array<[string, (q: QuestDef) => void, RegExp]> = [
    ['a short row', (q) => (q.map[3] = q.map[3].slice(1)), /row 3 has width 16, expected 17/],
    ['no such setting', (q) => (q.biome = 'moon' as never), /unknown biome moon/],
    ['a room in two pieces', (q) => (q.map[8] = '#########.######A'), /room A is split in pieces/],
    ['no theme', (q) => delete q.themes.B, /room B has no theme/],
    ['a door in the rock', (q) => q.doors.push({ x: 0, y: 0, d: 'E' }), /door 4 .* is not between two floor tiles/],
    ['a door inside a room', (q) => q.doors.push({ x: 1, y: 2, d: 'E' }), /door 4 .* is inside one region/],
    ['the same door from both sides', (q) => q.doors.push({ x: 5, y: 2, d: 'W' }), /two doors on edge/],
    ['three to start', (q) => q.start.pop(), /needs 4 start tiles/],
    ['unknown ground', (q) => q.terrain!.push({ type: 'lava' as never, x: 11, y: 7 }), /unknown terrain lava/],
    ['a bridge as ground', (q) => q.terrain!.push({ type: 'bridge', x: 11, y: 7 }), /from a bridge piece only/],
    ['a relic nowhere', (q) => (q.objective = { kind: 'retrieve', relic: 'crown' }), /relic chest missing/],
    ['nobody to rescue', (q) => (q.objective = { kind: 'rescue' }), /rescue needs a companion/],
    ['nothing to seal', (q) => (q.objective = { kind: 'seal' }), /seal needs altars/],
    ['a lock without its key', (q) => (q.doors[2].lock = 'bone'), /key/],
    ['a key without its lock', (q) => (q.keys = [{ key: 'bone', x: 11, y: 7 }]), /opens no door/],
    ['a key without a lock on a foe', (q) => (q.monsters[2].key = 'bone'), /a monster carries opens no door/],
    ['a key without a lock in a chest', (q) => (q.chests[0].key = 'bone'), /in a chest opens no door/],
    ['a stuck portcullis', (q) => Object.assign(q.doors[2], { stuck: true, portcullis: true }), /stuck door d3 is also/],
    ['a door of no strength', (q) => Object.assign(q.doors[2], { stuck: true, toughness: 0 }), /door d3 has toughness 0/],
    ['an illusory wall in plain sight', (q) => (q.doors[2].illusory = true), /illusory wall d3 is not secret/],
    ['a seal without a switch', (q) => (q.doors[2].rune = true), /sealed door d3 has 0 switches/],
    ['a switch without a seal', (q) => q.pieces!.push({ type: 'runestone', x: 11, y: 7, door: 'd1' }), /opens no sealed door/],
    ['a lever without a portcullis', (q) => q.pieces!.push({ type: 'lever', x: 11, y: 7, door: 'd1' }), /works no portcullis/],
    ['a portcullis without a lever', (q) => (q.doors[2].portcullis = true), /portcullis d3 has 0 levers/],
    ['gear in a chest’s belt items', (q) => (q.chests[0].items = ['helm' as never]), /holds an unknown item helm/],
    ['half a coin', (q) => (q.chests[0].gold = 0.5), /holds 0.5 gold/],
    ['a trap that heals', (q) => (q.chests[0].trap = -1), /has a trap of -1/],
    ['no such prize', (q) => (q.prize = 'crown' as never), /unknown prize crown/],
    ['a barrel on a table', (q) => q.pieces!.push({ type: 'barrel', x: 11, y: 1 }), /overlaps furniture/],
  ];
  it('nothing, for the quest they are made from', () => expect(validateQuest(ASHGATE)).toEqual([]));
  it.each(bad)('%s', (_what, spoil, says) => {
    const q = structuredClone(ASHGATE);
    spoil(q);
    expect(validateQuest(q).join('\n')).toMatch(says);
  });
});
