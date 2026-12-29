// Which places' names there is room for on the map: the ones that matter most in full, the next as
// a small sign, none over another nor under what stands over the map.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlaceName<Id extends string> {
  id: Id;
  /** Where the place is on screen. */
  x: number;
  y: number;
  /** The width of the name in full. */
  w: number;
  /** The lower, the sooner it finds room. */
  rank: number;
  /** Out of the view, or under a panel, it waits at the edge on that side. */
  keep?: boolean;
}

export type Shown = { show: 'full' | 'sign' | 'none'; x: number; y: number; /** It waits at the edge: which way its place lies, in degrees (0: right, 90: down). */ away?: number };

/** Names hang this far below their place, or stand this far above it where there is no room below; how high they are, and how wide a small sign is. */
const DROP = 16;
const RISE = 30;
export const NAME_H = 32;
/** The room its arrow takes in a name at the edge. */
const ARROW = 20;
const EDGE = 4;
/** Where a name at the edge is tried, above and below where it should be. */
const ALONG = [0, 1, -1, 2, -2, 3, -3].map((k) => k * (NAME_H + 6));

const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** `free`: the part of the view that panels leave; `over`: what else covers it. `at`: how far below its place a name may stand, the best first; `h`: how high it is. */
export function layNames<Id extends string>(names: ReadonlyArray<PlaceName<Id>>, free: Box, over: readonly Box[], { at = [DROP, -RISE - NAME_H], h = NAME_H }: { at?: readonly number[]; h?: number } = {}): Map<Id, Shown> {
  const out = new Map<Id, Shown>();
  const taken: Box[] = [...over];
  for (const n of [...names].sort((a, b) => a.rank - b.rank)) {
    const inView = n.x >= free.x && n.x <= free.x + free.w && n.y >= free.y && n.y <= free.y + free.h;
    const tryAs = (show: 'full' | 'sign', w: number, y: number, away?: number): boolean => {
      // a name near the edge moves in from it
      const x = Math.min(free.x + free.w - w / 2 - EDGE, Math.max(free.x + w / 2 + EDGE, n.x));
      const box = { x: x - w / 2, y, w, h };
      if (y < free.y || y + h > free.y + free.h || taken.some((t) => meet(t, box))) return false;
      taken.push(box);
      out.set(n.id, { show, x, y, ...(away !== undefined && { away }) });
      return true;
    };
    const edge = () => {
      const [cx, cy] = [free.x + free.w / 2, free.y + free.h / 2];
      const y = Math.min(free.y + free.h - h - EDGE, Math.max(free.y + EDGE, n.y));
      return ALONG.some((d) => tryAs('full', n.w + ARROW, y + d, (Math.atan2(n.y - cy, n.x - cx) * 180) / Math.PI));
    };
    const placed = !inView ? n.keep === true && edge() : (at.some((d) => tryAs('full', n.w, n.y + d)) || at.some((d) => tryAs('sign', h, n.y + d)));
    if (!placed) out.set(n.id, { show: 'none', x: n.x, y: n.y + at[0] });
  }
  return out;
}

/** The place an arrow key leads to: the nearest that way, the straighter the better. */
export function placeToward<Id extends string>(at: ReadonlyMap<Id, readonly [number, number]>, from: Id, dx: number, dy: number): Id | null {
  const [x0, y0] = at.get(from) ?? [0, 0];
  let best: { id: Id; far: number } | null = null;
  for (const [id, [x, y]] of at) {
    const along = (x - x0) * dx + (y - y0) * dy;
    const aside = Math.abs((x - x0) * dy) + Math.abs((y - y0) * dx);
    if (id === from || along <= 0 || aside > along * 2) continue;
    const far = along + aside * 1.5;
    if (!best || far < best.far) best = { id, far };
  }
  return best?.id ?? null;
}
