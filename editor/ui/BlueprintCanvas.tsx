// High-DPI 2D Dungeon Blueprint Editor Canvas with pan/zoom, wiring links,
// reachability heatmap, drag painting, entity dragging, stacked cycling, and rich ghost previews.

import type { FolkId } from '../../src/content/world/folk';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { shapeMask } from '../../src/content/delve/roomShapes';
import { buildBoard, DIR_OF, EDGE_WALL, furnitureTiles, type Board } from '../../src/engine/board';
import { isStoryFoe, type Cast } from '../../src/engine/casting';
import { DX, DY, type QuestDef, type SceneryDef } from '../../src/engine/types';
import { castAt } from '../core/cast';
import {
  DOOR_PRESET_CATALOG,
  FOLK_CATALOG,
  initials,
  FURNITURE_CATALOG,
  KEY_CATALOG,
  MONSTER_CATALOG,
  PIECE_CATALOG,
  FIND_CATALOG,
  PROP_CATALOG,
  SCENERY_CATALOG,
  TRADER_CATALOG,
  TERRAIN_CATALOG,
  THEME_CATALOG,
  TRAP_CATALOG,
} from '../core/catalog';
import { isFloorChar, isOpenChar, mapSize, resolveChar } from '../core/grid';
import { ALL_ROWS, type Tile } from '../core/objects';
import { doorAtEdge, doorIsPreset } from '../core/ops';
import { placeScenery } from '../core/places';
import { boundsOf } from '../core/selecting';
import { terrainMapFromQuest } from '../core/terrain';
import type { Area, DoorSide, LayerFlags, ObjectKind, Selection, ToolId, ToolOptions } from '../core/types';
import type { ReachabilityMap } from '../core/validate';
import type { Heat } from './HeatBar';
import { isOpenAir } from '../runtime/previewCatalog';
import { EdIcon } from './icons';
import { drawRulers, MapGestures, type GestureHost } from './mapGestures';
import { MiniMap, type MiniMapHandle } from './MiniMap';
import { drawSpecks, floorImage } from './plan';
import { titleOf } from './shortcuts';
import { SCENERY_ART } from './sceneryArt';

export interface BlueprintHandle {
  fit(): void;
  focusTile(x: number, y: number): void;
  /** Shows an area as large as it goes. */
  zoomTo(area: Area): void;
  zoomStep(factor: number): void;
  /** Slides the view by some tiles. */
  pan(dx: number, dy: number): void;
  /** The tile under the pointer, or in the middle of the view. */
  here(): Tile;
  /** Breaks off a line, a measure or a drag; false when there was none. */
  cancel(): boolean;
  /** The middle of the view in tiles, and pixels a tile. */
  camera(): { x: number; y: number; zoom: number };
}

/** What the workspace adds to the map: the piece in hand, what is hidden, and what the wider gestures do. */
export interface MapWork extends Omit<GestureHost, 'quest' | 'tool' | 'opts' | 'selection' | 'redraw' | 'onSelect' | 'onStrokeEnd'> {
  /** Kinds the outliner hides. */
  hidden: ReadonlySet<ObjectKind>;
  /** The sight tool takes the doors as open. */
  doorsOpen: boolean;
  minimap: boolean;
}

interface BlueprintProps {
  quest: QuestDef;
  /** What this chapter calls a villager. */
  who(folk: FolkId): string;
  fitKey: string;
  tool: ToolId;
  toolOpts: ToolOptions;
  selection: Selection;
  layers: LayerFlags;
  reachability: ReachabilityMap | null;
  /** What one game would draw, shown instead of what was placed. */
  cast: Cast | null;
  /** What the simulated games did here, tile by tile. */
  heat?: Heat | null;
  pickMode?: 'door' | 'tile' | null;
  work: MapWork;
  ref?: Ref<BlueprintHandle>;
  onToggleLayer(k: keyof LayerFlags): void;
  onSelect(sel: Selection): void;
  onPickEdge(x: number, y: number, d: DoorSide): void;
  onPickTarget?(target: { kind: 'door'; doorId: string } | { kind: 'tile'; x: number; y: number }): void;
  onCancelPick?(): void;
  onTileDown(x: number, y: number, opts: { shift: boolean; rightClick: boolean; coalesceKey?: string }): void;
  onTileDrag(x: number, y: number, opts: { coalesceKey: string; rightClick?: boolean }): void;
  onRectCommit(x0: number, y0: number, x1: number, y1: number): void;
  onMoveEntity(sel: Selection, x: number, y: number, opts?: { coalesceKey?: string }): void;
  onStrokeEnd(): void;
  onEyedrop(x: number, y: number): void;
}

interface Cam {
  x: number;
  y: number;
  zoom: number;
}

const MIN_ZOOM = 14;
/** Below this many pixels a tile, floors are a picture and objects are dots. */
const FAR_ZOOM = 9;
const LAYER_OF = new Map(ALL_ROWS.map(([kind, row]) => [kind, row.layer]));
const MAX_ZOOM = 96;

function contrastText(hex: string): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})/i.exec(hex);
  if (!m) return '#120e0a';
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.42 ? '#120e0a' : '#f5efe5';
}

function screenToWorld(cx: number, cy: number, cam: Cam, vw: number, vh: number) {
  return {
    wx: (cx - vw / 2) / cam.zoom + cam.x,
    wy: (cy - vh / 2) / cam.zoom + cam.y,
  };
}

function closestEdge(wx: number, wy: number, w: number, h: number): { x: number; y: number; d: DoorSide } | null {
  const tx = Math.floor(wx);
  const ty = Math.floor(wy);
  if (tx < 0 || ty < 0 || tx >= w || ty >= h) return null;
  const fx = wx - tx;
  const fy = wy - ty;
  const dists: Array<[DoorSide, number]> = [
    ['N', fy],
    ['S', 1 - fy],
    ['W', fx],
    ['E', 1 - fx],
  ];
  dists.sort((a, b) => a[1] - b[1]);
  return { x: tx, y: ty, d: dists[0][0] };
}

function doorEdgeMid(x: number, y: number, d: DoorSide): [number, number] {
  if (d === 'N') return [x + 0.5, y];
  if (d === 'S') return [x + 0.5, y + 1];
  if (d === 'W') return [x, y + 0.5];
  return [x + 1, y + 0.5];
}

function drawCurvedLink(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  color: string,
  tilePx: number,
  active: boolean,
  dim: boolean
) {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(2.2, len * 0.18);
  const cx = mx + (-dy / len) * bend;
  const cy = my + (dx / len) * bend;

  ctx.save();
  ctx.globalAlpha = dim ? 0.24 : active ? 1 : 0.72;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(active ? 2.4 : 1.4, tilePx * (active ? 0.08 : 0.055));
  ctx.setLineDash([tilePx * 0.18, tilePx * 0.12]);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cx, cy, bx, by);
  ctx.stroke();
  ctx.setLineDash([]);

  // Endpoint dot at source
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(ax, ay, Math.max(2.5, tilePx * 0.09), 0, Math.PI * 2);
  ctx.fill();

  // Directional arrowhead at target door
  const tx = bx - cx;
  const ty = by - cy;
  const ang = Math.atan2(ty, tx);
  const head = Math.max(5, tilePx * 0.2);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - Math.cos(ang - 0.45) * head, by - Math.sin(ang - 0.45) * head);
  ctx.lineTo(bx - Math.cos(ang + 0.45) * head, by - Math.sin(ang + 0.45) * head);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** How long a finger rests on the map for its menu. */
const HOLD_MS = 500;
/** Tools that draw their own preview, or none. */
const PLAIN_HOVER: ReadonlySet<ToolId> = new Set(['corridor', 'measure', 'sight', 'area']);

/** All the walls, in tiles: built once a map, for a big one has thousands. */
function wallPath(b: Board): Path2D {
  const path = new Path2D();
  const { w, h } = b;
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    path.moveTo(x0, y0);
    path.lineTo(x1, y1);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (b.region[i] < 0) continue;
      if (b.edge[i * 4] === EDGE_WALL) line(x, y, x + 1, y);
      if (b.edge[i * 4 + 3] === EDGE_WALL) line(x, y, x, y + 1);
      if (x + 1 >= w || b.region[i + 1] < 0) line(x + 1, y, x + 1, y + 1);
      if (y + 1 >= h || b.region[i + w] < 0) line(x, y + 1, x + 1, y + 1);
    }
  return path;
}

/** Where each room's letter goes: on its tile nearest its middle, for a room may be bent. */
function roomSpots(b: Board): Array<{ letter: string; x: number; y: number; size: number }> {
  return b.letters.flatMap((letter, r) => {
    const tiles = r ? b.roomTiles[r].map((t) => [t % b.w, Math.floor(t / b.w)]) : [];
    if (!tiles.length) return [];
    const mean = (k: 0 | 1) => tiles.reduce((n, t) => n + t[k], 0) / tiles.length;
    const [ax, ay] = [mean(0), mean(1)];
    const off = (t: number[]) => (t[0] - ax) ** 2 + (t[1] - ay) ** 2;
    const [x, y] = tiles.reduce((a, t) => (off(t) < off(a) ? t : a));
    return [{ letter, x, y, size: tiles.length }];
  });
}

/** A villager: a head over shoulders, with the letters of their name. */
function drawVillager(ctx: CanvasRenderingContext2D, cx: number, cy: number, z: number, color: string, short: string, selected: boolean) {
  const s = z * 0.38;
  ctx.fillStyle = color;
  ctx.strokeStyle = selected ? '#f5a05c' : '#120f0c';
  ctx.lineWidth = selected ? 3 : 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.5, s * 0.5, Math.PI * 0.75, Math.PI * 0.25);
  ctx.quadraticCurveTo(cx + s, cy + s * 0.1, cx + s, cy + s);
  ctx.lineTo(cx - s, cy + s);
  ctx.quadraticCurveTo(cx - s, cy + s * 0.1, cx - s * 0.35, cy - s * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = contrastText(color);
  ctx.font = `800 ${Math.max(7, z * 0.23)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(short, cx, cy + s * 0.52);
}

/** A plot of scenery: its line drawing, and a bar along the side its front looks to. */
function drawScenery(ctx: CanvasRenderingContext2D, s: SceneryDef, z: number, selected: boolean) {
  const { color } = SCENERY_CATALOG[s.kind];
  const [px, py, w, h] = [s.x * z, s.y * z, (s.w ?? 1) * z, (s.h ?? 1) * z];
  ctx.save();
  ctx.fillStyle = color + '66';
  ctx.strokeStyle = selected ? '#f5a05c' : color;
  ctx.lineWidth = selected ? 3 : 1.6;
  ctx.beginPath();
  ctx.roundRect(px + 2, py + 2, w - 4, h - 4, Math.max(2, z * 0.12));
  ctx.fill();
  ctx.stroke();
  const front = DIR_OF[s.face ?? 'S'];
  const along = front % 2 === 0 ? [w * 0.3, 3] : [3, h * 0.3];
  ctx.fillStyle = '#f5dfb8';
  ctx.fillRect(px + w / 2 + DX[front] * (w / 2 - 6) - along[0] / 2, py + h / 2 + DY[front] * (h / 2 - 6) - along[1] / 2, along[0], along[1]);
  const size = Math.min(w, h, z * 2.4) * 0.62;
  ctx.translate(px + w / 2 - size / 2, py + h / 2 - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = '#f5e4c3';
  ctx.lineWidth = 1.5;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(SCENERY_ART[s.kind]));
  ctx.restore();
}

export function BlueprintCanvas(props: BlueprintProps) {
  const { quest, who, fitKey, tool, toolOpts, selection, layers, reachability, cast, heat, pickMode, work } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layersWrapRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef({ w: 800, h: 600 });
  const { w: mapW, h: mapH } = mapSize(quest);
  const camRef = useRef<Cam>({ x: mapW / 2, y: mapH / 2, zoom: 38 });
  const [zoomPct, setZoomPct] = useState(100);
  const [hoverTile, setHoverTile] = useState<[number, number] | null>(null);
  const hoverRef = useRef<{ x: number; y: number; wx: number; wy: number } | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [spacePan, setSpacePan] = useState(false);

  // Memoize expensive board/terrain derivations so hover never recomputes them
  const board = useMemo(() => {
    try {
      return buildBoard(quest);
    } catch {
      return null;
    }
  }, [quest]);
  const terrainMap = useMemo(() => terrainMapFromQuest(quest), [quest]);
  const walls = useMemo(() => board && wallPath(board), [board]);
  const letterSpots = useMemo(() => (board ? roomSpots(board) : []), [board]);

  /** A whole big map must fit in the view. */
  const minZoom = () => Math.min(MIN_ZOOM, Math.max(2, Math.min((sizeRef.current.w - 60) / Math.max(1, mapW), (sizeRef.current.h - 60) / Math.max(1, mapH))));
  const minZoomRef = useRef(minZoom);
  minZoomRef.current = minZoom;
  const miniRef = useRef<MiniMapHandle>(null);
  const [edge, setEdge] = useState<ReturnType<MapGestures['sideAt']>>(null);

  const hostRef = useRef<GestureHost>(null!);
  hostRef.current = { ...work, quest, tool, opts: toolOpts, selection, redraw: () => drawRef.current(), onSelect: props.onSelect, onStrokeEnd: props.onStrokeEnd };
  const [gestures] = useState(() => new MapGestures(() => hostRef.current));
  gestures.doorsOpen = work.doorsOpen;

  const dragRef = useRef<
    | null
    | { kind: 'pan'; sx: number; sy: number; cx: number; cy: number }
    | { kind: 'paint'; coalesceKey: string; lastX: number; lastY: number; rightClick: boolean }
    | { kind: 'rect'; x0: number; y0: number; x1: number; y1: number }
    | { kind: 'move'; sel: Selection; lastX: number; lastY: number; grabDx: number; grabDy: number; coalesceKey: string }
  >(null);
  const rectRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const spaceRef = useRef(false);
  const drawRef = useRef<() => void>(() => {});

  /** The view as it was last fitted: while nobody moved it, it stays fitted when the pane changes size. */
  const fittedRef = useRef<{ x: number; y: number; zoom: number } | null>(null);
  const fit = useCallback(() => {
    const { w: vw, h: vh } = sizeRef.current;
    const { w, h } = mapSize(quest);
    if (!w || !h || !vw || !vh) return;
    const pad = 52;
    const zoom = Math.max(minZoomRef.current(), Math.min(MAX_ZOOM, Math.min((vw - pad * 2) / w, (vh - pad * 2) / h)));
    camRef.current = { x: w / 2, y: h / 2, zoom };
    fittedRef.current = { ...camRef.current };
    setZoomPct(Math.round((zoom / 38) * 100));
    drawRef.current();
  }, [quest]);
  const zoomTo = useCallback((a: Area) => {
    const { w: vw, h: vh } = sizeRef.current;
    const zoom = Math.max(minZoomRef.current(), Math.min(64, (vw - 80) / a.w, (vh - 100) / a.h));
    camRef.current = { x: a.x + a.w / 2, y: a.y + a.h / 2, zoom };
    setZoomPct(Math.round((zoom / 38) * 100));
    drawRef.current();
  }, []);
  const zoomStep = useCallback((factor: number) => {
    const cam = camRef.current;
    cam.zoom = Math.max(minZoomRef.current(), Math.min(MAX_ZOOM, cam.zoom * factor));
    setZoomPct(Math.round((cam.zoom / 38) * 100));
    drawRef.current();
  }, []);
  const pan = useCallback((dx: number, dy: number) => {
    camRef.current = { ...camRef.current, x: camRef.current.x + dx, y: camRef.current.y + dy };
    drawRef.current();
  }, []);
  const here = useCallback((): Tile => {
    const at = hoverRef.current;
    return at ? [at.x, at.y] : [Math.floor(camRef.current.x), Math.floor(camRef.current.y)];
  }, []);

  const focusTile = useCallback((x: number, y: number) => {
    camRef.current = { ...camRef.current, x: x + 0.5, y: y + 0.5, zoom: Math.max(camRef.current.zoom, 34) };
    setZoomPct(Math.round((camRef.current.zoom / 38) * 100));
    drawRef.current();
  }, []);

  useImperativeHandle(props.ref, () => ({ fit, focusTile, zoomTo, zoomStep, pan, here, cancel: () => gestures.cancel(), camera: () => ({ ...camRef.current }) }), [fit, focusTile, zoomTo, zoomStep, pan, here, gestures]);

  // Fit ONLY on chapter/pack/dimension change (fitKey), never while typing quest.id
  const lastFitKeyRef = useRef<string>('');
  useEffect(() => {
    if (lastFitKeyRef.current !== fitKey) {
      lastFitKeyRef.current = fitKey;
      gestures.reset();
      fit();
    }
  }, [fitKey, fit, gestures]);

  // Close Layers popover on Escape or outside click
  useEffect(() => {
    if (!layersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLayersOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (layersWrapRef.current && !layersWrapRef.current.contains(e.target as Node)) {
        setLayersOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [layersOpen]);

  // Main render function
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w: vw, h: vh } = sizeRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Drafting surface backdrop
    const bg = ctx.createRadialGradient(vw / 2, vh / 2, 40, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
    bg.addColorStop(0, '#161310');
    bg.addColorStop(1, '#090807');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    if (!mapW || !mapH || !board) {
      ctx.restore();
      return;
    }

    const b = board;
    const cam = camRef.current;
    // the map cannot be lost out of view
    cam.x = Math.max(0, Math.min(mapW, cam.x));
    cam.y = Math.max(0, Math.min(mapH, cam.y));
    const z = cam.zoom;
    const ox = vw / 2 - cam.x * z;
    const oy = vh / 2 - cam.y * z;
    ctx.translate(ox, oy);

    // Outer drafting border
    ctx.strokeStyle = 'rgba(201, 166, 107, 0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-0.5, -0.5, mapW * z + 1, mapH * z + 1);

    // only what is in view is drawn
    const vx0 = Math.max(0, Math.floor(-ox / z));
    const vy0 = Math.max(0, Math.floor(-oy / z));
    const vx1 = Math.min(mapW, Math.ceil((vw - ox) / z));
    const vy1 = Math.min(mapH, Math.ceil((vh - oy) / z));
    const far = z < FAR_ZOOM;
    const inView = (x: number, y: number, w = 1, h = 1) => x + w >= vx0 && y + h >= vy0 && x <= vx1 && y <= vy1;
    /** Whether an object is drawn in full: near, in view, and not hidden. */
    const vis = (kind: ObjectKind, x: number, y: number, w?: number, h?: number) => !far && !work.hidden.has(kind) && inView(x, y, w, h);
    if (far) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(floorImage(quest), 0, 0, mapW * z, mapH * z);
    }

    // 1. Floor tiles
    for (let y = vy0; y < vy1 && !far; y++) {
      const row = quest.map[y];
      for (let x = vx0; x < vx1; x++) {
        const ch = row[x] ?? '#';
        const px = x * z;
        const py = y * z;
        if (!isFloorChar(ch)) {
          ctx.fillStyle = '#0e0c0b';
          ctx.fillRect(px, py, z, z);
          if (z >= 20) {
            ctx.fillStyle = 'rgba(255,255,255,0.018)';
            ctx.fillRect(px + 2, py + 2, z - 4, z - 4);
          }
          continue;
        }
        if (ch === '.') {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#2b2622' : '#26221e';
          ctx.fillRect(px, py, z, z);
        } else if (ch === ',') {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#57452f' : '#50402c';
          ctx.fillRect(px, py, z, z);
        } else {
          const theme = quest.themes[ch] ?? 'hall';
          const meta = THEME_CATALOG[theme];
          ctx.fillStyle = layers.rooms ? meta.fill : '#2f2924';
          ctx.fillRect(px, py, z, z);
          if ((x + y) % 2 === 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.025)';
            ctx.fillRect(px, py, z, z);
          }
        }
      }
    }

    // 2. Reachability Heatmap overlay
    if (layers.reachability && reachability) {
      for (let y = vy0; y < vy1; y++) {
        for (let x = vx0; x < vx1; x++) {
          if (!isFloorChar(quest.map[y][x] ?? '#')) continue;
          const idx = y * reachability.w + x;
          if (reachability.strictReach[idx]) ctx.fillStyle = 'rgba(72, 196, 114, 0.24)';
          else if (reachability.foundReach[idx]) ctx.fillStyle = 'rgba(130, 196, 238, 0.28)';
          else if (reachability.allReach[idx]) ctx.fillStyle = 'rgba(227, 181, 82, 0.30)';
          else ctx.fillStyle = 'rgba(240, 96, 80, 0.34)';
          ctx.fillRect(x * z, y * z, z, z);
        }
      }
    }

    if (heat) {
      // the root: a few tiles of the way everybody takes would leave all the others pale
      const most = Math.sqrt(Math.max(1, ...Object.values(heat.counts)));
      for (const [k, n] of Object.entries(heat.counts)) {
        const i = Number(k);
        ctx.fillStyle = `rgba(${heat.rgb}, ${0.12 + 0.7 * (Math.sqrt(n) / most)})`;
        ctx.fillRect((i % mapW) * z, Math.floor(i / mapW) * z, z, z);
      }
    }

    // 3. Terrain overlays
    if (layers.terrain) {
      for (const [key, type] of terrainMap) {
        const [x, y] = key.split(',').map(Number);
        if (x < vx0 || y < vy0 || x >= vx1 || y >= vy1) continue;
        const meta = TERRAIN_CATALOG[type];
        const px = x * z;
        const py = y * z;
        ctx.fillStyle = meta.color;
        ctx.fillRect(px + 1, py + 1, z - 2, z - 2);
        if (type === 'chasm') {
          ctx.save();
          ctx.strokeStyle = 'rgba(130, 108, 138, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + 2, py + z - 2);
          ctx.lineTo(px + z - 2, py + 2);
          ctx.moveTo(px + z * 0.5, py + z - 2);
          ctx.lineTo(px + z - 2, py + z * 0.5);
          ctx.moveTo(px + 2, py + z * 0.5);
          ctx.lineTo(px + z * 0.5, py + 2);
          ctx.stroke();
          ctx.restore();
        } else if (type === 'water' && z >= 20) {
          ctx.strokeStyle = 'rgba(155, 224, 245, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + z * 0.18, py + z * 0.36);
          ctx.quadraticCurveTo(px + z * 0.5, py + z * 0.24, px + z * 0.82, py + z * 0.36);
          ctx.moveTo(px + z * 0.22, py + z * 0.68);
          ctx.quadraticCurveTo(px + z * 0.5, py + z * 0.56, px + z * 0.78, py + z * 0.68);
          ctx.stroke();
        } else if (type === 'embers' && z >= 20) {
          ctx.fillStyle = '#ffb347';
          ctx.beginPath();
          ctx.arc(px + z * 0.32, py + z * 0.4, 1.8, 0, Math.PI * 2);
          ctx.arc(px + z * 0.66, py + z * 0.62, 2.2, 0, Math.PI * 2);
          ctx.arc(px + z * 0.52, py + z * 0.28, 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (type === 'rubble' && z >= 18) {
          ctx.fillStyle = 'rgba(205, 192, 174, 0.42)';
          ctx.fillRect(px + z * 0.2, py + z * 0.25, z * 0.18, z * 0.16);
          ctx.fillRect(px + z * 0.56, py + z * 0.55, z * 0.22, z * 0.18);
          ctx.fillRect(px + z * 0.32, py + z * 0.66, z * 0.14, z * 0.14);
        } else if (type === 'dark' && z >= 20) {
          ctx.fillStyle = 'rgba(180, 140, 255, 0.16)';
          ctx.beginPath();
          ctx.arc(px + z / 2, py + z / 2, z * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 4. Grid lines
    if (layers.grid && !far) {
      ctx.strokeStyle = 'rgba(255, 240, 220, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = vx0; x <= vx1; x++) {
        ctx.moveTo(x * z, vy0 * z);
        ctx.lineTo(x * z, vy1 * z);
      }
      for (let y = vy0; y <= vy1; y++) {
        ctx.moveTo(vx0 * z, y * z);
        ctx.lineTo(vx1 * z, y * z);
      }
      ctx.stroke();
    }

    // 4b. Highlight selected bare tile ({ kind: 'tile' })
    if (selection.kind === 'tile' && selection.x >= 0 && selection.y >= 0 && selection.x < mapW && selection.y < mapH) {
      ctx.save();
      ctx.fillStyle = 'rgba(245, 196, 110, 0.16)';
      ctx.strokeStyle = '#f5c46e';
      ctx.lineWidth = 2.2;
      ctx.fillRect(selection.x * z + 1, selection.y * z + 1, z - 2, z - 2);
      ctx.strokeRect(selection.x * z + 1, selection.y * z + 1, z - 2, z - 2);
      ctx.restore();
    }

    // 5. Room letter watermarks (placed on interior tile closest to centroid for concave rooms)
    if (layers.rooms && z >= 18) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.max(11, Math.min(28, z * 0.58))}px Cinzel, Georgia, serif`;
      for (const { letter, x, y, size } of letterSpots) {
        if (!inView(x, y)) continue;
        const cx = (x + 0.5) * z;
        const cy = (y + 0.5) * z;
        const theme = quest.themes[letter] ?? 'hall';
        ctx.fillStyle = selection.kind === 'room' && selection.letter === letter ? 'rgba(245, 160, 92, 0.78)' : 'rgba(255, 244, 224, 0.24)';
        ctx.fillText(letter, cx, cy);
        if (z >= 30 && size >= 6) {
          ctx.font = `600 ${Math.max(9, z * 0.2)}px system-ui, sans-serif`;
          ctx.fillStyle = THEME_CATALOG[theme].stroke + 'aa';
          ctx.fillText(THEME_CATALOG[theme].label.toUpperCase(), cx, cy + z * 0.42);
          ctx.font = `700 ${Math.max(11, Math.min(28, z * 0.58))}px Cinzel, Georgia, serif`;
        }
      }
      ctx.restore();
    }

    // 6. Architectural walls
    if (walls) {
      ctx.save();
      ctx.scale(z, z);
      ctx.strokeStyle = '#c8b89f';
      ctx.lineWidth = Math.max(far ? 1 : 2, z * 0.12) / z;
      ctx.lineCap = 'square';
      ctx.stroke(walls);
      ctx.restore();
    }
    if (far) drawSpecks(ctx, quest, z, (kind, x, y) => layers[LAYER_OF.get(kind)!] && !work.hidden.has(kind) && inView(x, y));

    // 6b. Scenery on its plots of rock
    quest.scenery?.forEach((s, i) => {
      if (layers.furniture && vis('scenery', s.x, s.y, s.w, s.h)) drawScenery(ctx, s, z, selection.kind === 'scenery' && selection.index === i);
    });

    // 7. Bridges
    if (layers.furniture) {
      (quest.pieces ?? []).forEach((p, idx) => {
        if (p.type !== 'bridge') return;
        const tiles = p.tiles ?? [[p.x, p.y]];
        if (!tiles.some(([tx, ty]) => vis('piece', tx, ty))) return;
        const selected = selection.kind === 'piece' && selection.index === idx;
        for (const [tx, ty] of tiles) {
          ctx.fillStyle = '#8b6339';
          ctx.fillRect(tx * z + 2, ty * z + 2, z - 4, z - 4);
          ctx.strokeStyle = selected ? '#f5a05c' : '#d1ab73';
          ctx.lineWidth = selected ? 2.5 : 1.2;
          ctx.strokeRect(tx * z + 2, ty * z + 2, z - 4, z - 4);
          if (z >= 20) {
            ctx.strokeStyle = 'rgba(30,18,8,0.5)';
            ctx.lineWidth = 1;
            for (let k = 1; k < 4; k++) {
              const py = ty * z + (z / 4) * k;
              ctx.beginPath();
              ctx.moveTo(tx * z + 3, py);
              ctx.lineTo((tx + 1) * z - 3, py);
              ctx.stroke();
            }
          }
        }
      });
    }

    // 8. Furniture footprints
    if (layers.furniture) {
      quest.furniture.forEach((f, idx) => {
        if (!vis('furniture', f.x, f.y, f.w, f.h)) return;
        const fw = (f.w ?? 1) * z;
        const fh = (f.h ?? 1) * z;
        const px = f.x * z;
        const py = f.y * z;
        const meta = FURNITURE_CATALOG[f.type];
        const selected = selection.kind === 'furniture' && selection.index === idx;
        const pad = Math.max(2, z * 0.08);
        ctx.fillStyle = meta.color + 'cc';
        ctx.beginPath();
        ctx.roundRect(px + pad, py + pad, fw - pad * 2, fh - pad * 2, Math.max(2, z * 0.1));
        ctx.fill();
        ctx.strokeStyle = selected ? '#f5a05c' : '#f0e2c8aa';
        ctx.lineWidth = selected ? 2.5 : 1;
        ctx.stroke();

        const rot = f.rot ?? 0;
        const cx = px + fw / 2;
        const cy = py + fh / 2;
        ctx.fillStyle = '#f5dfb8';
        ctx.beginPath();
        ctx.arc(cx + DX[rot] * (fw * 0.34), cy + DY[rot] * (fh * 0.34), Math.max(1.8, z * 0.06), 0, Math.PI * 2);
        ctx.fill();

        if (z >= 20) {
          ctx.fillStyle = contrastText(meta.color);
          ctx.font = `700 ${Math.max(8, Math.min(12, z * 0.25))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.short, cx, cy);
        }
      });
    }

    // 9. Traps
    if (layers.traps) {
      quest.traps.forEach((t, idx) => {
        if (!vis('trap', t.x, t.y)) return;
        const meta = TRAP_CATALOG[t.type];
        const cx = (t.x + 0.5) * z;
        const cy = (t.y + 0.5) * z;
        const r = z * 0.34;
        const selected = selection.kind === 'trap' && selection.index === idx;
        ctx.fillStyle = meta.color + '44';
        ctx.strokeStyle = selected ? '#f5a05c' : meta.color;
        ctx.lineWidth = selected ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r, cy + r * 0.78);
        ctx.lineTo(cx - r, cy + r * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (z >= 24) {
          ctx.fillStyle = '#f5efe5';
          ctx.font = `700 ${Math.max(8, z * 0.22)}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(t.type === 'pit' ? 'P' : t.type === 'spear' ? '!' : 'G', cx, cy + r * 0.22);
        }
      });
    }

    // 10. Non-bridge Pieces
    if (layers.furniture) {
      (quest.pieces ?? []).forEach((p, idx) => {
        if (p.type === 'bridge' || !vis('piece', p.x, p.y)) return;
        const meta = PIECE_CATALOG[p.type];
        const cx = (p.x + 0.5) * z;
        const cy = (p.y + 0.5) * z;
        const selected = selection.kind === 'piece' && selection.index === idx;
        ctx.save();
        ctx.fillStyle = p.type === 'chandelier' ? 'rgba(240,196,100,0.22)' : meta.color + 'dd';
        ctx.strokeStyle = selected ? '#f5a05c' : meta.color;
        ctx.lineWidth = selected ? 2.6 : 1.5;
        ctx.beginPath();
        if (p.type === 'chandelier') ctx.arc(cx, cy, z * 0.36, 0, Math.PI * 2);
        else ctx.roundRect(cx - z * 0.3, cy - z * 0.3, z * 0.6, z * 0.6, z * 0.14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.type === 'chandelier' ? '#f5d27a' : contrastText(meta.color);
        ctx.font = `700 ${Math.max(9, z * 0.32)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, cx, cy + 0.5);
        ctx.restore();
      });
    }

    // 11. Props
    if (layers.entities) {
      (quest.props ?? []).forEach((p, idx) => {
        if (!vis('prop', p.x, p.y)) return;
        const meta = PROP_CATALOG[p.type];
        const cx = (p.x + 0.5) * z;
        const cy = (p.y + 0.5) * z;
        const selected = selection.kind === 'prop' && selection.index === idx;
        ctx.fillStyle = meta.color + '33';
        ctx.strokeStyle = selected ? '#f5a05c' : meta.color;
        ctx.lineWidth = selected ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.moveTo(cx, cy - z * 0.38);
        ctx.lineTo(cx + z * 0.38, cy);
        ctx.lineTo(cx, cy + z * 0.38);
        ctx.lineTo(cx - z * 0.38, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f5efe5';
        ctx.font = `700 ${Math.max(10, z * 0.34)}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, cx, cy + 0.5);
      });
    }

    // 12. Chests & Floor keys
    if (layers.entities) {
      quest.chests.forEach((c, idx) => {
        if (!vis('chest', c.x, c.y)) return;
        const cx = (c.x + 0.5) * z;
        const cy = (c.y + 0.5) * z;
        const selected = selection.kind === 'chest' && selection.index === idx;
        const color = c.relic ? '#ffbf47' : c.key ? KEY_CATALOG[c.key].color : '#d49d46';
        ctx.fillStyle = color;
        ctx.strokeStyle = selected ? '#f5a05c' : '#2b1b0a';
        ctx.lineWidth = selected ? 2.6 : 1.4;
        ctx.beginPath();
        ctx.roundRect(cx - z * 0.3, cy - z * 0.24, z * 0.6, z * 0.48, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = contrastText(color);
        ctx.font = `700 ${Math.max(8, z * 0.28)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.relic ? '★' : c.key ? 'K' : '¢', cx, cy + 0.5);
        // a find inside: a full gem when it is known, a hollow one when it is drawn each game
        const known = Boolean((cast ? cast.chests[idx] : c)?.finds?.length);
        if (known || (!cast && c.bounty)) {
          const gx = cx + z * 0.28;
          const gy = cy - z * 0.24;
          const gr = Math.max(3.5, z * 0.13);
          ctx.fillStyle = known ? '#7fe0d0' : '#120f0c';
          ctx.strokeStyle = known ? '#120f0c' : '#7fe0d0';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(gx, gy - gr);
          ctx.lineTo(gx + gr, gy);
          ctx.lineTo(gx, gy + gr);
          ctx.lineTo(gx - gr, gy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      });

      quest.folk?.forEach((f, idx) => {
        if (!vis('folk', f.x, f.y)) return;
        const { color } = FOLK_CATALOG[f.id];
        drawVillager(ctx, (f.x + 0.5) * z, (f.y + 0.5) * z, z, color, initials(who(f.id)), selection.kind === 'folk' && selection.index === idx);
        if (f.when) {
          // a ring for one who is not always here
          ctx.strokeStyle = '#f5e4c3';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc((f.x + 0.5) * z, (f.y + 0.5) * z, z * 0.47, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      });

      quest.traders?.forEach((t, idx) => {
        if (!vis('trader', t.x, t.y)) return;
        const meta = TRADER_CATALOG[t.trader];
        const cx = (t.x + 0.5) * z;
        const cy = (t.y + 0.5) * z;
        const selected = selection.kind === 'trader' && selection.index === idx;
        const s = z * 0.36;
        ctx.fillStyle = meta.color;
        ctx.strokeStyle = selected ? '#f5a05c' : '#120f0c';
        ctx.lineWidth = selected ? 3 : 1.6;
        ctx.beginPath();
        // a purse: narrow at the neck
        ctx.moveTo(cx - s * 0.5, cy - s);
        ctx.lineTo(cx + s * 0.5, cy - s);
        ctx.lineTo(cx + s, cy + s * 0.5);
        ctx.quadraticCurveTo(cx + s, cy + s, cx + s * 0.6, cy + s);
        ctx.lineTo(cx - s * 0.6, cy + s);
        ctx.quadraticCurveTo(cx - s, cy + s, cx - s, cy + s * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = contrastText(meta.color);
        ctx.font = `800 ${Math.max(8, z * 0.27)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, cx, cy + z * 0.06);
      });

      (quest.keys ?? []).forEach((k, idx) => {
        if (!vis('key', k.x, k.y)) return;
        const meta = KEY_CATALOG[k.key];
        const cx = (k.x + 0.5) * z;
        const cy = (k.y + 0.5) * z;
        const selected = selection.kind === 'key' && selection.index === idx;
        ctx.fillStyle = meta.color;
        ctx.strokeStyle = selected ? '#f5a05c' : '#120f0c';
        ctx.lineWidth = selected ? 2.6 : 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, z * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = contrastText(meta.color);
        ctx.font = `700 ${Math.max(8, z * 0.24)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('K', cx, cy + 0.5);
      });
    }

    // 12b. Sidequests (gold diamond markers)
    if (layers.entities && quest.sidequests?.length) {
      quest.sidequests.forEach((sq, idx) => {
        if (!vis('sidequest', sq.x, sq.y)) return;
        const cx = (sq.x + 0.5) * z;
        const cy = (sq.y + 0.5) * z;
        const selected = selection.kind === 'sidequest' && selection.index === idx;
        const r = z * 0.42;
        ctx.save();
        ctx.strokeStyle = selected ? '#ffffff' : '#ffcf56';
        ctx.lineWidth = selected ? 2.4 : 1.6;
        ctx.setLineDash([4, 2]);
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r, cy);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r, cy);
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
        if (z >= 22) {
          ctx.fillStyle = '#ffcf56';
          ctx.font = `700 ${Math.max(7, z * 0.2)}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`★${sq.id}`, cx, cy - r - 1);
        }
        ctx.restore();
      });
    }

    // 13. Start tiles, Exit, Companion
    if (layers.entities) {
      quest.start.forEach(([sx, sy], idx) => {
        if (!vis('start', sx, sy)) return;
        const cx = (sx + 0.5) * z;
        const cy = (sy + 0.5) * z;
        const selected = selection.kind === 'start' && selection.index === idx;
        ctx.fillStyle = 'rgba(114, 196, 131, 0.28)';
        ctx.strokeStyle = selected ? '#f5a05c' : '#72c483';
        ctx.lineWidth = selected ? 2.8 : 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, z * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d4f5db';
        ctx.font = `700 ${Math.max(10, z * 0.34)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), cx, cy + 0.5);
      });

      if (quest.exit && vis('exit', ...quest.exit)) {
        const [ex, ey] = quest.exit;
        const cx = (ex + 0.5) * z;
        const cy = (ey + 0.5) * z;
        const selected = selection.kind === 'exit';
        ctx.fillStyle = 'rgba(201, 166, 107, 0.3)';
        ctx.strokeStyle = selected ? '#f5a05c' : '#e8cf9f';
        ctx.lineWidth = selected ? 2.8 : 1.8;
        ctx.beginPath();
        ctx.roundRect(cx - z * 0.36, cy - z * 0.36, z * 0.72, z * 0.72, 4);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#f5e4c3';
        ctx.lineWidth = Math.max(1.5, z * 0.06);
        ctx.beginPath();
        ctx.moveTo(cx - z * 0.2, cy + z * 0.2);
        ctx.lineTo(cx - z * 0.2, cy + z * 0.05);
        ctx.lineTo(cx, cy + z * 0.05);
        ctx.lineTo(cx, cy - z * 0.1);
        ctx.lineTo(cx + z * 0.2, cy - z * 0.1);
        ctx.lineTo(cx + z * 0.2, cy - z * 0.22);
        ctx.stroke();
      }

      if (quest.companion && vis('companion', quest.companion.x, quest.companion.y)) {
        const cx = (quest.companion.x + 0.5) * z;
        const cy = (quest.companion.y + 0.5) * z;
        const selected = selection.kind === 'companion';
        ctx.fillStyle = 'rgba(127, 176, 234, 0.36)';
        ctx.strokeStyle = selected ? '#f5a05c' : '#7fb0ea';
        ctx.lineWidth = selected ? 2.8 : 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, z * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5f0ff';
        ctx.font = `700 ${Math.max(10, z * 0.32)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('@', cx, cy + 0.5);
      }
    }

    // 14. Trigger spawn ghost markers
    if (layers.triggers && quest.triggers?.length) {
      quest.triggers.forEach((tr, ti) => {
        const active = selection.kind === 'trigger' && selection.index === ti;
        tr.spawn.forEach((sp) => {
          if (!vis('trigger', sp.x, sp.y)) return;
          const cx = (sp.x + 0.5) * z;
          const cy = (sp.y + 0.5) * z;
          ctx.save();
          ctx.strokeStyle = active ? '#ffb347' : 'rgba(255, 130, 80, 0.72)';
          ctx.lineWidth = active ? 2.2 : 1.2;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(cx, cy, z * 0.34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          if (z >= 24) {
            ctx.fillStyle = '#ffbf8a';
            ctx.font = `700 ${Math.max(8, z * 0.22)}px ui-monospace, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`+${MONSTER_CATALOG[sp.type].short}`, cx, cy);
          }
          ctx.restore();
        });
      });
    }

    // 15. Monsters
    if (layers.entities) {
      quest.monsters.forEach((m, idx) => {
        if (!vis('monster', m.x, m.y)) return;
        const drawn = cast ? castAt(cast, m) : m;
        const meta = MONSTER_CATALOG[(drawn ?? m).type];
        const cx = (m.x + 0.5) * z;
        const cy = (m.y + 0.5) * z;
        const r = z * (m.boss ? 0.42 : 0.34);
        const selected = selection.kind === 'monster' && selection.index === idx;

        if (!drawn) {
          // the band that took the room is smaller: nobody stands here in this game
          ctx.strokeStyle = selected ? '#f5a05c' : 'rgba(245, 239, 229, 0.4)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          return;
        }
        ctx.fillStyle = meta.color;
        ctx.strokeStyle = selected ? '#f5a05c' : m.boss ? '#ffca4f' : '#110f0d';
        ctx.lineWidth = selected ? 3 : m.boss ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = contrastText(meta.color);
        ctx.font = `800 ${Math.max(8, z * (m.boss ? 0.3 : 0.27))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, cx, cy + 0.5);

        if (m.boss && z >= 20) {
          ctx.fillStyle = '#ffca4f';
          ctx.font = `${Math.max(9, z * 0.26)}px sans-serif`;
          ctx.fillText('♛', cx, cy - r - z * 0.08);
        }
        if (drawn.type !== m.type) {
          // drawn anew in this game
          ctx.strokeStyle = '#7fe0d0';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(cx, cy, r + 2.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (isStoryFoe(m) && !m.boss) {
          // a pin: the same in every game
          ctx.fillStyle = '#ffca4f';
          ctx.strokeStyle = '#120f0c';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx - r * 0.72, cy - r * 0.72, Math.max(3, z * 0.1), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (m.key) {
          ctx.fillStyle = KEY_CATALOG[m.key].color;
          ctx.strokeStyle = '#120f0c';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx + r * 0.72, cy + r * 0.72, Math.max(3, z * 0.12), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      });
    }

    // 16. Doors on edges (offset d1/d2 badges so lock colors remain visible)
    if (layers.doors) {
      quest.doors.forEach((d, idx) => {
        if (!vis('door', d.x, d.y)) return;
        const horiz = d.d === 'N' || d.d === 'S';
        const [mx, my] = doorEdgeMid(d.x, d.y, d.d);
        const px = mx * z;
        const py = my * z;
        const selected = selection.kind === 'door' && selection.index === idx;
        const len = z * 0.68;
        const thick = Math.max(5, z * 0.18);

        let color = '#c48f56';
        if (d.portcullis) color = '#8ea2b8';
        else if (d.lock) color = KEY_CATALOG[d.lock].color;
        else if (d.rune) color = '#5dd8d8';
        else if (d.illusory) color = '#b48cff';
        else if (d.stuck) color = '#d16d47';
        else if (d.secret) color = '#d9b56c';

        ctx.save();
        ctx.translate(px, py);
        if (!horiz) ctx.rotate(Math.PI / 2);
        if (d.secret || d.illusory) ctx.setLineDash([4, 3]);
        ctx.fillStyle = pickMode === 'door' ? '#ffd97a' : color;
        ctx.strokeStyle = selected || pickMode === 'door' ? '#f5a05c' : '#120f0c';
        ctx.lineWidth = selected ? 2.6 : pickMode === 'door' ? 2.2 : 1.2;
        ctx.fillRect(-len / 2, -thick / 2, len, thick);
        ctx.strokeRect(-len / 2, -thick / 2, len, thick);
        ctx.setLineDash([]);

        if (d.portcullis) {
          ctx.strokeStyle = '#14191f';
          ctx.lineWidth = 1.4;
          for (let k = -2; k <= 2; k++) {
            ctx.beginPath();
            ctx.moveTo(k * (len / 6), -thick / 2);
            ctx.lineTo(k * (len / 6), thick / 2);
            ctx.stroke();
          }
        }
        ctx.restore();

        if (z >= 26 && (selected || layers.links || pickMode === 'door')) {
          const oxB = horiz ? 0 : z * 0.24;
          const oyB = horiz ? -z * 0.24 : 0;
          ctx.fillStyle = '#120f0c';
          ctx.strokeStyle = selected ? '#f5a05c' : color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(px + oxB, py + oyB, Math.max(6, z * 0.14), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f5efe5';
          ctx.font = `700 ${Math.max(7, z * 0.17)}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`d${idx + 1}`, px + oxB, py + oyB + 0.5);
        }
      });
    }

    // 17. Curved directional wiring links (highlight selected, dim unrelated)
    if (layers.links && !far && !work.hidden.has('door')) {
      const selDoorId = selection.kind === 'door' ? `d${selection.index + 1}` : null;
      const selPieceIdx = selection.kind === 'piece' ? selection.index : -1;
      const selKeyColor =
        selection.kind === 'key'
          ? quest.keys?.[selection.index]?.key
          : selection.kind === 'chest'
            ? quest.chests[selection.index]?.key
            : selection.kind === 'monster'
              ? quest.monsters[selection.index]?.key
              : selection.kind === 'door'
                ? quest.doors[selection.index]?.lock
                : undefined;
      const hasFocus = Boolean(selDoorId || selPieceIdx >= 0 || selKeyColor);

      (quest.pieces ?? []).forEach((p, pIdx) => {
        if (!p.door || !/^d\d+$/.test(p.door)) return;
        const di = Number(p.door.slice(1)) - 1;
        const door = quest.doors[di];
        if (!door) return;
        const [dmx, dmy] = doorEdgeMid(door.x, door.y, door.d);
        const col = p.type === 'lever' ? '#95b2cf' : '#5dd8d8';
        const active = pIdx === selPieceIdx || p.door === selDoorId;
        drawCurvedLink(ctx, (p.x + 0.5) * z, (p.y + 0.5) * z, dmx * z, dmy * z, col, z, active, hasFocus && !active);
      });
      quest.doors.forEach((d, di) => {
        if (!d.lock) return;
        const [dmx, dmy] = doorEdgeMid(d.x, d.y, d.d);
        const col = KEY_CATALOG[d.lock].color;
        const active = selDoorId === `d${di + 1}` || selKeyColor === d.lock;
        for (const k of quest.keys ?? []) {
          if (k.key === d.lock) drawCurvedLink(ctx, (k.x + 0.5) * z, (k.y + 0.5) * z, dmx * z, dmy * z, col, z, active, hasFocus && !active);
        }
        for (const c of quest.chests) {
          if (c.key === d.lock) drawCurvedLink(ctx, (c.x + 0.5) * z, (c.y + 0.5) * z, dmx * z, dmy * z, col, z, active, hasFocus && !active);
        }
        for (const m of quest.monsters) {
          if (m.key === d.lock) drawCurvedLink(ctx, (m.x + 0.5) * z, (m.y + 0.5) * z, dmx * z, dmy * z, col, z, active, hasFocus && !active);
        }
      });
    }

    // 18. Rectangle drag preview with W×H badge
    const rect = rectRef.current;
    if (rect) {
      const minX = Math.min(rect.x0, rect.x1);
      const maxX = Math.max(rect.x0, rect.x1);
      const minY = Math.min(rect.y0, rect.y1);
      const maxY = Math.max(rect.y0, rect.y1);
      const rw = maxX - minX + 1;
      const rh = maxY - minY + 1;
      ctx.fillStyle = 'rgba(232, 131, 58, 0.24)';
      ctx.strokeStyle = '#f5a05c';
      ctx.lineWidth = 2;
      ctx.fillRect(minX * z, minY * z, rw * z, rh * z);
      ctx.strokeRect(minX * z, minY * z, rw * z, rh * z);
      const label = `${rw}×${rh}`;
      ctx.font = '700 11px ui-monospace, monospace';
      const tw = ctx.measureText(label).width + 10;
      const bx = (minX + rw / 2) * z - tw / 2;
      const by = minY * z - 22;
      ctx.fillStyle = 'rgba(18, 15, 12, 0.9)';
      ctx.fillRect(bx, by, tw, 18);
      ctx.strokeStyle = '#f5a05c';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, tw, 18);
      ctx.fillStyle = '#f5d2a4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, (minX + rw / 2) * z, by + 9);
    }

    // 19. Rich hover ghost preview
    const hover = hoverRef.current;
    if (hover && !rect && !pickMode && !work.held && !PLAIN_HOVER.has(tool)) {
      if (tool === 'door') {
        const edge = closestEdge(hover.wx, hover.wy, mapW, mapH);
        if (edge) {
          const [emx, emy] = doorEdgeMid(edge.x, edge.y, edge.d);
          const horiz = edge.d === 'N' || edge.d === 'S';
          const dir = DIR_OF[edge.d];
          const nx = edge.x + DX[dir];
          const ny = edge.y + DY[dir];
          const valid =
            isFloorChar(quest.map[edge.y][edge.x] ?? '#') &&
            nx >= 0 &&
            ny >= 0 &&
            nx < mapW &&
            ny < mapH &&
            isFloorChar(quest.map[ny][nx] ?? '#') &&
            b.region[edge.y * b.w + edge.x] !== b.region[ny * b.w + nx];
          const exIdx = doorAtEdge(quest, edge.x, edge.y, edge.d);
          const willRemove = exIdx >= 0 && doorIsPreset(quest.doors[exIdx], toolOpts.doorPreset, toolOpts.doorLock);
          ctx.save();
          ctx.translate(emx * z, emy * z);
          if (!horiz) ctx.rotate(Math.PI / 2);
          ctx.fillStyle = willRemove
            ? 'rgba(240, 86, 72, 0.8)'
            : valid
              ? DOOR_PRESET_CATALOG[toolOpts.doorPreset].color + 'aa'
              : 'rgba(240, 112, 95, 0.65)';
          ctx.strokeStyle = willRemove ? '#ff5a4a' : valid ? '#72c483' : '#f0705f';
          ctx.lineWidth = 2;
          ctx.fillRect(-z * 0.36, -Math.max(4, z * 0.1), z * 0.72, Math.max(8, z * 0.2));
          ctx.strokeRect(-z * 0.36, -Math.max(4, z * 0.1), z * 0.72, Math.max(8, z * 0.2));
          ctx.restore();
        }
      } else if (tool === 'shape' && hover.x >= 0 && hover.y >= 0 && hover.x < mapW && hover.y < mapH) {
        const mask = shapeMask(toolOpts.shape, toolOpts.shapeW, toolOpts.shapeH, toolOpts.shapeVariant);
        const oxS = hover.x - Math.floor(toolOpts.shapeW / 2);
        const oyS = hover.y - Math.floor(toolOpts.shapeH / 2);
        ctx.fillStyle = 'rgba(232, 131, 58, 0.28)';
        ctx.strokeStyle = 'rgba(245, 160, 92, 0.75)';
        ctx.lineWidth = 1;
        for (let ly = 0; ly < toolOpts.shapeH; ly++) {
          for (let lx = 0; lx < toolOpts.shapeW; lx++) {
            if (!mask[ly * toolOpts.shapeW + lx]) continue;
            const tx = oxS + lx;
            const ty = oyS + ly;
            if (tx < 0 || ty < 0 || tx >= mapW || ty >= mapH) continue;
            ctx.fillRect(tx * z, ty * z, z, z);
            ctx.strokeRect(tx * z, ty * z, z, z);
          }
        }
      } else if (hover.x >= 0 && hover.y >= 0 && hover.x < mapW && hover.y < mapH) {
        const size = tool === 'paint' || tool === 'terrain' ? toolOpts.brushSize : 1;
        const off = -Math.floor((size - 1) / 2);
        const wTiles = tool === 'furniture' ? toolOpts.furnitureW : tool === 'scenery' ? toolOpts.sceneryW : size;
        const hTiles = tool === 'furniture' ? toolOpts.furnitureH : tool === 'scenery' ? toolOpts.sceneryH : size;
        // (these have a brush of one, so they start at the tile itself)
        const changed = tool === 'scenery' ? quest.scenery?.find((s) => furnitureTiles(s).some(([x, y]) => x === hover.x && y === hover.y)) : undefined;
        const gx = (changed?.x ?? hover.x) + off;
        const gy = (changed?.y ?? hover.y) + off;
        const needsFloor =
          tool !== 'paint' &&
          tool !== 'rect' &&
          tool !== 'fill' &&
          tool !== 'select' &&
          tool !== 'erase' &&
          tool !== 'scenery' &&
          tool !== 'eyedropper';
        const placed = tool === 'scenery' ? placeScenery(quest, hover.x, hover.y, toolOpts.sceneryKind, { w: toolOpts.sceneryW, h: toolOpts.sceneryH, face: toolOpts.sceneryFace }) : null;
        let ok = tool !== 'scenery' || placed !== null;
        if (needsFloor) {
          for (let dy = 0; dy < hTiles; dy++) {
            for (let dx = 0; dx < wTiles; dx++) {
              const tx = gx + dx;
              const ty = gy + dy;
              if (tx < 0 || ty < 0 || tx >= mapW || ty >= mapH || !isFloorChar(quest.map[ty][tx] ?? '#')) {
                ok = false;
              }
            }
          }
        }
        ctx.save();
        ctx.strokeStyle = ok ? '#f5a05c' : '#f0705f';
        ctx.fillStyle = ok ? 'rgba(245, 160, 92, 0.14)' : 'rgba(240, 112, 95, 0.22)';
        ctx.lineWidth = 2;
        ctx.fillRect(gx * z, gy * z, wTiles * z, hTiles * z);
        ctx.strokeRect(gx * z, gy * z, wTiles * z, hTiles * z);

        // Rich entity preview inside ghost footprint
        if (ok && z >= 20) {
          const gcx = (gx + wTiles / 2) * z;
          const gcy = (gy + hTiles / 2) * z;
          ctx.globalAlpha = 0.72;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (tool === 'monster' || tool === 'triggerSpawn') {
            const m = MONSTER_CATALOG[toolOpts.monsterType];
            ctx.fillStyle = m.color;
            ctx.beginPath();
            ctx.arc(gcx, gcy, z * (toolOpts.monsterBoss && tool === 'monster' ? 0.38 : 0.31), 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = contrastText(m.color);
            ctx.font = `800 ${Math.max(8, z * 0.25)}px system-ui, sans-serif`;
            ctx.fillText(m.short, gcx, gcy + 0.5);
          } else if (tool === 'furniture') {
            const f = FURNITURE_CATALOG[toolOpts.furnitureType];
            ctx.fillStyle = f.color + '88';
            ctx.fillRect(gx * z + 3, gy * z + 3, wTiles * z - 6, hTiles * z - 6);
            ctx.fillStyle = '#f5dfb8';
            ctx.beginPath();
            ctx.arc(gcx + DX[toolOpts.furnitureRot] * (wTiles * z * 0.34), gcy + DY[toolOpts.furnitureRot] * (hTiles * z * 0.34), 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = contrastText(f.color);
            ctx.font = `700 ${Math.max(8, z * 0.24)}px ui-monospace, monospace`;
            ctx.fillText(f.short, gcx, gcy);
          } else if (tool === 'paint' || tool === 'rect' || tool === 'fill') {
            const ch = resolveChar(toolOpts.paintTarget, toolOpts.roomLetter);
            ctx.fillStyle = '#f5e4c3';
            ctx.font = `700 ${Math.max(9, z * 0.28)}px ui-monospace, monospace`;
            ctx.fillText(ch, gcx, gcy);
          } else if (tool === 'key') {
            ctx.fillStyle = KEY_CATALOG[toolOpts.keyColor].color;
            ctx.beginPath();
            ctx.arc(gcx, gcy, z * 0.22, 0, Math.PI * 2);
            ctx.fill();
          } else if (tool === 'folk') {
            const { color, short } = FOLK_CATALOG[toolOpts.folkId];
            drawVillager(ctx, gcx, gcy, z, color, short, false);
          } else if (placed) {
            drawScenery(ctx, placed.quest.scenery![placed.index], z, false);
          } else if (tool === 'trader') {
            const t = TRADER_CATALOG[toolOpts.traderType];
            ctx.fillStyle = t.color;
            ctx.fillRect(gcx - z * 0.3, gcy - z * 0.3, z * 0.6, z * 0.6);
            ctx.fillStyle = contrastText(t.color);
            ctx.font = `800 ${Math.max(8, z * 0.25)}px system-ui, sans-serif`;
            ctx.fillText(t.short, gcx, gcy + 0.5);
          } else if (tool === 'chest') {
            ctx.fillStyle = '#d49d46';
            ctx.fillRect(gcx - z * 0.26, gcy - z * 0.2, z * 0.52, z * 0.4);
          } else if (tool === 'trap') {
            ctx.fillStyle = TRAP_CATALOG[toolOpts.trapType].color;
            ctx.font = `700 ${Math.max(9, z * 0.28)}px ui-monospace, monospace`;
            ctx.fillText(toolOpts.trapType === 'pit' ? 'P' : toolOpts.trapType === 'spear' ? '!' : 'G', gcx, gcy);
          } else if (tool === 'prop') {
            ctx.fillStyle = PROP_CATALOG[toolOpts.propType].color;
            ctx.font = `700 ${Math.max(10, z * 0.32)}px Georgia, serif`;
            ctx.fillText(PROP_CATALOG[toolOpts.propType].short, gcx, gcy);
          } else if (tool === 'piece') {
            ctx.fillStyle = PIECE_CATALOG[toolOpts.pieceType].color;
            ctx.font = `700 ${Math.max(9, z * 0.28)}px ui-monospace, monospace`;
            ctx.fillText(PIECE_CATALOG[toolOpts.pieceType].short, gcx, gcy);
          } else if (tool === 'start') {
            ctx.fillStyle = '#d4f5db';
            ctx.font = `700 ${Math.max(10, z * 0.3)}px ui-monospace, monospace`;
            ctx.fillText(String(toolOpts.startIndex + 1), gcx, gcy);
          }
        }
        ctx.restore();
      }
    } else if (hover && pickMode === 'tile' && hover.x >= 0 && hover.y >= 0 && hover.x < mapW && hover.y < mapH) {
      ctx.strokeStyle = '#ffcf56';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(hover.x * z + 1, hover.y * z + 1, z - 2, z - 2);
    }

    // 20. The gestures' own drawing, and the rulers over all
    gestures.draw(ctx, z);
    ctx.translate(-ox, -oy);
    if (layers.coords) drawRulers(ctx, { w: vw, h: vh, ox, oy, z }, { w: mapW, h: mapH }, hover, boundsOf(quest, selection));
    miniRef.current?.show({ x: -ox / z, y: -oy / z, w: vw / z, h: vh / z });

    ctx.restore();
  }, [quest, who, cast, heat, board, walls, letterSpots, terrainMap, layers, reachability, selection, tool, toolOpts, pickMode, mapW, mapH, gestures, work.held, work.hidden, work.doorsOpen]);

  // One drawing a frame, however many moves of the pointer ask for it
  const latestDraw = useRef(draw);
  latestDraw.current = draw;
  const frame = useRef(0);
  drawRef.current = () => {
    frame.current ||= requestAnimationFrame(() => {
      frame.current = 0;
      latestDraw.current();
    });
  };
  useEffect(() => {
    drawRef.current();
  }, [draw]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    []
  );

  // Resize observer
  const hasFittedRef = useRef(false);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      sizeRef.current = { w: Math.max(100, r.width), h: Math.max(100, r.height) };
      const [cam, was] = [camRef.current, fittedRef.current];
      const untouched = !hasFittedRef.current || (was && cam.x === was.x && cam.y === was.y && cam.zoom === was.zoom);
      if (untouched && r.width > 120 && r.height > 120) {
        hasFittedRef.current = true;
        fit();
      } else {
        // at once: a canvas given a new size is empty until it is drawn
        latestDraw.current();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  // Spacebar pan (with window.blur reset + preventDefault so focused buttons don't fire)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('input, textarea, select')) {
        e.preventDefault();
        if (!spaceRef.current) {
          spaceRef.current = true;
          setSpacePan(true);
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceRef.current = false;
        setSpacePan(false);
      }
    };
    const onBlur = () => {
      spaceRef.current = false;
      setSpacePan(false);
      dragRef.current = null;
      rectRef.current = null;
      gestures.up(false);
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', onBlur);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', onBlur);
    };
  }, []);

  // Native non-passive wheel listener to prevent console warnings & page pinch-zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const cam = camRef.current;
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) < 1) {
        const factor = Math.exp(-e.deltaY * 0.0018);
        const nextZoom = Math.max(minZoomRef.current(), Math.min(MAX_ZOOM, cam.zoom * factor));
        const before = screenToWorld(cx, cy, cam, sizeRef.current.w, sizeRef.current.h);
        cam.zoom = nextZoom;
        cam.x = before.wx - (cx - sizeRef.current.w / 2) / nextZoom;
        cam.y = before.wy - (cy - sizeRef.current.h / 2) / nextZoom;
        setZoomPct(Math.round((nextZoom / 38) * 100));
      } else {
        cam.x += e.deltaX / cam.zoom;
        cam.y += e.deltaY / cam.zoom;
      }
      drawRef.current();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const toTile = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const { wx, wy } = screenToWorld(cx, cy, camRef.current, sizeRef.current.w, sizeRef.current.h);
    return { cx, cy, wx, wy, x: Math.floor(wx), y: Math.floor(wy) };
  };

  // fingers: one works the tool, two slide and zoom the plan. The tool waits for the finger to move or
  // lift, so that the first of two leaves nothing on the map.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const waiting = useRef<React.PointerEvent<HTMLCanvasElement> | null>(null);
  const pair = useRef<{ x: number; y: number; d: number } | null>(null);
  const holding = useRef(0);
  const heldStill = useRef(false);
  useEffect(() => () => clearTimeout(holding.current), []);
  const middle = () => {
    const [a, b] = [...fingers.current.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const begin = () => {
    const first = waiting.current;
    clearTimeout(holding.current);
    waiting.current = null;
    if (first) startTool(first);
  };
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'touch') return startTool(e);
    canvasRef.current!.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 1) {
      waiting.current = e;
      // held still: the menu, as with a mouse's right button
      if (!pickMode && !work.held)
        holding.current = window.setTimeout(() => {
          waiting.current = null;
          heldStill.current = true;
          gestures.menu({ ...toTile(e.clientX, e.clientY), clientX: e.clientX, clientY: e.clientY });
        }, HOLD_MS);
      return;
    }
    clearTimeout(holding.current);
    waiting.current = null;
    finishDrag(false);
    pair.current = middle();
  };
  const onFinger = (e: React.PointerEvent<HTMLCanvasElement>): boolean => {
    const from = fingers.current.get(e.pointerId);
    if (!from) return false;
    if (pair.current && fingers.current.size >= 2) {
      const was = pair.current;
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = middle();
      const cam = camRef.current;
      const { left, top } = canvasRef.current!.getBoundingClientRect();
      const { w, h } = sizeRef.current;
      const held = screenToWorld(was.x - left, was.y - top, cam, w, h);
      cam.zoom = Math.max(minZoomRef.current(), Math.min(MAX_ZOOM, cam.zoom * (now.d / was.d)));
      cam.x = held.wx - (now.x - left - w / 2) / cam.zoom;
      cam.y = held.wy - (now.y - top - h / 2) / cam.zoom;
      pair.current = now;
      setZoomPct(Math.round((cam.zoom / 38) * 100));
      drawRef.current();
      return true;
    }
    // (the one finger left of two does nothing more)
    if (pair.current) return true;
    if (waiting.current) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8) return true;
      begin();
    }
    return false;
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLCanvasElement>, commit: boolean) => {
    if (fingers.current.delete(e.pointerId)) {
      if (commit) begin();
      clearTimeout(holding.current);
      waiting.current = null;
      if (!fingers.current.size) pair.current = null;
    }
    finishDrag(commit);
  };

  const startTool = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Only handle Left (0), Middle (1), Right (2) — ignore mouse side buttons 3/4
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    if (e.pointerType !== 'touch') canvasRef.current!.setPointerCapture(e.pointerId);
    const spot = toTile(e.clientX, e.clientY);
    const { cx, cy, wx, wy, x, y } = spot;
    gestures.last = spot;

    if (e.button === 1 || spaceRef.current) {
      dragRef.current = { kind: 'pan', sx: cx, sy: cy, cx: camRef.current.x, cy: camRef.current.y };
      return;
    }

    const inBounds = x >= 0 && y >= 0 && x < mapW && y < mapH;

    // Pick-on-map mode intercepts clicks
    if (pickMode) {
      if (e.button === 2) {
        props.onCancelPick?.();
        return;
      }
      if (pickMode === 'door') {
        const edge = closestEdge(wx, wy, mapW, mapH);
        if (edge) {
          const di = doorAtEdge(quest, edge.x, edge.y, edge.d);
          if (di >= 0) props.onPickTarget?.({ kind: 'door', doorId: `d${di + 1}` });
        }
      } else if (pickMode === 'tile' && inBounds) {
        props.onPickTarget?.({ kind: 'tile', x, y });
      }
      return;
    }

    if (!e.altKey && gestures.down({ ...spot, button: e.button, shift: e.shiftKey, touch: e.pointerType === 'touch', clientX: e.clientX, clientY: e.clientY, zoom: camRef.current.zoom })) return;

    // Alt+Click quick eyedropper
    if (e.button === 0 && e.altKey && inBounds) {
      props.onEyedrop(x, y);
      return;
    }

    // Right-click erase (single click & drag!)
    if (e.button === 2) {
      if (tool === 'door') {
        const edge = closestEdge(wx, wy, mapW, mapH);
        if (edge && doorAtEdge(quest, edge.x, edge.y, edge.d) >= 0) {
          props.onPickEdge(edge.x, edge.y, edge.d);
          return;
        }
      }
      if (inBounds) {
        const ck = `eraseR:${Date.now()}`;
        dragRef.current = { kind: 'paint', coalesceKey: ck, lastX: x, lastY: y, rightClick: true };
        props.onTileDown(x, y, { shift: e.shiftKey, rightClick: true, coalesceKey: ck });
      }
      return;
    }

    if (tool === 'door') {
      const edge = closestEdge(wx, wy, mapW, mapH);
      if (edge) props.onPickEdge(edge.x, edge.y, edge.d);
      return;
    }

    if (!inBounds) {
      props.onSelect({ kind: 'none' });
      return;
    }

    if (tool === 'eyedropper') {
      props.onEyedrop(x, y);
      return;
    }

    if (tool === 'rect') {
      const r = { x0: x, y0: y, x1: x, y1: y };
      dragRef.current = { kind: 'rect', ...r };
      rectRef.current = r;
      drawRef.current();
      return;
    }

    if (tool === 'select') {
      const top = gestures.hitAt(spot);
      if (top.kind === 'door') {
        props.onSelect(top);
        return;
      }
      const hits = gestures.stackAt(x, y);
      if (hits.length === 0) {
        props.onSelect({ kind: 'tile', x, y });
        return;
      }
      // Stacked-entity click cycling: clicking the same tile cycles to the next entity below
      const curIdx = hits.findIndex(
        (h) => h.kind === selection.kind && ('index' in h && 'index' in selection ? h.index === selection.index : !('index' in h))
      );
      const hit = curIdx >= 0 && hits.length > 1 ? hits[(curIdx + 1) % hits.length] : hits[0];
      props.onSelect(hit);
      if (
        hit.kind === 'monster' ||
        hit.kind === 'chest' ||
        hit.kind === 'trader' ||
        hit.kind === 'folk' ||
        hit.kind === 'scenery' ||
        hit.kind === 'furniture' ||
        hit.kind === 'trap' ||
        hit.kind === 'prop' ||
        hit.kind === 'piece' ||
        hit.kind === 'key' ||
        hit.kind === 'start' ||
        hit.kind === 'exit' ||
        hit.kind === 'companion' ||
        hit.kind === 'sidequest'
      ) {
        const wide = hit.kind === 'furniture' ? quest.furniture[hit.index] : hit.kind === 'scenery' ? quest.scenery?.[hit.index] : undefined;
        const grabDx = wide ? x - wide.x : 0;
        const grabDy = wide ? y - wide.y : 0;
        const ck = `move:${hit.kind}:${'index' in hit ? hit.index : 0}:${Date.now()}`;
        dragRef.current = { kind: 'move', sel: hit, lastX: x, lastY: y, grabDx, grabDy, coalesceKey: ck };
      }
      return;
    }

    if (tool === 'paint' || tool === 'terrain' || tool === 'erase') {
      const ck = `${tool}:${Date.now()}`;
      dragRef.current = { kind: 'paint', coalesceKey: ck, lastX: x, lastY: y, rightClick: false };
      props.onTileDown(x, y, { shift: e.shiftKey, rightClick: false, coalesceKey: ck });
      return;
    }

    props.onTileDown(x, y, { shift: e.shiftKey, rightClick: false });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (onFinger(e)) return;
    const spot = toTile(e.clientX, e.clientY);
    const { cx, cy, wx, wy, x, y } = spot;
    gestures.last = spot;
    const prev = hoverRef.current;
    hoverRef.current = { x, y, wx, wy };
    if (!prev || prev.x !== x || prev.y !== y) {
      setHoverTile(x >= 0 && y >= 0 && x < mapW && y < mapH ? [x, y] : null);
    }
    const d = dragRef.current;
    if (!d && gestures.move(spot, e.pointerType === 'touch')) return;
    if (!d) {
      setEdge(tool === 'select' || tool === 'area' ? gestures.sideAt({ wx, wy, zoom: camRef.current.zoom, touch: false }) : null);
      drawRef.current();
      return;
    }
    if (d.kind === 'pan') {
      camRef.current = {
        ...camRef.current,
        x: d.cx - (cx - d.sx) / camRef.current.zoom,
        y: d.cy - (cy - d.sy) / camRef.current.zoom,
      };
      drawRef.current();
    } else if (d.kind === 'rect') {
      const rx = Math.max(0, Math.min(mapW - 1, x));
      const ry = Math.max(0, Math.min(mapH - 1, y));
      if (rx !== d.x1 || ry !== d.y1) {
        d.x1 = rx;
        d.y1 = ry;
        rectRef.current = { x0: d.x0, y0: d.y0, x1: rx, y1: ry };
      }
      drawRef.current();
    } else if (d.kind === 'paint') {
      if (x >= 0 && y >= 0 && x < mapW && y < mapH && (x !== d.lastX || y !== d.lastY)) {
        d.lastX = x;
        d.lastY = y;
        props.onTileDrag(x, y, { coalesceKey: d.coalesceKey, rightClick: d.rightClick });
      }
    } else if (d.kind === 'move') {
      if (x >= 0 && y >= 0 && x < mapW && y < mapH && (x !== d.lastX || y !== d.lastY)) {
        d.lastX = x;
        d.lastY = y;
        props.onMoveEntity(d.sel, x - d.grabDx, y - d.grabDy, { coalesceKey: d.coalesceKey });
      }
    }
  };

  const finishDrag = (commit: boolean) => {
    const d = dragRef.current;
    dragRef.current = null;
    gestures.up(commit);
    if (d?.kind === 'rect') {
      rectRef.current = null;
      drawRef.current();
      if (commit) props.onRectCommit(d.x0, d.y0, d.x1, d.y1);
    } else if (d?.kind === 'paint' || d?.kind === 'move') {
      props.onStrokeEnd();
    }
  };

  /** Who stands or what lies on a tile (in the cast shown, if any). */
  const nameAt = (x: number, y: number): string | null => {
    const m = quest.monsters.find((o) => o.x === x && o.y === y);
    if (m) {
      const drawn = cast ? castAt(cast, m) : m;
      return drawn ? MONSTER_CATALOG[drawn.type].label : 'empty in this game';
    }
    const t = quest.traders?.find((o) => o.x === x && o.y === y);
    if (t) return TRADER_CATALOG[t.trader].label;
    const f = quest.folk?.find((o) => o.x === x && o.y === y);
    if (f) return who(f.id);
    const s = quest.scenery?.find((o) => furnitureTiles(o).some(([sx, sy]) => sx === x && sy === y));
    if (s) return SCENERY_CATALOG[s.kind].label;
    const c = (cast?.chests ?? quest.chests).find((o) => o.x === x && o.y === y);
    if (c) return ['Chest', ...(c.finds ?? []).map((id) => FIND_CATALOG[id].label)].join(', ');
    return null;
  };

  const hoverTileInfo = hoverTile
    ? (() => {
        const [hx, hy] = hoverTile;
        const ch = quest.map[hy]?.[hx] ?? '#';
        const label =
          !isFloorChar(ch)
            ? 'Rock'
            : isOpenChar(ch)
              ? ch === ',' ? 'Path' : isOpenAir(quest.biome) ? 'Open ground' : 'Corridor'
              : `Room ${ch} (${quest.themes[ch] ?? 'hall'})`;
        const who = nameAt(hx, hy);
        return `(${hx}, ${hy}) · ${label}${who ? ` · ${who}` : ''}`;
      })()
    : matchMedia('(pointer: coarse)').matches
      ? 'Two fingers: pan and zoom'
      : 'Space: pan · Alt: pick';

  const layerItems: Array<[keyof LayerFlags, string]> = [
    ['rooms', 'Rooms'],
    ['terrain', 'Terrain'],
    ['furniture', 'Furniture & Scenery'],
    ['doors', 'Doors'],
    ['links', 'Wiring Links'],
    ['entities', 'Entities'],
    ['traps', 'Traps'],
    ['triggers', 'Trigger Spawns'],
    ['reachability', 'Reachability Heatmap'],
    ['grid', 'Grid'],
    ['coords', 'Coords'],
  ];

  const brushLabel =
    toolOpts.paintTarget === 'rock'
      ? 'Rock'
      : toolOpts.paintTarget === 'corridor'
        ? isOpenAir(quest.biome) ? 'Ground' : 'Hall'
        : toolOpts.paintTarget === 'path'
          ? 'Path'
          : `Room ${toolOpts.roomLetter}`;

  return (
    <div ref={wrapRef} className="ed-pane">
      <canvas
        ref={canvasRef}
        className="ed-pane-canvas"
        style={{
          cursor: spacePan ? 'grab' : pickMode ? 'crosshair' : edge ? (edge === 'left' || edge === 'right' ? 'ew-resize' : 'ns-resize') : tool === 'select' ? 'default' : 'crosshair',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => onPointerEnd(e, true)}
        onPointerCancel={(e) => onPointerEnd(e, false)}
        onPointerLeave={() => {
          hoverRef.current = null;
          setHoverTile(null);
          drawRef.current();
        }}
        onTouchEnd={(e) => {
          // the browser's own click would fall on the menu just opened under the finger
          if (heldStill.current) e.preventDefault();
          heldStill.current = false;
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Top-left floating view/zoom bar */}
      <div className={`ed-float-bar ${layers.coords ? 'is-ruled' : ''}`}>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title={titleOf('zoomOut')} aria-label="Zoom out" onClick={() => zoomStep(0.82)}>
          <EdIcon name="zoomOut" size={13} />
        </button>
        <span className="ed-mono" style={{ padding: '0 0.25rem', color: 'var(--ed-text-2)', minWidth: '2.5rem', textAlign: 'center' }}>
          {zoomPct}%
        </span>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title={titleOf('zoomIn')} aria-label="Zoom in" onClick={() => zoomStep(1.22)}>
          <EdIcon name="zoomIn" size={13} />
        </button>
        <button type="button" className="ed-btn ed-btn-sm" title={titleOf('fit')} onClick={fit}>
          <EdIcon name="fit" size={13} /> Fit
        </button>
        <button
          type="button"
          className={`ed-btn ed-btn-sm ${layers.reachability ? 'is-on' : ''}`}
          title="Toggle reachability heatmap"
          onClick={() => props.onToggleLayer('reachability')}
        >
          Reach
        </button>
        <div ref={layersWrapRef} style={{ position: 'relative' }}>
          <button
            type="button"
            aria-haspopup="true"
            aria-expanded={layersOpen}
            className={`ed-btn ed-btn-sm ${layersOpen ? 'is-on' : ''}`}
            onClick={() => setLayersOpen((o) => !o)}
          >
            <EdIcon name="layers" size={13} /> Layers
          </button>
          {layersOpen && (
            <div
              className="ed-card"
              style={{ position: 'absolute', top: '1.875rem', left: 0, width: '12.25rem', zIndex: 40, boxShadow: '0 12px 32px rgba(0,0,0,0.6)' }}
            >
              {layerItems.map(([k, label]) => (
                <label key={k} className="ed-check" style={{ fontSize: '0.71875rem' }}>
                  <span>{label}</span>
                  <input type="checkbox" checked={layers[k]} onChange={() => props.onToggleLayer(k)} />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {work.minimap && Math.max(mapW, mapH) > 32 && <MiniMap ref={miniRef} quest={quest} onCentre={(x, y) => pan(x - camRef.current.x, y - camRef.current.y)} />}

      {/* Pick-on-map banner */}
      {pickMode && (
        <div className="ed-pick-banner">
          <span>{pickMode === 'door' ? 'Click a door on the map to link it' : 'Click a floor tile on the map'}</span>
          <button type="button" className="ed-btn ed-btn-sm" style={{ height: '1.25rem', fontSize: '0.625rem' }} onClick={props.onCancelPick}>
            Cancel (Esc)
          </button>
        </div>
      )}

      {/* Reachability legend */}
      {layers.reachability && (
        <div className="ed-reach-legend">
          <span><i style={{ background: '#48c472' }} /> Direct</span>
          <span><i style={{ background: '#82c4ee' }} /> Secret</span>
          <span><i style={{ background: '#e3b552' }} /> Locked</span>
          <span><i style={{ background: '#f06050' }} /> Blocked</span>
        </div>
      )}

      {/* Bottom status pills */}
      <div className="ed-status-bar">
        <div className="ed-status-pill">
          <span>{tool === 'paint' || tool === 'rect' || tool === 'fill' ? `Brush: ${brushLabel}` : hoverTileInfo}</span>
        </div>
        <div className="ed-status-pill">
          <span>{mapW}×{mapH}</span>
          <span>·</span>
          <span>{(cast ?? quest).monsters.length} foes</span>
          <span>·</span>
          <span>{quest.doors.length} doors</span>
        </div>
      </div>
    </div>
  );
}
