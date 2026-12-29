// The title menu: the ways to play that need a campaign are shown locked until there is one.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { newCampaign } from '../src/engine/campaign';
import { LANGS, setLang, t } from '../src/i18n';
import { programsFor, programUrl } from '../src/lib/programs';

// (the install button listens to the window as soon as it is imported)
vi.stubGlobal('window', Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }), innerWidth: 1440, innerHeight: 810 }));
vi.stubGlobal('addEventListener', () => {});
const { Title } = await import('../src/ui/screens/Title');

const none = () => {};
const menu = (campaign: ReturnType<typeof newCampaign> | null) =>
  renderToStaticMarkup(
    createElement(Title, {
      campaign, slot: 0, onSelectSlot: none, onDeleteSlot: none, onContinue: none, onCampaign: none, onDelve: none,
      onVale: none, onCustom: none, onJournal: none, onDaily: none, onNew: none, onHelp: none, onSettings: none,
    })
  ).split('<button').slice(1);
const of = (buttons: string[], label: string) => buttons.find((b) => b.includes(`>${label.replace(/'/g, '&#x27;')}<`));

describe('the program that hosts a table', () => {
  it('is fetched from the releases beside the site, and from nowhere else', () => {
    expect(programUrl('mac-x64', { hostname: 'someone.github.io', pathname: '/their-game/' })).toBe('https://github.com/someone/their-game/releases/latest/download/ashen-vaults-mac-x64.zip');
    for (const [hostname, pathname] of [['localhost', '/'], ['someone.github.io', '/'], ['someone.github.io.example.com', '/x/']]) expect(programUrl('mac-x64', { hostname, pathname })).toBeNull();
  });

  it('is offered for the computer the page is on', () => {
    expect(programsFor('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150', 0)).toEqual(['windows-x64']);
    expect(programsFor('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 0)).toEqual(['mac-arm64', 'mac-x64']);
    expect(programsFor('Mozilla/5.0 (X11; Linux x86_64) Firefox/150', 0)).toEqual(['linux-x64']);
    for (const [agent, touches] of [['Mozilla/5.0 (Linux; Android 16) Chrome/150 Mobile', 5], ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0) Safari', 5], ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5]] as const) expect(programsFor(agent, touches)).toEqual([]);
  });
});

describe('Title menu', () => {
  afterAll(() => {
    setLang('en');
    vi.unstubAllGlobals();
  });

  it.each(LANGS)('shows every way to play, locked without a campaign, in %s', (lang) => {
    setLang(lang);
    for (const [campaign, locked] of [[null, true], [newCampaign(), false]] as const) {
      const buttons = menu(campaign);
      for (const key of ['region.vale.name', 'delve.title', 'daily.title'] as const) {
        const b = of(buttons, t(key));
        expect(b, key).toBeDefined();
        expect(b!.includes('aria-disabled="true"'), key).toBe(locked);
        expect(b!.includes(t('menu.locked')), key).toBe(locked);
      }
      expect(Boolean(of(buttons, t('menu.pressStart')))).toBe(locked);
      expect(Boolean(of(buttons, t('menu.campaign')))).toBe(!locked);
    }
  });
});
