import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Modal } from '../src/ui/components/Modal';

// the menu screens let taps through to the 3D stage, and that is inherited
it('a dialog takes taps whatever screen it opens over', () => {
  const html = renderToStaticMarkup(createElement(Modal, { title: 'x', children: null }));
  expect(/^<div class="([^"]*)"/.exec(html)![1].split(' ')).toContain('pointer-events-auto');
});
