import type { MouseEvent } from 'react';
import { keyLabel, t } from '../../i18n';
import { Icon } from '../forge/icons';
import type { Btn } from './heroButtons';
import { keyOf } from './keys';

/** One action of the bar, with its key and its tooltip. */
export function ActionButton({ b, live, on, reason, pressed, quiet, onHover, onClick }: {
  b: Btn;
  /** The hero may be given orders now. */
  live: boolean;
  /** This one can be done. */
  on: boolean;
  /** Why it cannot. */
  reason: string;
  pressed: boolean;
  /** No tooltip for now. */
  quiet: boolean;
  onHover(): void;
  onClick(e: MouseEvent<HTMLButtonElement>): void;
}) {
  return (
    <button
      className={`f-socket f-slot group relative h-auto min-h-[3.75rem] last:col-end-[-1] min-w-0 px-0.5 py-2 text-[0.66rem] max-[400px]:text-[10.5px] tracking-[0.01em] max-[400px]:tracking-[-0.02em] sm:min-w-[5.25rem] sm:px-2 sm:text-[0.72rem] sm:tracking-[0.03em] ${on && b.primary ? 'is-primary' : ''}`}
      disabled={!live}
      aria-disabled={!on || undefined}
      aria-pressed={b.id === 'attack' || b.id === 'spells' || b.id === 'belt' ? pressed : undefined}
      aria-label={`${b.label}${b.badge != null ? (b.mana ? ` · ${t('stat.mana')} ${b.badge}` : ` ×${b.badge}`) : ''}${b.code ? ` (${keyLabel(b.code)})` : ''}`}
      onPointerEnter={onHover}
      onClick={onClick}
    >
      {b.badge != null ? (
        // the count sits on the icon's shoulder, clear of the key hint in the corner
        <span className="relative">
          <Icon name={b.icon} size={24} />
          <span
            className={`f-num absolute -top-1.5 -right-2.5 min-w-[1.05rem] rounded-full px-1 text-center text-[0.66rem] leading-[1.05rem] tracking-normal group-aria-disabled:opacity-50 ${b.mana ? 'bg-[#1b4fb4] text-[#e2efff] shadow-[0_0_0_1px_#081a44,0_0_6px_rgba(80,150,255,0.55)]' : 'bg-[#7a2e10] text-[#ffe2b0] shadow-[0_0_0_1px_#2a1208,0_0_6px_rgba(255,120,40,0.45)]'}`}
            aria-hidden="true"
          >
            {b.badge}
          </span>
        </span>
      ) : (
        <Icon name={b.icon} size={24} />
      )}
      <span className="line-clamp-2 max-w-[5.375rem] text-center leading-[1.15] text-balance whitespace-normal">
        <span className="sm:hidden [@media(max-height:520px)]:inline">{b.short ?? b.label}</span>
        <span className="hidden sm:inline [@media(max-height:520px)]:hidden">{b.label}</span>
      </span>
      {b.code && <span className="f-key absolute top-1 right-1 hidden opacity-80 lg:inline-flex">{b.code === keyOf('end') ? '␣' : keyLabel(b.code)}</span>}
      <span
        role="tooltip"
        className={`f-plate pointer-events-none absolute bottom-full left-1/2 z-30 mb-3 hidden w-60 max-w-[calc(100vw-24px)] -translate-x-1/2 px-3.5 py-2.5 text-left font-[family-name:var(--font-book)] text-[0.85rem] leading-snug font-normal tracking-normal whitespace-normal text-[#e6d6b8] normal-case ${quiet ? '' : '[@media(hover:hover)]:group-hover:block group-focus-visible:block'}`}
      >
        <span className="f-title mb-0.5 block text-[0.8rem]">{b.label}</span>
        {b.tip}
        {reason && <span className="mt-1 block text-[#ff9c86] italic">{reason}</span>}
      </span>
    </button>
  );
}
