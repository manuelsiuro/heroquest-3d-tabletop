// The whole map small, in the corner of a map too big for the view; a press or a drag on it goes there.

import { useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react';
import type { QuestDef } from '../../src/engine/types';
import { mapSize } from '../core/grid';
import type { Area } from '../core/types';
import { drawSpecks, floorImage } from './plan';

export interface MiniMapHandle {
  /** The part of the map in view, in tiles. */
  show(view: Area): void;
}

/** Its longer side, in rem, and at most what share of the view. */
const LONG = 11;

export function MiniMap({ quest, onCentre, ref }: { quest: QuestDef; onCentre(x: number, y: number): void; ref?: Ref<MiniMapHandle> }) {
  const { w, h } = mapSize(quest);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = canvas.current!;
    const z = Math.max(1, Math.floor(360 / Math.max(w, h)));
    c.width = w * z;
    c.height = h * z;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(floorImage(quest), 0, 0, c.width, c.height);
    drawSpecks(ctx, quest, z, (kind) => kind === 'monster' || kind === 'start' || kind === 'exit' || kind === 'chest');
  }, [quest, w, h]);

  useImperativeHandle(ref, () => ({
    show(v) {
      const [b, f] = [box.current, frame.current];
      if (!b || !f) return;
      // nothing to find when the whole map is there
      b.hidden = v.x <= 0 && v.y <= 0 && v.x + v.w >= w && v.y + v.h >= h;
      const pct = (n: number, of: number) => `${(Math.max(0, Math.min(of, n)) / of) * 100}%`;
      f.style.left = pct(v.x, w);
      f.style.top = pct(v.y, h);
      f.style.right = pct(w - v.x - v.w, w);
      f.style.bottom = pct(h - v.y - v.h, h);
    },
  }), [w, h]);

  const go = (e: PointerEvent) => {
    if (!(e.buttons & 1)) return;
    const r = canvas.current!.getBoundingClientRect();
    onCentre(((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h);
  };
  const scale = LONG / Math.max(w, h);
  return (
    <div
      ref={box}
      className="ed-minimap"
      style={{ width: `${Math.max(2, w * scale)}rem`, height: `${Math.max(2, h * scale)}rem` }}
      aria-hidden="true"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        go(e);
      }}
      onPointerMove={go}
    >
      <canvas ref={canvas} />
      <div ref={frame} />
    </div>
  );
}
