import { CREATURE_RULES } from '../content/bestiary/creatures';
import { BOSS_ACTS, MOVE_IDS, MOVES } from '../content/bosses';
import { CATALOGUE } from '../content/catalogue';
import { en, Key } from './en';

export type Lang = 'en' | 'fr';
export type { Key };
export const LANGS: Lang[] = ['en', 'fr'];

const TABLES: Partial<Record<Lang, Record<Key, string>>> = { en };
/** French sets a thin space before these signs, and a line never breaks at it. */
const spaced = (table: Record<Key, string>) => {
  // (in place: a scenario writes its own words into this very table)
  for (const k in table) table[k as Key] = table[k as Key].replace(/ (?=[:;?!»]|%(?!Key))|(?<=«) /g, '\u202f');
  return table;
};
const LOADERS: Partial<Record<Lang, () => Promise<Record<Key, string>>>> = {
  fr: () => import('./fr').then((m) => spaced(m.fr)),
};
const loading = new Map<Lang, Promise<void>>();
/** The catalogue creatures' names live with their entries (typographic apostrophes added here). */
const creatureNames = (l: Lang) => Object.fromEntries(CATALOGUE.filter((e) => e.kind === 'creature').map((e) => [`monster.${e.id}`, e.name[l].replace(/'/g, '’')]));
const findNames = (l: Lang) => Object.fromEntries(CATALOGUE.filter((e) => e.kind === 'item').map((e) => [`item.${e.id}.name`, e.name[l].replace(/'/g, '’')]));
const moveNames = (l: Lang) => Object.fromEntries(Object.entries(CREATURE_RULES).flatMap(([id, r]) => (r.signature ? [[`sig.${id}`, r.signature.name[l]]] : [])).concat(
    MOVE_IDS.map((id) => [`sig.${id}`, MOVES[id].name[l]]),
    // (chronicles saved when a boss had one move, named after it)
    Object.entries(BOSS_ACTS).flatMap(([name, { first }]) => (first ? [[`sig.${name}`, MOVES[first].name[l]]] : []))
  ));
const OVERLAY: Record<Lang, Record<string, string>> = { en: { ...creatureNames('en'), ...findNames('en'), ...moveNames('en') }, fr: { ...creatureNames('fr'), ...findNames('fr'), ...moveNames('fr') } };

/** The words of the scenario being played: they stand before the game's own, which are there again once they go. */
const SCENARIO: Record<Lang, Record<string, string>> = { en: {}, fr: {} };

export function setI18nOverlay(entries: Record<string, string>, l?: Lang) {
  if (l) Object.assign(SCENARIO[l], entries);
  else {
    Object.assign(SCENARIO.en, entries);
    Object.assign(SCENARIO.fr, entries);
  }
}

export function removeI18nOverlayKeys(keys: Iterable<string>) {
  for (const k of keys) {
    delete SCENARIO.en[k];
    delete SCENARIO.fr[k];
  }
}

let lang: Lang = detectLang();
/** The language asked for last: its words may still be on their way. */
let wanted: Lang = lang;
let revision = 0;
const listeners = new Set<() => void>();

function notify() {
  revision++;
  listeners.forEach((f) => f());
}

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

export function ensureLang(l: Lang = lang): Promise<void> {
  if (TABLES[l]) return Promise.resolve();
  const loader = LOADERS[l];
  if (!loader) return Promise.resolve();
  let p = loading.get(l);
  if (!p) {
    p = loader()
      .then((table) => {
        TABLES[l] = table;
        notify();
      })
      .finally(() => {
        loading.delete(l);
      });
    loading.set(l, p);
  }
  return p;
}

/**
 * Speaks another language, once its words are here: until then nothing on screen changes (what is
 * worked out for a language would else keep the English words it was given meanwhile). It fails where they cannot be loaded.
 */
export function setLang(next: Lang | 'auto'): Promise<void> {
  const l = LANGS.includes(next as Lang) ? (next as Lang) : detectLang();
  wanted = l;
  if (!TABLES[l]) return ensureLang(l).then(() => (wanted === l ? speak(l) : undefined));
  speak(l);
  return Promise.resolve();
}

function speak(l: Lang) {
  const changed = l !== lang;
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  if (changed) notify();
}

/** Tells `f` when the language or its loaded table changes, until what it gives back is called. */
export function onLang(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** How often `onLang` has told: a table that comes later changes the words, not the language. */
export const langRevision = (): number => revision;

export type Params = Record<string, string | number>;

/** Translate a key. "{x}" placeholders, "one|many" plurals by {n}, "%KeyR%" key labels. */
export function t(key: Key | string, params?: Params, l: Lang = lang): string {
  let s: string =
    SCENARIO[l][key] ??
    OVERLAY[l][key] ??
    (TABLES[l] as Record<string, string> | undefined)?.[key] ??
    OVERLAY.en[key] ??
    (en as Record<string, string>)[key] ??
    key;
  // a scenario's author may have named a boss "constructor"
  if (typeof s !== 'string') s = key;
  if (s.includes('|') && params && typeof params.n === 'number') {
    const [one, many] = s.split('|');
    const n = params.n;
    s = (l === 'fr' ? n <= 1 : n === 1) ? one : many;
  }
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k: string) => (k in params ? String(params[k]) : `{${k}}`));
  return s.replace(/%(\w+)%/g, (_, code: string) => keyLabel(code));
}

/** Whether the game itself has this text, whatever a scenario adds. */
export const isGameKey = (key: string): boolean => key in en || Object.hasOwn(OVERLAY.en, key);

export function hasKey(key: string): boolean {
  return key in en || Object.hasOwn(SCENARIO.en, key);
}

/** A quest's trigger message (`msg.*`), in the words of that quest when it has its own (`msg.<id>.<quest>`). */
export const messageKey = (key: string, questId: string): string => (hasKey(`${key}.${questId}`) ? `${key}.${questId}` : key);

/** A text of the game's own as it is told to a company in this land: in other words (`<key>.away`) where Harrow Vale's would name its king or its villages. */
export const landKey = (key: string, region: string | undefined): string => (region && region !== 'vale' && hasKey(`${key}.away`) ? `${key}.away` : key);

/** What is told when a boss gets a second wind: its own words (`<boss name>.phase`), or the common ones. */
export const phaseKey = (name: string | undefined, common: string): string => (name && hasKey(`${name}.phase`) ? `${name}.phase` : common);

// ---------------------------------------------------------------- keyboard labels

let layout: Map<string, string> | null = null;

/** Reads the real keyboard layout where the browser allows it. */
export async function loadKeyboardLayout() {
  try {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
    if (kb?.getLayoutMap) {
      layout = await kb.getLayoutMap();
      notify();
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
