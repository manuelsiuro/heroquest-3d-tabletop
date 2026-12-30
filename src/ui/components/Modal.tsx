import { ReactNode, useEffect, useRef } from 'react';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Icon } from '../forge/icons';
import { inField } from './hooks';

/** Whether a key press is the dialog's own key: pressed anew (not still held from opening it), and alone. */
export const closesOn = (e: Pick<KeyboardEvent, 'code' | 'repeat' | 'metaKey' | 'ctrlKey' | 'altKey'>, closeKey?: string): boolean =>
  closeKey !== undefined && e.code === closeKey && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey;

/** What Tab can stop on in a dialog: a list that Help's search has put away, or a hidden file field, cannot take the focus. */
export const tabStops = (el: ParentNode): HTMLElement[] =>
  [...el.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]')].filter((x) => x.tabIndex >= 0 && x.getClientRects().length > 0);

/** Accessible dialog: traps focus, closes on Escape, returns focus to the opener. */
export function Modal({
  title,
  onClose,
  children,
  wide,
  footer,
  top,
  kicker,
  crest,
  closeKey,
}: {
  title: string;
  /** A small line above the title (chapter, section). */
  kicker?: string;
  /** Beside the title (a medal). */
  crest?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  /** 'full': as wide as the screen lets it. */
  wide?: boolean | 'full';
  footer?: ReactNode;
  /** Stays in sight above what scrolls. */
  top?: ReactNode;
  /** The key that opened it closes it too (a `code`, from hud/keys.ts). */
  closeKey?: string;
}) {
  useLang();
  const ref = useRef<HTMLDivElement>(null);
  // callers pass inline callbacks; keep the latest in a ref so focus is set only once
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? tabStops(el)[0];
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      // a dialog opened over this one takes the keys
      if ([...document.querySelectorAll('[role="dialog"]')].pop() !== el) return;
      if (e.key === 'Escape' && closeRef.current) {
        // (not for the screen under it either, which listens on the window too)
        e.stopImmediatePropagation();
        closeRef.current();
        return;
      }
      if (closesOn(e, closeKey) && closeRef.current && !inField(e)) {
        e.preventDefault();
        closeRef.current();
        return;
      }
      // Arrow-key roving navigation for tablist, radiogroup, and menu containers
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const cur = document.activeElement as HTMLElement | null;
        const group = cur?.closest('[role="tablist"], [role="radiogroup"], [role="menu"]');
        if (group && el.contains(group)) {
          const items = [...group.querySelectorAll<HTMLElement>('[role="tab"]:not(:disabled), [role="radio"]:not(:disabled), [role="menuitem"]:not(:disabled)')];
          const idx = cur ? items.indexOf(cur) : -1;
          if (idx >= 0 && items.length > 1) {
            e.preventDefault();
            const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
            const next = items[(idx + delta + items.length) % items.length];
            next.focus();
          }
        }
        return;
      }
      if (e.key === 'Tab') {
        const items = tabStops(el);
        // (a question to the company lies over every dialog: the keys come to it after the dialog's own)
        const over = [...document.querySelectorAll<HTMLElement>('[data-over]:not([inert]) button')];
        if (!items.length) return;
        if (over.length) {
          const ring = [...items, ...over];
          const at = ring.indexOf(document.activeElement as HTMLElement);
          e.preventDefault();
          ring[at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + ring.length) % ring.length].focus();
          return;
        }
        // the button that had the focus is gone (an answer given, a thing sold): back in, never behind the dialog
        if (!el.contains(document.activeElement)) {
          e.preventDefault();
          (el.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)') ?? items[0]).focus();
          return;
        }
        const a = items[0];
        const z = items[items.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [closeKey]);
  return (
    // takes taps of its own: the menu screens it opens over let theirs through to the 3D stage
    <div
      className="forge-ui pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.55),rgba(0,0,0,0.85))] p-3 anim-fade"
      onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`f-panel anim-rise flex max-h-[calc(100dvh-24px)] w-full flex-col [--fw:20px] ${wide === 'full' ? 'max-w-[84rem]' : wide ? 'max-w-4xl' : 'max-w-lg'}`}
      >
        <header className="flex items-start gap-3 px-5 pt-6 pb-2 sm:px-8 [@media(max-height:520px)]:pt-4 [@media(max-height:520px)]:pb-1">
          {crest}
          <div className="min-w-0 flex-1">
            {kicker && <p className={`f-kicker mb-1 ${crest ? 'max-sm:!tracking-[0.1em]' : ''}`}>{kicker}</p>}
            <h2 className="f-title text-[1.35rem] leading-tight">{title}</h2>
          </div>
          {onClose && (
            <button className="f-ghost" onClick={onClose} aria-label={t('menu.close')}>
              <Icon name="close" size={17} />
            </button>
          )}
        </header>
        <div className="f-rule mx-5 sm:mx-8" aria-hidden="true" />
        {top && <div className="shrink-0 px-5 pt-3 sm:px-8 [@media(max-height:520px)]:pt-1">{top}</div>}
        {/* without a footer the frame's bottom border covers the last line: keep the same clearance a footer has */}
        <div className={`scroll-y flex-1 px-5 pt-4 text-[#e6d6b8] sm:px-8 ${footer ? 'pb-4' : 'pb-7'}`}>{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 px-5 pt-1.5 pb-7 sm:px-8 [@media(max-height:520px)]:pb-5">{footer}</footer>}
      </div>
    </div>
  );
}

/** A question with Cancel (focused first) and a danger button that does it. `warnings`: what speaks against it, told first and apart. */
export function Confirm({ title, text, warnings = [], yes, onYes, onNo }: { title: string; text: string; warnings?: readonly string[]; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <Modal
      title={title}
      onClose={onNo}
      footer={
        <>
          <button className="f-btn" onClick={onNo} data-autofocus>
            {t('menu.cancel')}
          </button>
          <button className="f-btn f-btn-danger" onClick={onYes}>
            {yes}
          </button>
        </>
      }
    >
      {warnings.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5">
          {warnings.map((w) => (
            <li key={w} className="f-socket flex items-start gap-2 px-3 py-2 text-[0.92rem] leading-snug font-bold text-[#ff9c86]">
              <Icon name="hand" size={16} className="mt-0.5 shrink-0" />
              {w}
            </li>
          ))}
        </ul>
      )}
      <p>{text}</p>
    </Modal>
  );
}
