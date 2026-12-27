import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/900.css';
import '@fontsource/alegreya/latin-400.css';
import '@fontsource/alegreya/latin-500.css';
import '@fontsource/alegreya/latin-700.css';
import '@fontsource/alegreya/latin-400-italic.css';
import '../src/index.css';
import '../src/ui/forge/forge.css';
import './editor.css';
import './ui/studio.css';

import { createRoot } from 'react-dom/client';
import { getLang } from '../src/i18n';
import { installForge } from '../src/ui/forge/textures';
import { EditorApp } from './ui/EditorApp';

document.documentElement.lang = getLang();
installForge();

createRoot(document.getElementById('root')!).render(<EditorApp />);
