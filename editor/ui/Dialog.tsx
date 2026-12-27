// The shell of every dialog: Escape and a click beside it close it.

import { useEffect, useRef, type ReactNode } from 'react';
import { EdIcon } from './icons';

export function Dialog({
  title,
  wide,
  onClose,
  children,
  footer,
}: {
  title: string;
  wide?: boolean;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const downOnBackdropRef = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="ed-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        downOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (downOnBackdropRef.current && e.target === e.currentTarget) onClose();
        downOnBackdropRef.current = false;
      }}
    >
      <div className={`ed-modal ${wide ? 'ed-modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="ed-modal-head">
          <h2 className="ed-modal-title">{title}</h2>
          <button type="button" className="ed-btn ed-btn-ghost ed-btn-icon" aria-label="Close" onClick={onClose}>
            <EdIcon name="close" size={16} />
          </button>
        </div>
        <div className="ed-modal-body">{children}</div>
        {footer && <div className="ed-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
