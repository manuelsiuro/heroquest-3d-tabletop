// What the pointer does on the blueprint beyond the plain tools: picking many objects, taking up a piece of
// the map, laying down a held one, dragging corridors, lines and the map's edges, measuring. The canvas asks
// it first at every press and draws its picture over the map; what an edit does is the workspace's to say.

import type { QuestDef } from '../../src/engine/types';
import { corridorWay, type Way } from '../core/digging';
import type { Fragment } from '../core/fragment';
import { isRoomChar, mapSize, type Sides } from '../core/grid';
import { measure, sightFrom, type Measure, type Sight } from '../core/measuring';
import { areaOf, inArea, KINDS, refKey, type Tile } from '../core/objects';
import { doorAtEdge, entitiesAtTile } from '../core/ops';
import { objectsIn, objectsOf, selectionOf, toggled } from '../core/selecting';
import type { Area, ObjectKind, ObjectRef, Selection, ToolId, ToolOptions } from '../core/types';
import { MAP_MAX } from '../../src/scenario/pack';
import { closestEdge, onMap } from './blueprint/view';

/** A piece in hand, over the map until it is put down. */
export interface Held {
  fragment: Fragment;
  x: number;
  y: number;
  over: boolean;
  join: boolean;
  /** Why it cannot be put down here, or null. */
  misfit: string | null;
}

export interface GestureHost {
  quest: QuestDef;
  tool: ToolId;
  opts: ToolOptions;
  selection: Selection;
  held: Held | null;
  /** The sight tool takes the doors as open. */
  doorsOpen: boolean;
  /** Hidden or locked: not to be picked. */
  shut(kind: ObjectKind): boolean;
  redraw(): void;
  onSelect(sel: Selection): void;
  /** Moves the many (one undo step a drag); false when something is in the way. */
  onMoveMany(dx: number, dy: number, stroke: string): boolean;
  onMoveArea(dx: number, dy: number): void;
  onHeldAt(x: number, y: number): void;
  onPutDown(keep: boolean): void;
  onDropHeld(): void;
  onLine(from: Tile, to: Tile): void;
  onCorridor(way: Way): void;
  onSides(sides: Sides): void;
  onMenu(clientX: number, clientY: number, tile: Tile): void;
  onStrokeEnd(): void;
}

/** Where a pointer is: on the canvas in pixels, on the map in tiles. */
export interface Spot {
  cx: number;
  cy: number;
  wx: number;
  wy: number;
  x: number;
  y: number;
}
interface Press extends Spot {
  button: number;
  shift: boolean;
  touch: boolean;
  clientX: number;
  clientY: number;
  /** Pixels a tile. */
  zoom: number;
}

type Side = 'left' | 'top' | 'right' | 'bottom';
/** What a gesture shows while it lasts. */
export interface GesturePicture {
  /** A rectangle being drawn: of the map's tiles, or round objects. */
  marquee: { box: Area; tiles: boolean } | null;
  /** How far the selected area is being dragged. */
  shift: Tile | null;
  sides: Sides | null;
  /** The ends of a line, a corridor or a measure, and what lies between them once they are apart. */
  ends: { from: Tile; to: Tile; way: Way | null; measure: Measure | null } | null;
  sight: { from: Tile; sight: Sight | null } | null;
}

type Drag =
  | { kind: 'marquee'; from: Tile; to: Tile; at: Spot; area: boolean; add: Selection }
  | { kind: 'many'; last: Tile; stroke: string; moved: boolean; under: ObjectRef }
  | { kind: 'area'; from: Tile; to: Tile }
  | { kind: 'held'; dx: number; dy: number }
  | { kind: 'two' }
  | { kind: 'sight' }
  | { kind: 'side'; side: Side; sides: Sides };

/** Tools whose right click opens the menu; the others erase with it. */
const MENU_TOOLS: ReadonlySet<ToolId> = new Set(['select', 'area', 'measure', 'sight', 'corridor', 'line']);
const TWO_POINTS: ReadonlySet<ToolId> = new Set(['line', 'corridor', 'measure']);

const NO_SIDES: Sides = { left: 0, top: 0, right: 0, bottom: 0 };

/** Keeps the last answer: the same question comes at every frame, and may take a while on a big map. */
function remembered<A extends unknown[], T>(answer: (q: QuestDef, ...args: A) => T): (q: QuestDef, ...args: A) => T {
  let last: { quest: QuestDef; key: string; value: T } | null = null;
  return (quest, ...args) => {
    const key = args.join(':');
    if (last?.key !== key || last.quest !== quest) last = { quest, key, value: answer(quest, ...args) };
    return last.value;
  };
}

export class MapGestures {
  private drag: Drag | null = null;
  /** The two ends of a line, a corridor or a measure; a click sets the first, the next one the second. */
  private ends: { from: Tile; to: Tile; done: boolean } | null = null;
  private sightAt: Tile | null = null;
  private readonly wayOf = remembered(corridorWay);
  private readonly measureOf = remembered(measure);
  private readonly sightOf = remembered(sightFrom);

  constructor(private host: () => GestureHost) {}

  /** Another tool or another map: what was begun is dropped. */
  reset() {
    this.drag = null;
    this.ends = null;
    this.sightAt = null;
  }

  /** Forgets the first end of a line; false when there was none. */
  cancel(): boolean {
    const had = Boolean(this.ends || this.drag || this.sightAt);
    this.reset();
    if (had) this.host().redraw();
    return had;
  }

  /** The first object on a tile that may be picked (a door when the pointer is at its edge). */
  hitAt(s: Spot): Selection {
    const h = this.host();
    const edge = closestEdge(s.wx, s.wy, mapSize(h.quest));
    if (!edge) return { kind: 'none' };
    const index = edge.dist < 0.2 && !h.shut('door') ? doorAtEdge(h.quest, s.x, s.y, edge.d) : -1;
    if (index >= 0) return { kind: 'door', index };
    return this.stackAt(s.x, s.y)[0] ?? { kind: 'tile', x: s.x, y: s.y };
  }

  /** Every object on a tile that may be picked, the topmost first. */
  stackAt(x: number, y: number): ObjectRef[] {
    const h = this.host();
    return entitiesAtTile(h.quest, x, y).filter((o) => !h.shut(o.kind));
  }

  /** A press on the map: true when it is dealt with here. */
  down(p: Press): boolean {
    const h = this.host();
    const inside = onMap(p.x, p.y, mapSize(h.quest));
    if (h.held) {
      if (p.button === 2) h.onDropHeld();
      else if (p.touch) this.drag = { kind: 'held', dx: h.held.x - p.x, dy: h.held.y - p.y };
      else {
        this.holdAt(p.x, p.y);
        h.onPutDown(p.shift);
      }
      return true;
    }
    if (p.button === 2) {
      if (!MENU_TOOLS.has(h.tool)) return false;
      this.menu(p);
      return true;
    }
    if (h.tool === 'select' || h.tool === 'area') {
      const side = this.sideAt(p);
      if (side) {
        this.drag = { kind: 'side', side, sides: NO_SIDES };
        return true;
      }
    }
    if (TWO_POINTS.has(h.tool)) {
      if (!inside) return true;
      // the second click of two
      if (this.ends && !this.ends.done) this.ends = { ...this.ends, to: [p.x, p.y] };
      else this.ends = { from: [p.x, p.y], to: [p.x, p.y], done: false };
      this.drag = { kind: 'two' };
      h.redraw();
      return true;
    }
    if (h.tool === 'sight') {
      this.sightAt = inside ? [p.x, p.y] : null;
      this.drag = { kind: 'sight' };
      h.redraw();
      return true;
    }
    if (h.tool === 'area') {
      const sel = h.selection;
      if (sel.kind === 'area' && !p.shift && inArea(sel, p.x, p.y)) this.drag = { kind: 'area', from: [p.x, p.y], to: [p.x, p.y] };
      else this.drag = { kind: 'marquee', from: this.clamp(p), to: this.clamp(p), at: p, area: true, add: { kind: 'none' } };
      h.redraw();
      return true;
    }
    if (h.tool !== 'select') return false;
    if (p.shift) {
      this.drag = { kind: 'marquee', from: this.clamp(p), to: this.clamp(p), at: p, area: false, add: h.selection };
      return true;
    }
    if (h.selection.kind === 'many') {
      const keys = new Set(h.selection.items.map(refKey));
      const at = this.hitAt(p);
      const under = [at, ...(inside ? this.stackAt(p.x, p.y) : [])].find((r): r is ObjectRef => r.kind in KINDS && keys.has(refKey(r as ObjectRef)));
      if (under) {
        this.drag = { kind: 'many', last: [p.x, p.y], stroke: `many:${Date.now()}`, moved: false, under };
        return true;
      }
    }
    return false;
  }

  /** The pointer moved: true when a gesture of this file is under way. */
  move(s: Spot, touch: boolean): boolean {
    const h = this.host();
    const d = this.drag;
    if (h.held && !touch && !d) {
      this.holdAt(s.x, s.y);
      return false;
    }
    if (!d) {
      if (this.ends && !this.ends.done) this.ends = { ...this.ends, to: this.clamp(s) };
      return false;
    }
    if (d.kind === 'held') h.onHeldAt(s.x + d.dx, s.y + d.dy);
    else if (d.kind === 'marquee') [d.to, d.at] = [this.clamp(s), s];
    else if (d.kind === 'area') d.to = [s.x, s.y];
    else if (d.kind === 'two') this.ends = this.ends && { ...this.ends, to: this.clamp(s) };
    else if (d.kind === 'sight') this.sightAt = this.clamp(s);
    else if (d.kind === 'side') d.sides = this.sidesAt(d.side, s);
    else if (d.kind === 'many' && (s.x !== d.last[0] || s.y !== d.last[1])) {
      // a step into a wall is not taken; the next one may go round it
      if (h.onMoveMany(s.x - d.last[0], s.y - d.last[1], d.stroke)) {
        d.last = [s.x, s.y];
        d.moved = true;
      }
    }
    h.redraw();
    return true;
  }

  /** The pointer lifted (or the gesture was broken off). */
  up(commit: boolean) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    const h = this.host();
    if (d.kind === 'many') {
      h.onStrokeEnd();
      if (!d.moved && commit) h.onSelect(d.under);
    } else if (d.kind === 'two' && this.ends) {
      const { from, to } = this.ends;
      if (!commit) this.ends = null;
      else if (from[0] !== to[0] || from[1] !== to[1]) {
        const way = h.tool === 'corridor' ? this.wayOf(h.quest, from, to) : null;
        // the measure stays on the map until the next one
        this.ends = h.tool === 'measure' ? { from, to, done: true } : null;
        if (way) h.onCorridor(way);
        else if (h.tool === 'line') h.onLine(from, to);
      }
    } else if (commit && d.kind === 'marquee') this.picked(d);
    else if (commit && d.kind === 'area' && (d.to[0] !== d.from[0] || d.to[1] !== d.from[1])) h.onMoveArea(d.to[0] - d.from[0], d.to[1] - d.from[1]);
    else if (commit && d.kind === 'side') h.onSides(d.sides);
    h.redraw();
  }

  private picked(d: Extract<Drag, { kind: 'marquee' }>) {
    const h = this.host();
    const a = areaOf(...d.from, ...d.to);
    if (d.area) {
      h.onSelect({ kind: 'area', ...a });
      return;
    }
    if (a.w === 1 && a.h === 1) {
      // a click: one object in or out, or the room of a bare floor
      const hit = this.hitAt(d.at);
      const ch = h.quest.map[a.y]?.[a.x] ?? '#';
      if (hit.kind in KINDS) h.onSelect(toggled(h.quest, d.add, hit as ObjectRef));
      else if (isRoomChar(ch)) h.onSelect({ kind: 'room', letter: ch });
      return;
    }
    h.onSelect(selectionOf([...(d.add.kind === 'many' || d.add.kind in KINDS ? objectsOf(h.quest, d.add) : []), ...objectsIn(h.quest, a, (k) => h.shut(k))]));
  }

  /** Opens the menu of what is under the pointer. */
  menu(p: Spot & { clientX: number; clientY: number }) {
    const h = this.host();
    const hit = this.hitAt(p);
    if (hit.kind === 'none') return;
    const sel = h.selection;
    // a click on what is selected keeps all of it
    const kept = sel.kind === 'area' ? inArea(sel, p.x, p.y) : sel.kind === 'many' && hit.kind in KINDS && sel.items.some((r) => refKey(r) === refKey(hit as ObjectRef));
    if (!kept) h.onSelect(hit);
    h.onMenu(p.clientX, p.clientY, [p.x, p.y]);
  }

  private holdAt(x: number, y: number) {
    const { held, onHeldAt } = this.host();
    if (!held) return;
    const { w, h } = mapSize(held.fragment.quest);
    onHeldAt(x - Math.floor(w / 2), y - Math.floor(h / 2));
  }

  private clamp({ x, y }: { x: number; y: number }): Tile {
    const { w, h } = mapSize(this.host().quest);
    return [Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(h - 1, y))];
  }

  // -------------------------------------------------------------- the map's edges

  /** The side of the map whose edge (just outside it) or grip is under the pointer. */
  sideAt(p: { wx: number; wy: number; zoom: number; touch: boolean }): Side | null {
    const { w, h } = mapSize(this.host().quest);
    const band = (p.touch ? 26 : 12) / p.zoom;
    const grip = (p.touch ? 30 : 16) / p.zoom;
    const out = { left: -p.wx, right: p.wx - w, top: -p.wy, bottom: p.wy - h };
    for (const side of ['left', 'right', 'top', 'bottom'] as const) {
      const across = side === 'left' || side === 'right';
      const along = across ? p.wy : p.wx;
      const long = across ? h : w;
      // a finger needs the grip; the mouse takes the whole edge
      const reach = p.touch ? Math.abs(along - long / 2) < grip : along > 0 && along < long;
      if (reach && out[side] > 0.02 && out[side] < (p.touch ? grip * 1.4 : band)) return side;
    }
    return null;
  }

  private sidesAt(side: Side, s: Spot): Sides {
    const { w, h } = mapSize(this.host().quest);
    const across = side === 'left' || side === 'right';
    const at = Math.round(across ? s.wx : s.wy);
    const long = across ? w : h;
    const grown = side === 'left' || side === 'top' ? -at : at - long;
    const n = Math.max((across ? 8 : 6) - long, Math.min(MAP_MAX - long, grown));
    return { ...NO_SIDES, [side]: n };
  }

  // -------------------------------------------------------------- what is shown

  picture(): GesturePicture {
    const { tool, quest, doorsOpen } = this.host();
    const { drag: d, sightAt } = this;
    const ends = TWO_POINTS.has(tool) ? this.ends : null;
    const apart = ends && (ends.from[0] !== ends.to[0] || ends.from[1] !== ends.to[1]);
    return {
      marquee: d?.kind === 'marquee' ? { box: areaOf(...d.from, ...d.to), tiles: d.area } : null,
      shift: d?.kind === 'area' ? [d.to[0] - d.from[0], d.to[1] - d.from[1]] : null,
      sides: d?.kind === 'side' ? d.sides : null,
      ends: ends && {
        from: ends.from,
        to: ends.to,
        way: apart && tool === 'corridor' ? this.wayOf(quest, ends.from, ends.to) : null,
        measure: apart && tool === 'measure' ? this.measureOf(quest, ends.from, ends.to) : null,
      },
      sight: sightAt && tool === 'sight' ? { from: sightAt, sight: this.sightOf(quest, sightAt, doorsOpen) } : null,
    };
  }
}
