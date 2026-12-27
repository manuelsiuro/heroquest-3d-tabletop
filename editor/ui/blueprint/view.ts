// Where the map lies in its pane: the camera, what of the map is in view, and which tile or wall a point is on.

import type { DoorSide, ObjectKind } from '../../core/types';

/** The tile (and part of one) in the middle of the view, and pixels a tile. */
export interface Cam {
  x: number;
  y: number;
  zoom: number;
}

export interface Size {
  w: number;
  h: number;
}

/** Below this many pixels a tile, floors are a picture and objects are dots. */
const FAR_ZOOM = 9;

/** One frame's view of the map. The drawing's origin is the map's corner. */
export interface MapView {
  /** Pixels a tile. */
  z: number;
  /** The map's corner in the pane, and the pane's size, in pixels. */
  ox: number;
  oy: number;
  w: number;
  h: number;
  /** The tiles in view: from x0, y0 up to, but without, x1, y1. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  far: boolean;
  inView(x: number, y: number, w?: number, h?: number): boolean;
  /** Whether an object is drawn in full: near, in view, and not hidden. */
  shows(kind: ObjectKind, x: number, y: number, w?: number, h?: number): boolean;
}

export function viewOf(cam: Cam, pane: Size, map: Size, hidden: ReadonlySet<ObjectKind>): MapView {
  const z = cam.zoom;
  const ox = pane.w / 2 - cam.x * z;
  const oy = pane.h / 2 - cam.y * z;
  const x0 = Math.max(0, Math.floor(-ox / z));
  const y0 = Math.max(0, Math.floor(-oy / z));
  const x1 = Math.min(map.w, Math.ceil((pane.w - ox) / z));
  const y1 = Math.min(map.h, Math.ceil((pane.h - oy) / z));
  const far = z < FAR_ZOOM;
  const inView = (x: number, y: number, w = 1, h = 1) => x + w >= x0 && y + h >= y0 && x <= x1 && y <= y1;
  return { z, ox, oy, w: pane.w, h: pane.h, x0, y0, x1, y1, far, inView, shows: (kind, x, y, w, h) => !far && !hidden.has(kind) && inView(x, y, w, h) };
}

/** A point of the pane, in pixels, on the map, in tiles. */
export const toWorld = (px: number, py: number, cam: Cam, pane: Size) => ({
  wx: (px - pane.w / 2) / cam.zoom + cam.x,
  wy: (py - pane.h / 2) / cam.zoom + cam.y,
});

export const onMap = (x: number, y: number, map: Size) => x >= 0 && y >= 0 && x < map.w && y < map.h;

/** The wall of its tile a point is nearest to, and how far it is; null off the map. */
export function closestEdge(wx: number, wy: number, map: Size): { x: number; y: number; d: DoorSide; dist: number } | null {
  const x = Math.floor(wx);
  const y = Math.floor(wy);
  if (!onMap(x, y, map)) return null;
  const [fx, fy] = [wx - x, wy - y];
  const [d, dist] = ([['N', fy], ['S', 1 - fy], ['W', fx], ['E', 1 - fx]] as const).reduce((a, b) => (b[1] < a[1] ? b : a));
  return { x, y, d, dist };
}

/** The middle of a tile's side. */
export function edgeMiddle(x: number, y: number, d: DoorSide): [number, number] {
  if (d === 'N') return [x + 0.5, y];
  if (d === 'S') return [x + 0.5, y + 1];
  if (d === 'W') return [x, y + 0.5];
  return [x + 1, y + 0.5];
}
