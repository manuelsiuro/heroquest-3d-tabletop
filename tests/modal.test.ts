import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { closesOn, Modal } from '../src/ui/components/Modal';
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
