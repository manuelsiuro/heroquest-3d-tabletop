// What a land's map is, as its screen knows it: the 3D one (Vale3d.tsx), or the drawn one of a phone beside
// a shared screen (ui/lan/pad/sheetMap.ts).
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlaceId } from '../../content/world/places';
import type { RegionId } from '../../content/world/region';
import type { Settings } from '../../game/settings';
import type { ValeMap, ValeMapOptions } from '../../render/vale/valeMap';
import type { Box } from './names';
import type { NamesHandle } from './PlaceNames';

export type LandMap = Pick<ValeMap, 'show' | 'walk' | 'greet' | 'focus'>;

export interface LandMapOptions {
  region: RegionId;
  canvas: RefObject<HTMLCanvasElement | null>;
  /** The plates over the map's top left, and the panel beside or below it: the last thing in it is the sheet. */
  top: RefObject<HTMLElement | null>;
  panel: RefObject<HTMLElement | null>;
  names: RefObject<NamesHandle | null>;
  settings: Settings;
  tall: boolean;
  /** On a short screen the plates count (on a tall one they always do), but nothing is above whoever is met. */
  platesOver: boolean;
  onPick(p: PlaceId): void;
}

export type UseLandMap = (
  map: RefObject<LandMap | null>,
  o: LandMapOptions
) => {
  /** There is no map: a list of its places instead. */
  failed: boolean;
  /** Reads again what the screen lays over the map. */
  lay(): void;
  /** What the names of the places must keep clear of. */
  measure(): { free: Box; over: Box[] };
};

/** The map's place on its screen, whichever draws it. */
export const landMapBy = (create: (canvas: HTMLCanvasElement, o: ValeMapOptions) => ValeMap): UseLandMap => (shown, o) => {
  const map = shown as RefObject<ValeMap | null>;
  const { region, canvas, top, panel, names, tall } = o;
  const { quality, reducedMotion } = o.settings;
  const [failed, setFailed] = useState(false);

  /** The part of the canvas the map has to itself. */
  const lay = () => {
    const el = panel.current;
    // (on a phone, below the plates at the top too: they reach nearly half way down)
    if (el) map.current?.inset(tall ? 0 : el.offsetWidth, (tall ? el.offsetHeight : 0) - (tall || o.platesOver ? 90 : 0));
  };
  const latest = useRef({ lay, onPick: o.onPick });
  latest.current = { lay, onPick: o.onPick };

  useEffect(() => {
    if (!canvas.current) return;
    try {
      map.current = create(canvas.current, {
        region,
        quality: quality === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high') : quality,
        auto: quality === 'auto',
        reducedMotion,
        onPick: (p) => latest.current.onPick(p),
        onLabel: (p, x, y) => names.current?.at(p, x, y),
      });
      setFailed(false);
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__vale = map.current;
    } catch (e) {
      console.warn('vale map', e);
      setFailed(true);
    }
    const ro = new ResizeObserver(() => {
      map.current?.resize();
      latest.current.lay();
      names.current?.fit();
    });
    ro.observe(canvas.current);
    if (panel.current) ro.observe(panel.current);
    if (top.current) ro.observe(top.current);
    return () => {
      ro.disconnect();
      map.current?.dispose();
      map.current = null;
    };
    // a fresh map per land and quality only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, quality]);
  useEffect(() => map.current?.setReducedMotion(reducedMotion), [reducedMotion]);
  // under a dialog, whichever screen opened it, the map need not be drawn again and again
  useEffect(() => {
    const look = () => map.current?.rest(document.querySelector('[aria-modal=true]') !== null);
    const seen = new MutationObserver(look);
    seen.observe(document.body, { childList: true, subtree: true });
    look();
    return () => seen.disconnect();
  }, [region, quality]);

  /** What the names of the places must keep clear of. */
  const measure = (): { free: Box; over: Box[] } => {
    const all = canvas.current!.getBoundingClientRect();
    const [tools, article] = [panel.current!.firstElementChild!, panel.current!.lastElementChild!.getBoundingClientRect()];
    const over = [...top.current!.children, ...tools.children].map((el) => el.getBoundingClientRect()).filter((b) => b.width);
    const free = { x: 0, y: 0, w: tall ? all.width : article.x - all.x, h: tall ? article.y - all.y : all.height };
    return { free, over: over.map((b) => ({ x: b.x - all.x, y: b.y - all.y, w: b.width, h: b.height })) };
  };

  return { failed, lay, measure };
};
