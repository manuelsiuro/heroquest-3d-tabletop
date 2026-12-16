import { ReactNode, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useLang, t } from '../../i18n';

/** Accessible dialog: traps focus, closes on Escape, returns focus to the opener. */
export function Modal({
  title,
  onClose,
  children,
  wide,
  footer,
}: {
  title: string;
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
  footer?: ReactNode;
}) {
  useLang();
  const ref = useRef<HTMLDivElement>(null);
  // callers pass inline callbacks; keep the latest in a ref so focus is set only once
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('button, [href], input, select, [tabindex]:not([tabindex="-1"])');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeRef.current) {
        e.stopPropagation();
        closeRef.current();
      }
      if (e.key === 'Tab') {
        const items = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, select, [tabindex]:not([tabindex="-1"])')];
        if (!items.length) return;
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
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 anim-fade" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`panel panel-inlay anim-rise flex max-h-[calc(100dvh-24px)] w-full flex-col ${wide ? 'max-w-4xl' : 'max-w-lg'}`}
      >
        <header className="flex items-center gap-3 px-5 pt-4 pb-3">
          <h2 className="font-display flex-1 text-xl text-brass-hi">{title}</h2>
          {onClose && (
            <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t('menu.close')}>
              <X size={20} />
            </button>
          )}
        </header>
        <div className="rule mx-5" />
        <div className="scroll-y flex-1 px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 px-5 pb-4">{footer}</footer>}
      </div>
    </div>
  );
}

export function Confirm({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <Modal
      title={title}
      onClose={onNo}
      footer={
        <>
          <button className="btn" onClick={onNo} data-autofocus>
            {t('menu.cancel')}
          </button>
          <button className="btn btn-danger" onClick={onYes}>
            {yes}
          </button>
        </>
      }
    >
      <p className="text-bone/90">{text}</p>
    </Modal>
  );
}
