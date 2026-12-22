import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/** Every file in a folder, recursively. */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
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
        // the catalogue's models and pictures are not part of the installed game yet
        .filter((f) => !f.startsWith('bestiary/') && !f.startsWith('relics/'))
        .sort();
      const isMedia = (f: string) => f.endsWith('.glb') || f.endsWith('.ogg');
      const shellFiles = files.filter((f) => !isMedia(f));
      const mediaFiles = files.filter(isMedia);
      const hash = createHash('sha256').update(SW);
      for (const f of shellFiles) hash.update(f).update(readFileSync(join(out, f)));
      const version = hash.digest('hex').slice(0, 12);
      const shellAssets = ['./', ...shellFiles.map((f) => `./${f}`)];
      const mediaAssets = mediaFiles.map((f) => `./${f}`);
      writeFileSync(
        join(out, 'sw.js'),
        SW.replace('__VERSION__', version)
          .replace('__SHELL_ASSETS__', JSON.stringify(shellAssets))
          .replace('__MEDIA_ASSETS__', JSON.stringify(mediaAssets)),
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

const isMediaUrl = (p) => p.endsWith('.glb') || p.endsWith('.ogg');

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

async function cacheAllOffline(source) {
  const media = await caches.open(MEDIA_CACHE);
  const total = MEDIA_ASSETS.length;
  let done = 0;
  let failed = 0;
  const post = () => source?.postMessage({ type: 'OFFLINE_PROGRESS', done, total, failed });
  post();
  await pool(MEDIA_ASSETS, 4, async (url) => {
    try {
      const hit = await media.match(url, { ignoreVary: true });
      if (!hit) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
        await media.put(url, res);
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
  else if (e.data && e.data.type === 'CACHE_ALL_OFFLINE') e.waitUntil(cacheAllOffline(e.source));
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
        if (res.ok) void c.put(req, res.clone());
        return res;
      }),
    );
    return;
  }
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: req.mode === 'navigate', ignoreVary: true })).then((hit) => hit || fetch(req)));
});
`;
