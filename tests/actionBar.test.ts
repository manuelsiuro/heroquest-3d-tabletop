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
import { ASHGATE } from './fixtures/quests';

const no = () => {};
const row = (s: GameState, o: { busy?: boolean; foes?: boolean; canUndo?: boolean } = {}) => {
  const html = renderToStaticMarkup(
    createElement(ActionBar, { state: s, busy: false, foes: false, mode: null, onAct: no, onCast: no, onBelt: no, onCancel: no, onRefused: no, menu: null, setMenu: no, ...o })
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
      for (const k of ['err.rolled', 'err.acted', 'err.noTarget', 'err.skillUsed']) expect(hasKey(k), k).toBe(true);
    }
    setLang('en');
  });
});

it('a question over the bar leaves the board its keys', () => {
  const html = renderToStaticMarkup(createElement(ConfirmBar, { text: 'x', yes: 'y', no: 'n', alert: true, onYes: no, onNo: no }));
  expect(html).toContain('data-ask');
});
