/**
 * Installed app (production builds only): registers the offline service
 * worker. A new version downloads in the background; an update waiting at
 * launch takes over right away, and one found while the game is open is
 * offered to the player (`onUpdate`), who restarts when ready.
 */
export function registerServiceWorker(onUpdate: (restart: () => void) => void) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !isSecureContext) return;
  const restart = (worker: ServiceWorker) => () => {
    let reloading = false;
    const reload = () => {
      if (reloading) return;
      reloading = true;
      location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    // Already in charge (another tab switched to it) or replaced by a newer one: no hand-over
    // will come, so reload now; this page still runs the old build.
    if (worker.state === 'activated' || worker.state === 'redundant') return reload();
    worker.postMessage('skipWaiting');
    // Never leave the player watching "Updating…": reload anyway if the hand-over is slow.
    setTimeout(reload, 6000);
  };
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      // An update found last time is waiting: switch to it now, before anything starts.
      if (reg.waiting && navigator.serviceWorker.controller) {
        restart(reg.waiting)();
        return;
      }
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          // "installed" with a page already controlled: a new version is ready and waiting.
          if (worker.state === 'installed' && navigator.serviceWorker.controller) onUpdate(restart(worker));
        });
      });
      // Installed apps stay open for days: look for a new version when it comes back, and now and then.
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
      setInterval(check, 30 * 60_000);
    } catch {
      // No offline mode (private window, blocked storage): the game still runs online.
    }
  });
}

export interface OfflineProgress {
  done: number;
  total: number;
  failed: number;
}

/** A download with no news for this long has failed (one slow file may take a while). */
const SILENCE_MS = 120_000;
let downloads = 0;

/** Asks the active service worker to keep all models and music for offline play (`deep`: the catalogue's creatures and finds instead). */
export async function downloadOfflinePack(deep: boolean, onProgress: (p: OfflineProgress) => void): Promise<boolean> {
  const sw = navigator.serviceWorker as ServiceWorkerContainer | undefined;
  const worker = sw?.controller;
  if (!sw || !worker) return false;
  // several can run at once: each listens for its own news only
  const id = `${Date.now()}.${++downloads}`;
  return new Promise<boolean>((resolve) => {
    let silence: ReturnType<typeof setTimeout>;
    const end = (ok: boolean) => {
      clearTimeout(silence);
      sw.removeEventListener('message', onMsg);
      resolve(ok);
    };
    const wait = () => {
      clearTimeout(silence);
      silence = setTimeout(() => end(false), SILENCE_MS);
    };
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; id?: string; done?: number; total?: number; failed?: number } | null;
      // (a worker of an older build gives no id)
      if (!d || d.type !== 'OFFLINE_PROGRESS' || (d.id !== undefined && d.id !== id)) return;
      const { done = 0, total = 0, failed = 0 } = d;
      wait();
      onProgress({ done, total, failed });
      if (total === 0 || done >= total) end(failed === 0);
    };
    sw.addEventListener('message', onMsg);
    worker.postMessage({ type: 'CACHE_ALL_OFFLINE', deep, id });
    wait();
  });
}
