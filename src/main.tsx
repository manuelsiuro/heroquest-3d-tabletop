import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/900.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/500.css';
import './index.css';
import App from './App';
import { getSettings } from './game/settings';
import { migrate } from './game/storage';
import { getLang, loadKeyboardLayout, setLang } from './i18n';

migrate();
setLang(getSettings().lang);
document.documentElement.lang = getLang();
void loadKeyboardLayout();

createRoot(document.getElementById('root')!).render(<App />);
