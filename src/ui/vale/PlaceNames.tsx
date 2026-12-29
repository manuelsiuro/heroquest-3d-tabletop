// The places by name over the map, each a button to choose it.
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { PlaceId } from '../../content/world/places';
import { t } from '../../i18n';
import { Icon, type IconName } from '../forge/icons';
import { layNames, NAME_H, placeToward, type Box } from './names';

export interface PlaceMark {
  id: PlaceId;
  icon: IconName;
  /** The colour of its sign: something waits there. */
  tint?: string;
  rank: number;
  /** Never lost from sight: at the edge of the view when its place is not in it. */
  keep?: boolean;
}

export interface NamesHandle {
  /** A place moved on screen. */
  at(p: PlaceId, x: number, y: number): void;
  /** The place an arrow key leads to. */
  toward(from: PlaceId, dx: number, dy: number): PlaceId | null;
  /** The panels over the map have changed size. */
  fit(): void;
}

export function PlaceNames({ marks, sel, list, onPick, measure, handle }: {
  marks: PlaceMark[];
  sel: PlaceId;
  /** No map to lay them on: a plain list. */
  list: boolean;
  onPick(p: PlaceId): void;
  /** The part of the view free for names, and what covers it. */
  measure(): { free: Box; over: Box[] };
  handle: Ref<NamesHandle>;
}) {
  const items = useRef(new Map<PlaceId, HTMLElement>());
  const widths = useRef(new Map<PlaceId, number>());
  const spots = useRef(new Map<PlaceId, readonly [number, number]>());
  const room = useRef<{ free: Box; over: Box[] } | null>(null);
  const waiting = useRef(false);
  /** The places in the list's order, when there is no map. */
  const listed = useRef<PlaceId[] | null>(null);
  listed.current = list ? marks.map((m) => m.id) : null;

  const lay = () => {
    waiting.current = false;
    if (list || !room.current) return;
    const names = marks.flatMap(({ id, rank, keep }) => {
      const spot = spots.current.get(id);
      return spot ? [{ id, x: spot[0], y: spot[1], w: widths.current.get(id) ?? 0, rank, keep }] : [];
    });
    for (const [id, { show, x, y, away }] of layNames(names, room.current.free, room.current.over)) {
      const el = items.current.get(id);
      if (!el) continue;
      el.dataset.show = show;
      el.toggleAttribute('data-away', away !== undefined);
      el.style.setProperty('--way', `${away ?? 0}deg`);
      el.style.transform = `translate(calc(${x.toFixed(1)}px - 50%), ${y.toFixed(1)}px)`;
    }
  };
  const layRef = useRef(lay);
  layRef.current = lay;

  useImperativeHandle(handle, () => ({
    at(p, x, y) {
      spots.current.set(p, [x, y]);
      // the map tells every place in turn: laid out once, after the last
      if (waiting.current) return;
      waiting.current = true;
      queueMicrotask(() => layRef.current());
    },
    toward: (from, dx, dy) => (listed.current ? (listed.current[listed.current.indexOf(from) + (dx + dy > 0 ? 1 : -1)] ?? null) : placeToward(spots.current, from, dx, dy)),
    fit: () => fitRef.current(),
  }), []);

  const all = useRef<HTMLUListElement>(null);
  const fit = () => {
    if (list) {
      // between what stands at the top and the panel; it scrolls where that is not enough
      const { free, over } = measure();
      const mine = over.filter((b) => b.x < free.w);
      const y = Math.max(0, ...mine.filter((b) => b.y + b.h / 2 < free.h / 2).map((b) => b.y + b.h)) + 8;
      const end = Math.min(free.h, ...mine.filter((b) => b.y + b.h / 2 >= free.h / 2).map((b) => b.y)) - 8;
      Object.assign(all.current!.style, { top: `${y}px`, width: `${free.w}px`, height: `${Math.max(NAME_H, end - y)}px` });
      return;
    }
    all.current!.removeAttribute('style');
    for (const [id, el] of items.current) {
      el.dataset.show = 'full';
      el.removeAttribute('data-away');
      widths.current.set(id, el.offsetWidth);
      if (!spots.current.has(id)) el.dataset.show = 'none';
    }
    room.current = measure();
    layRef.current();
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  // after each render: names, marks or the panels over the map may have changed
  useEffect(() => fitRef.current());

  return (
    <ul ref={all} className={list ? 'scroll-y absolute left-0 z-10 flex flex-wrap content-start gap-1.5 px-4' : 'pointer-events-none absolute inset-0 overflow-hidden'}>
      {marks.map(({ id, icon, tint }) => (
        <li
          key={id}
          ref={(el) => {
            if (el) items.current.set(id, el);
            else items.current.delete(id);
          }}
          className={list ? '' : `group absolute top-0 left-0 will-change-transform data-[show=none]:invisible data-away:z-10 ${id === sel ? 'z-10' : ''}`}
        >
          <button
            className={`f-plate is-small pointer-events-auto flex items-center justify-center gap-1.5 px-2.5 text-[0.78rem] whitespace-nowrap group-data-[show=sign]:w-[32px] group-data-[show=sign]:px-0 ${id === sel ? '!text-[#ffe2ac] ring-1 ring-[#ffb35c]' : 'text-[#d9c8a4]'}`}
            style={{ height: NAME_H }}
            data-place={id}
            aria-pressed={id === sel}
            aria-label={t(`place.${id}.name`)}
            title={t(`place.${id}.name`)}
            onClick={() => onPick(id)}
          >
            {/* a finger’s reach past the small sign */}
            <span className="absolute inset-x-0 -inset-y-1.5" aria-hidden="true" />
            <Icon name={icon} size={13} className={tint ?? 'hidden text-[#a8977a] group-data-[show=sign]:block'} />
            <span className="group-data-[show=sign]:hidden">{t(`place.${id}.name`)}</span>
            <Icon name="forward" size={14} className="hidden rotate-(--way) group-data-away:block" />
          </button>
        </li>
      ))}
    </ul>
  );
}
