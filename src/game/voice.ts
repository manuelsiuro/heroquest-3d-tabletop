// Spoken lines: a text of the game read aloud when it comes on screen. The files are made ahead
// (voice/generate.py) and live in public/voice, fetched one by one as they are met. public/voice/manifest.json
// names those that exist, each with the hash of the text it was made from: a line whose words have
// changed since stays silent, as does a missing file or one the browser cannot decode. The words are
// always on screen; nothing here waits for the voice or fails without it.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { getLang, onLang, t } from '../i18n';
import { audio } from './audio';

/** A spoken line: the hash of its text, and of its file (in the address, so a new take replaces a kept one). */
export type VoiceLine = readonly [text: string, file: string];
export type VoiceManifest = Record<string, Record<string, VoiceLine>>;

/** FNV-1a over the text's UTF-16 units, as 8 hex digits. */
export function textHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ (text.charCodeAt(i) & 0xff), 0x01000193);
    h = Math.imul(h ^ (text.charCodeAt(i) >> 8), 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** A text can be made ahead only if it always reads the same: no {number}, plural or key label. */
export const fixedText = (text: string) => !/[{|%]/.test(text);

/** Where a line's file is, under public/. */
export const voicePath = (lang: string, key: string) => `voice/${lang}/${key}.ogg`;

export interface VoiceDeps {
  /** The words on screen for a key, and their language. */
  text(key: string): string;
  lang(): string;
  /** Plays a file's bytes; resolves to a way to stop it, or null when it cannot be played. */
  play(bytes: ArrayBuffer, onEnd: () => void): Promise<(() => void) | null>;
  /** False while the browser does not let sound play. */
  ready(): boolean;
  hidden(): boolean;
  fetcher: typeof fetch;
  base: string;
}

export function createVoice(d: VoiceDeps) {
  let on = true;
  let manifest: Promise<VoiceManifest> | null = null;
  /** The line asked for last; what an older one still loads is dropped. */
  let current: { stop: (() => void) | null } | null = null;
  /** Lines to read after it. */
  let waiting: string[] = [];

  const lines = (): Promise<VoiceManifest> =>
    (manifest ??= d
      .fetcher(`${d.base}voice/manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<VoiceManifest>) : ({} as VoiceManifest)))
      .catch(() => {
        manifest = null; // offline for now: asked again with the next line
        return {};
      }));

  const stop = () => {
    const was = current;
    current = null;
    waiting = [];
    was?.stop?.();
  };
  /** The line is over, read or not: the next one waiting has its turn. */
  const over = () => {
    current = null;
    const [key, ...rest] = waiting;
    if (key === undefined) return;
    say(key);
    if (current) waiting = rest;
  };

  /** Reads a line aloud in place of the one being read (`polite`: only if none is). Returns what stops this line, and only this one. */
  const say = (key: string, polite = false): (() => void) => {
    if (polite && current) return () => {};
    stop();
    if (!on || !d.ready() || d.hidden()) return () => {};
    const mine: { stop: (() => void) | null } = { stop: null };
    current = mine;
    const load = async () => {
      const lang = d.lang();
      const line = (await lines())[lang]?.[key];
      if (current !== mine) return;
      if (!line || line[0] !== textHash(d.text(key))) return over();
      const res = await d.fetcher(`${d.base}${voicePath(lang, key)}?v=${line[1]}`);
      const bytes = res.ok ? await res.arrayBuffer() : null;
      if (current !== mine) return;
      const halt = bytes && (await d.play(bytes, () => current === mine && over()));
      // stopped while it was being decoded
      if (current !== mine) halt?.();
      else if (halt) mine.stop = halt;
      else over();
    };
    load().catch(() => {
      if (current === mine) over();
    });
    return () => {
      if (current === mine) stop();
    };
  };

  return {
    say,
    /** Reads a line once the one being read is over. */
    then(key: string) {
      if (current) waiting.push(key);
      else say(key);
    },
    stop,
    /** Off: nothing is read, nor fetched. On: the list is asked for now, so that the first line need not wait for it (opening the map keeps a phone busy for seconds). */
    enable(yes: boolean) {
      on = yes;
      if (yes) void lines();
      else stop();
    },
    /** True if any line has a voice in some language. */
    exist: () => lines().then((m) => Object.values(m).some((l) => Object.keys(l).length > 0)),
    get speaking() {
      return current !== null;
    },
  };
}

export const voice = createVoice({
  text: (key) => t(key),
  lang: getLang,
  play: (bytes, onEnd) => audio.speak(bytes, onEnd),
  ready: () => audio.running,
  hidden: () => document.hidden,
  fetcher: (...a) => fetch(...a),
  base: import.meta.env?.BASE_URL ?? './',
});

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => document.hidden && voice.stop());

/** The lines read once already, for texts met again and again. */
const heard = new Set<string>();

/**
 * Reads the text of `key` aloud while the component shows it (null: nothing). `once`: only the first
 * time it is met, and only if it stays for a moment. `through`: the voice finishes after the text goes.
 * `polite`: silent while another line is being read.
 */
export function useVoice(key: string | null, o: { once?: boolean; through?: boolean; polite?: boolean; id?: number } = {}) {
  const lang = useSyncExternalStore(onLang, getLang, getLang);
  const { once, through, polite, id } = o;
  useEffect(() => {
    if (!key || (once && heard.has(key))) return;
    let halt = () => {};
    const start = () => {
      halt = voice.say(key, polite);
      if (once && voice.speaking) heard.add(key);
    };
    const wait = once ? window.setTimeout(start, 500) : undefined;
    if (!once) start();
    return () => {
      window.clearTimeout(wait);
      if (!through) halt();
    };
  }, [key, lang, once, through, polite, id]);
}

/** Whether this build has voices at all: without them their setting is not shown. */
export function useVoicesExist(): boolean {
  const [yes, setYes] = useState(false);
  useEffect(() => {
    let here = true;
    void voice.exist().then((v) => here && setYes(v));
    return () => {
      here = false;
    };
  }, []);
  return yes;
}
