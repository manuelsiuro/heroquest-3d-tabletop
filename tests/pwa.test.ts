// The offline download as the settings follow it, and the boot guard of index.html.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadOfflinePack, type OfflineProgress } from '../src/ui/pwa';

describe('the offline download', () => {
  let heard: Set<(e: { data: unknown }) => void>;
  let asked: { deep: boolean; id: string }[];
  const say = (id: string | undefined, done: number, total = 100, failed = 0) => [...heard].forEach((f) => f({ data: { type: 'OFFLINE_PROGRESS', id, done, total, failed } }));
  beforeEach(() => {
    vi.useFakeTimers();
    heard = new Set();
    asked = [];
    vi.stubGlobal('navigator', {
      serviceWorker: {
        controller: { postMessage: (m: (typeof asked)[0]) => asked.push(m) },
        addEventListener: (_: string, f: (e: { data: unknown }) => void) => heard.add(f),
        removeEventListener: (_: string, f: (e: { data: unknown }) => void) => heard.delete(f),
      },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('goes on for as long as files arrive, and fails after a long silence', async () => {
    let end: boolean | undefined;
    void downloadOfflinePack(false, () => {}).then((ok) => (end = ok));
    for (let n = 1; n < 20; n++) {
      await vi.advanceTimersByTimeAsync(60_000);
      say(asked[0].id, n);
    }
    expect(end).toBeUndefined();
    await vi.advanceTimersByTimeAsync(121_000);
    expect(end).toBe(false);
    expect(heard.size).toBe(0);
  });

  it('two at once each follow their own', async () => {
    const seen: OfflineProgress[][] = [[], []];
    const both = [downloadOfflinePack(false, (p) => seen[0].push(p)), downloadOfflinePack(true, (p) => seen[1].push(p))];
    const [a, b] = asked;
    say(a.id, 1, 2);
    say(b.id, 50, 500);
    say(a.id, 2, 2);
    say(b.id, 500, 500, 3);
    expect(await Promise.all(both)).toEqual([true, false]);
    expect(seen.map((l) => l.map((p) => p.done))).toEqual([[1, 2], [50, 500]]);
  });

  it('a worker of an older build, which gives no id, is heard', async () => {
    const got = downloadOfflinePack(false, () => {});
    say(undefined, 100);
    expect(await got).toBe(true);
  });
});

describe('the boot guard', () => {
  const code = readFileSync('index.html', 'utf8').split('<script>')[1].split('</script>')[0];
  /** Runs the page's guard: what it does once `loaded` (the code has run or failed) and a while has passed. */
  async function boot(o: { loaded: boolean; booted?: boolean; server?: boolean }) {
    vi.useFakeTimers();
    const on: Record<string, () => void> = {};
    const dropped: string[] = [];
    let reloads = 0;
    const kept = new Map<string, string>();
    runInNewContext(code, {
      window: { caches: true, __ashenBooted: o.booted },
      addEventListener: (t: string, f: () => void) => (on[t] = f),
      setTimeout,
      Promise,
      sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) },
      navigator: { serviceWorker: { getRegistrations: async () => [] } },
      caches: { keys: async () => ['ashen-1', 'ashen-media-v1'], delete: async (k: string) => dropped.push(k) },
      fetch: async () => (o.server === false ? Promise.reject(new TypeError('offline')) : { ok: true }),
      location: { reload: () => reloads++ },
    });
    if (o.loaded) on.DOMContentLoaded?.();
    await vi.advanceTimersByTimeAsync(60_000);
    vi.useRealTimers();
    return { dropped, reloads };
  }
  it('saves a page whose code is broken, and leaves the models kept', async () => expect(await boot({ loaded: true })).toEqual({ dropped: ['ashen-1'], reloads: 1 }));
  it('waits for a slow connection', async () => expect(await boot({ loaded: false })).toEqual({ dropped: [], reloads: 0 }));
  it('keeps the offline copy when there is no server to load another from', async () => expect(await boot({ loaded: true, server: false })).toEqual({ dropped: [], reloads: 0 }));
  it('has nothing to do once the game runs', async () => expect(await boot({ loaded: true, booted: true })).toEqual({ dropped: [], reloads: 0 }));
});
