// What the layout sweep (uiSweep.ts) moves about with: buttons are found by the game's own translations,
// so the same steps work in English and French.
import { t } from '../src/i18n';

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

export function find(label: string, root: ParentNode = document): HTMLButtonElement | undefined {
  const want = norm(label);
  const all = [...root.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  return (
    all.find((b) => norm(b.getAttribute('aria-label')) === want || norm(b.textContent) === want) ??
    all.find((b) => norm(b.getAttribute('aria-label')).startsWith(want) || norm(b.textContent).startsWith(want))
  );
}

export function button(label: string, root: ParentNode = document): HTMLButtonElement {
  const hit = find(label, root);
  if (!hit) throw new Error(`no button "${label}"`);
  return hit;
}

/** Presses a button and gives the screen the time to come. */
export async function press(label: string, ms = 600, root?: ParentNode) {
  button(label, root).click();
  await wait(ms);
}

/** The topmost dialog: a confirmation opens over the game menu. */
export const dialog = () => [...document.querySelectorAll<HTMLElement>('[role=dialog]')].pop() ?? null;

export async function closeDialog() {
  const d = dialog();
  if (d) await press(t('menu.close'), 500, d);
}

/** The tabs of the topmost dialog, or of the screen. */
export const tabs = (root: ParentNode = dialog() ?? document) => [...root.querySelectorAll<HTMLElement>('[role=tab]')].filter((b) => b.offsetParent !== null);

/** Audits the screen as shown and files what it finds under a name (or `fault`, for a screen that did not come). */
export type Audit = (name: string, fault?: string) => Promise<void>;
export type Look = [name: string, look: (audit: Audit) => Promise<void>];

/** The dialog's page, from top to bottom, a screenful at a time. */
export async function readDown(audit: Audit, name: string) {
  const box = dialog()?.querySelector<HTMLElement>('.scroll-y');
  await audit(name);
  if (!box || box.scrollHeight <= box.clientHeight + 40) return;
  box.scrollTop = box.scrollHeight;
  await wait(200);
  await audit(`${name} (end)`);
  box.scrollTop = 0;
}
