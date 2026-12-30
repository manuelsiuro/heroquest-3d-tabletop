// Help: every page is short with its lists folded, says every number, and the search finds a word
// however it is typed.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it } from 'vitest';
import { LANGS, setLang, t } from '../src/i18n';
import { inQuery } from '../src/lib/words';
import { heroButtons } from '../src/ui/hud/heroButtons';
import { KEYS } from '../src/ui/hud/keys';
import { PAGES } from '../src/ui/screens/help/pages';
import { Searching } from '../src/ui/screens/help/parts';
import { sandbox } from './helpers';

const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const page = (k: keyof typeof PAGES, unfolded = false) => words(renderToStaticMarkup(createElement(Searching, { value: unfolded }, createElement(PAGES[k]))));

describe('Help', () => {
  afterAll(() => setLang('en'));
  const ids = Object.keys(PAGES) as Array<keyof typeof PAGES>;

  it.each(LANGS)('has pages of a few phone screens, whole, in %s', (lang) => {
    setLang(lang);
    for (const k of ids) {
      expect(page(k).split(' ').length, k).toBeLessThan(620);
      for (const text of [page(k), page(k, true)]) expect(text, k).not.toMatch(/\{\w+\}|\bhelp\.\w+/);
    }
  });

  it('lists the key of every button of the action bar', () => {
    setLang('en');
    expect(page('controls')).toContain(t('help.key.undo'));
    const listed = new Set<string>(Object.values(KEYS).flat());
    const s = sandbox();
    for (const canUndo of [false, true]) for (const b of heroButtons(s, s.heroes[0], canUndo)) expect(b.code === undefined || listed.has(b.code), b.id).toBe(true);
  });

  it('is searched without accents or capitals, by any of the words', () => {
    setLang('fr');
    const sentence = page('heroes', true);
    expect(inQuery('Le cœur de la Forgeronne s’éveille', 'EVEILLE coeur')).toBe(true);
    expect(inQuery('Le cœur de la Forgeronne', 'forgerons')).toBe(false);
    expect(inQuery(sentence, 'ivresse')).toBe(true);
  });
});
