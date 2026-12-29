// A page of the campaign's story, laid over a scene: who it is about, its words on parchment, and the
// way on at the player's own pace. The prologue and the epilogue are made of these.
import { useEffect, type ReactNode, type Ref } from 'react';
import { audio } from '../../game/audio';
import { useVoice, voice } from '../../game/voice';
import { t } from '../../i18n';
import { useGoesOn } from '../components/device';
import { inFieldOrDialog, useWindowKeys } from '../components/hooks';
import { Icon } from '../forge/icons';

/** The sheet's place: at the foot of a tall screen, at the right of a wide one. */
export function StoryFrame({ children, panel, tall }: { children: ReactNode; panel?: Ref<HTMLElement>; /** Much to read: on a tall screen it takes more of the scene. */ tall?: boolean }) {
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col justify-end [@media(min-aspect-ratio:9/10)]:flex-row [@media(min-aspect-ratio:9/10)]:items-center">
      <div className="f-wash-b absolute inset-x-0 bottom-0 h-[70%] [@media(min-aspect-ratio:9/10)]:hidden" />
      <div className="f-wash-r absolute inset-y-0 right-0 hidden w-[60%] [@media(min-aspect-ratio:9/10)]:block" />
      <section
        ref={panel}
        className={`relative flex ${tall ? 'max-h-[86%]' : 'max-h-[72%]'} min-h-0 w-full flex-col px-3 [@media(min-aspect-ratio:9/10)]:max-h-full [@media(min-aspect-ratio:9/10)]:w-[min(34rem,54%)] [@media(min-aspect-ratio:9/10)]:py-3 [@media(min-aspect-ratio:9/10)]:pr-5`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}
      >
        {children}
      </section>
    </div>
  );
}

export function StorySheet({ kicker, title, face, lines, page, of, next, skip, onBack, onNext, onSkip, children }: {
  kicker: string;
  title: string;
  face?: ReactNode;
  /** The keys of its texts, read aloud one after the other. */
  lines: readonly string[];
  /** Which page this is, from 0. */
  page: number;
  of: number;
  next: string;
  skip: string;
  onBack?(): void;
  onNext(): void;
  onSkip(): void;
  children?: ReactNode;
}) {
  useVoice(lines[0]);
  const rest = lines.slice(1).join();
  useEffect(() => {
    if (rest) rest.split(',').forEach((k) => voice.then(k));
  }, [rest]);

  useGoesOn(onNext, lines);

  const turn = (go: () => void) => {
    audio.play('page');
    go();
  };
  useWindowKeys((e) => {
    if (inFieldOrDialog(e) || e.repeat) return;
    if (e.key === 'ArrowRight') turn(onNext);
    else if (e.key === 'ArrowLeft' && onBack) turn(onBack);
    else if (e.key === 'Escape') turn(onSkip);
    else return;
    e.preventDefault();
  });

  return (
    <article className="f-panel pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
      <header className="flex items-center gap-3 px-5 pt-5 pb-2 sm:px-6 [@media(max-height:520px)]:pt-3 [@media(max-height:520px)]:pb-1">
        {face}
        <div className="min-w-0 flex-1">
          <p className="f-kicker">{kicker}</p>
          <h1 className="f-title text-[1.4rem] leading-tight sm:text-[1.6rem] [@media(max-height:520px)]:text-[1.15rem]">{title}</h1>
        </div>
      </header>
      <div key={page} className="scroll-y anim-fade min-h-0 flex-1 px-5 sm:px-6" aria-live="polite">
        <div className="f-sheet px-4 py-3">
          {lines.flatMap((k) => t(k).split('\n')).map((words, i) => (
            <p key={i} className={`mb-2 text-[1.02rem] leading-relaxed last:mb-0 [@media(max-height:520px)]:text-[0.94rem] [@media(max-height:520px)]:leading-snug ${i ? '' : 'first-letter:float-left first-letter:mr-1.5 first-letter:font-display first-letter:text-[2.4rem] first-letter:leading-[0.9] first-letter:text-[#7d2c0c]'}`}>
              {words}
            </p>
          ))}
        </div>
        {children}
      </div>
      <footer className="flex flex-col gap-1.5 px-5 pt-2.5 pb-5 sm:px-6 [@media(max-height:520px)]:pt-1.5 [@media(max-height:520px)]:pb-3.5">
        <div className="flex gap-1.5">
          {onBack && (
            <button className="f-btn f-btn-icon !h-auto !min-h-12" onClick={() => turn(onBack)} aria-label={t('ending.back')} title={t('ending.back')}>
              <Icon name="back" size={18} />
            </button>
          )}
          <button className="f-btn f-btn-ember !min-h-12 min-w-0 flex-1 text-[1.02rem]" onClick={() => turn(onNext)} autoFocus>
            {next}
          </button>
        </div>
        <div className="flex min-h-11 items-center justify-between gap-3 pl-2 [@media(max-height:520px)]:-my-1.5">
          <p className="flex items-center gap-3">
            <span className="sr-only">{t('ending.page', { page: page + 1, of })}</span>
            {Array.from({ length: of }, (_, i) => (
              <span key={i} aria-hidden="true" className={`size-1.5 rotate-45 ${i === page ? 'bg-[#ffcf7a] outline-1 outline-offset-2 outline-[#d9a35a]' : i < page ? 'bg-[#b8793f]' : 'bg-[#4a3a2c]'}`} />
            ))}
          </p>
          {page < of - 1 && (
            <button className="skip min-h-11 px-2 text-[0.86rem] text-[#cdbb98] underline decoration-[#7d6f5d] underline-offset-4" onClick={() => turn(onSkip)}>
              {skip}
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}
