import { memo, useEffect, useRef } from 'react';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import type { LogLine, Tone } from '../chronicle';
import { cap, tr } from '../text';
import { Icon } from '../forge/icons';

const TONE: Record<Tone, string> = {
  info: 'f-ink-info',
  combat: 'f-ink-combat',
  danger: 'f-ink-danger font-medium',
  treasure: 'f-ink-treasure font-medium',
  magic: 'f-ink-magic',
  victory: 'f-ink-victory font-medium',
};

const TONE_GLYPH: Record<Tone, string> = {
  info: '',
  combat: '⚔ ',
  danger: '▲ ',
  treasure: '◆ ',
  magic: '✦ ',
  victory: '★ ',
};

export const Chronicle = memo(function Chronicle({ lines, calm, onClose }: { lines: LogLine[]; /** A village: its lines have no rounds. */ calm?: boolean; onClose(): void }) {
  useLang();
  const end = useRef<HTMLLIElement>(null);
  // the last line, not the count: a full chronicle keeps its length as new lines push old ones out
  const last = lines.at(-1)?.id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [last]);
  return (
    <aside
      className="forge-ui f-sheet anim-fade absolute right-2 z-10 flex w-[min(21.25rem,calc(100vw-16px))] flex-col drop-shadow-[0_10px_20px_rgba(0,0,0,0.7)] sm:right-4"
      // as long as what it tells: the first rounds leave the board in sight, a long quest fills the side
      style={{ top: 'var(--topbar-h, calc(var(--safe-top) + 70px))', maxHeight: 'calc(100dvh - var(--topbar-h, calc(var(--safe-top) + 70px)) - var(--safe-bottom) - var(--actionbar-h, 92px) - var(--tray-h, 150px))' }}
      aria-label={t('hud.chronicle')}
    >
      <header className="flex items-center px-4 pt-3 pb-1">
        <h2 className="flex-1 font-[family-name:var(--font-display)] text-[0.95rem] font-bold tracking-[0.08em] text-[#4a2c12]">{t('hud.chronicle')}</h2>
        <button className="f-ghost" onClick={onClose} aria-label={t('menu.close')}>
          <Icon name="close" size={15} />
        </button>
      </header>
      <div className="mx-4 h-px bg-[linear-gradient(90deg,transparent,rgba(74,44,18,0.55),transparent)]" />
      <ol className="scroll-y min-h-0 flex-1 px-4 pt-1 pb-4 text-[0.92rem] leading-snug" aria-live="polite">
        {lines.map((l, i) => (
          <li key={l.id} className={`py-0.5 ${TONE[l.tone]}`}>
            {!calm && (i === 0 || lines[i - 1].round !== l.round) && (
              <span className="mt-2 mb-0.5 block font-[family-name:var(--font-display)] text-[0.66rem] font-bold tracking-[0.25em] text-[#5c3210] uppercase">
                {t('hud.round', { n: l.round })}
              </span>
            )}
            <span aria-hidden="true" className="opacity-70 text-[0.78em]">{TONE_GLYPH[l.tone]}</span>
            {cap(tr(l.text))}
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
    </aside>
  );
});
