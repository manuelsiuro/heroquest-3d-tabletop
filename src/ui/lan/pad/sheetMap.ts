// A land's map as a drawn sheet, for a phone beside a shared screen: its places and the roads between those the
// company knows, where the company stands and which way it would go. The 3D map (render/vale/valeMap.ts) is on
// the wall; this one answers the same calls.
import type { PlaceId } from '../../../content/world/places';
import type { RegionId } from '../../../content/world/region';
import { REGIONS } from '../../../content/world/regions';
import type { ValeMap, ValeMapOptions, ValeView } from '../../../render/vale/valeMap';

/** Pixels a tile of the land. */
const SCALE = { least: 2.4, first: 6.5, most: 16 };
const STILL = 9;
/** How far from a place's middle a finger still means it, in pixels. */
const REACH = 26;
const WALK = 700;

const LOOK: Record<RegionId, readonly [land: string, far: string]> = {
  vale: ['#4a4a2a', '#23230f'],
  coast: ['#3d5258', '#152127'],
  dunes: ['#6e5530', '#33240f'],
  rime: ['#5b6b78', '#222d37'],
  deep: ['#2f4a33', '#0f1d13'],
};

type Pt = { x: number; y: number };

export function createSheetMap(cv: HTMLCanvasElement, o: ValeMapOptions): ValeMap {
  const region = REGIONS[o.region ?? 'vale'];
  const spot = (p: string): Pt | undefined => region.places[p];
  let view: ValeView | null = null;
  let at: Pt = { x: region.sheet.w / 2, y: region.sheet.h / 2 };
  let scale = SCALE.first;
  let cover = { right: 0, bottom: 0 };
  let still = o.reducedMotion;
  /** The company, between two places. */
  let on: Pt | null = null;
  let frame = 0;
  let glide = 0;
  let walking = 0;
  let gone = false;

  const origin = () => ({ ox: (cv.clientWidth - cover.right) / 2 - at.x * scale, oy: (cv.clientHeight - cover.bottom) / 2 - at.y * scale });
  const draw = () => {
    if (!frame && !gone) frame = requestAnimationFrame(paint);
  };
  const look = (to: Pt) => {
    at = { x: Math.max(0, Math.min(region.sheet.w, to.x)), y: Math.max(0, Math.min(region.sheet.h, to.y)) };
    draw();
  };
  const size = (to: number) => {
    scale = Math.max(SCALE.least, Math.min(SCALE.most, to));
    draw();
  };
  const between = (a: Pt, b: Pt, k: number): Pt => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  /** Where the company stands: half way to whoever bars its road. */
  const stands = (): Pt | undefined => {
    if (on) return on;
    const here = view && spot(view.at);
    const bar = view?.barred && spot(view.barred);
    return here && bar ? between(here, bar, 0.5) : (here ?? undefined);
  };

  function paint() {
    frame = 0;
    if (gone) return;
    const [w, h] = [cv.clientWidth, cv.clientHeight];
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d');
    if (!g || !view) return;
    const { ox, oy } = origin();
    const px = (p: Pt) => [p.x * scale + ox, p.y * scale + oy] as const;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [land, far] = LOOK[region.id];
    const [mx, my] = px({ x: region.sheet.w / 2, y: region.sheet.h / 2 });
    const wash = g.createRadialGradient(mx, my, 0, mx, my, region.sheet.w * scale * 0.62);
    wash.addColorStop(0, land);
    wash.addColorStop(1, far);
    g.fillStyle = far;
    g.fillRect(0, 0, w, h);
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
    const seen = new Set<string>(view.seen);
    const { way, facts } = view;
    const goes = [view.at, ...way] as string[];
    g.lineCap = 'round';
    for (const t of region.tracks) {
      const [a, b] = [spot(t.a), spot(t.b)];
      if (!a || !b || !seen.has(t.a) || !seen.has(t.b)) continue;
      const i = goes.indexOf(t.a);
      const chosen = way.length > 0 && i >= 0 && (goes[i + 1] === t.b || goes[i - 1] === t.b);
      const shut = t.needs !== undefined && !facts.includes(t.needs);
      g.beginPath();
      g.moveTo(...px(a));
      g.lineTo(...px(b));
      g.setLineDash(shut ? [2, 9] : t.path && !chosen ? [7, 6] : []);
      g.lineWidth = chosen ? 6 : 4;
      g.strokeStyle = chosen ? '#ffcf6a' : shut ? 'rgba(20,12,6,0.6)' : 'rgba(222,196,146,0.62)';
      g.stroke();
    }
    g.setLineDash([]);
    for (const id of view.seen) {
      const p = spot(id);
      if (!p) continue;
      const [x, y] = px(p);
      g.beginPath();
      g.arc(x, y, region.places[id].village ? 9 : 7, 0, Math.PI * 2);
      g.fillStyle = way.at(-1) === id ? '#ffcf6a' : '#e9d3a0';
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#1a120a';
      g.stroke();
      o.onLabel(id, x, y);
    }
    const company = stands();
    if (!company) return;
    const [x, y] = px(company);
    g.beginPath();
    g.arc(x, y, 13, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,122,42,0.35)';
    g.fill();
    // a banner on its pole
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - 26);
    g.lineWidth = 3;
    g.strokeStyle = '#1a120a';
    g.stroke();
    g.beginPath();
    g.moveTo(x, y - 27);
    g.lineTo(x + 18, y - 21);
    g.lineTo(x, y - 14);
    g.closePath();
    g.fillStyle = '#ff7a2a';
    g.fill();
    g.lineWidth = 1.5;
    g.stroke();
    if (!view.met && !view.barred) return;
    g.beginPath();
    g.arc(x + 24, y, 8, 0, Math.PI * 2);
    g.fillStyle = view.met ? '#a9c4e0' : '#e0482c';
    g.fill();
    g.lineWidth = 2;
    g.stroke();
  }

  // ---------------------------------------------------------------- fingers

  const fingers = new Map<number, Pt>();
  let moved = 0;
  const down = (e: PointerEvent) => {
    cancelAnimationFrame(glide);
    cv.setPointerCapture(e.pointerId);
    if (!fingers.size) moved = 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) moved = Infinity;
  };
  const move = (e: PointerEvent) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, now);
    moved += Math.hypot(now.x - was.x, now.y - was.y);
    if (moved < STILL) return;
    if (other) size((scale * Math.hypot(now.x - other.x, now.y - other.y)) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)));
    const share = scale * fingers.size;
    look({ x: at.x - (now.x - was.x) / share, y: at.y - (now.y - was.y) / share });
  };
  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId) || moved >= STILL || !view) return;
    const r = cv.getBoundingClientRect();
    const { ox, oy } = origin();
    const off = (id: PlaceId) => {
      const p = spot(id);
      return p ? Math.hypot(p.x * scale + ox - (e.clientX - r.left), p.y * scale + oy - (e.clientY - r.top)) : Infinity;
    };
    const near = [...view.seen].sort((a, b) => off(a) - off(b))[0];
    if (near && off(near) < REACH) o.onPick(near);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    size(scale * (e.deltaY > 0 ? 0.9 : 1.12));
  };
  const lift = (e: PointerEvent) => void fingers.delete(e.pointerId);
  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', lift);
  cv.addEventListener('wheel', wheel, { passive: false });

  /** Calls with 0 to 1 over some time. */
  const over = (ms: number, keep: (id: number) => void, f: (k: number) => void, done: () => void) => {
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      f(k);
      if (k < 1 && !gone) keep(requestAnimationFrame(step));
      else done();
    };
    keep(requestAnimationFrame(step));
  };

  const focus = (p: PlaceId) => {
    const to = spot(p);
    if (!to) return;
    cancelAnimationFrame(glide);
    const from = at;
    if (still) return look(to);
    over(260, (id) => (glide = id), (k) => look(between(from, to, k * (2 - k))), () => {});
  };

  return {
    show(v) {
      if (!view || v.at !== view.at) focus(v.at);
      view = v;
      on = null;
      draw();
    },
    walk(a, b, part) {
      const [from, to] = [spot(a), spot(b)];
      if (!from || !to || still) return Promise.resolve();
      const [k0, k1] = part === 'all' ? [0, 1] : part === 'half' ? [0, 0.5] : [0.5, 1];
      cancelAnimationFrame(walking);
      return new Promise((done) =>
        over(WALK * (k1 - k0), (id) => (walking = id), (k) => {
          on = between(from, to, k0 + (k1 - k0) * k);
          look(on);
        }, done)
      );
    },
    greet() {},
    focus,
    whole() {},
    inset(right, bottom) {
      cover = { right, bottom };
      draw();
    },
    resize: draw,
    rest() {},
    setReducedMotion(v) {
      still = v;
    },
    dispose() {
      gone = true;
      for (const id of [frame, glide, walking]) cancelAnimationFrame(id);
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', lift);
      cv.removeEventListener('wheel', wheel);
    },
  };
}
