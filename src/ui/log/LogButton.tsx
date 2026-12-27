// The quill that opens the logbook, wherever a company is: with its mark when something new was written, and its key.
import { keyLabel, t } from '../../i18n';
import { useWindowKeys } from '../components/hooks';
import { Icon } from '../forge/icons';
import { KEYS, keyOf } from '../hud/keys';

export interface LogOpener {
  /** Lines the player has not read. */
  unread: number;
  onOpen(): void;
}

export function LogButton({ unread, onOpen, disabled, className = '' }: LogOpener & { disabled?: boolean; className?: string }) {
  useWindowKeys((e) => {
    if (e.code !== KEYS.log[0] || e.repeat || e.metaKey || e.ctrlKey || e.altKey || disabled) return;
    if ((e.target instanceof HTMLElement && e.target.closest('input,textarea,select')) || document.querySelector('[role="dialog"]:not([data-ask])')) return;
    e.preventDefault();
    onOpen();
  });
  const label = unread ? t('logbook.open', { n: unread }) : t('logbook.title');
  return (
    <button className={`f-btn f-btn-icon relative ${className}`} onClick={onOpen} disabled={disabled} aria-label={label} title={`${label} (${keyLabel(keyOf('log'))})`}>
      <Icon name="quill" size={20} />
      {unread > 0 && (
        <span className="f-num pointer-events-none absolute -top-1 -right-1 z-10 flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-[#ff8a3a] px-1 text-[0.68rem] leading-none font-bold text-[#1c0d04] shadow-[0_0_0_2px_#14100d]" aria-hidden="true">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  );
}
