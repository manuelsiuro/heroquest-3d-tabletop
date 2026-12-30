// What the two flat maps of a phone share (flatBoard.ts, sheetMap.ts): a canvas as sharp as its screen, and the
// fingers on it.

/** A finger that moved less than this has tapped, in pixels. */
const STILL = 9;

export interface Fingers {
  /** The first finger is down: what moves by itself stands still. */
  down(): void;
  /** The map is dragged by so many pixels. */
  drag(dx: number, dy: number): void;
  /** It is made so many times larger. */
  grow(times: number): void;
  tap(e: PointerEvent): void;
  /** A mouse goes over it. */
  hover?(e: PointerEvent): void;
}

/** One finger moves the map, two make it larger or smaller, and one that stands still has tapped. Gives back how to stop listening. */
export function onFingers(cv: HTMLCanvasElement, o: Fingers): () => void {
  const fingers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, more?: AddEventListenerOptions) => {
    cv.addEventListener(k, f, more);
    return () => cv.removeEventListener(k, f, more);
  };
  const offs = [
    on('pointerdown', (e) => {
      o.down();
      cv.setPointerCapture(e.pointerId);
      if (!fingers.size) moved = 0;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // (a second finger is no tap)
      if (fingers.size > 1) moved = Infinity;
    }),
    on('pointermove', (e) => {
      const was = fingers.get(e.pointerId);
      if (!was) {
        if (e.pointerType === 'mouse') o.hover?.(e);
        return;
      }
      const now = { x: e.clientX, y: e.clientY };
      const [dx, dy] = [now.x - was.x, now.y - was.y];
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      fingers.set(e.pointerId, now);
      moved += Math.hypot(dx, dy);
      if (moved < STILL) return;
      if (other) o.grow(Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)));
      // (each of two fingers moves it by its half)
      o.drag(dx / fingers.size, dy / fingers.size);
    }),
    on('pointerup', (e) => {
      if (fingers.delete(e.pointerId) && moved < STILL) o.tap(e);
    }),
    on('pointercancel', (e) => void fingers.delete(e.pointerId)),
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        o.grow(e.deltaY > 0 ? 0.9 : 1.12);
      },
      { passive: false },
    ),
  ];
  return () => {
    for (const off of offs) off();
  };
}

/** Its size on the page, and how many of its points a pixel holds. */
export function fitted(cv: HTMLCanvasElement): { w: number; h: number; dpr: number } {
  const [w, h] = [cv.clientWidth, cv.clientHeight];
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}
