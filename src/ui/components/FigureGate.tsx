// Holds a quest back until the miniatures it needs are loaded, and offers a
// retry when the download fails (first visit on a bad connection).
import { ReactNode, useEffect, useState } from 'react';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { useDevice } from './device';
import { loadFigures, loadQuestFigures } from '../../render/models';

export function FigureGate({ ids, title, onBack, children }: { ids: readonly string[]; /** Where the company goes. */ title: string; onBack(): void; children: ReactNode }) {
  useLang();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  /** Miniatures come so far, for the bar. */
  const [come, setCome] = useState(0);
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    setState('loading');
    setCome(0);
    // a stalled connection never fails on its own: after a while with nothing new, give up and offer the retry
    let timer = 0;
    const wait = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (live) setState((s) => (s === 'loading' ? 'failed' : s));
      }, 30000);
    };
    wait();
    const list = key ? key.split(',') : [];
    const all = loadQuestFigures(list);
    for (const id of list)
      loadFigures([id]).then(
        () => {
          if (!live) return;
          wait();
          setCome((n) => n + 1);
        },
        () => {} // (the whole load tells)
      );
    all.then(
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
  // (nobody presses the button of a screen on the wall)
  const wall = useDevice() === 'wall';
  useEffect(() => {
    if (!wall || state !== 'failed') return;
    const again = setTimeout(() => setAttempt((n) => n + 1), 5000);
    return () => clearTimeout(again);
  }, [wall, state]);

  if (state === 'ready') return <>{children}</>;
  return (
    <div className="forge-ui flex h-full items-center justify-center bg-ink p-6 text-center">
      {state === 'loading' ? (
        // (a quest whose miniatures are at hand opens before this shows)
        <div className="anim-fade flex w-[min(20rem,100%)] flex-col items-center" style={{ animationDelay: '0.25s' }}>
          <h1 className="f-title mb-4 text-[1.5rem] leading-tight text-balance">{title}</h1>
          <div
            className="mb-4 h-1.5 w-full overflow-hidden rounded-sm bg-[#1d1712] shadow-[inset_0_1px_3px_#000,0_1px_0_rgba(255,220,170,0.12)]"
            role="progressbar"
            aria-label={t('misc.loadingFigures')}
            aria-valuemin={0}
            aria-valuemax={ids.length}
            aria-valuenow={come}
          >
            <span className="block h-full origin-left bg-[linear-gradient(90deg,#8a2c08,#ff8a3a)] transition-transform duration-300" style={{ transform: `scaleX(${ids.length ? Math.max(0.04, come / ids.length) : 1})` }} />
          </div>
          <p className="f-kicker mb-6 !text-[0.74rem] !tracking-[0.2em] motion-safe:animate-[f-flicker_1.6s_ease-in-out_infinite]" role="status">
            {t('misc.loadingFigures')}
          </p>
          <button className="f-btn" onClick={onBack}>
            {t('menu.back')}
          </button>
        </div>
      ) : (
        <div className="f-panel max-w-md px-8 py-7 [--fw:20px]" role="alert">
          <p className="mb-5 text-[#e3d3b4]">{t('misc.figuresFailed')}</p>
          <div className="flex justify-center gap-3">
            <button className="f-btn" onClick={onBack}>
              {t('menu.back')}
            </button>
            <button className="f-btn f-btn-ember" onClick={() => setAttempt((n) => n + 1)} autoFocus>
              {t('misc.retry')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
