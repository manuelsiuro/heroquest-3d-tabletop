// A new version of the game is ready (pwa.ts found it): the player reloads when they like.
import { useEffect, useState } from 'react';
import { t } from '../../i18n';

/** The update waiting, if there is one; `updating`: the player asked for it, the page is about to reload. */
export function useUpdate(): { updating: boolean; reload(): void } | null {
  const [restart, setRestart] = useState<null | (() => void)>(null);
  const [updating, setUpdating] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setRestart(() => (e as CustomEvent<{ restart: () => void }>).detail.restart);
    window.addEventListener('ashen-update', on);
    return () => window.removeEventListener('ashen-update', on);
  }, []);
  if (!restart) return null;
  return {
    updating,
    reload: () => {
      setUpdating(true);
      restart();
    },
  };
}

export function UpdateBanner({ updating, reload }: { updating: boolean; reload(): void }) {
  return (
    <div
      className="forge-ui f-plate anim-rise fixed top-3 left-1/2 z-[60] flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 py-1.5 pr-1.5 pl-4 text-[0.95rem] text-[#eadbbf]"
      role="status"
    >
      {updating ? (
        // tapped: the new version takes over and the page reloads (a second or two)
        <span className="flex min-h-10 items-center gap-2.5 pr-3" aria-live="polite">
          <span className="size-5 rounded-full border-2 border-[#ffb35c]/25 border-t-[#ffb35c] motion-safe:animate-spin" aria-hidden="true" />
          {t('misc.updating')}
        </span>
      ) : (
        <>
          {t('misc.updateReady')}
          <button className="f-btn f-btn-ember !min-h-10 !px-4" onClick={reload}>
            {t('misc.reload')}
          </button>
        </>
      )}
    </div>
  );
}
