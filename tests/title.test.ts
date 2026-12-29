// The title menu: the ways to play that need a campaign are shown locked until there is one.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { newCampaign } from '../src/engine/campaign';
import { LANGS, setLang, t } from '../src/i18n';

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
