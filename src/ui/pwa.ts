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

/** Asks the active service worker to keep all models and music for offline play (`deep`: the Deep Vaults' creatures and finds instead). */
export async function downloadOfflinePack(deep: boolean, onProgress: (p: OfflineProgress) => void): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return false;
  return new Promise<boolean>((resolve) => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; done?: number; total?: number; failed?: number } | null;
      if (!d || d.type !== 'OFFLINE_PROGRESS') return;
      const done = d.done ?? 0;
      const total = d.total ?? 0;
      const failed = d.failed ?? 0;
      onProgress({ done, total, failed });
      if (total === 0 || done >= total) {
        navigator.serviceWorker.removeEventListener('message', onMsg);
        resolve(failed === 0);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    navigator.serviceWorker.controller!.postMessage({ type: 'CACHE_ALL_OFFLINE', deep });
    // Safety timeout if SW doesn't respond
    setTimeout(() => {
      navigator.serviceWorker.removeEventListener('message', onMsg);
      resolve(false);
    }, deep ? 900_000 : 120_000);
  });
}
