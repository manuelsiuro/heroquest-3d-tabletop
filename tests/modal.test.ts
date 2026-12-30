import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { arrowStep, inFieldOrDialog, inFieldOrModal } from '../src/ui/components/hooks';
import { closesOn, Modal, tabStops } from '../src/ui/components/Modal';
import { rem, uiScale } from '../src/ui/forge/rem';
import { KEYS } from '../src/ui/hud/keys';

// the menu screens let taps through to the 3D stage, and that is inherited
it('a dialog takes taps whatever screen it opens over', () => {
  const html = renderToStaticMarkup(createElement(Modal, { title: 'x', children: null }));
  expect(/^<div class="([^"]*)"/.exec(html)![1].split(' ')).toContain('pointer-events-auto');
});

it('the key that opens the map or the bag closes it, pressed again and alone', () => {
  const press = (code: string, more = {}) => ({ code, repeat: false, metaKey: false, ctrlKey: false, altKey: false, ...more });
  for (const [key] of [KEYS.map, KEYS.inventory]) {
    expect(closesOn(press(key), key)).toBe(true);
    expect(closesOn(press('KeyZ'), key)).toBe(false);
    for (const held of ['repeat', 'metaKey', 'ctrlKey', 'altKey']) expect(closesOn(press(key, { [held]: true }), key), held).toBe(false);
  }
  // most dialogs have no key of their own
  expect(closesOn(press('KeyM'))).toBe(false);
});

afterEach(() => vi.unstubAllGlobals());

it('a key pressed with a dialog open is not the screen’s, wherever the focus went', () => {
  let open = false;
  class El {
    constructor(private inside: string) {}
    closest = (of: string) => (of.split(',').includes(this.inside) ? this : null);
  }
  vi.stubGlobal('HTMLElement', El);
  vi.stubGlobal('document', { querySelector: () => (open ? {} : null) });
  const press = (inside: string) => inFieldOrDialog({ target: new El(inside) } as unknown as KeyboardEvent);
  expect(press('body')).toBe(false);
  for (const field of ['input', 'textarea', 'select']) expect(press(field), field).toBe(true);
  // (a click on the dialog's plain text leaves the focus on the page itself)
  open = true;
  expect(press('body')).toBe(true);
});

it('a question to the player leaves the keys to the board, not to the other screens', () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('document', { querySelector: (of: string) => (of.includes(':not([data-ask])') ? null : {}) });
  const e = { target: null } as unknown as KeyboardEvent;
  expect([inFieldOrModal(e), inFieldOrDialog(e)]).toEqual([false, true]);
});

it('Tab goes round what can be seen in a dialog, never to what is put away', () => {
  const el = (name: string, seen = true, tabIndex = 0) => ({ name, tabIndex, getClientRects: () => (seen ? [{}] : []) });
  const box = { querySelectorAll: () => [el('close'), el('found'), el('panel', true, -1), el('sifted out', false)] };
  expect(tabStops(box as unknown as ParentNode).map((x) => (x as unknown as { name: string }).name)).toEqual(['close', 'found']);
});

it('arrows go on and back along a list', () => {
  expect(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Enter'].map(arrowStep)).toEqual([1, 1, -1, -1, 0]);
});

it('sizes drawn at 16px follow the root font', () => {
  expect([rem(16), rem(24), rem(0)]).toEqual(['1rem', '1.5rem', '0rem']);
  const root = (fontSize: string) => {
    vi.stubGlobal('document', { documentElement: {} });
    vi.stubGlobal('getComputedStyle', () => ({ fontSize }));
  };
  root('20px');
  expect(uiScale()).toBe(1.25);
  root('');
  expect(uiScale()).toBe(1);
});
