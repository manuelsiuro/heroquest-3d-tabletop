// The camera over the blueprint: fitted, moved and zoomed, and kept fitted while its pane changes size.

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Area } from '../../core/types';
import { toWorld, type Cam, type Size } from './view';

/** What the zoom button calls 100 %. */
const FULL_ZOOM = 38;
const MAX_ZOOM = 96;
/** A map that would not fit in the pane at this zoom may be seen from further off. */
const MIN_ZOOM = 14;
/** A pane smaller than this is on its way in or out: nothing is fitted to it. */
const SMALLEST_PANE = 120;

interface CameraDeps {
  map: Size;
  /** The box the canvas fills. */
  box: RefObject<HTMLDivElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  /** Asks for a drawing at the next frame. */
  redraw(): void;
  /** Draws at once. */
  paint(): void;
}

export function useMapCamera(deps: CameraDeps) {
  const [zoomPct, setZoomPct] = useState(100);
  const live = useRef(deps);
  live.current = deps;
  const { box, canvas } = deps;

  const camera = useMemo(() => {
    let cam: Cam = { x: live.current.map.w / 2, y: live.current.map.h / 2, zoom: FULL_ZOOM };
    let pane: Size = { w: 800, h: 600 };
    /** The view as it was last fitted: while nobody moved it, it stays fitted when the pane changes size. */
    let fitted: Cam | null = null;

    const set = (next: Cam) => {
      if (next.zoom !== cam.zoom) setZoomPct(Math.round((next.zoom / FULL_ZOOM) * 100));
      cam = next;
      live.current.redraw();
    };
    const clampZoom = (zoom: number, most = MAX_ZOOM) => {
      const { map } = live.current;
      const whole = Math.min((pane.w - 60) / Math.max(1, map.w), (pane.h - 60) / Math.max(1, map.h));
      return Math.max(Math.min(MIN_ZOOM, Math.max(2, whole)), Math.min(most, zoom));
    };
    const fit = () => {
      const { w, h } = live.current.map;
      if (!w || !h) return;
      const pad = 104;
      fitted = { x: w / 2, y: h / 2, zoom: clampZoom(Math.min((pane.w - pad) / w, (pane.h - pad) / h)) };
      set(fitted);
    };
    return {
      /** Where it looks; kept over the map, so that it cannot be lost out of view. */
      get: (): Readonly<Cam> => {
        const { map } = live.current;
        const [x, y] = [Math.max(0, Math.min(map.w, cam.x)), Math.max(0, Math.min(map.h, cam.y))];
        if (x !== cam.x || y !== cam.y) cam = { ...cam, x, y };
        return cam;
      },
      pane: (): Readonly<Size> => pane,
      fit,
      /** Shows an area as large as it goes. */
      zoomTo: (a: Area) => set({ x: a.x + a.w / 2, y: a.y + a.h / 2, zoom: clampZoom(Math.min((pane.w - 80) / a.w, (pane.h - 100) / a.h), 64) }),
      zoomStep: (factor: number) => set({ ...cam, zoom: clampZoom(cam.zoom * factor) }),
      /** Slides the view by some tiles. */
      pan: (dx: number, dy: number) => set({ ...cam, x: cam.x + dx, y: cam.y + dy }),
      centre: (x: number, y: number) => set({ ...cam, x, y }),
      focusTile: (x: number, y: number) => set({ x: x + 0.5, y: y + 0.5, zoom: Math.max(cam.zoom, 34) }),
      /** Zooms, with what was at one point of the pane now at another (the same one, under a wheel). */
      zoomAt: (factor: number, px: number, py: number, toX = px, toY = py) => {
        const held = toWorld(px, py, cam, pane);
        const zoom = clampZoom(cam.zoom * factor);
        set({ x: held.wx - (toX - pane.w / 2) / zoom, y: held.wy - (toY - pane.h / 2) / zoom, zoom });
      },
      resize: (w: number, h: number) => {
        pane = { w: Math.max(100, w), h: Math.max(100, h) };
        const untouched = !fitted || (cam.x === fitted.x && cam.y === fitted.y && cam.zoom === fitted.zoom);
        if (untouched && w > SMALLEST_PANE && h > SMALLEST_PANE) fit();
        // at once: a canvas given a new size is empty until it is drawn
        else live.current.paint();
      },
    };
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => camera.resize(entry.contentRect.width, entry.contentRect.height));
    watch.observe(el);
    return () => watch.disconnect();
  }, [box, camera]);

  // Not React's onWheel, which may not keep the page from scrolling and zooming
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) < 1) {
        const { left, top } = el.getBoundingClientRect();
        camera.zoomAt(Math.exp(-e.deltaY * 0.0018), e.clientX - left, e.clientY - top);
      } else {
        const { zoom } = camera.get();
        camera.pan(e.deltaX / zoom, e.deltaY / zoom);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [canvas, camera]);

  return { camera, zoomPct };
}
export type MapCamera = ReturnType<typeof useMapCamera>['camera'];
