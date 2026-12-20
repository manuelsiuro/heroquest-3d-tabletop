import { useSyncExternalStore } from 'react';
import { en, Key } from './en';
import { fr } from './fr';

export type Lang = 'en' | 'fr';
export type { Key };
export const LANGS: Lang[] = ['en', 'fr'];

const TABLES: Record<Lang, Record<Key, string>> = { en, fr };
const OVERLAY: Record<Lang, Record<string, string>> = { en: {}, fr: {} };

export function setI18nOverlay(entries: Record<string, string>, l?: Lang) {
  if (l) Object.assign(OVERLAY[l], entries);
  else {
    Object.assign(OVERLAY.en, entries);
    Object.assign(OVERLAY.fr, entries);
  }
}

export function clearI18nOverlay(prefix?: string) {
  for (const l of LANGS) {
    if (!prefix) OVERLAY[l] = {};
    else {
      for (const k of Object.keys(OVERLAY[l])) {
        if (k.startsWith(prefix)) delete OVERLAY[l][k];
      }
    }
  }
}

let lang: Lang = detectLang();
const listeners = new Set<() => void>();

function detectLang(): Lang {
  const nav = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  for (const l of nav) {
    const code = l?.slice(0, 2).toLowerCase();
    if (code === 'fr' || code === 'en') return code;
  }
  return 'en';
}

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang | 'auto') {
  const l = LANGS.includes(next as Lang) ? (next as Lang) : detectLang();
  if (l === lang) return;
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  listeners.forEach((f) => f());
}

function subscribeLang(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Re-renders the component when the language changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, getLang);
}

export type Params = Record<string, string | number>;

/** Translate a key. "{x}" placeholders, "one|many" plurals by {n}, "%KeyR%" key labels. */
export function t(key: Key | string, params?: Params, l: Lang = lang): string {
  let s: string = OVERLAY[l][key] ?? (TABLES[l] as Record<string, string>)[key] ?? OVERLAY.en[key] ?? (en as Record<string, string>)[key] ?? key;
  if (s.includes('|') && params && typeof params.n === 'number') {
    const [one, many] = s.split('|');
    const n = params.n;
    s = (l === 'fr' ? n <= 1 : n === 1) ? one : many;
  }
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k: string) => (k in params ? String(params[k]) : `{${k}}`));
  return s.replace(/%(\w+)%/g, (_, code: string) => keyLabel(code));
}

export function hasKey(key: string): boolean {
  return key in en;
}

// ---------------------------------------------------------------- keyboard labels

let layout: Map<string, string> | null = null;

/** Reads the real keyboard layout where the browser allows it. */
export async function loadKeyboardLayout() {
  try {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
    if (kb?.getLayoutMap) {
      layout = await kb.getLayoutMap();
      listeners.forEach((f) => f());
    }
  } catch {
    layout = null;
  }
}

const AZERTY: Record<string, string> = {
  KeyQ: 'A',
  KeyA: 'Q',
  KeyW: 'Z',
  KeyZ: 'W',
  KeyM: ',',
  Semicolon: 'M',
  Comma: ';',
  Period: ':',
  Minus: ')',
};

/** The label printed on the physical key `code` (e.g. 'KeyA' shows 'Q' on AZERTY). */
export function keyLabel(code: string): string {
  if (code.startsWith('Digit')) return code.slice(5);
  const fromLayout = layout?.get(code);
  if (fromLayout) return fromLayout.toUpperCase();
  if (lang === 'fr' && AZERTY[code]) return AZERTY[code];
  if (code.startsWith('Key')) return code.slice(3);
  // fallbacks for browsers without a keyboard layout map (Firefox, Safari)
  const named: Record<string, string> = {
    Space: lang === 'fr' ? 'Espace' : 'Space',
    Enter: '↵',
    Escape: 'Esc',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Tab: 'Tab',
    Comma: ',',
    Period: '.',
    Equal: '=',
    Minus: '-',
  };
  return named[code] ?? code;
}
