import { ROAD_OPTIONS } from '../src/content/road';
import { MEETINGS } from '../src/content/world/meetings';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mergeSettings } from '../src/game/settings';
import { createVoice, fixedText, textHash, voicePath, type VoiceDeps, type VoiceManifest } from '../src/game/voice';
import { fr } from '../src/i18n/fr';
import { ensureLang, t, type Key } from '../src/i18n';
import { en } from '../src/i18n/en';
import { questText } from '../src/ui/text';
import { LINES, roleOf } from '../voice/lines';
import { plan } from '../voice/pack';
import { VALE_MEETINGS as MEETING_IDS } from '../src/content/world/regions/vale/ids';

const TEXT: Record<string, string> = { a: 'First line.', b: 'Second line.', gone: 'No file.', bad: 'Not a sound.' };
const line = (key: string) => [textHash(TEXT[key]), `f-${key}`] as const;
const MANIFEST: VoiceManifest = { en: { a: line('a'), b: line('b'), gone: line('gone'), bad: line('bad'), old: ['00000000', 'x'] } };

/** A player with stand-ins: what was fetched, played and stopped. */
function setup(over: Partial<VoiceDeps> = {}) {
  const log = { asked: [] as string[], played: [] as string[], stopped: [] as string[] };
  const ends: Array<() => void> = [];
  const v = createVoice({
    text: (k) => TEXT[k] ?? k,
    lang: () => 'en',
    ready: () => true,
    hidden: () => false,
    base: './',
    fetcher: (async (url: string) => {
      log.asked.push(url);
      if (url.endsWith('manifest.json')) return new Response(JSON.stringify(MANIFEST));
      const key = url.match(/voice\/en\/(\w+)\.ogg/)![1];
      return key === 'gone' ? new Response('', { status: 404 }) : new Response(key);
    }) as unknown as typeof fetch,
    play: async (bytes, onEnd) => {
      const key = new TextDecoder().decode(bytes);
      if (key === 'bad') return null;
      log.played.push(key);
      ends.push(onEnd);
      return () => log.stopped.push(key);
    },
    ...over,
  });
  return { v, log, ends };
}
const settle = () => new Promise((r) => setTimeout(r, 15));

describe('spoken lines', () => {
  it('fetches a line when it is asked for, plays it, and is done when it ends', async () => {
    const { v, log, ends } = setup();
    expect(log.asked).toEqual([]);
    v.say('a');
    await settle();
    expect(log.asked).toEqual(['./voice/manifest.json', './voice/en/a.ogg?v=f-a']);
    expect(log.played).toEqual(['a']);
    expect(v.speaking).toBe(true);
    ends[0]();
    expect(v.speaking).toBe(false);
  });

  it('one at a time: a new line stops the one being read, and drops the one still loading', async () => {
    const { v, log } = setup();
    v.say('a');
    await settle();
    v.say('b');
    expect(log.stopped).toEqual(['a']);
    await settle();
    v.say('a');
    v.say('b');
    await settle();
    expect(log.played).toEqual(['a', 'b', 'b']);
  });

  it('two told at once are read in turn, one that cannot be read passed over; a new line drops those waiting', async () => {
    const { v, log, ends } = setup();
    v.say('a');
    v.then('gone');
    v.then('b');
    await settle();
    expect(log.played).toEqual(['a']);
    ends[0]();
    await settle();
    expect(log.played).toEqual(['a', 'b']);
    v.then('a');
    v.say('b');
    await settle();
    ends[2]();
    await settle();
    expect(log.played).toEqual(['a', 'b', 'b']);
    expect(v.speaking).toBe(false);
  });

  it('what a line returns stops that line only', async () => {
    const { v, log } = setup();
    const stopA = v.say('a');
    await settle();
    v.say('b');
    await settle();
    stopA();
    expect(v.speaking).toBe(true);
    v.stop();
    expect(log.stopped).toEqual(['a', 'b']);
    expect(v.speaking).toBe(false);
  });

  it('a line stopped while it is being decoded is not left playing', async () => {
    let decoded = () => {};
    let decoding = () => {};
    const begun = new Promise<void>((r) => (decoding = r));
    const { v, log } = setup({
      play: async () => {
        decoding();
        await new Promise<void>((r) => (decoded = r));
        return () => log.stopped.push('late');
      },
    });
    v.say('a');
    await begun;
    v.stop();
    decoded();
    await settle();
    expect(log.stopped).toEqual(['late']);
  });

  it('stays silent, without a fuss, for a changed text, a line without a voice, a missing file, a file that is no sound', async () => {
    const { v, log } = setup();
    for (const key of ['old', 'nobody', 'gone', 'bad']) {
      v.say(key);
      await settle();
      expect(v.speaking, key).toBe(false);
    }
    expect(log.played).toEqual([]);
    // neither the changed text nor the unknown line cost a download
    expect(log.asked.filter((u) => u.includes('.ogg'))).toEqual(['./voice/en/gone.ogg?v=f-gone', './voice/en/bad.ogg?v=f-bad']);
  });

  it('asks for the list again after a failure, and once only when it has it', async () => {
    let down = true;
    let lists = 0;
    const { v } = setup({
      fetcher: (async (url: string) => {
        if (!url.endsWith('manifest.json')) return new Response('a');
        lists++;
        if (down) throw new TypeError('offline');
        return new Response(JSON.stringify(MANIFEST));
      }) as unknown as typeof fetch,
    });
    v.say('a');
    await settle();
    expect(v.speaking).toBe(false);
    down = false;
    v.say('a');
    await settle();
    expect(v.speaking).toBe(true);
    v.say('b');
    await settle();
    expect(lists).toBe(2);
  });

  it('fetches nothing when voices are off, sound is not allowed yet or the page is hidden', async () => {
    const off = setup();
    off.v.enable(false);
    const waiting = setup({ ready: () => false });
    const hidden = setup({ hidden: () => true });
    for (const { v, log } of [off, waiting, hidden]) {
      v.say('a');
      await settle();
      expect(log.asked).toEqual([]);
    }
    const { v, log } = setup();
    v.say('a');
    await settle();
    v.enable(false);
    expect(log.stopped).toEqual(['a']);
  });

  it('a polite line waits for nobody: silent while another is read', async () => {
    const { v, log } = setup();
    v.say('a');
    v.say('b', true)();
    await settle();
    expect(log.played).toEqual(['a']);
    expect(v.speaking).toBe(true);
    v.stop();
    v.say('b', true);
    await settle();
    expect(log.played).toEqual(['a', 'b']);
  });

  it('knows whether there are voices at all', async () => {
    expect(await setup().v.exist()).toBe(true);
    const none = (async () => new Response('{"en":{},"fr":{}}')) as unknown as typeof fetch;
    expect(await setup({ fetcher: none }).v.exist()).toBe(false);
    const lost = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    expect(await setup({ fetcher: lost }).v.exist()).toBe(false);
  });

  it('the volume is a setting like the others', () => {
    expect(mergeSettings({}).voice).toBeGreaterThan(0);
    expect(mergeSettings({ voice: 0 }).voice).toBe(0);
    expect(mergeSettings({ voice: true as unknown as number }).voice).toBeGreaterThan(0);
  });
});

describe('the lines to be read', () => {
  it('are the same in both languages, always read the same, and are texts the game shows', () => {
    const keys = (l: string) => LINES.filter((x) => x.lang === l).map((x) => x.key).sort();
    expect(keys('fr')).toEqual(keys('en'));
    for (const l of LINES) expect(fixedText(l.text), l.key).toBe(true);
    expect(LINES.some((l) => l.key === questText('ashgate', 'brief').k)).toBe(true);
  });

  it('tell every meeting on the road, and all that may come of it', () => {
    const read = new Set(LINES.map((l) => l.key));
    for (const id of MEETING_IDS) {
      const told = ROAD_OPTIONS.flatMap((o) => ['ok', ...(MEETINGS[id][o].bad ? ['bad'] : [])].map((end) => `${o}.${end}`));
      for (const part of ['text', ...told]) expect(read.has(`meet.${id}.${part}`), `${id} ${part}`).toBe(true);
    }
  });

  it('leave out answers the player picks, names, goals and numbers', () => {
    for (const key of ['talk.reeve.hello.who', 'talk.any.east', 'talk.gold', 'quest.ashgate.goal', 'place.mill.name', 'road.toll_bridge.a', 'vale.again.desc', 'result.won']) expect(roleOf(key), key).toBeNull();
    expect(['meet.axle', 'meet.axle.a', 'meet.kicker'].map(roleOf)).toEqual([null, null, null]);
    expect(LINES.some((l) => l.key === 'result.wonText')).toBe(false);
    expect(['foe.throne.line', 'result.ashgate.spoken', 'msg.hounds', 'talk.reeve.hello', 'foe.elite.burning'].map(roleOf)).toEqual(['foe.throne', 'narrator', 'narrator', 'reeve', null]);
  });
});

describe('packing', () => {
  it('takes the new good lines, keeps the shipped ones whose text stands, drops the rest', () => {
    const l = (key: string, hash: string) => ({ key, lang: 'en' as const, role: 'narrator', text: '', hash });
    const { take, keep, without } = plan(
      [l('new', '1'), l('failed', '2'), l('changed', '3'), l('shipped', '4'), l('reworded', '5')],
      { 'en/new': { hash: '1', ok: true }, 'en/failed': { hash: '2', ok: false }, 'en/changed': { hash: '0', ok: true } },
      { en: { shipped: ['4', 'f'], reworded: ['0', 'f'], new: ['1', 'f'] } },
    );
    expect([take, keep, without].map((x) => x.map((y) => y.key))).toEqual([['new'], ['shipped'], ['failed', 'changed', 'reworded']]);
  });

  it('every role has a voice in both languages, a foe the villain’s if it has none of its own', () => {
    const cfg = JSON.parse(readFileSync('voice/voices.json', 'utf8')) as { cast: Record<string, Record<string, string>>; voices: Record<string, { role: string }>; refs: Record<string, unknown> };
    for (const l of LINES) {
      const voice = (cfg.cast[l.role] ?? (l.role.startsWith('foe.') ? cfg.cast.villain : {}))[l.lang];
      expect(cfg.voices[voice], `${l.role} ${l.lang}`).toBeDefined();
    }
    for (const v of Object.values(cfg.voices)) expect(cfg.refs[v.role], v.role).toBeDefined();
  });
});

describe('shipped voices', () => {
  it('are known by the words as the game shows them, in both languages', async () => {
    await ensureLang('fr');
    for (const l of LINES) expect(l.hash, `${l.lang} ${l.key}`).toBe(textHash(t(l.key as Key, undefined, l.lang)));
  });

  const manifest = JSON.parse(readFileSync('public/voice/manifest.json', 'utf8')) as VoiceManifest;
  const tables: Record<string, Record<string, string>> = { en, fr };

  it('every line listed has its file and a text of the game, and no file is left unlisted', () => {
    for (const [lang, lines] of Object.entries(manifest)) {
      for (const [key, [text, file]] of Object.entries(lines)) {
        expect(tables[lang][key], `${lang} ${key}`).toBeDefined();
        expect(text).toMatch(/^[0-9a-f]{8}$/);
        expect(file).toMatch(/^[0-9a-f]{8}$/);
        expect(existsSync(`public/${voicePath(lang, key)}`), `${lang} ${key}`).toBe(true);
      }
      const dir = `public/voice/${lang}`;
      const files = existsSync(dir) ? readdirSync(dir).map((f) => f.replace(/\.ogg$/, '')) : [];
      expect(files.sort()).toEqual(Object.keys(lines).sort());
    }
  });
});
