import { createRoot } from 'react-dom/client';
import './fonts.css';
import './index.css';
import './ui/forge/forge.css';
import App from './App';
import { registerServiceWorker } from './ui/pwa';
import { getSettings } from './game/settings';
import { dropOldSaves } from './game/storage';
import { ensureLang, getLang, loadKeyboardLayout, setLang } from './i18n';
import { installForge } from './ui/forge/textures';

dropOldSaves();
setLang(getSettings().lang);
document.documentElement.lang = getLang();
void loadKeyboardLayout();
installForge();

void ensureLang(getLang()).then(() => {
  createRoot(document.getElementById('root')!).render(<App />);
  (window as unknown as { __ashenBooted?: boolean }).__ashenBooted = true;
});
registerServiceWorker((restart) => {
  window.dispatchEvent(new CustomEvent('ashen-update', { detail: { restart } }));
});
