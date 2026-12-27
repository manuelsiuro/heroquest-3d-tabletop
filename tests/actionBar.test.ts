// The quest's action row: what cannot be done now stays pressable and tells why, Undo stands in
// Roll's place, and the foes' turn is said on the bar.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hasKey, LANGS, setLang, t } from '../src/i18n';
import { activeHero, adjacentDoors } from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import type { GameState } from '../src/engine/types';
import { ActionBar } from '../src/ui/hud/ActionBar';
import { ConfirmBar } from '../src/ui/hud/ConfirmBar';
import { advanceCoach, coachDone, coachTip, guardMoment, type CoachState } from '../src/ui/hud/Coach';
import { GroundTip } from '../src/ui/hud/GroundTip';
import { trapInWay } from '../src/engine/travel';
import { pickOutcome, whyNothing } from '../src/ui/screens/game/pick';
import { heroButtons } from '../src/ui/hud/heroButtons';
import { untried } from '../src/ui/camp/untried';
import { newCampaign } from '../src/engine/campaign';
import { questById } from '../src/content/quests';
import { ASHGATE } from './fixtures/quests';
import { calm, place, revive, tile, W } from './helpers';

const no = () => {};
const row = (s: GameState, o: { busy?: boolean; foes?: boolean; canUndo?: boolean } = {}) => {
  const html = renderToStaticMarkup(
    createElement(ActionBar, { state: s, busy: false, foes: false, mode: null, targets: [], onConfirm: no, onAct: no, onCast: no, onBelt: no, onCancel: no, onRefused: no, menu: null, setMenu: no, ...o })
  );
  const buttons = [...html.matchAll(/<button([^>]*)>/g)].map((m) => ({
    name: /aria-label="([^"(×]*)/.exec(m[1])![1].trim(),
    disabled: / disabled=""/.test(m[1]),
    greyed: /aria-disabled="true"/.test(m[1]),
  }));
  return { html, buttons, get: (name: string) => buttons.find((b) => b.name === name) };
};

describe('the action row', () => {
  beforeAll(() => setLang('en'));

  it('keeps an impossible action pressable, to say why', () => {
    const attack = row(createGame(ASHGATE, freshParty(), 1)).get('Attack')!;
    expect(attack).toMatchObject({ disabled: false, greyed: true });
  });

  it('puts Undo in the place of Roll, so nothing else moves', () => {
    const s = createGame(ASHGATE, freshParty(), 1);
    activeHero(s)!.turn.rolled = 5;
    const before = row(s).buttons.map((b) => b.name);
    const after = row(s, { canUndo: true }).buttons.map((b) => b.name);
    expect(after).toHaveLength(before.length);
    expect(after.slice(1)).toEqual(before.slice(1));
    expect(after[0]).not.toBe(before[0]);
  });

  it('is off, and says so, while the foes play', () => {
    const r = row(createGame(ASHGATE, freshParty(), 1), { busy: true, foes: true });
    expect(r.buttons.every((b) => b.disabled)).toBe(true);
    expect(r.html).toContain('The vaults stir');
  });

  it('has a reason in both languages for every refusal it names', () => {
    for (const lang of LANGS) {
      setLang(lang);
      for (const k of ['err.rolled', 'err.acted', 'err.noTarget', 'err.skillUsed', 'err.tooFar', 'err.noSteps']) expect(hasKey(k), k).toBe(true);
    }
    setLang('en');
  });
});

it('a question over the bar leaves the board its keys', () => {
  const html = renderToStaticMarkup(createElement(ConfirmBar, { text: 'x', yes: 'y', no: 'n', alert: true, onYes: no, onNo: no }));
  expect(html).toContain('data-ask');
});

it('a tap the board cannot answer says why', () => {
  const s = createGame(ASHGATE, freshParty(), 1);
  const h = activeHero(s)!;
  const far = 1 * 17 + 4;
  s.explored[far] = 1;
  expect(whyNothing(s, null, { tile: far } as never)).toBeNull(); // before the roll the board already answers
  h.turn.rolled = 5;
  h.turn.moveLeft = 1;
  expect(whyNothing(s, null, { tile: far } as never)).toBe('err.tooFar');
  h.turn.moveLeft = 0;
  expect(whyNothing(s, null, { tile: far } as never)).toBe('err.noSteps');
  expect(whyNothing(s, null, { tile: 0 } as never)).toBeNull(); // rock
  expect(whyNothing(s, null, { tile: far, figure: 'monster:x' } as never)).toBe('err.noTarget');
});

it('the tutorial shows how to look around on a touch screen, then how to walk, then the traps, then the stair', () => {
  const s = createGame(ASHGATE, freshParty(), 1);
  s.round = 3;
  s.doors[0].open = true;
  const seen = (c: CoachState, touch = false) => coachTip(s, c, touch);
  let c: CoachState = { done: ['roll', 'move', 'attack', 'end', 'tide', 'treasure'], hidden: false };
  s.monsters.forEach((m) => (m.alive = false));
  expect(seen(c)).toBe('travel');
  expect(seen(c, true)).toBe('look');
  c = coachDone(coachDone(c, 'look'), 'travel');
  expect(seen(c, true)).toBe('traps');
  c = advanceCoach(c, { t: 'trap', hero: 'sellsword', trap: 'spear', damage: 1 });
  expect(seen(c, true)).toBe('stair');
  expect(seen(advanceCoach(c, { t: 'phase', phase: 'enemies', round: 3 }), true)).toBeNull();
});

it('the tide has its two rounds of the tutorial, whatever is rolled meanwhile', () => {
  const s = createGame(ASHGATE, freshParty(), 1);
  s.monsters.forEach((m) => (m.alive = false));
  s.doors[0].open = true;
  const c: CoachState = { done: ['roll', 'move', 'attack', 'end', 'treasure'], hidden: false };
  for (const [round, rolled] of [[3, undefined], [3, 4], [4, undefined], [4, 2]] as const) {
    s.round = round;
    Object.assign(activeHero(s)!.turn, { rolled, moveLeft: rolled });
    expect(coachTip(s, c, true)).toBe('tide');
  }
  s.round = 5;
  expect(coachTip(s, c, true)).toBe('look');
});

describe('one button is lit at most', () => {
  const lit = (s: GameState) => heroButtons(s, activeHero(s)!, false).filter((b) => b.primary).map((b) => b.id);
  /** A closed door beside the hero. */
  const atDoor = () => {
    const s = calm();
    const h = activeHero(s)!;
    s.doors[0].open = false;
    const at = s.explored.findIndex((_, i) => (place(s, h.id, i % W(s), Math.floor(i / W(s))), adjacentDoors(s, h).length > 0));
    place(s, h.id, at % W(s), Math.floor(at / W(s)));
    return { s, h };
  };

  it('the roll before a door beside the hero, then the door', () => {
    const { s, h } = atDoor();
    expect(lit(s)).toEqual(['roll']);
    Object.assign(h.turn, { rolled: 4, moveLeft: 4 });
    expect(lit(s)).toEqual(['door']);
  });

  it('a foe in reach before both, and a friend on the ground before all', () => {
    const { s, h } = atDoor();
    revive(s, 'm1', h.x + 1, h.y);
    s.doors.forEach((d) => (d.open = true));
    expect(lit(s)).toEqual(['attack']);
    const friend = s.heroes.find((x) => x !== h)!;
    Object.assign(friend, { x: h.x - 1, y: h.y, body: 0, downed: 3 });
    expect(lit(s)).toEqual(['use']);
  });
});

describe('standing guard is suggested', () => {
  /** This hero, their steps walked, with a foe in sight and out of reach. */
  const facing = (cls: 'sellsword' | 'arcanist') => {
    const s = calm();
    s.active = cls;
    const h = activeHero(s)!;
    Object.assign(h.turn, { rolled: 3, moveLeft: 0 });
    revive(s, 'm1', h.x + 2, h.y + 1);
    return { s, h, lit: () => heroButtons(s, h, false).find((b) => b.id === 'guard')!.primary };
  };

  it('once the steps are walked, and not before', () => {
    const { s, h, lit } = facing('sellsword');
    expect(guardMoment(s)).toBe(true);
    expect(lit()).toBe(true);
    h.turn.moveLeft = 2;
    expect(lit()).toBeFalsy();
  });

  it('never in the place of a spell that can be cast, nor of a friend to help up', () => {
    expect(guardMoment(facing('arcanist').s)).toBe(false);
    const { s, h } = facing('sellsword');
    const friend = s.heroes.find((x) => x !== h)!;
    Object.assign(friend, { x: h.x + 1, y: h.y, body: 0, downed: 3 });
    expect(guardMoment(s)).toBe(false);
  });

  it('and its button comes with the first foe of the first quest', () => {
    const has = (s: GameState) => heroButtons(s, activeHero(s)!, false).some((b) => b.id === 'guard');
    const s = createGame(questById('ashgate'), freshParty(), 1);
    expect(has(s)).toBe(false);
    s.monsters[0].alive = false;
    expect(has(s)).toBe(true);
    expect(has(createGame(questById('lanterns'), freshParty(), 1))).toBe(true);
  });
});

it('a camp with nothing done yet shows the way in and no more', () => {
  const c = newCampaign();
  expect(untried(c)).toBe(true);
  expect(untried({ ...c, completed: ['ashgate'] })).toBe(false);
  expect(untried({ ...c, cycle: 2 })).toBe(false);
  expect(untried({ ...c, party: c.party.map((h) => ({ ...h, gold: 5 })) })).toBe(false);
});

describe('a found trap in the way', () => {
  /** Quest 1 walked up to its first trap in a corridor, with ground beyond it. */
  const before = () => {
    const s = calm();
    const w = W(s);
    const h = activeHero(s)!;
    // a trap no road goes round
    const trap = s.traps.find((x) => {
      s.traps.forEach((o) => (o.found = o === x));
      return s.explored.some((_, i) => trapInWay(s, h, i) === x && i !== x.y * w + x.x);
    })!;
    s.traps.forEach((x) => (x.found = x === trap));
    const beyond = s.explored.findIndex((_, i) => trapInWay(s, h, i) === trap && i !== trap.y * w + trap.x);
    return { s, h, trap, beyond };
  };

  it('is what the board tells of, before and after the roll, and who can disarm it', () => {
    const { s, h, trap, beyond } = before();
    for (const rolled of [undefined, 4]) {
      if (rolled) Object.assign(h.turn, { rolled, moveLeft: 1 });
      expect(pickOutcome(s, null, [], { tile: beyond } as never)).toBeNull();
      expect(whyNothing(s, null, { tile: beyond } as never)).toBe('err.trapWay.craft');
    }
    const smith = s.heroes.find((x) => x.cls === 'runesmith')!;
    smith.downed = 3;
    s.heroes.forEach((x) => (x.trapKits = 0));
    expect(whyNothing(s, null, { tile: beyond } as never)).toBe('err.trapWay.none');
    s.heroes[0].trapKits = 1;
    expect(whyNothing(s, null, { tile: beyond } as never)).toBe('err.trapWay.kit');
    trap.spent = true;
    expect(trapInWay(s, h, beyond)).toBeNull();
    expect(whyNothing(s, null, { tile: beyond } as never)).not.toMatch(/trapWay/);
  });

  it('is what the tutorial speaks of once one is found, until it is dealt with', () => {
    const { s, trap } = before();
    s.round = 5;
    const c: CoachState = { done: ['roll', 'move', 'attack', 'spell', 'end', 'tide', 'treasure', 'traps'], hidden: false };
    expect(coachTip(s, c)).toBe('disarm');
    s.heroes.forEach((x) => (x.trapKits = 0));
    s.heroes.find((x) => x.cls === 'runesmith')!.escaped = true;
    expect(coachTip(s, c)).toBe('disarmNone');
    expect(coachTip(s, advanceCoach(c, { t: 'disarm', hero: 'runesmith', trap: trap.id, kit: false }))).not.toMatch(/disarm/);
    trap.spent = true;
    expect(coachTip(s, c)).not.toMatch(/disarm/);
  });

  it('is told in both languages, with its name', () => {
    for (const lang of ['en', 'fr'] as const) {
      setLang(lang);
      for (const k of ['craft', 'kit', 'none']) expect(t(`err.trapWay.${k}`, { trap: 'X', hero: 'Y' })).toMatch(k === 'none' ? /X/ : /X.*Y/);
      for (const k of ['pit', 'spear', 'glyph']) expect(hasKey(`trap.${k}`)).toBe(true);
    }
    setLang('en');
  });
});

describe('a blow on a touch screen', () => {
  const s = calm();
  const h = activeHero(s)!;
  const foe = revive(s, s.monsters[0].id, h.x + 1, h.y);
  const html = (strike: boolean, touch = true) =>
    renderToStaticMarkup(createElement(GroundTip, { state: s, plans: [], onStrike: no, onDismiss: no, tip: { tile: tile(s, foe.x, foe.y), x: 0, y: 0, touch, ...(strike ? { strike: { a: 'attack' as const, target: foe.id } } : {}) } }));

  beforeAll(() => {
    setLang('en');
    vi.stubGlobal('window', { innerWidth: 360, innerHeight: 780 });
    vi.stubGlobal('document', {});
    vi.stubGlobal('getComputedStyle', () => ({ fontSize: '16px' }));
  });
  afterAll(() => void vi.unstubAllGlobals());

  it('shows the odds and a button before it is struck, and leaves the board its keys', () => {
    expect(html(true)).toContain('data-ask');
    expect(html(true)).toContain(t('hud.strike'));
    expect(html(true)).toMatch(/Kill \d+%/);
    expect(html(false)).not.toContain(t('hud.strike'));
  });

  it('offers no blow the hero cannot strike any more', () => {
    h.turn.acted = true;
    expect(html(true)).not.toContain(t('hud.strike'));
  });
});
