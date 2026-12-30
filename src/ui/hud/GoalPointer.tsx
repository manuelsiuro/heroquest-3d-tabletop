// A small pointer at the edge of the free view, toward the goal or the nearest way on
// (screens/game/goal.ts) while it is out of sight. A tap moves the view there.
import { useEffect, useRef, type RefObject } from 'react';
import type { Board } from '../screens/game/board';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Icon } from '../forge/icons';
import { uiScale } from '../forge/rem';
import { edgePoint, type Box, type NextSpot } from '../screens/game/goal';

/** What the bars leave free of the game screen, in its own pixels, `pad` (at the usual size) clear of them. */
export function freeBox(el: HTMLElement, clear = 30): Box {
  const root = el.offsetParent as HTMLElement;
  const o = root.getBoundingClientRect();
  const rect = (q: string) => root.querySelector(q)?.getBoundingClientRect();
  const pad = clear * uiScale();
  const box = { left: pad, top: pad, right: o.width - pad, bottom: o.height - pad };
  const cards = rect('.hero-cards');
  // the hero cards stand in a row on a narrow screen, else in a column
  if (cards && cards.width > cards.height) box.top = cards.bottom - o.top + pad;
  else if (cards) {
    box.left = cards.right - o.left + pad;
    box.top = Math.max(pad, cards.top - o.top + pad);
  }
  const tip = rect('.coach');
  if (tip && tip.width > o.width * 0.6) {
    if (tip.top < o.top + o.height / 2) box.top = Math.max(box.top, tip.bottom - o.top + pad);
    else box.bottom = Math.min(box.bottom, tip.top - o.top - pad);
  }
  const bar = rect('[role="toolbar"]');
  if (bar) box.bottom = Math.min(box.bottom, bar.top - o.top - pad - 8);
  // on a narrow screen the word on the last roll reaches the middle
  const roll = o.width < o.height ? rect('.dice-caption') : undefined;
  if (roll) box.bottom = Math.min(box.bottom, roll.top - o.top - pad);
  return box;
}

/** Keeps the acting hero in the free part of the view: as their turn comes, and once a walk ends. */
export function useFollowHero(world: RefObject<Board | null>, hero: { id: string; x: number; y: number } | null, still: boolean, always = false) {
  const { id, x, y } = hero ?? {};
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.hero-cards');
    const at = id !== undefined && still ? world.current?.tileOnScreen(x!, y!) : null;
    if (at && root && (always || edgePoint(at, freeBox(root)))) world.current?.focus(x!, y!);
  }, [world, id, x, y, still, always]);
}

export function GoalPointer({ spot, world }: { spot: NextSpot; world: RefObject<Board | null> }) {
  useLang();
  const ref = useRef<HTMLButtonElement>(null);
  const dart = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    let n = 0;
    let box: Box | null = null;
    const place = () => {
      frame = requestAnimationFrame(place);
      const el = ref.current;
      const at = world.current?.tileOnScreen(spot.x, spot.y);
      if (!el || !at) return;
      // the bars seldom move
      if (!box || n++ % 20 === 0) box = freeBox(el);
      const p = box.right > box.left && box.bottom > box.top ? edgePoint(at, box) : null;
      el.style.visibility = p ? 'visible' : 'hidden';
      if (!p) return;
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
      dart.current!.style.transform = `rotate(${p.angle}rad)`;
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [spot, world]);
  const label = t(`hud.look.${spot.kind}`);
  return (
    <button
      ref={ref}
      className="goal-pointer forge-ui anim-fade absolute top-0 left-0 z-10 flex h-11 w-11 items-center justify-center"
      style={{ visibility: 'hidden' }}
      aria-label={label}
      title={label}
      onClick={() => world.current?.focus(spot.x, spot.y)}
    >
      <span ref={dart} className="absolute inset-0" aria-hidden="true">
        <svg viewBox="0 0 44 44" className="h-full w-full overflow-visible">
          <path d="M37 15 L46 22 L37 29 Z" fill="#ffb35c" stroke="#1a0f08" strokeWidth="1.5" />
        </svg>
      </span>
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#8a6a42] bg-[rgba(16,12,10,0.88)] text-[#ffd9a0] shadow-[0_2px_8px_#000]">
        <Icon name={spot.kind === 'goal' ? 'candle' : 'door'} size={17} />
      </span>
    </button>
  );
}
