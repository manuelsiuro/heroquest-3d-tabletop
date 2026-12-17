// Holds a quest back until the miniatures it needs are loaded, and offers a
// retry when the download fails (first visit on a bad connection).
import { ReactNode, useEffect, useState } from 'react';
import { t, useLang } from '../../i18n';
import { loadFigures } from '../../render/models';

export function FigureGate({ ids, onBack, children }: { ids: readonly string[]; onBack(): void; children: ReactNode }) {
  useLang();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    setState('loading');
    // a stalled connection never fails on its own: give up after a while and offer the retry
    const timer = window.setTimeout(() => {
      if (live) setState((s) => (s === 'loading' ? 'failed' : s));
    }, 30000);
    loadFigures(key ? key.split(',') : []).then(
      () => live && setState('ready'),
      (e) => {
        console.error(e);
        if (live) setState('failed');
      }
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, attempt]);

  if (state === 'ready') return <>{children}</>;
  return (
    <div className="flex h-full items-center justify-center p-6 text-center">
      {state === 'loading' ? (
        <div>
          <p className="mb-5 font-display text-lg tracking-wide text-bone/80" role="status">
            {t('misc.loadingFigures')}
          </p>
          <button className="btn" onClick={onBack}>
            {t('menu.back')}
          </button>
        </div>
      ) : (
        <div className="panel max-w-md p-6" role="alert">
          <p className="mb-4">{t('misc.figuresFailed')}</p>
          <div className="flex justify-center gap-3">
            <button className="btn" onClick={onBack}>
              {t('menu.back')}
            </button>
            <button className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)} data-autofocus>
              {t('misc.retry')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
