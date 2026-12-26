import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/** Every file in a folder, recursively. */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/**
 * The catalogue's files the game loads (creatures' models, finds' pictures), each with a short hash
 * of its content. The game puts it in the address (`?v=`, src/lib/catalogueUrl.ts), so a rebuilt
 * file is fetched again although the service worker keeps every model it has seen.
 */
export function catalogueFiles(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [dir, ext] of [['bestiary', '.glb'], ['relics', '.webp']])
    for (const f of readdirSync(join(root, dir)).sort())
      if (f.endsWith(ext)) out[`${dir}/${f}`] = createHash('sha256').update(readFileSync(join(root, dir, f))).digest('hex').slice(0, 8);
  return out;
}

/** What they weigh together, in megabytes. */
export const catalogueMb = (root: string): number => Math.round(Object.keys(catalogueFiles(root)).reduce((n, f) => n + statSync(join(root, f)).size, 0) / 1e6);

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
        .filter((f) => !f.startsWith('bestiary/') && !f.startsWith('relics/'))
        // spoken lines are kept once played; only the list of them comes with the game
        .filter((f) => !(f.startsWith('voice/') && f.endsWith('.ogg')))
        .sort();
      const isMedia = (f: string) => f.endsWith('.glb') || f.endsWith('.ogg');
      const shellFiles = files.filter((f) => !isMedia(f));
      const mediaFiles = files.filter(isMedia);
      const hash = createHash('sha256').update(SW);
      for (const f of shellFiles) hash.update(f).update(readFileSync(join(out, f)));
      const version = hash.digest('hex').slice(0, 12);
      const shellAssets = ['./', ...shellFiles.map((f) => `./${f}`)];
      const mediaAssets = mediaFiles.map((f) => `./${f}`);
      const deepAssets = Object.entries(catalogueFiles(out)).map(([f, v]) => `./${f}?v=${v}`);
      writeFileSync(
        join(out, 'sw.js'),
        SW.replace('__VERSION__', version)
          .replace('__SHELL_ASSETS__', JSON.stringify(shellAssets))
          .replace('__MEDIA_ASSETS__', JSON.stringify(mediaAssets))
          .replace('__DEEP_ASSETS__', JSON.stringify(deepAssets)),
      );
    },
  };
}

const SW = `// Generated at build time (vite-sw.ts): smart split PWA cache.
// Lightweight App Shell precaches on install; heavy 3D models & music cache on demand.
const CACHE = 'ashen-__VERSION__';
const MEDIA_CACHE = 'ashen-media-v1';
const SHELL_ASSETS = __SHELL_ASSETS__;
const MEDIA_ASSETS = __MEDIA_ASSETS__;
// the catalogue's creatures and finds, each address with a hash of its content
const DEEP_ASSETS = __DEEP_ASSETS__;

const isDeep = (p) => p.includes('/bestiary/') || p.includes('/relics/');
// a spoken line's address has a hash of its file too
const isVersioned = (p) => isDeep(p) || (p.includes('/voice/') && p.endsWith('.ogg'));
const isMediaUrl = (p) => p.endsWith('.glb') || p.endsWith('.ogg') || isDeep(p);

/** Keeps a media file, and drops an older version of the same one. */
async function keep(media, req, res) {
  const url = new URL(typeof req === 'string' ? req : req.url, location.href);
  if (isVersioned(url.pathname)) await media.delete(url.pathname, { ignoreSearch: true, ignoreVary: true });
  await media.put(req, res);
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

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ashen-') && k !== CACHE && k !== MEDIA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(async () => {
        if (!self.healing) return;
        for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
      }),
  );
});

async function cacheAllOffline(source, assets) {
  const media = await caches.open(MEDIA_CACHE);
  const total = assets.length;
  let done = 0;
  let failed = 0;
  const post = () => source?.postMessage({ type: 'OFFLINE_PROGRESS', done, total, failed });
  post();
  await pool(assets, 4, async (url) => {
    try {
      const hit = await media.match(url, { ignoreVary: true });
      if (!hit) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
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
  else if (e.data && e.data.type === 'CACHE_ALL_OFFLINE') e.waitUntil(cacheAllOffline(e.source, e.data.deep ? DEEP_ASSETS : MEDIA_ASSETS));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (isMediaUrl(url.pathname)) {
    // Persistent media cache: serve cached .glb/.ogg first, populate on first fetch
    e.respondWith(
      caches.open(MEDIA_CACHE).then(async (c) => {
        const hit = await c.match(req, { ignoreVary: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) void keep(c, req, res.clone());
        return res;
      }),
    );
    return;
  }
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: req.mode === 'navigate', ignoreVary: true })).then((hit) => hit || fetch(req)));
});
`;
