// Mana: what spells cost, how it comes back, the potions, and what the player is told.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { consumableTable } from '../src/content/chests';
import { HEROES } from '../src/content/heroes';
import { BELT_NUMBERS } from '../src/content/items';
import { MANA, SPELLS } from '../src/content/spells';
import { TRADERS } from '../src/content/traders';
import { maxMana, roundsToCast } from '../src/engine/mana';
import { beltTargets, canUse } from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { heroSpells, spellTargets } from '../src/engine/spells';
import { createGame, freshParty } from '../src/engine/state';
import type { GameState } from '../src/engine/types';
import { mendGame, soundGame } from '../src/game/saveCheck';
import { setLang } from '../src/i18n';
import { ActionBar } from '../src/ui/hud/ActionBar';
import { coachTip } from '../src/ui/hud/Coach';
import { whyNotCast } from '../src/ui/hud/Mana';
import { ASHGATE } from './fixtures/quests';
import { calm, endRound, hero, of, ok, place, revive } from './helpers';

beforeAll(() => setLang('en'));

/** The arcanist and the sellsword side by side, a tough goblin in sight. */
function hall() {
  const s = calm();
  const h = place(s, 'arcanist', 11, 7);
  Object.assign(revive(s, 'm1', 14, 7), { body: 40, maxBody: 40 });
  return { s, h, near: Object.assign(hero(s, 'sellsword'), { x: 11, y: 8 }) };
}

describe('the pool', () => {
  it('is the caster’s Mind, full as a quest starts; the others have none', () => {
    for (const h of createGame(ASHGATE, freshParty(), 1).heroes) {
      expect(maxMana(h)).toBe(h.schools.length ? HEROES[h.cls].mind : 0);
      expect(h.mana).toBe(maxMana(h));
    }
  });

  it('every spell can be paid for by any caster, and is cast again while there is mana', () => {
    for (const sp of Object.values(SPELLS)) expect(sp.mana, sp.id).toBeLessThanOrEqual(HEROES.ranger.mind);
    const { s } = hall();
    const cast = { a: 'cast', spell: 'cinder_bolt', target: 'm1' } as const;
    let t = ok(s, cast).state;
    for (let left = maxMana(hero(s, 'arcanist')) - SPELLS.cinder_bolt.mana; ; left -= SPELLS.cinder_bolt.mana) {
      expect(hero(t, 'arcanist').mana).toBe(left);
      hero(t, 'arcanist').turn.acted = false;
      if (left < SPELLS.cinder_bolt.mana) break;
      t = ok(t, cast).state;
    }
    expect(step(t, cast).error).toBe('err.noMana');
  });

  it('comes back a little every round, never past the most; a chill leaves it alone', () => {
    const { s, h } = hall();
    s.monsters.forEach((m) => (m.alive = false));
    h.mana = maxMana(h) - 1 - MANA.perRound;
    h.mind = 1;
    let t = endRound(s).state;
    expect(hero(t, 'arcanist').mana).toBe(maxMana(h) - 1);
    t = endRound(endRound(t).state).state;
    expect(hero(t, 'arcanist').mana).toBe(maxMana(h));
  });
});

describe('healing spells', () => {
  it('are refused while nobody needs them', () => {
    const { s, h, near } = hall();
    h.schools = ['grove'];
    h.spells = { grove: ['mending_bloom', 'renewal', 'purify'] };
    for (const sp of heroSpells(h)) expect(spellTargets(s, h, sp.id), sp.id).toEqual([]);
    near.ails = { poison: { n: 1, left: 2 } };
    expect(spellTargets(s, h, 'purify')).toEqual(['sellsword']);
    expect(spellTargets(s, h, 'mending_bloom')).toEqual([]);
    near.body -= 1;
    expect(spellTargets(s, h, 'mending_bloom')).toEqual(['sellsword']);
    expect(spellTargets(s, h, 'renewal')).toEqual(['arcanist']);
  });
});

describe('the potions', () => {
  it('a vial and an elixir give mana back without using the action', () => {
    const { s, h } = hall();
    h.belt = { mana_vial: 1, mana_elixir: 1 };
    expect(canUse(s, h, 'mana_vial')).toBe('err.noTarget');
    h.mana = 0;
    h.turn.acted = true;
    const r = ok(s, { a: 'use', item: 'mana_vial', target: 'arcanist' });
    expect(of(r.events, 'mana')).toEqual([{ t: 'mana', to: 'arcanist', amount: BELT_NUMBERS.vialMana }]);
    const t = ok(r.state, { a: 'use', item: 'mana_elixir', target: 'arcanist' }).state;
    expect(hero(t, 'arcanist')).toMatchObject({ mana: maxMana(h), belt: { mana_vial: 0, mana_elixir: 0 } });
    expect(hero(ok(s, { a: 'use', item: 'mana_elixir', target: 'arcanist' }).state, 'arcanist').turn.acted).toBe(true);
  });

  it('one who knows no magic hands it to a caster next to them, and keeps their action', () => {
    const { s, h, near } = hall();
    near.belt = { mana_vial: 1 };
    h.mana = 1;
    s.active = 'sellsword';
    expect(beltTargets(s, near, 'mana_vial')).toEqual(['arcanist']);
    const t = ok(s, { a: 'use', item: 'mana_vial', target: 'arcanist' }).state;
    expect(hero(t, 'arcanist').mana).toBe(1 + BELT_NUMBERS.vialMana);
    expect(hero(t, 'sellsword').turn.acted).toBe(false);
    [near.x, near.y] = [11, 9];
    expect(beltTargets(s, near, 'mana_vial')).toEqual([]);
  });

  it('are sold and found, and an arcanist sets out with a vial', () => {
    expect(TRADERS.apothecary.items).toEqual(expect.arrayContaining(['mana_vial', 'mana_elixir']));
    expect(TRADERS.peddler.items).toContain('mana_vial');
    expect(consumableTable(0).map(([id]) => id)).toContain('mana_vial');
    expect(consumableTable(3).map(([id]) => id)).toContain('mana_elixir');
    expect(freshParty().find((h) => h.cls === 'arcanist')!.belt).toEqual({ mana_vial: 1 });
  });
});

describe('what the player is told', () => {
  const no = () => {};
  const bar = (s: GameState, o: object) => renderToStaticMarkup(createElement(ActionBar, { state: s, busy: false, foes: false, mode: null, targets: [], onAct: no, onCast: no, onBelt: no, onCancel: no, onConfirm: no, onRefused: no, menu: null, setMenu: no, ...o }));

  it('why a spell cannot be cast, and when it can', () => {
    const { s, h } = hall();
    expect(whyNotCast(s, h, SPELLS.cinder_bolt)).toBeNull();
    h.mana = 1;
    expect(roundsToCast(h, 'cinder_bolt')).toBe(2);
    expect(whyNotCast(s, h, SPELLS.cinder_bolt)).toBe('Needs 3 mana, you have 1. Ready in 2 rounds.');
    expect(bar(s, { menu: 'spells' })).toContain('Ready in 2 rounds.');
  });

  it('the spellbook opens after acting; a spell picked shows its text and a button when it has one target', () => {
    const { s, h } = hall();
    h.turn.acted = true;
    const spells = /<button([^>]*aria-label="Spells[^>]*)>/.exec(bar(s, {}))![1];
    expect(spells).not.toContain('aria-disabled');
    h.turn.acted = false;
    const html = bar(s, { mode: { kind: 'spell', spell: 'rallying_blaze' }, targets: ['arcanist'] });
    expect(html).toContain('Rallying Blaze');
    expect(html).toMatch(/Cast<\/button>/);
    expect(bar(s, { mode: { kind: 'spell', spell: 'cinder_bolt' }, targets: ['m1'] })).toContain('Cast on ');
    expect(bar(s, { mode: { kind: 'spell', spell: 'cinder_bolt' }, targets: ['m1', 'm2'] })).not.toContain('Cast on ');
  });

  it('the tutorial names mana at the first foe a caster sees', () => {
    const { s } = hall();
    const c = { done: [], hidden: false };
    expect(coachTip(s, c)).toBe('spell');
    expect(coachTip(ok(s, { a: 'cast', spell: 'cinder_bolt', target: 'm1' }).state, c)).not.toBe('spell');
  });
});

it('a quest saved when each spell was cast once goes on, its casters full', () => {
  const s = createGame(ASHGATE, freshParty(), 1);
  const old = JSON.parse(JSON.stringify(s)) as GameState;
  for (const h of old.heroes) {
    delete (h as Partial<typeof h>).mana;
    Object.assign(h, { usedSpells: ['kindle'] });
  }
  expect(soundGame(old)).toBe(true);
  for (const h of mendGame(old).heroes) {
    expect(h.mana).toBe(maxMana(h));
    expect(h).not.toHaveProperty('usedSpells');
  }
});
