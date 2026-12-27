// Each class's skill, once a quest, and the shrine that gives it back.
import { ROOM } from '../src/content/events';
import { describe, expect, it } from 'vitest';
import { SKILL } from '../src/content/skills';
import { SPELL_NUMBERS } from '../src/content/spells';
import { boardOfState, canUseSkill } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { skillTargets } from '../src/engine/skills';
import { calm, endRound, hero, of, ok, place, revive } from './helpers';

describe('the martial skills and the shrine', () => {
  it('sellsword battle_cry is free, once per quest, grants kindle and ward', () => {
    const s = calm();
    const h = hero(s, 'sellsword');
    expect(canUseSkill(s, h)).toBe(true);
    const r = ok(s, { a: 'skill' });
    const after = hero(r.state, 'sellsword');
    expect(after.usedSkill).toBe(true);
    expect(after.kindled).toBe(true);
    expect(after.ward).toBeGreaterThanOrEqual(1);
    expect(after.turn.acted).toBe(false);
    expect(canUseSkill(r.state, after)).toBe(false);
    expect(of(r.events, 'skill')).toEqual([{ t: 'skill', hero: 'sellsword', skill: 'battle_cry' }]);
    expect(of(r.events, 'buff')).toContainEqual({ t: 'buff', to: 'sellsword', buff: 'kindle', amount: SPELL_NUMBERS.kindleDice });
    expect(step(r.state, { a: 'skill' }).error).toBeTruthy();
  });

  it('runesmith rune_aegis wards adjacent allies and clears webs', () => {
    const s = calm();
    s.active = 'runesmith';
    place(s, 'runesmith', 3, 2);
    place(s, 'sellsword', 4, 2).webbed = s.round;
    place(s, 'arcanist', 9, 2).webbed = s.round;
    s.active = 'runesmith';
    const r = ok(s, { a: 'skill' });
    expect(hero(r.state, 'runesmith').ward).toBeGreaterThanOrEqual(2);
    expect(hero(r.state, 'sellsword').ward).toBeGreaterThanOrEqual(2);
    expect(hero(r.state, 'sellsword').webbed).toBeUndefined();
    // far ally untouched
    expect(hero(r.state, 'arcanist').webbed).toBe(s.round);
  });

  it('a shrine gives a caster mana, or resets usedSkill', () => {
    const s = calm();
    s.props.push({ id: 'shrine_t', type: 'shrine', x: 4, y: 2, sealed: false });
    s.active = 'arcanist';
    place(s, 'arcanist', 3, 2);
    hero(s, 'arcanist').mana = 1;
    const r1 = ok(s, { a: 'interact', id: 'shrine_t' });
    expect(hero(r1.state, 'arcanist').mana).toBe(1 + ROOM.shrineMana);
    expect(of(r1.events, 'pray')[0]).toMatchObject({ mana: ROOM.shrineMana });

    const s2 = calm();
    s2.props.push({ id: 'shrine_t', type: 'shrine', x: 4, y: 2, sealed: false });
    place(s2, 'sellsword', 3, 2).usedSkill = true;
    const r2 = ok(s2, { a: 'interact', id: 'shrine_t' });
    expect(hero(r2.state, 'sellsword').usedSkill).toBe(false);
    expect(of(r2.events, 'pray')[0].restored).toBe('skill');
  });
});

describe('the other classes’ skills', () => {
  it('a pinned foe stays on its tile, and is free again later', () => {
    let s = calm();
    const m = revive(s, s.monsters[0].id, 3, 4);
    Object.assign(m, { body: 9, maxBody: 9 });
    place(s, 'ranger', 2, 2);
    const from = [m.x, m.y];
    expect(skillTargets(s, hero(s, 'ranger'))).toContain(m.id);
    s = ok(s, { a: 'skill', target: m.id }).state;
    const at = () => s.monsters.find((x) => x.id === m.id)!;
    expect(at().body).toBe(9 - SKILL.pinDamage);
    expect(step(s, { a: 'skill', target: m.id }).error).toBeDefined();
    for (const [k, h] of s.heroes.entries()) [h.x, h.y] = [1 + (k % 2), 1 + (k >> 1)];
    for (let k = 0; k < SKILL.pinRounds; k++) {
      s = endRound(s).state;
      expect([at().x, at().y]).toEqual(from);
    }
  });

  it('Ash Step leaves the arcanist on a free tile in sight, warded', () => {
    const s = calm();
    const h = place(s, 'arcanist', 1, 1);
    const [t] = skillTargets(s, h).slice(-1).map(Number);
    const { w } = boardOfState(s);
    const r = ok(s, { a: 'skill', x: t % w, y: Math.floor(t / w) });
    expect(hero(r.state, 'arcanist')).toMatchObject({ x: t % w, y: Math.floor(t / w), ward: SKILL.stepWard, usedSkill: true });
    expect(hero(r.state, 'arcanist').turn.acted).toBe(false);
  });
});
