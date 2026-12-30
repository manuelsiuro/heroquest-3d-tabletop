import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/** Every file in a folder, recursively. */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/** The folders whose files are kept as they are met, or all at once from Settings: creatures, finds and scenery. */
const DEEP = ['bestiary', 'relics', 'scenery'];
const inDeep = (f: string) => DEEP.some((dir) => f.startsWith(`${dir}/`));

/**
 * The catalogue's files the game loads (the models of creatures, finds and scenery, the finds' pictures), each with a short hash
 * of its content. The game puts it in the address (`?v=`, src/lib/catalogueUrl.ts), so a rebuilt
 * file is fetched again although the service worker keeps every model it has seen.
 */
export const catalogueFiles = (root: string): Record<string, string> => Object.fromEntries(catalogueNames(root).map((f) => [f, contentHash(join(root, f))]));

const catalogueNames = (root: string): string[] =>
  DEEP.flatMap((dir) =>
    readdirSync(join(root, dir))
      .sort()
      .filter((f) => /\.(glb|webp)$/.test(f))
      .map((f) => `${dir}/${f}`)
  );

const contentHash = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);

/**
 * The figures, their portraits and the music: what the worker keeps besides the catalogue, each when it is first
 * met (spoken lines come as they are played). So a land's people cost nothing until the company goes there.
 */
const isMedia = (f: string) => (f.endsWith('.glb') || f.endsWith('.ogg') || f.startsWith('traders/')) && !inDeep(f) && !f.startsWith('voice/');

/** What the whole offline pack weighs, in megabytes: the catalogue, the figures with their portraits and the music. */
export function offlineMb(root: string): number {
  const media = walk(root)
    .map((f) => relative(root, f).split('\\').join('/'))
    .filter(isMedia);
  return Math.round([...catalogueNames(root), ...media].reduce((n, f) => n + statSync(join(root, f)).size, 0) / 1e6);
}

/**
 * Writes `sw.js` after the build: a service worker that stores the whole
 * game on the device (so the installed app plays offline). Its cache is
 * named after a hash of the build, so a new deploy replaces it.
 */
export function serviceWorker(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    closeBundle() {
      const out = config.build.outDir;
      const files = walk(out)
        .map((f) => relative(out, f).split('\\').join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !f.endsWith('.woff') && !f.startsWith('dev/') && !f.startsWith('editor/'))
        // the catalogue's models and pictures are kept as they are met, or all at once from Settings
        .filter((f) => !inDeep(f))
        // spoken lines are kept once played; only the list of them comes with the game
        .filter((f) => !(f.startsWith('voice/') && f.endsWith('.ogg')))
        .sort();
      const shellFiles = files.filter((f) => !isMedia(f));
      const media = Object.fromEntries(files.filter(isMedia).map((f) => [f, contentHash(join(out, f))]));
      const hash = createHash('sha256').update(SW);
      for (const f of shellFiles) hash.update(f).update(readFileSync(join(out, f)));
      hash.update(JSON.stringify(media));
      const version = hash.digest('hex').slice(0, 12);
      writeFileSync(join(out, 'sw.js'), swSource(version, ['./', ...shellFiles.map((f) => `./${f}`)], media, catalogueFiles(out)));
    },
  };
}

/** The worker of build `version`. `media` and `deep`: files under the site's root, each with a hash of its content. */
export const swSource = (version: string, shell: string[], media: Record<string, string>, deep: Record<string, string>): string =>
  SW.replace('__VERSION__', version)
    .replace('__SHELL_ASSETS__', JSON.stringify(shell))
    .replace('__MEDIA__', JSON.stringify(media))
    .replace('__DEEP_DIRS__', JSON.stringify(DEEP))
    .replace('__DEEP_ASSETS__', JSON.stringify(Object.entries(deep).map(([f, v]) => `./${f}?v=${v}`)));

const SW = `// Generated at build time (vite-sw.ts): smart split PWA cache.
// Lightweight App Shell precaches on install; heavy 3D models & music cache on demand.
const CACHE = 'ashen-__VERSION__';
const MEDIA_CACHE = 'ashen-media-v1';
const SHELL_ASSETS = __SHELL_ASSETS__;
// the figures, their portraits and the music, each with a hash of its content: kept under it (?v=), so a rebuilt file is fetched again
const MEDIA = __MEDIA__;
const MEDIA_ASSETS = Object.entries(MEDIA).map(([f, v]) => './' + f + '?v=' + v);
// the catalogue's creatures, finds and scenery, each address with a hash of its content
const DEEP_ASSETS = __DEEP_ASSETS__;

const DEEP_DIRS = __DEEP_DIRS__;
const isDeep = (p) => DEEP_DIRS.some((d) => p.includes('/' + d + '/'));
const isVoice = (p) => p.includes('/voice/');
const isMediaUrl = (p) => p.endsWith('.glb') || p.endsWith('.ogg') || p.includes('/traders/') || isDeep(p);

/** The address a media file is kept under: with the hash of its content. */
function addressOf(url) {
  const u = new URL(url, location.href);
  const file = u.pathname.slice(new URL('./', location.href).pathname.length);
  if (!u.search && MEDIA[file]) u.search = '?v=' + MEDIA[file];
  return u.href;
}

/** Keeps a media file, then drops any other version of the same one. */
async function keep(media, url, res) {
  await media.put(url, res);
  for (const old of await media.keys(url, { ignoreSearch: true, ignoreVary: true })) if (old.url !== url) await media.delete(old);
}

/** The file as kept, if it is this version of it. One kept before addresses had a hash is looked into once. */
async function kept(media, url) {
  const hit = await media.match(url, { ignoreVary: true });
  if (hit) return hit;
  const u = new URL(url);
  const v = u.searchParams.get('v');
  const old = v && !isDeep(u.pathname) && !isVoice(u.pathname) && (await media.match(u.origin + u.pathname, { ignoreVary: true }));
  if (!old) return undefined;
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await old.clone().arrayBuffer()));
  if (![...sum].map((b) => b.toString(16).padStart(2, '0')).join('').startsWith(v)) return undefined;
  await keep(media, url, old.clone());
  return old;
}

/** A model, a picture or a loop: the one kept, else from the network (and kept), else, offline, an older one. */
async function mediaFile(e) {
  const url = addressOf(e.request.url);
  const media = await caches.open(MEDIA_CACHE).catch(() => null);
  if (!media) return fetch(e.request);
  const hit = await kept(media, url).catch(() => undefined);
  if (hit) return hit;
  try {
    const res = await fetch(url);
    // a full disk only means it is fetched again next time
    if (res.status === 200) e.waitUntil(keep(media, url, res.clone()).catch(() => {}));
    return res;
  } catch (err) {
    // (never an older recording of a spoken line: it may say other words than the screen)
    const old = !isVoice(url) && (await media.match(url, { ignoreSearch: true, ignoreVary: true }));
    if (old) return old;
    throw err;
  }
}

/** The files a stored index.html loads (./assets/…), which must be stored with it. */
const refsOf = (html) => [...html.matchAll(/(?:src|href)="\\.\\/(assets\\/[^"]+)"/g)].map((m) => './' + m[1]);

/** A stored copy is whole when its index.html and everything it loads are in it. */
async function whole(cache) {
  const page = await cache.match('./index.html');
  if (!page) return false;
  for (const ref of refsOf(await page.text())) if (!(await cache.match(ref))) return false;
  return true;
}

/** Runs async worker tasks with bounded concurrency. */
async function pool(items, limit, fn) {
  let i = 0;
  const run = async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await pool(SHELL_ASSETS, 6, async (url) => {
        const res = await fetch(url + (url.includes('?') ? '&' : '?') + 'sw=' + CACHE, { cache: 'reload' });
        if (!res.ok) throw new Error('could not store ' + url);
        await cache.put(url, res);
      });
      if (!(await whole(cache))) throw new Error('the stored build is not whole');
      for (const key of await caches.keys()) {
        if (key.startsWith('ashen-') && key !== CACHE && key !== MEDIA_CACHE && !(await whole(await caches.open(key)))) {
          self.healing = true;
          await self.skipWaiting();
        }
      }
    })(),
  );
});

/** The builds before this one go; but not while a second window is open, which may still run one and need its other parts: then with the next update. */
async function dropOldBuilds() {
  const home = new URL('./', location.href).href;
  const windows = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((w) => w.url.startsWith(home));
  if (windows.length > 1 && !self.healing) return;
  const old = (await caches.keys()).filter((k) => k.startsWith('ashen-') && k !== CACHE && k !== MEDIA_CACHE);
  await Promise.all(old.map((k) => caches.delete(k)));
}

self.addEventListener('activate', (e) => {
  e.waitUntil(
    dropOldBuilds()
      .then(() => self.clients.claim())
      .then(async () => {
        if (!self.healing) return;
        for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
      }),
  );
});

async function cacheAllOffline(source, id) {
  const assets = [...MEDIA_ASSETS, ...DEEP_ASSETS];
  const media = await caches.open(MEDIA_CACHE);
  const total = assets.length;
  let done = 0;
  let failed = 0;
  const post = () => source?.postMessage({ type: 'OFFLINE_PROGRESS', id, done, total, failed });
  post();
  await pool(assets, 4, async (asset) => {
    try {
      const url = addressOf(asset);
      if (!(await kept(media, url))) {
        const res = await fetch(url);
        if (res.status !== 200) throw new Error(String(res.status));
        await keep(media, url, res);
      }
    } catch {
      failed++;
    } finally {
      done++;
      post();
    }
  });
}

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  else if (e.data && e.data.type === 'CACHE_ALL_OFFLINE') e.waitUntil(cacheAllOffline(e.source, e.data.id));
});

/** A file of the game itself: this build's, else one of the build another window still runs, else from the network (caches that fail cost nothing). */
async function shellFile(req) {
  const page = req.mode === 'navigate';
  const mine = async () => (await caches.open(CACHE)).match(page ? './index.html' : req, { ignoreSearch: page, ignoreVary: true });
  const hit = await mine().catch(() => undefined);
  return hit || (!page && (await caches.match(req, { ignoreVary: true }).catch(() => undefined))) || fetch(req);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (isMediaUrl(url.pathname)) {
    e.respondWith(mediaFile(e));
    return;
  }
  e.respondWith(shellFile(req));
});
`;
