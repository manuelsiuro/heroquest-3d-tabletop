// What a press and a drag do with the plain tools: strokes of tiles, a rectangle, an object picked and moved.
// The wider gestures (mapGestures.ts) are asked first; what an edit does is the workspace's to say.

import type { QuestDef } from '../../../src/engine/types';
import { mapSize } from '../../core/grid';
import { doorAtEdge } from '../../core/ops';
import type { DoorSide, ObjectRef, Selection, ToolId } from '../../core/types';
import type { Spot } from '../mapGestures';
import type { Corners } from './drawGhost';
import { closestEdge, onMap } from './view';

export interface StrokeHost {
  quest: QuestDef;
  tool: ToolId;
  selection: Selection;
  /** The first object under a point, and every one on a tile, the topmost first. */
  hitAt(s: Spot): Selection;
  stackAt(x: number, y: number): ObjectRef[];
  redraw(): void;
  onSelect(sel: Selection): void;
  onPickEdge(x: number, y: number, d: DoorSide): void;
  /** The tool used on a tile. Those of one `stroke` make one undo step. */
  onTile(x: number, y: number, how: { erase: boolean; stroke?: string }): void;
  onRectCommit(x0: number, y0: number, x1: number, y1: number): void;
  onMoveEntity(sel: Selection, x: number, y: number, stroke: string): void;
  onStrokeEnd(): void;
  onEyedrop(x: number, y: number): void;
}

type Stroke =
  | { kind: 'paint'; stroke: string; x: number; y: number; erase: boolean }
  | { kind: 'rect'; corners: Corners }
  /** `dx`, `dy`: from the object's corner to the tile it was taken by. */
  | { kind: 'move'; stroke: string; x: number; y: number; sel: Selection; dx: number; dy: number };

/** Tools that go on along a drag. */
const BRUSHES: ReadonlySet<ToolId> = new Set(['paint', 'terrain', 'erase']);

const sameObject = (a: Selection, b: Selection) => a.kind === b.kind && ('index' in a && 'index' in b ? a.index === b.index : !('index' in a));

export class ToolStrokes {
  private now: Stroke | null = null;

  constructor(private host: () => StrokeHost) {}

  /** The rectangle being dragged. */
  get rect(): Corners | null {
    return this.now?.kind === 'rect' ? this.now.corners : null;
  }

  get busy(): boolean {
    return this.now !== null;
  }

  /** Forgets what was begun, as if the pointer had never been pressed. */
  drop() {
    this.now = null;
  }

  down(s: Spot, press: { button: number; alt: boolean }) {
    const h = this.host();
    const { x, y } = s;
    const size = mapSize(h.quest);
    const inside = onMap(x, y, size);
    if (press.button === 0 && press.alt && inside) return h.onEyedrop(x, y);
    const edge = h.tool === 'door' ? closestEdge(s.wx, s.wy, size) : null;
    if (press.button === 2) {
      if (edge && doorAtEdge(h.quest, edge.x, edge.y, edge.d) >= 0) h.onPickEdge(edge.x, edge.y, edge.d);
      else if (inside) this.paint(x, y, true, `eraseR:${Date.now()}`);
      return;
    }
    if (edge) return h.onPickEdge(edge.x, edge.y, edge.d);
    if (h.tool === 'door') return;
    if (!inside) return h.onSelect({ kind: 'none' });
    if (h.tool === 'eyedropper') return h.onEyedrop(x, y);
    if (h.tool === 'select') return this.pick(s);
    if (h.tool === 'rect') {
      this.now = { kind: 'rect', corners: { x0: x, y0: y, x1: x, y1: y } };
      return h.redraw();
    }
    if (BRUSHES.has(h.tool)) return this.paint(x, y, false, `${h.tool}:${Date.now()}`);
    h.onTile(x, y, { erase: false });
  }

  private paint(x: number, y: number, erase: boolean, stroke: string) {
    this.now = { kind: 'paint', stroke, x, y, erase };
    this.host().onTile(x, y, { erase, stroke });
  }

  /** Selects what is under the pointer, and takes hold of it. */
  private pick(s: Spot) {
    const h = this.host();
    const { x, y } = s;
    const top = h.hitAt(s);
    if (top.kind === 'door') return h.onSelect(top);
    const hits = h.stackAt(x, y);
    if (!hits.length) return h.onSelect({ kind: 'tile', x, y });
    // a click on what is selected already takes what lies below it
    const hit = hits[(hits.findIndex((o) => sameObject(o, h.selection)) + 1) % hits.length];
    h.onSelect(hit);
    // a trigger's spawns are moved in its card
    if (hit.kind === 'trigger') return;
    const wide = hit.kind === 'furniture' ? h.quest.furniture[hit.index] : hit.kind === 'scenery' ? h.quest.scenery?.[hit.index] : undefined;
    const stroke = `move:${hit.kind}:${'index' in hit ? hit.index : 0}:${Date.now()}`;
    this.now = { kind: 'move', stroke, x, y, sel: hit, dx: wide ? x - wide.x : 0, dy: wide ? y - wide.y : 0 };
  }

  move({ x, y }: Spot) {
    const d = this.now;
    if (!d) return;
    const h = this.host();
    const size = mapSize(h.quest);
    if (d.kind === 'rect') {
      d.corners.x1 = Math.max(0, Math.min(size.w - 1, x));
      d.corners.y1 = Math.max(0, Math.min(size.h - 1, y));
      return h.redraw();
    }
    if (!onMap(x, y, size) || (x === d.x && y === d.y)) return;
    d.x = x;
    d.y = y;
    if (d.kind === 'paint') h.onTile(x, y, { erase: d.erase, stroke: d.stroke });
    else h.onMoveEntity(d.sel, x - d.dx, y - d.dy, d.stroke);
  }

  /** The pointer lifted; `commit` false: it was taken away. */
  up(commit: boolean) {
    const d = this.now;
    this.now = null;
    if (!d) return;
    const h = this.host();
    if (d.kind !== 'rect') return h.onStrokeEnd();
    h.redraw();
    if (commit) h.onRectCommit(d.corners.x0, d.corners.y0, d.corners.x1, d.corners.y1);
  }
}
