// The worker vite-sw.ts writes, run against caches in memory: figures and music are kept for good,
// but a rebuilt one is fetched again, and nothing the cache does wrong costs the player the file.
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { catalogueFiles, swSource } from '../vite-sw';

const SITE = 'https://game.test/ashen/';
const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);

type Entry = { url: string; res: Response };
class MemoryCache {
  entries: Entry[] = [];
  full = false;
  private at = (key: string | { url: string }, o?: { ignoreSearch?: boolean }) => {
    const url = new URL(typeof key === 'string' ? key : key.url, `${SITE}sw.js`);
    const bare = (u: string) => (o?.ignoreSearch ? u.split('?')[0] : u);
    return (e: Entry) => bare(e.url) === bare(url.href);
  };
  match = async (key: string, o?: object) => this.entries.find(this.at(key, o))?.res.clone();
  keys = async (key: string, o?: object) => this.entries.filter(this.at(key, o)).map((e) => ({ url: e.url }));
  delete = async (key: string | { url: string }, o?: object) => void (this.entries = this.entries.filter((e) => !this.at(key, o)(e)));
  put = async (key: string, res: Response) => {
    if (this.full) throw new Error('QuotaExceededError');
    await this.delete(key);
    this.entries.push({ url: new URL(key, `${SITE}sw.js`).href, res });
  };
}

let cache: MemoryCache;
/** What the site serves now, by file; null: no network. */
let site: Record<string, string> | null;
let asked: string[];

/** The worker of a build whose figures are `media`, as a function from an address to what the page gets. */
function worker(media: Record<string, string>, opts: { caches?: boolean; deep?: Record<string, string>; on?: Record<string, (e: unknown) => void> } = {}) {
  const on = opts.on ?? {};
  runInNewContext(swSource('v1', ['./'], Object.fromEntries(Object.entries(media).map(([f, body]) => [f, sha(body)])), opts.deep ?? {}), {
    self: { addEventListener: (t: string, f: (e: unknown) => void) => (on[t] = f) },
    location: new URL(`${SITE}sw.js`),
    caches: { open: async () => (opts.caches === false ? Promise.reject(new Error('blocked')) : cache) },
    fetch: async (req: string | { url: string }) => {
      const url = typeof req === 'string' ? req : req.url;
      asked.push(url);
      const body = site?.[url.slice(SITE.length).split('?')[0]];
      if (!site) throw new TypeError('no network');
      return new Response(body ?? 'gone', { status: body === undefined ? 404 : 200 });
    },
    URL, crypto: globalThis.crypto, Uint8Array,
  });
  return async (file: string) => {
    let answer: Promise<Response> | undefined;
    const later: Promise<unknown>[] = [];
    on.fetch({ request: { method: 'GET', url: SITE + file, mode: 'cors' }, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => later.push(p) });
    const res = await answer!;
    await Promise.all(later);
    return res.text();
  };
}

const KNIGHT = 'models/knight.glb';

describe('the service worker and the figures', () => {
  beforeEach(() => {
    cache = new MemoryCache();
    site = { [KNIGHT]: 'old' };
    asked = [];
  });

  it('keeps a figure, and fetches it again only when a build changed it', async () => {
    const first = worker({ [KNIGHT]: 'old' });
    expect([await first(KNIGHT), await first(KNIGHT)]).toEqual(['old', 'old']);
    expect(asked.length).toBe(1);
    site = { [KNIGHT]: 'new' };
    const next = worker({ [KNIGHT]: 'new' });
    expect([await next(KNIGHT), await next(KNIGHT)]).toEqual(['new', 'new']);
    expect(asked.length).toBe(2);
    // the old one does not stay behind
    expect(cache.entries.length).toBe(1);
  });

  it('a figure kept by an earlier worker, without its hash, stays if it is the same and goes if not', async () => {
    await cache.put(KNIGHT, new Response('old'));
    expect(await worker({ [KNIGHT]: 'old' })(KNIGHT)).toBe('old');
    expect(asked).toEqual([]);
    cache = new MemoryCache();
    await cache.put(KNIGHT, new Response('older'));
    expect(await worker({ [KNIGHT]: 'old' })(KNIGHT)).toBe('old');
    expect(cache.entries.length).toBe(1);
  });

  it('offline, an older figure is better than none', async () => {
    await cache.put(KNIGHT, new Response('old'));
    site = null;
    expect(await worker({ [KNIGHT]: 'new' })(KNIGHT)).toBe('old');
  });

  it('a full disk or blocked caches still give the page its figure', async () => {
    cache.full = true;
    expect(await worker({ [KNIGHT]: 'old' })(KNIGHT)).toBe('old');
    expect(await worker({ [KNIGHT]: 'old' }, { caches: false })(KNIGHT)).toBe('old');
  });

  it('one download keeps the figures, the music and the catalogue, and tells how far it is', async () => {
    const FOE = 'bestiary/imp.glb';
    site = { [KNIGHT]: 'old', [FOE]: 'imp' };
    const on: Record<string, (e: unknown) => void> = {};
    worker({ [KNIGHT]: 'old' }, { on, deep: { [FOE]: 'abc' } });
    const news: Array<{ done: number; total: number; failed: number; id: string }> = [];
    await new Promise((over) => on.message({ data: { type: 'CACHE_ALL_OFFLINE', id: '1' }, source: { postMessage: (m: (typeof news)[0]) => news.push(m) }, waitUntil: (p: Promise<unknown>) => void p.then(over) }));
    expect(news.at(-1)).toMatchObject({ id: '1', done: 2, total: 2, failed: 0 });
    expect(cache.entries).toHaveLength(2);
  });

  it('a file that is not there is not kept', async () => {
    site = {};
    await worker({ [KNIGHT]: 'old' })(KNIGHT);
    expect(cache.entries).toEqual([]);
  });
});

it('every file of the catalogue the game loads has its hash, the finds’ models too', () => {
  const files = catalogueFiles('public');
  for (const dir of ['bestiary', 'relics']) for (const f of readdirSync(`public/${dir}`)) expect(files[`${dir}/${f}`], f).toMatch(/^[0-9a-f]{8}$/);
});

describe('spoken lines', () => {
  it('are kept once played, one recording a line, and an outdated one is never played', async () => {
    const get = worker({});
    site = { 'voice/en/a.ogg': 'first words' };
    expect(await get('voice/en/a.ogg?v=1')).toBe('first words');
    site = null;
    expect(await get('voice/en/a.ogg?v=1')).toBe('first words');
    // the line has changed since: better silent than other words than the screen's
    await expect(get('voice/en/a.ogg?v=2')).rejects.toThrow('no network');
    site = { 'voice/en/a.ogg': 'new words' };
    expect(await get('voice/en/a.ogg?v=2')).toBe('new words');
    expect(cache.entries).toHaveLength(1);
  });
});

describe('a new build', () => {
  /** Its worker, with the caches the browser has and the windows open on the game. */
  function build(stores: Map<string, MemoryCache>, windows: string[], blocked = false) {
    const on: Record<string, (e: unknown) => void> = {};
    runInNewContext(swSource('v2', ['./'], {}, {}), {
      self: { addEventListener: (t: string, f: (e: unknown) => void) => (on[t] = f), clients: { matchAll: async () => windows.map((url) => ({ url })), claim: async () => {} } },
      location: new URL(`${SITE}sw.js`),
      caches: {
        open: async (k: string) => (blocked ? Promise.reject(new Error('blocked')) : stores.set(k, stores.get(k) ?? new MemoryCache()).get(k)),
        keys: async () => [...stores.keys()],
        delete: async (k: string) => stores.delete(k),
        match: async (req: { url: string }) => {
          if (blocked) throw new Error('blocked');
          for (const c of stores.values()) {
            const hit = await c.match(req.url);
            if (hit) return hit;
          }
        },
      },
      fetch: async (req: { url: string }) => new Response(`network ${req.url.slice(SITE.length)}`),
      URL,
    });
    const run = (e: string) => new Promise((over) => on[e]({ waitUntil: (p: Promise<unknown>) => void p.then(over) }));
    const get = async (file: string, mode = 'cors') => {
      let answer: Promise<Response>;
      on.fetch({ request: { method: 'GET', url: SITE + file, mode }, respondWith: (p: Promise<Response>) => (answer = p) });
      return (await answer!).text();
    };
    return { run, get };
  }
  const PART = 'assets/Journal-1.js';
  const kept = async () => {
    const old = new MemoryCache();
    await old.put(PART, new Response('old part'));
    return new Map([['ashen-v1', old], ['another-game', new MemoryCache()]]);
  };

  it('takes the place of the one before', async () => {
    const stores = await kept();
    // (a page of another game of the same site is no window of this one)
    await build(stores, [SITE, 'https://game.test/other/']).run('activate');
    expect([...stores.keys()]).toEqual(['another-game']);
  });

  it('leaves a second window the parts of the build it still runs', async () => {
    const stores = await kept();
    const sw = build(stores, [SITE, `${SITE}index.html`]);
    await sw.run('activate');
    expect(await sw.get(PART)).toBe('old part');
  });

  it('caches that fail cost the player nothing: the game comes from the network', async () => {
    const sw = build(new Map(), [SITE], true);
    expect(await sw.get('', 'navigate')).toBe('network ');
    expect(await sw.get(PART)).toBe(`network ${PART}`);
  });
});
