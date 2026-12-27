// The quest's action row: what cannot be done now stays pressable and tells why, Undo stands in
// Roll's place, and the foes' turn is said on the bar.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasKey, LANGS, setLang } from '../src/i18n';
import { activeHero } from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import type { GameState } from '../src/engine/types';
import { ActionBar } from '../src/ui/hud/ActionBar';
import { ConfirmBar } from '../src/ui/hud/ConfirmBar';
import { advanceCoach, coachDone, coachTip, type CoachState } from '../src/ui/hud/Coach';
import { whyNothing } from '../src/ui/screens/game/pick';
import { ASHGATE } from './fixtures/quests';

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
