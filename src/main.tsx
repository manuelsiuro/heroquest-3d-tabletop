import { createRoot } from 'react-dom/client';
import './fonts.css';
import './index.css';
import './ui/forge/forge.css';
import { lazy, Suspense, type ComponentType } from 'react';
import { registerServiceWorker } from './ui/pwa';
import { getSettings } from './game/settings';
import { dropOldSaves } from './game/saves';
import { servedByHost } from './ui/lan/served';
import { ensureLang, getLang, loadKeyboardLayout, setLang } from './i18n';
import { installForge } from './ui/forge/textures';

/** The game of a table of several: only on a page that its host serves. Each is loaded without the other, for a phone beside a shared screen needs no 3D. */
const atTable = servedByHost();
const game: Promise<{ default: ComponentType }> = atTable ? import('./ui/lan/LanApp').then((m) => ({ default: m.LanApp })) : import('./App');
const Page = lazy(() => game);
// (for the boot guard in index.html)
(window as unknown as { __ashenRest?: Promise<unknown> }).__ashenRest = game;

dropOldSaves();
setLang(getSettings().lang);
document.documentElement.lang = getLang();
void loadKeyboardLayout();
installForge();

void Promise.all([ensureLang(getLang()), game]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  );
  (window as unknown as { __ashenBooted?: boolean }).__ashenBooted = true;
});
// (a table's host is on the house's own network: there is nothing to keep a copy of)
if (!atTable)
  registerServiceWorker((restart) => {
    window.dispatchEvent(new CustomEvent('ashen-update', { detail: { restart } }));
  });
