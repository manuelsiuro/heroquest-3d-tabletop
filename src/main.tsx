import { createRoot } from 'react-dom/client';
import './fonts.css';
import './index.css';
import './ui/forge/forge.css';
import { lazy, Suspense } from 'react';
import App from './App';
import { registerServiceWorker } from './ui/pwa';
import { getSettings } from './game/settings';
import { dropOldSaves } from './game/saves';
import { servedByHost } from './ui/lan/served';
import { ensureLang, getLang, loadKeyboardLayout, setLang } from './i18n';
import { installForge } from './ui/forge/textures';

/** The game of a table of several: only on a page that its host serves. */
const LanApp = lazy(() => import('./ui/lan/LanApp').then((m) => ({ default: m.LanApp })));
const atTable = servedByHost();

dropOldSaves();
setLang(getSettings().lang);
document.documentElement.lang = getLang();
void loadKeyboardLayout();
installForge();

void ensureLang(getLang()).then(() => {
  createRoot(document.getElementById('root')!).render(
    atTable ? (
      <Suspense fallback={null}>
        <LanApp />
      </Suspense>
    ) : (
      <App />
    )
  );
  (window as unknown as { __ashenBooted?: boolean }).__ashenBooted = true;
});
// (a table's host is on the house's own network: there is nothing to keep a copy of)
if (!atTable)
  registerServiceWorker((restart) => {
    window.dispatchEvent(new CustomEvent('ashen-update', { detail: { restart } }));
  });
