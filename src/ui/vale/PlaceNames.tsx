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

  const lay = () => {
    waiting.current = false;
    if (list || !room.current) return;
    const names = marks.flatMap(({ id, rank }) => {
      const spot = spots.current.get(id);
      return spot ? [{ id, x: spot[0], y: spot[1], w: widths.current.get(id) ?? 0, rank }] : [];
    });
    for (const [id, { show, x, y }] of layNames(names, room.current.free, room.current.over)) {
      const el = items.current.get(id);
      if (!el) continue;
      el.dataset.show = show;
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
    toward: (from, dx, dy) => placeToward(spots.current, from, dx, dy),
    fit: () => fitRef.current(),
  }), []);

  const fit = () => {
    if (list) return;
    for (const [id, el] of items.current) {
      el.dataset.show = 'full';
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
    <ul className={list ? 'relative z-10 flex flex-wrap gap-1.5 px-4 pt-44' : 'pointer-events-none absolute inset-0 overflow-hidden'}>
      {marks.map(({ id, icon, tint }) => (
        <li
          key={id}
          ref={(el) => {
            if (el) items.current.set(id, el);
            else items.current.delete(id);
          }}
          className={list ? '' : `group absolute top-0 left-0 will-change-transform data-[show=none]:invisible ${id === sel ? 'z-10' : ''}`}
        >
          <button
            className={`f-plate pointer-events-auto flex items-center justify-center gap-1.5 px-2.5 text-[0.78rem] whitespace-nowrap group-data-[show=sign]:w-8 group-data-[show=sign]:px-0 ${id === sel ? '!text-[#ffe2ac] ring-1 ring-[#ffb35c]' : 'text-[#d9c8a4]'}`}
            style={{ height: NAME_H }}
            aria-pressed={id === sel}
            aria-label={t(`place.${id}.name`)}
            title={t(`place.${id}.name`)}
            onClick={() => onPick(id)}
          >
            <Icon name={icon} size={13} className={tint ?? 'hidden text-[#a8977a] group-data-[show=sign]:block'} />
            <span className="group-data-[show=sign]:hidden">{t(`place.${id}.name`)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
