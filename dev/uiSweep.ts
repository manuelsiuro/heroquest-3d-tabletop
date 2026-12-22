// Walks every screen, dialog and HUD state the player can reach and runs the layout audit on
// each, in whatever language and window size the game is in. Dev only: start it from the title
// screen with `await import('/dev/uiSweep.ts'); await __uiSweep()`. Buttons are found through
// the game's own translations, so the same sweep drives English and French.
// It plays the campaign forward (a won quest) and starts a new one at the end: use it in a
// browser profile whose save does not matter (the Checks page copies the save and puts it back).
// From a first visit (no campaign yet) it makes one first.

import { t } from '../src/i18n';
import { uiAudit } from './uiAudit';

type Finding = ReturnType<typeof uiAudit>[number];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

function find(label: string, root: ParentNode = document): HTMLButtonElement | undefined {
  const want = norm(label);
  const all = [...root.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  const hit =
    all.find((b) => norm(b.getAttribute('aria-label')) === want || norm(b.textContent) === want) ??
    all.find((b) => norm(b.getAttribute('aria-label')).startsWith(want) || norm(b.textContent).startsWith(want));
  return hit;
}

function button(label: string, root: ParentNode = document): HTMLButtonElement {
  const hit = find(label, root);
  if (!hit) throw new Error(`no button "${label}"`);
  return hit;
}

// the topmost dialog: a confirmation opens over the game menu
const dialog = () => [...document.querySelectorAll<HTMLElement>('[role=dialog]')].pop() ?? null;

async function closeDialog() {
  const d = dialog();
  if (!d) return;
  button(t('menu.close'), d).click();
  await wait(500);
}

export async function uiSweep(): Promise<Record<string, Finding[] | string>> {
  const out: Record<string, Finding[] | string> = {};
  const audit = (name: string) => {
    const f = uiAudit();
    if (f.length) out[name] = f;
  };
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      out[name] = `failed: ${(e as Error).message}`;
    }
  };

  // a first visit has no campaign: look at that title, then make one, so every screen can be reached
  await step('first visit', async () => {
    if (!find(t('menu.pressStart'))) return;
    audit('title (first visit)');
    button(t('menu.pressStart')).click();
    await wait(2500);
    button(t('party.begin')).click();
    await wait(2500);
    button(t('menu.back')).click();
    await wait(2000);
  });
  await step('title', async () => audit('title'));
  await step('settings', async () => {
    button(t('menu.settings')).click();
    await wait(700);
    audit('settings');
    const sc = dialog()?.querySelector('.scroll-y');
    if (sc) sc.scrollTop = 1e5;
    await wait(200);
    audit('settings (end)');
    await closeDialog();
  });
  await step('help', async () => {
    button(t('menu.help')).click();
    await wait(700);
    for (const tab of [...dialog()!.querySelectorAll<HTMLElement>('[role=tab]')]) {
      tab.click();
      await wait(300);
      audit(`help: ${tab.textContent?.trim()}`);
    }
    await closeDialog();
  });
  await step('new campaign confirm', async () => {
    button(t('menu.newCampaign')).click();
    await wait(600);
    audit('new campaign confirm');
    button(t('menu.cancel'), dialog()!).click();
    await wait(500);
  });

  await step('campaign', async () => {
    button(t('menu.campaign')).click();
    await wait(2500);
    const quests = () => [
      ...document.querySelectorAll<HTMLElement>(`[role=tablist][aria-label="${t('campaign.title')}"] [role=tab], ol[aria-label="${t('campaign.title')}"] button`),
    ];
    const n = quests().length;
    for (let i = 0; i < n; i++) {
      quests()[i].click();
      await wait(450);
      audit(`campaign: quest ${i}`);
    }
    quests()[0].click();
    await wait(400);
  });
  await step('market', async () => {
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
          audit(`market: ${id}, hero ${h}, tab ${side}`);
        }
      }
    }
    button(t('market.pack')).click();
    await wait(400);
    audit('market: finds');
    await closeDialog();
    button(t('menu.back')).click();
    await wait(2000);
  });

  await step('quest', async () => {
    const start = [...document.querySelectorAll('button')].find((b) => [t('campaign.start'), t('campaign.replay')].some((l) => norm(b.textContent) === norm(l)));
    if (!start) throw new Error('no start button');
    start.click();
    await wait(6000);
    audit('quest intro');
    dialog()?.querySelector<HTMLElement>('.f-btn-ember')?.click();
    await wait(2500);
    audit('hud');
    button(t('hud.chronicle')).click();
    await wait(600);
    audit('chronicle');
    button(t('hud.chronicle')).click();
    await wait(400);
    // each hero in turn: the action bar changes with the hero (spells, potions)
    const cards = [...document.querySelectorAll<HTMLElement>('nav.forge-ui .hero-card')];
    for (let i = 0; i < cards.length; i++) {
      cards[i].click();
      await wait(600);
      if (dialog()) await closeDialog(); // the card was already selected: that tap opened the inventory
      audit(`hud: hero ${i}`);
      // a second tap opens the hero's inventory
      cards[i].click();
      await wait(600);
      if (!dialog()) out[`inventory: hero ${i}`] = 'did not open';
      else {
        audit(`inventory: hero ${i}`);
        await closeDialog();
      }
      const spells = [...document.querySelectorAll<HTMLElement>('[role=toolbar] .f-slot')].find((b) => norm(b.getAttribute('aria-label')).startsWith(norm(t('act.spells'))));
      if (spells && !(spells as HTMLButtonElement).disabled) {
        spells.click();
        await wait(600);
        audit(`spells: hero ${i}`);
        spells.click();
        await wait(400);
      }
    }
    button(t('hud.menu')).click();
    await wait(600);
    audit('game menu');
    button(t('hud.abandon'), dialog()!).click();
    await wait(600);
    audit('abandon confirm');
    button(t('menu.cancel'), dialog()!).click();
    await wait(500);
    await closeDialog();
    (window as unknown as { __win(): void }).__win();
    await wait(5500);
    audit('results');
    button(t('result.toCampaign')).click();
    await wait(2500);
    audit('campaign after a win');
    button(t('menu.back')).click();
    await wait(2000);
  });

  await step('party setup', async () => {
    button(t('menu.newCampaign')).click();
    await wait(600);
    button(t('menu.confirm'), dialog()!).click();
    await wait(2500);
    const tabs = () => [...document.querySelectorAll<HTMLElement>('[role=tab]')];
    for (let i = 0; i < tabs().length; i++) {
      tabs()[i].click();
      await wait(450);
      audit(`party: hero ${i}`);
    }
    button(t('party.begin')).click();
    await wait(2500);
  });
  await step('prologue', async () => {
    button(t('campaign.start')).click();
    await wait(6000);
    audit('prologue intro');
    dialog()?.querySelector<HTMLElement>('.f-btn-ember')?.click();
    await wait(2500);
    audit('prologue: coach');
    button(t('hud.menu')).click();
    await wait(500);
    button(t('hud.abandon'), dialog()!).click();
    await wait(500);
    button(t('hud.abandon'), dialog()!).click();
    await wait(2500);
  });
  return out;
}

(window as unknown as { __uiSweep?: typeof uiSweep }).__uiSweep = uiSweep;
