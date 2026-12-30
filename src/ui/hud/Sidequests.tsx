// A delve floor's side quests: a row of small marks under the objective in the top bar, and a
// list with their full titles (the floor's briefing, the results). A written quest has one only for a puzzle.

import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Icon } from '../forge/icons';
import { sidequestLines, type SidequestLine } from '../sidequests';

const COLOR: Record<SidequestLine['status'], string> = {
  open: 'text-[#e8c27a]',
  done: 'text-[#a9d98a]',
  failed: 'text-[#b09484] line-through decoration-1 opacity-75',
};

const iconOf = (l: SidequestLine) => (l.status === 'done' ? 'check' : l.status === 'failed' ? 'close' : l.icon);

/**
 * The top bar's row: an icon, a short name and the progress of each (the full title on hover).
 * `compact`: icons only, on one line that never wraps (short landscape screens, where the row sits
 * at the end of the goal line so the hero cards below keep their room).
 */
export function SidequestChips({ state, compact = false, className = '' }: { state: GameState; compact?: boolean; className?: string }) {
  useLang();
  const lines = sidequestLines(state);
  if (!lines.length) return null;
  if (compact)
    return (
      <ul className={`shrink-0 flex-nowrap items-center gap-1 ${className || 'flex'}`} aria-label={t('side.title')}>
        {lines.map((l) => (
          <li key={l.id} className={`flex items-center ${COLOR[l.status]}`} title={`${l.title}${l.progress ? ` · ${l.progress}` : ''}`}>
            <Icon name={iconOf(l)} size={12} />
            <span className="sr-only">{l.short}</span>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className={`mt-0.5 flex min-w-0 flex-wrap gap-x-2.5 gap-y-0.5 text-[0.74rem] leading-tight max-[400px]:text-[0.7rem] ${className}`} aria-label={t('side.title')}>
      {lines.map((l) => (
        <li key={l.id} className={`flex max-w-full min-w-0 items-center gap-1 ${COLOR[l.status]}`} title={`${l.title}${l.progress ? ` · ${l.progress}` : ''}`}>
          <Icon name={iconOf(l)} size={11} className="shrink-0" />
          <span className="truncate">
            {l.short}
            {l.status === 'open' && l.progress && <span className="text-[#bfae8c]"> · {l.progress}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Every side quest with its full title and where it stands (`dark`: light text for a dark backdrop). */
export function SidequestList({ state, dark = false, heading = false }: { state: GameState; dark?: boolean; heading?: boolean }) {
  useLang();
  const lines = sidequestLines(state);
  if (!lines.length) return null;
  return (
    <div className="flex w-full flex-col gap-1 text-left">
      {heading && (
        <p className={`font-[family-name:var(--font-display)] text-[0.78rem] font-bold tracking-[0.12em] uppercase ${dark ? 'text-[#d9a35a]' : 'text-[#7a2a0c]'}`}>
          {t('side.title')}
        </p>
      )}
      <ul className="flex flex-col gap-0.5 text-[0.9rem] leading-snug [@media(max-height:520px)]:text-[0.82rem]">
        {lines.map((l) => (
          <li key={l.id} className={`flex items-start gap-1.5 ${dark ? COLOR[l.status] : l.status === 'failed' ? 'line-through opacity-70' : ''}`}>
            <Icon name={iconOf(l)} size={14} className={`mt-[0.15em] shrink-0 ${dark ? '' : 'text-[#7a2a0c]'}`} />
            <span>
              {l.title}
              {l.progress && <span className={dark ? 'text-[#cdbb98] italic' : 'italic opacity-75'}> · {l.progress}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
