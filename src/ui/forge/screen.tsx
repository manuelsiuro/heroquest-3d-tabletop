// Pieces shared by the menu screens laid over the 3D menu scene.
import type { ReactNode } from 'react';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { Icon } from './icons';
import { StatIcon, type Stat } from './stats';

/** Back button, kicker and title, top left, clear of the notch. `back`: where it goes back to, when it is not the menu. */
export function ScreenHeader({ kicker, title, onBack, back = t('menu.back') }: { kicker?: string; title: string; onBack?(): void; back?: string }) {
  return (
    <header className="pointer-events-auto flex min-w-0 items-center gap-3" style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
      {onBack && (
        <button
          className="f-btn f-btn-icon"
          onClick={() => {
            audio.play('click');
            onBack();
          }}
          aria-label={back}
          title={back}
        >
          <Icon name="back" size={20} />
        </button>
      )}
      <div className="min-w-0">
        {kicker && <p className="f-kicker truncate max-[400px]:!tracking-[0.1em] [@media(max-height:520px)]:!tracking-[0.06em]">{kicker}</p>}
        <h1 className="f-title line-clamp-2 text-[1.6rem] leading-tight max-[400px]:line-clamp-3 max-[400px]:text-[1.25rem] max-[400px]:leading-[1.1] max-[400px]:tracking-[0.02em] sm:text-[2rem] [@media(max-height:520px)]:text-[1.3rem]">{title}</h1>
      </div>
    </header>
  );
}

/** A labelled number in a socket (hero stats). */
export function StatSocket({ label, value, title, stat }: { label: string; value: ReactNode; title?: string; stat?: Stat }) {
  return (
    <div className="f-socket flex flex-col items-center justify-center px-1 py-1.5" title={title}>
      <span className="f-kicker !text-[0.66rem] !tracking-[0.06em]">{label}</span>
      <span className="flex items-center gap-1">
        {stat && <StatIcon stat={stat} size={15} />}
        <span className="f-num text-[1.15rem] leading-none text-[#f0dcb4]">{value}</span>
      </span>
    </div>
  );
}
