// The pointer over the blueprint: sliding the map, answering a pick, then the wider gestures, then the plain tools.

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { QuestDef } from '../../../src/engine/types';
import { doorAtEdge } from '../../core/ops';
import type { Tile } from '../../core/objects';
import type { ToolId } from '../../core/types';
import type { MapGestures, Spot } from '../mapGestures';
import type { Hover } from './drawGhost';
import type { ToolStrokes } from './toolStrokes';
import type { MapCamera } from './useMapCamera';
import { useFingers } from './useFingers';
import { useSpaceHeld } from './useSpaceHeld';
import { closestEdge, onMap, toWorld, type Size } from './view';

type Press = PointerEvent<HTMLCanvasElement>;
/** What a click answers while something is to be picked on the map. */
export type PickTarget = { kind: 'door'; doorId: string } | { kind: 'tile'; x: number; y: number };

interface PointerDeps {
  canvas: RefObject<HTMLCanvasElement | null>;
  camera: MapCamera;
  gestures: MapGestures;
  strokes: ToolStrokes;
  quest: QuestDef;
  size: Size;
  tool: ToolId;
  pickMode: 'door' | 'tile' | null;
  /** A piece is in hand. */
  holding: boolean;
  redraw(): void;
  onPick(target: PickTarget): void;
  onCancelPick(): void;
}

export function useMapPointer(deps: PointerDeps) {
  const { canvas, camera, gestures, strokes, quest, size, tool, pickMode, redraw } = deps;
  const hover = useRef<Hover | null>(null);
  const [hoverTile, setHoverTile] = useState<Tile | null>(null);
  /** The side of the map that a press would drag. */
  const [side, setSide] = useState<ReturnType<MapGestures['sideAt']>>(null);
  const [sliding, slidingNow] = useSpaceHeld();
  /** Where the map was taken hold of to slide it: the point of the pane, and the camera then. */
  const slide = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const spotAt = (e: { clientX: number; clientY: number }): Spot => {
    const { left, top } = canvas.current!.getBoundingClientRect();
    const [cx, cy] = [e.clientX - left, e.clientY - top];
    const { wx, wy } = toWorld(cx, cy, camera.get(), camera.pane());
    return { cx, cy, wx, wy, x: Math.floor(wx), y: Math.floor(wy) };
  };

  const answerPick = (s: Spot) => {
    if (pickMode === 'tile') {
      if (onMap(s.x, s.y, size)) deps.onPick({ kind: 'tile', x: s.x, y: s.y });
      return;
    }
    const edge = closestEdge(s.wx, s.wy, size);
    const door = edge ? doorAtEdge(quest, edge.x, edge.y, edge.d) : -1;
    if (door >= 0) deps.onPick({ kind: 'door', doorId: `d${door + 1}` });
  };

  const press = (e: Press) => {
    // a mouse's side buttons are the browser's
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    const touch = e.pointerType === 'touch';
    if (!touch) canvas.current!.setPointerCapture(e.pointerId);
    const s = spotAt(e);
    const cam = camera.get();
    if (e.button === 1 || slidingNow.current) {
      slide.current = { px: s.cx, py: s.cy, x: cam.x, y: cam.y };
      return;
    }
    if (pickMode) {
      if (e.button === 2) deps.onCancelPick();
      else answerPick(s);
      return;
    }
    if (!e.altKey && gestures.down({ ...s, button: e.button, shift: e.shiftKey, touch, clientX: e.clientX, clientY: e.clientY, zoom: cam.zoom })) return;
    strokes.down(s, { button: e.button, alt: e.altKey });
  };

  const release = (commit: boolean) => {
    slide.current = null;
    gestures.up(commit);
    strokes.up(commit);
  };

  const fingers = useFingers({
    onPress: press,
    onBreak: () => release(false),
    onPinch: (from, to, factor) => {
      const { left, top } = canvas.current!.getBoundingClientRect();
      camera.zoomAt(factor, from.x - left, from.y - top, to.x - left, to.y - top);
    },
    // as with a mouse's right button
    onHold: (e) => gestures.menu({ ...spotAt(e), clientX: e.clientX, clientY: e.clientY }),
    canHold: !pickMode && !deps.holding,
  });

  // The window left: no lift will come
  useEffect(() => {
    const lost = () => {
      slide.current = null;
      strokes.drop();
      gestures.up(false);
    };
    addEventListener('blur', lost);
    return () => removeEventListener('blur', lost);
  }, [gestures, strokes]);

  const lift = (e: Press, commit: boolean) => {
    fingers.lift(e, commit);
    release(commit);
  };

  const move = (e: Press) => {
    if (fingers.move(e)) return;
    const s = spotAt(e);
    const { x, y, wx, wy } = s;
    if (hover.current?.x !== x || hover.current.y !== y) setHoverTile(onMap(x, y, size) ? [x, y] : null);
    hover.current = { x, y, wx, wy };
    // what shows under the pointer follows it, even when a stroke changes nothing
    redraw();
    const from = slide.current;
    if (from) {
      const { zoom } = camera.get();
      camera.centre(from.x - (s.cx - from.px) / zoom, from.y - (s.cy - from.py) / zoom);
    } else if (strokes.busy) strokes.move(s);
    else if (!gestures.move(s, e.pointerType === 'touch')) {
      setSide(tool === 'select' || tool === 'area' ? gestures.sideAt({ wx, wy, zoom: camera.get().zoom, touch: false }) : null);
    }
  };

  return {
    hover,
    hoverTile,
    side,
    /** The space bar is down: the next press slides the map. */
    sliding,
    handlers: {
      onPointerDown: (e: Press) => {
        if (e.pointerType !== 'touch') return press(e);
        canvas.current!.setPointerCapture(e.pointerId);
        fingers.press(e);
      },
      onPointerMove: move,
      onPointerUp: (e: Press) => lift(e, true),
      onPointerCancel: (e: Press) => lift(e, false),
      onPointerLeave: () => {
        hover.current = null;
        setHoverTile(null);
        redraw();
      },
      onTouchEnd: (e: React.TouchEvent) => {
        // the browser's own click would fall on the menu just opened under the finger
        if (fingers.held) e.preventDefault();
        fingers.held = false;
      },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
  };
}
