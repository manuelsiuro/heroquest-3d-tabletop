import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { t, useLang } from '../../i18n';
import type { LogLine, Tone } from '../chronicle';
import { cap, tr } from '../text';

const TONE: Record<Tone, string> = {
  info: 'text-bone/80',
  combat: 'text-[#ffc59a]',
  danger: 'text-[#ff8a74]',
  treasure: 'text-brass-hi',
  magic: 'text-[#c9b6ff]',
  victory: 'text-moss',
};

export function Chronicle({ lines, onClose }: { lines: LogLine[]; onClose(): void }) {
  useLang();
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [lines.length]);
  return (
    <aside
      className="panel anim-fade absolute right-2 z-10 flex w-[min(340px,calc(100vw-16px))] flex-col sm:right-4"
      style={{ top: 'calc(var(--safe-top) + 64px)', bottom: 'calc(var(--safe-bottom) + var(--actionbar-h, 92px) + 150px)' }}
      aria-label={t('hud.chronicle')}
    >
      <header className="flex items-center px-3 pt-2 pb-1">
        <h2 className="font-display flex-1 text-sm text-brass-hi">{t('hud.chronicle')}</h2>
        <button className="btn btn-ghost btn-icon h-9 min-h-9 w-9 min-w-9" onClick={onClose} aria-label={t('menu.close')}>
          <X size={16} />
        </button>
      </header>
      <ol className="scroll-y flex-1 px-3 pb-3 text-[13px] leading-snug" aria-live="polite">
        {lines.map((l, i) => (
          <li key={l.id} className={`py-0.5 ${TONE[l.tone]}`}>
            {(i === 0 || lines[i - 1].round !== l.round) && (
              <span className="mt-1 mb-0.5 block text-[10px] tracking-widest text-ash/70 uppercase">{t('hud.round', { n: l.round })}</span>
            )}
            {cap(tr(l.text))}
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
    </aside>
  );
}
