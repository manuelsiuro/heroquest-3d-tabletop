// Walks every screen, dialog and HUD state the player can reach and runs the layout audit on
// each, in whatever language and window size the game is in. Dev only: start it from the title
// screen with `await import('/dev/uiSweep.ts'); await __uiSweep()`. Buttons are found through
// the game's own translations, so the same sweep drives English and French.
// It plays the campaign forward (a won quest) and starts a new one at the end: use it in a
// browser profile whose save does not matter (the Checks page copies the save and puts it back).
// From a first visit (no campaign yet) it makes one first.

import type { RegionId } from '../src/content/world/region';
import { REGIONS } from '../src/content/world/regions';
import { t } from '../src/i18n';
import { type Finding, uiAudit } from './uiAudit';
import { type Audit, button, closeDialog, dialog, find, type Look, norm, press, wait } from './uiSteps';
import { camp, company, STORY_LOOKS } from './uiStory';

declare global {
  interface Window {
    /** The game screen's own handle in a dev build: the quest is won. */
    __win?(): void;
  }
}

/** A first visit has no campaign: look at that title, then make one, so every screen can be reached. */
async function firstVisit(audit: Audit) {
  if (!find(t('menu.pressStart'))) return;
  await audit('title (first visit)');
  button(t('menu.pressStart')).click();
  await wait(2500);
  await lands(audit, 'vale');
  button(t('party.begin')).click();
  await wait(2500);
  await opening(audit, 'vale');
  button(t('menu.back')).click();
  await wait(2000);
}

/** Every land to choose from, then on with one of them. */
async function lands(audit: Audit, land: RegionId) {
  const all = () => [...document.querySelectorAll<HTMLElement>('[role=radio]')];
  for (let i = 0; i < all().length; i++) {
    all()[i].click();
    await wait(600);
    await audit(`lands: ${i}`);
  }
  if (find(t('lands.slot.change'))) {
    await press(t('lands.slot.change'));
    await audit('lands: the slots');
    await closeDialog();
  }
  all()[Object.keys(REGIONS).indexOf(land)].click();
  await wait(300);
  await press(t('lands.next'), 2500);
}

/** The pages before a new campaign's first camp, or its first map. */
async function opening(audit: Audit, land: RegionId) {
  for (const [i] of REGIONS[land].opening.entries()) {
    await audit(`opening, ${land}: page ${i}`);
    const last = i === REGIONS[land].opening.length - 1;
    button(t(!last ? 'ending.next' : land === 'vale' ? 'opening.begin' : 'opening.road')).click();
    await wait(1500);
  }
}

async function settings(audit: Audit) {
  button(t('menu.settings')).click();
  await wait(700);
  await audit('settings');
  const sc = dialog()?.querySelector('.scroll-y');
  if (sc) sc.scrollTop = 1e5;
  await wait(200);
  await audit('settings (end)');
  await closeDialog();
}

async function help(audit: Audit) {
  button(t('menu.help')).click();
  await wait(700);
  for (const tab of [...dialog()!.querySelectorAll<HTMLElement>('[role=tab]')]) {
    tab.click();
    await wait(300);
    await audit(`help: ${tab.textContent?.trim()}`);
  }
  await closeDialog();
}

async function campaign(audit: Audit) {
  button(t('menu.campaign')).click();
  await wait(2500);
  const quests = () => [
    ...document.querySelectorAll<HTMLElement>(`[role=tablist][aria-label="${t('campaign.title')}"] [role=tab], ol[aria-label="${t('campaign.title')}"] button`),
  ];
  const n = quests().length;
  for (let i = 0; i < n; i++) {
    quests()[i].click();
    await wait(450);
    await audit(`campaign: quest ${i}`);
  }
  quests()[0].click();
  await wait(400);
}

async function market(audit: Audit) {
  // a company that has won nothing has no market yet
  if (!find(t('campaign.market'))) {
    await press(t('menu.back'), 2000);
    await camp(company(1));
    if (dialog()) await closeDialog();
  }
  button(t('campaign.market')).click();
  await wait(2500);
  const tabs = (label: string) => [...document.querySelectorAll<HTMLElement>(`[role=tablist][aria-label="${t(label)}"] [role=tab]`)];
  for (const id of ['smith', 'apothecary', 'jeweller', 'scribe']) {
    button(t(`trader.${id}.title`)).click();
    await wait(300);
    for (let h = 0; h < 4; h++) {
      tabs('campaign.party')[h].click();
      await wait(250);
      for (let side = 0; side < tabs(`trader.${id}.name`).length; side++) {
        tabs(`trader.${id}.name`)[side].click();
        await wait(200);
        await audit(`market: ${id}, hero ${h}, tab ${side}`);
      }
    }
  }
  button(t('market.pack')).click();
  await wait(400);
  await audit('market: finds');
  await closeDialog();
  button(t('menu.back')).click();
  await wait(2000);
}

/** A hero's action bar (it changes with the hero: spells, potions), inventory and spells. */
async function heroTurn(audit: Audit, card: HTMLElement, i: number) {
  card.click();
  await wait(600);
  if (dialog()) await closeDialog(); // the card was already selected: that tap opened the inventory
  await audit(`hud: hero ${i}`);
  // a second tap opens the hero's inventory
  card.click();
  await wait(600);
  await audit(`inventory: hero ${i}`, dialog() ? undefined : 'did not open');
  await closeDialog();
  const spells = [...document.querySelectorAll<HTMLElement>('[role=toolbar] .f-slot')].find((b) => norm(b.getAttribute('aria-label')).startsWith(norm(t('act.spells'))));
  if (spells && !(spells as HTMLButtonElement).disabled) {
    spells.click();
    await wait(600);
    await audit(`spells: hero ${i}`);
    spells.click();
    await wait(400);
  }
}

async function gameMenu(audit: Audit) {
  button(t('hud.menu')).click();
  await wait(600);
  await audit('game menu');
  button(t('hud.abandon'), dialog()!).click();
  await wait(600);
  await audit('abandon confirm');
  button(t('menu.cancel'), dialog()!).click();
  await wait(500);
  await closeDialog();
}

/** Plays the next quest: its intro, the HUD, each hero, the game menu, then a win. */
async function quest(audit: Audit) {
  const start = [...document.querySelectorAll('button')].find((b) => [t('campaign.start'), t('campaign.replay')].some((l) => norm(b.textContent) === norm(l)));
  if (!start) throw new Error('no start button');
  start.click();
  await wait(6000);
  await audit('quest intro');
  dialog()?.querySelector<HTMLElement>('.f-btn-ember')?.click();
  await wait(2500);
  await audit('hud');
  button(t('hud.chronicle')).click();
  await wait(600);
  await audit('chronicle');
  button(t('hud.chronicle')).click();
  await wait(400);
  const cards = [...document.querySelectorAll<HTMLElement>('nav.forge-ui .hero-card')];
  for (let i = 0; i < cards.length; i++) await heroTurn(audit, cards[i], i);
  await gameMenu(audit);
  window.__win!();
  await wait(5500);
  await audit('results');
  button(t('result.toCampaign')).click();
  await wait(2500);
  await audit('campaign after a win');
  // (a level to choose, or somebody met on the road)
  if (dialog()) (find(t('grow.later'), dialog()!) ?? button(t('road.leave'), dialog()!)).click();
  await wait(500);
  button(t('menu.back')).click();
  await wait(2000);
}

async function partySetup(audit: Audit) {
  button(t('menu.newCampaign')).click();
  await wait(1500);
  await lands(audit, 'vale');
  const tabs = () => [...document.querySelectorAll<HTMLElement>('[role=tab]')];
  for (let i = 0; i < tabs().length; i++) {
    tabs()[i].click();
    await wait(450);
    await audit(`party: hero ${i}`);
  }
  button(t('party.begin')).click();
  await wait(2500);
  await opening(audit, 'vale');
}

/** The new campaign's first quest, with the coach; it is abandoned. */
async function prologue(audit: Audit) {
  button(t('campaign.start')).click();
  await wait(6000);
  await audit('prologue intro');
  dialog()?.querySelector<HTMLElement>('.f-btn-ember')?.click();
  await wait(2500);
  await audit('prologue: coach');
  button(t('hud.menu')).click();
  await wait(500);
  button(t('hud.abandon'), dialog()!).click();
  await wait(500);
  button(t('hud.abandon'), dialog()!).click();
  await wait(2500);
}

/** After a look that broke off: the next one starts at the title. */
async function backToTitle() {
  for (let i = 0; i < 6; i++) {
    const out = (dialog() && (find(t('menu.close'), dialog()!) ?? find(t('menu.cancel'), dialog()!))) ?? find(t('menu.back'));
    if (!out) return;
    out.click();
    await wait(1200);
  }
}

const SCREENS: Look[] = [
  ['first visit', firstVisit],
  ['title', (audit) => audit('title')],
  ['settings', settings],
  ['help', help],
  ['campaign', campaign],
  ['market', market],
  ['quest', quest],
  ['party setup', partySetup],
  ['prologue', prologue],
  ...STORY_LOOKS,
];

/**
 * What the audit found, by screen; a screen that could not be reached has the reason instead.
 * `only`: these looks and no other. `shown` is waited for at each screen, to look at it oneself.
 */
export async function uiSweep(only?: readonly string[], shown?: (name: string) => Promise<void>): Promise<Record<string, Finding[] | string>> {
  const out: Record<string, Finding[] | string> = {};
  const audit: Audit = async (name, fault) => {
    const f = fault ?? uiAudit();
    if (f.length) out[name] = f;
    await shown?.(name);
  };
  for (const [name, look] of SCREENS) {
    if (only && !only.includes(name)) continue;
    try {
      await look(audit);
    } catch (e) {
      out[name] = `failed: ${(e as Error).message}`;
      await backToTitle();
    }
  }
  return out;
}

Object.assign(window, { __uiSweep: uiSweep });
