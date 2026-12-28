// A menu over the page: at the pointer (ContextMenu.tsx), or under the button that opens it.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { EdIcon, type EdIconName } from './icons';

interface MenuProps {
  label: string;
  at: { x: number; y: number };
  /** The button that opens it, and closes it again. */
  owner?: HTMLElement | null;
  onClose(): void;
  children: ReactNode;
}

export function Menu({ label, at, owner, onClose, children }: MenuProps) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const { width, height } = box.current!.getBoundingClientRect();
    setPos({ left: Math.max(4, Math.min(innerWidth - width - 4, at.x)), top: Math.max(4, Math.min(innerHeight - height - 4, at.y)) });
    (box.current!.querySelector<HTMLElement>('[aria-current="true"]') ?? box.current!.querySelector('button'))?.focus({ preventScroll: true });
  }, [at]);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const to = e.target as Node;
      if (!box.current?.contains(to) && !owner?.contains(to)) onClose();
    };
    addEventListener('pointerdown', onDown, true);
    addEventListener('blur', onClose);
    return () => {
      removeEventListener('pointerdown', onDown, true);
      removeEventListener('blur', onClose);
    };
  }, [onClose, owner]);

  const onKey = (e: KeyboardEvent) => {
    const items = [...box.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to !== undefined) items[(to + items.length) % items.length].focus();
    else if (e.key === 'Escape' || e.key === 'Tab') {
      onClose();
      owner?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={box} className="ed-menu" role="menu" aria-label={label} style={pos} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      {children}
    </div>
  );
}

export function MenuItem({ label, icon, hint, current, onClick }: { label: string; icon?: EdIconName; hint?: string; current?: boolean; onClick(): void }) {
  return (
    <button type="button" role="menuitem" aria-current={current || undefined} onClick={onClick}>
      {icon ? <EdIcon name={icon} size={13} /> : <span />}
      <span>{label}</span>
      {hint && <kbd>{hint}</kbd>}
    </button>
  );
}

/** A button with a menu below it. The items get `pick`: it closes the menu, then does what was chosen. */
export function MenuButton({ label, title, className, face, children }: {
  /** The menu's name, and the button's when its face is only a sign. */
  label: string;
  title?: string;
  className: string;
  face: ReactNode;
  children(pick: (act: () => void) => () => void): ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [close] = useState(() => () => setAt(null));
  const toggle = () => {
    const r = button.current!.getBoundingClientRect();
    setAt(at ? null : { x: r.left, y: r.bottom + 4 });
  };
  return (
    <>
      <button ref={button} type="button" className={className} title={title} aria-label={label} aria-haspopup="menu" aria-expanded={Boolean(at)} onClick={toggle}>
        {face}
      </button>
      {at && (
        <Menu label={label} at={at} owner={button.current} onClose={close}>
          {children((act) => () => {
            close();
            act();
          })}
        </Menu>
      )}
    </>
  );
}
