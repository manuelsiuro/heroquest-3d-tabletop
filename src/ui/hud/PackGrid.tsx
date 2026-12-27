// What a hero wears and carries, on a phone: one grid of pictures; a tap tells of one, with what can
// be done with it, in a sheet at the foot of the dialog (`PackSheet`).
import { useEffect, useRef, type ReactNode } from 'react';
import type { FindId } from '../../content/finds/finds';
import { t } from '../../i18n';
import { NewMark } from '../forge/grade';

export interface PackItem {
  key: string;
  art: ReactNode;
  name: string;
  /** Its slot, or how many. */
  note?: string;
  /** On the picture's corner. */
  badge?: string;
  /** Its rule, or all its card says. */
  rule: ReactNode;
  /** Said with its name: its grade. */
  spoken?: string;
  /** The find it is. */
  find?: FindId;
  /** Gained, and not looked at yet. */
  fresh?: boolean;
  why?: string;
  actions?: ReactNode;
  /** An empty slot. */
  empty?: boolean;
}

export function PackGrid({ items, open, onOpen }: { items: PackItem[]; open: string | null; onOpen(key: string | null): void }) {
  const list = useRef<HTMLUListElement>(null);
  // the sheet takes room at the foot: the picture tapped stays in sight
  useEffect(() => {
    if (open) list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  return (
    <ul ref={list} className="grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1.5">
      {items.map((i) => (
        <li key={i.key} className="flex justify-center">
          <button
            className={`relative rounded-sm ${open === i.key ? 'ring-2 ring-[#ffb35c]' : ''} ${i.empty ? '[&_img]:opacity-20 [&_img]:grayscale' : ''}`}
            aria-label={[i.name, i.spoken, i.note, i.fresh && t('find.new')].filter(Boolean).join(', ')}
            aria-pressed={open === i.key}
            onClick={() => onOpen(open === i.key ? null : i.key)}
          >
            {i.art}
            {i.fresh && <NewMark className="absolute -top-1 -right-1 z-[2]" />}
            {i.badge && <span className="f-num absolute right-0.5 bottom-0.5 z-[2] rounded-sm bg-[rgba(10,7,5,0.85)] px-1 text-[0.72rem] leading-tight text-[#f0c46a]">{i.badge}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PackSheet({ item }: { item: PackItem }) {
  return (
    <div className="flex w-full items-start gap-3 border-t border-[#4a3c2e] pt-2.5" role="status">
      {item.art}
      <div className="min-w-0 flex-1 [@media(max-height:520px)]:flex [@media(max-height:520px)]:items-center [@media(max-height:520px)]:gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">
            {item.name} {item.note && <span className="f-num text-[0.8rem] text-[#e8c27a]">{item.note}</span>}
          </p>
          <div className="text-[0.84rem] leading-snug text-[#cdbb98]">{item.rule}</div>
          {item.why && <p className="text-[0.8rem] leading-snug text-[#d98a5a] italic">{item.why}</p>}
        </div>
        {item.actions && <div className="mt-1.5 flex flex-wrap gap-1.5 [@media(max-height:520px)]:mt-0">{item.actions}</div>}
      </div>
    </div>
  );
}
