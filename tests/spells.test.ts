// The spells: which ones a hero carries, and what the eight of 0.15 do.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { carriedSpells, SCHOOLS, SPELL_NUMBERS, SPELLS, SPELLS_CARRIED, spellsOfSchool } from '../src/content/spells';
import { finishQuest, newCampaign, setCarriedSpells, setHeroSchools } from '../src/engine/campaign';
import { heroSpells, spellTargets } from '../src/engine/spells';
import { boardOfState, onBoard, terrainAt } from '../src/engine/queries';
import { heroStatParts } from '../src/engine/stats';
import { step } from '../src/engine/reducer';
import { createGame } from '../src/engine/state';
import type { SpellId } from '../src/engine/types';
import { ASHGATE } from './fixtures/quests';
import { endRound, hero, of, ok, place, revive, sandbox, tile } from './helpers';

/** Room C of the tutorial, empty but for the arcanist (who carries `spell`) and two goblins. */
function hall(spell: SpellId) {
  const s = sandbox(ASHGATE, 1, { quietEvents: true });
  const h = place(s, 'arcanist', 11, 7);
  // a leap or a drag never opens a room
  s.entered.push(boardOfState(s).region[tile(s, 11, 7)]);
  for (const o of s.heroes) if (o !== h) o.escaped = true;
  const { school } = SPELLS[spell];
  h.schools = [school];
  h.spells = { [school]: [spell, ...spellsOfSchool(school).map((x) => x.id).filter((id) => id !== spell)].slice(0, SPELLS_CARRIED) };
  const [a, b] = [revive(s, 'm1', 13, 7), revive(s, 'm2', 13, 8)];
  for (const m of [a, b]) Object.assign(m, { body: 5, maxBody: 5, mind: 0, def: 3 });
  return { s, h, a, b };
}
const foe = (s: ReturnType<typeof sandbox>, id: string) => s.monsters.find((m) => m.id === id)!;

describe('the spells a hero carries', () => {
  it('every school has five, with their pictures; a hero carries the first three until told otherwise', () => {
    for (const sc of SCHOOLS) {
      expect(spellsOfSchool(sc)).toHaveLength(5);
      expect(carriedSpells({}, sc)).toEqual(spellsOfSchool(sc).slice(0, SPELLS_CARRIED));
    }
    for (const id of Object.keys(SPELLS)) expect(existsSync(`public/spells/${id}.webp`), id).toBe(true);
  });

  it('a full choice is kept, anything else refused; it outlives a change of school and a quest', () => {
    const at = (c: ReturnType<typeof newCampaign>) => c.party.find((h) => h.cls === 'arcanist')!;
    const pick: SpellId[] = ['coalfield', 'cinder_bolt', 'rallying_blaze'];
    let c = setCarriedSpells(newCampaign(), 'arcanist', 'ember', pick);
    expect(carriedSpells(at(c), 'ember').map((x) => x.id).sort()).toEqual([...pick].sort());
    for (const bad of [pick.slice(1), [...pick, 'kindle'], ['cinder_bolt', 'kindle', 'gale'], ['kindle', 'kindle', 'kindle']] as SpellId[][])
      expect(setCarriedSpells(c, 'arcanist', 'ember', bad)).toBe(c);
    c = setHeroSchools(setHeroSchools(c, 'arcanist', ['storm', 'grove']), 'arcanist', ['ember', 'frost']);
    const end = createGame(ASHGATE, c.party, 1);
    expect(heroSpells(hero(end, 'arcanist')).map((x) => x.id)).toEqual(expect.arrayContaining(pick));
    // chosen at the camp while the quest waited: the later word stands
    const later = setCarriedSpells(c, 'arcanist', 'ember', ['cinder_bolt', 'ember_burst', 'kindle']);
    end.phase = 'won';
    expect(at(finishQuest(later, end, 100)).spells!.ember).toEqual(['cinder_bolt', 'ember_burst', 'kindle']);
    // a save that names a spell unknown today falls back on the first three
    expect(carriedSpells({ spells: { ember: ['cinder_bolt', 'kindle', 'gone' as SpellId] } }, 'ember')).toEqual(spellsOfSchool('ember').slice(0, SPELLS_CARRIED));
  });

  it('a spell left behind cannot be cast', () => {
    const { s, h, a } = hall('coalfield');
    h.spells = {};
    expect(step(s, { a: 'cast', spell: 'coalfield', x: a.x, y: a.y }).error).toBe('err.unknownSpell');
  });
});

describe('the eight spells', () => {
  it('Coalfield burns who stands there, holds the foes off, and goes cold after the next round', () => {
    const { s, h, a, b } = hall('coalfield');
    [b.x, b.y] = [16, 8];
    let r = ok(s, { a: 'cast', spell: 'coalfield', x: 13, y: 7 });
    expect(foe(r.state, a.id).body).toBe(4);
    expect(foe(r.state, b.id).body).toBe(5);
    expect(terrainAt(r.state, 13, 7)).toBe('embers');
    expect(terrainAt(r.state, h.x, h.y)).toBeNull();
    r = { ...r, ...endRound(r.state) };
    expect(terrainAt(r.state, 13, 7)).toBe('embers');
    r = { ...r, ...endRound(r.state) };
    expect(terrainAt(r.state, 13, 7)).toBeNull();
    expect(r.state.coals).toBeUndefined();
  });

  it('Coalfield leaves other ground alone, and two fields over one tile burn as long as the later', () => {
    const { s } = hall('coalfield');
    s.terrain[tile(s, 13, 7)] = 1;
    const { state } = ok(s, { a: 'cast', spell: 'coalfield', x: 13, y: 7 });
    expect(terrainAt(state, 13, 7)).toBe('water');
    state.coals!.push({ tiles: state.coals![0].tiles.slice(0, 1), until: state.round + 9 });
    const kept = state.coals![1].tiles[0];
    const later = endRound(endRound(state).state).state;
    expect(later.terrain[kept]).not.toBe(0);
    expect(later.coals).toHaveLength(1);
  });

  it('Rallying Blaze gives every hero in sight a die on the next attack', () => {
    const { s, h } = hall('rallying_blaze');
    const sword = hero(s, 'sellsword');
    Object.assign(sword, { escaped: false, x: 12, y: 7 });
    const { state } = ok(s, { a: 'cast', spell: 'rallying_blaze' });
    for (const o of state.heroes.filter(onBoard)) expect(o.might).toBe(SPELL_NUMBERS.rallyDice);
    expect(heroStatParts(hero(state, h.id)).attack).toContainEqual({ from: 'might', n: SPELL_NUMBERS.rallyDice });
  });

  it('Frost Wave holds every foe near whose Mind fails; with none near it cannot be cast', () => {
    const { s, h, a, b } = hall('frost_wave');
    b.mind = 60;
    const r = ok(s, { a: 'cast', spell: 'frost_wave' });
    expect(foe(r.state, a.id).frozen).toBe(true);
    expect(of(r.events, 'resist').map((e) => e.id)).toEqual([b.id]);
    expect(foe(r.state, b.id).frozen).toBe(false);
    a.x = b.x = 16;
    expect(spellTargets(s, h, 'frost_wave')).toEqual([]);
  });

  it('Brittle takes two defence dice for good, never below none, and not from a foe without any', () => {
    const { s, h, a, b } = hall('brittle');
    a.def = 1;
    b.def = 0;
    expect(foe(ok(s, { a: 'cast', spell: 'brittle', target: a.id }).state, a.id).def).toBe(0);
    expect(spellTargets(s, h, 'brittle')).toEqual([a.id]);
    a.def = 5;
    expect(foe(ok(s, { a: 'cast', spell: 'brittle', target: a.id }).state, a.id).def).toBe(3);
  });

  it('Tempest takes a Body from every foe within its reach, and no roll', () => {
    const { s, a, b } = hall('tempest');
    b.x = 15;
    const r = ok(s, { a: 'cast', spell: 'tempest' });
    expect([foe(r.state, a.id).body, foe(r.state, b.id).body]).toEqual([4, 5]);
    expect(of(r.events, 'attack')).toHaveLength(0);
  });

  it('Stormstep leaps to free ground in sight, never onto a figure, a hazard or a trap; webs stay behind', () => {
    const { s, h, a } = hall('stormstep');
    const at = tile(s, 14, 7);
    expect(spellTargets(s, h, 'stormstep')).toContain(String(at));
    expect(spellTargets(s, h, 'stormstep')).not.toContain(String(tile(s, a.x, a.y)));
    h.webbed = s.round;
    const r = ok(s, { a: 'cast', spell: 'stormstep', x: 14, y: 7 });
    expect(hero(r.state, h.id)).toMatchObject({ x: 14, y: 7 });
    expect(hero(r.state, h.id).webbed).toBeUndefined();
    s.terrain[at] = 4;
    expect(terrainAt(s, 14, 7)).toBe('embers');
    expect(spellTargets(s, h, 'stormstep')).not.toContain(String(at));
    s.terrain[at] = 0;
    s.traps.push({ ...s.traps[0], id: 'tx', x: 14, y: 7, found: true, spent: false });
    expect(spellTargets(s, h, 'stormstep')).not.toContain(String(at));
  });

  it('Bramble Lash drags its foe beside the caster, then strikes', () => {
    const { s, h, a } = hall('bramble_lash');
    a.x = 14;
    const r = ok(s, { a: 'cast', spell: 'bramble_lash', target: a.id });
    const [pushed] = of(r.events, 'pushed');
    expect(Math.abs(pushed.x - h.x) + Math.abs(pushed.y - h.y)).toBe(1);
    expect(of(r.events, 'attack')[0].atk).toHaveLength(SPELLS.bramble_lash.dice!);
  });

  it('Purify lifts every ailment and web, and heals', () => {
    const { s, h } = hall('purify');
    Object.assign(h, { body: 1, webbed: s.round, ails: { poison: { n: 1, left: 3 }, slow: { n: 1, left: 2 } } });
    const got = hero(ok(s, { a: 'cast', spell: 'purify', target: h.id }).state, h.id);
    expect(got).toMatchObject({ body: 3 });
    expect(got.ails).toBeUndefined();
    expect(got.webbed).toBeUndefined();
  });
});
