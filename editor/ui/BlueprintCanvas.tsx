// The blueprint: the map drawn flat on a canvas, with what floats over it. The drawing is in blueprint/draw*.ts,
// the camera and the pointer in hooks of their own; this puts them together.

import type { FolkId } from '../../src/content/world/folk';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import type { Cast } from '../../src/engine/casting';
import type { Tile } from '../core/objects';
import { boundsOf } from '../core/selecting';
import type { Area, LayerFlags, ObjectKind, ToolId, ToolOptions } from '../core/types';
import type { ReachabilityMap } from '../core/validate';
import { MapBar, PickBanner, ReachLegend, StatusBar } from './blueprint/BlueprintBars';
import { drawBlueprint } from './blueprint/drawBlueprint';
import { drawTable } from './blueprint/drawGround';
import { groundOf, type BlueprintScene } from './blueprint/scene';
import { ToolStrokes, type StrokeHost } from './blueprint/toolStrokes';
import { useMapCamera } from './blueprint/useMapCamera';
import { useMapPointer, type PickTarget } from './blueprint/useMapPointer';
import { viewOf, type Cam } from './blueprint/view';
import type { Heat } from './HeatBar';
import { MapGestures, type GestureHost } from './mapGestures';
import { MiniMap, type MiniMapHandle } from './MiniMap';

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
  camera(): Cam;
}

/** What the workspace adds to the map: the piece in hand, what is hidden, and what the wider gestures do. */
export interface MapWork extends Omit<GestureHost, 'quest' | 'tool' | 'opts' | 'selection' | 'redraw' | 'onSelect' | 'onStrokeEnd'> {
  /** Kinds the outliner hides. */
  hidden: ReadonlySet<ObjectKind>;
  minimap: boolean;
}

interface BlueprintProps extends Omit<StrokeHost, 'hitAt' | 'stackAt' | 'redraw'> {
  /** What this chapter calls a villager. */
  who(folk: FolkId): string;
  /** Another map: it is fitted to the view. */
  fitKey: string;
  opts: ToolOptions;
  layers: LayerFlags;
  reachability: ReachabilityMap | null;
  /** What one game would draw, shown instead of what was placed. */
  cast: Cast | null;
  /** What the simulated games did here, tile by tile. */
  heat: Heat | null;
  pickMode: 'door' | 'tile' | null;
  work: MapWork;
  ref?: Ref<BlueprintHandle>;
  onToggleLayer(k: keyof LayerFlags): void;
  onPick(target: PickTarget): void;
  onCancelPick(): void;
}

/** A small map of a map this large or smaller tells nothing. */
const SMALL_MAP = 32;

/** One of the pointer's machines, which asks for the latest props at each event. */
function useMachine<Host, T>(Machine: new (host: () => Host) => T, host: Host): T {
  const live = useRef(host);
  live.current = host;
  const [machine] = useState(() => new Machine(() => live.current));
  return machine;
}

function cursorOf(tool: ToolId, picking: boolean, sliding: boolean, side: ReturnType<MapGestures['sideAt']>): string {
  if (sliding) return 'grab';
  if (picking) return 'crosshair';
  if (side) return side === 'left' || side === 'right' ? 'ew-resize' : 'ns-resize';
  return tool === 'select' ? 'default' : 'crosshair';
}

export function BlueprintCanvas(props: BlueprintProps) {
  const { quest, who, fitKey, tool, opts, selection, layers, reachability, cast, heat, pickMode, work } = props;
  const { held, hidden, doorsOpen } = work;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overview = useRef<MiniMapHandle>(null);

  const ground = useMemo(() => groundOf(quest), [quest]);
  const span = useMemo(() => boundsOf(quest, selection), [quest, selection]);
  const holding = Boolean(held);
  const scene = useMemo<BlueprintScene>(
    () => ({ ...ground, quest, who, layers, hidden, selection, span, tool, opts, cast, reachability, heat, pickMode, holding }),
    [ground, quest, who, layers, hidden, selection, span, tool, opts, cast, reachability, heat, pickMode, holding]
  );

  // One drawing a frame, however many moves of the pointer ask for it
  const paint = useRef(() => {});
  const frame = useRef(0);
  const redraw = useCallback(() => {
    frame.current ||= requestAnimationFrame(() => {
      frame.current = 0;
      paint.current();
    });
  }, []);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    []
  );

  const { camera, zoomPct } = useMapCamera({ map: ground.size, box, canvas, redraw, paint: () => paint.current() });
  const gestures = useMachine(MapGestures, { ...work, quest, tool, opts, selection, redraw, onSelect: props.onSelect, onStrokeEnd: props.onStrokeEnd });
  const strokes = useMachine(ToolStrokes, { ...props, redraw, hitAt: (s) => gestures.hitAt(s), stackAt: (x, y) => gestures.stackAt(x, y) });
  const pointer = useMapPointer({ canvas, camera, gestures, strokes, quest, size: ground.size, tool, pickMode, holding, redraw, onPick: props.onPick, onCancelPick: props.onCancelPick });

  paint.current = () => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const pane = camera.pane();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const [w, h] = [Math.round(pane.w * dpr), Math.round(pane.h * dpr)];
    if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
    ctx.save();
    ctx.scale(dpr, dpr);
    drawTable(ctx, pane.w, pane.h);
    if (scene.board && scene.size.w) {
      const view = viewOf(camera.get(), pane, scene.size, hidden);
      drawBlueprint(ctx, scene, view, { hover: pointer.hover.current, rect: strokes.rect, held, gesture: gestures.picture() });
      const { z } = view;
      overview.current?.show({ x: -view.ox / z, y: -view.oy / z, w: view.w / z, h: view.h / z });
    }
    ctx.restore();
  };

  // another tool or another map: the gesture begun is dropped, before it could be drawn
  useLayoutEffect(() => gestures.reset(), [tool, fitKey, gestures]);
  useEffect(() => camera.fit(), [fitKey, camera]);
  useEffect(redraw, [scene, held, doorsOpen, redraw]);

  useImperativeHandle(
    props.ref,
    () => ({
      fit: camera.fit,
      focusTile: camera.focusTile,
      zoomTo: camera.zoomTo,
      zoomStep: camera.zoomStep,
      pan: camera.pan,
      here: (): Tile => {
        const { x, y } = pointer.hover.current ?? camera.get();
        return [Math.floor(x), Math.floor(y)];
      },
      cancel: () => gestures.cancel(),
      camera: () => ({ ...camera.get() }),
    }),
    [camera, gestures, pointer.hover]
  );

  return (
    <div ref={box} className="ed-pane">
      <canvas ref={canvas} className="ed-pane-canvas" style={{ cursor: cursorOf(tool, pickMode !== null, pointer.sliding, pointer.side) }} {...pointer.handlers} />
      <MapBar zoomPct={zoomPct} onZoom={camera.zoomStep} onFit={camera.fit} layers={layers} onToggleLayer={props.onToggleLayer} />
      {work.minimap && Math.max(ground.size.w, ground.size.h) > SMALL_MAP && <MiniMap ref={overview} quest={quest} onCentre={camera.centre} />}
      {pickMode && <PickBanner mode={pickMode} onCancel={props.onCancelPick} />}
      {layers.reachability && <ReachLegend />}
      <StatusBar scene={scene} hoverTile={pointer.hoverTile} />
    </div>
  );
}
