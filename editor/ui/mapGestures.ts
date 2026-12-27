// What the pointer does on the blueprint beyond the plain tools: picking many objects, taking up a piece of
// the map, laying down a held one, dragging corridors, lines and the map's edges, measuring. The canvas asks
// it first at every press and lets it draw over the map; what an edit does is the workspace's to say.

import { DIR_OF } from '../../src/engine/board';
import { DX, DY, type QuestDef } from '../../src/engine/types';
import { corridorWay, lineTiles, type Way } from '../core/digging';
import type { Fragment } from '../core/fragment';
import { isRoomChar, mapSize, resizeSides, type Sides } from '../core/grid';
import { measure, sightFrom, type Measure, type Sight } from '../core/measuring';
import { areaOf, countObjects, inArea, KINDS, objectOf, refKey, tilesOf, type Tile } from '../core/objects';
import { doorAtEdge, entitiesAtTile } from '../core/ops';
import { boundsOf, objectsIn, objectsOf, selectionOf, toggled } from '../core/selecting';
import { type Area, type ObjectKind, type ObjectRef, type Selection, type ToolId, type ToolOptions } from '../core/types';
import { MAP_MAX } from '../../src/scenario/pack';
import { drawPlan } from './plan';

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
  onMenu(clientX: number, clientY: number, tile: Tile, hit: Selection): void;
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
type Drag =
  | { kind: 'marquee'; from: Tile; to: Tile; area: boolean; add: Selection }
  | { kind: 'many'; last: Tile; stroke: string; moved: boolean; under: ObjectRef }
  | { kind: 'area'; from: Tile; to: Tile }
  | { kind: 'held'; dx: number; dy: number }
  | { kind: 'two' }
  | { kind: 'sight' }
  | { kind: 'side'; side: Side; sides: Sides };

/** Tools whose right click opens the menu; the others erase with it. */
const MENU_TOOLS: ReadonlySet<ToolId> = new Set(['select', 'area', 'measure', 'sight', 'corridor', 'line']);
const TWO_POINTS: ReadonlySet<ToolId> = new Set(['line', 'corridor', 'measure']);

const ACCENT = '#f5a05c';
const NO_SIDES: Sides = { left: 0, top: 0, right: 0, bottom: 0 };

export class MapGestures {
  private drag: Drag | null = null;
  /** The two ends of a line, a corridor or a measure; a click sets the first, the next one the second. */
  private ends: { from: Tile; to: Tile; done: boolean } | null = null;
  private way: { key: string; quest: QuestDef; way: Way } | null = null;
  private measured: { key: string; quest: QuestDef; m: Measure } | null = null;
  private sightAt: Tile | null = null;
  private seen: { key: string; quest: QuestDef; s: Sight | null } | null = null;
  /** Doors taken as open by the sight tool. */
  doorsOpen = false;
  private tool: ToolId = 'select';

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
    const { w, h: mh } = mapSize(h.quest);
    if (s.x < 0 || s.y < 0 || s.x >= w || s.y >= mh) return { kind: 'none' };
    if (!h.shut('door')) {
      const [fx, fy] = [s.wx - s.x, s.wy - s.y];
      const [d, dist] = ([['N', fy], ['S', 1 - fy], ['W', fx], ['E', 1 - fx]] as const).reduce((a, b) => (b[1] < a[1] ? b : a));
      const index = dist < 0.2 ? doorAtEdge(h.quest, s.x, s.y, d) : -1;
      if (index >= 0) return { kind: 'door', index };
    }
    return this.stackAt(s.x, s.y)[0] ?? { kind: 'tile', x: s.x, y: s.y };
  }

  /** Every object on a tile that may be picked, the topmost first. */
  stackAt(x: number, y: number): ObjectRef[] {
    const h = this.host();
    return entitiesAtTile(h.quest, x, y).filter((s): s is ObjectRef => s.kind in KINDS && !h.shut(s.kind as ObjectKind));
  }

  /** A press on the map: true when it is dealt with here. */
  down(p: Press): boolean {
    const h = this.host();
    const { w, h: mh } = mapSize(h.quest);
    const inside = p.x >= 0 && p.y >= 0 && p.x < w && p.y < mh;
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
      else this.drag = { kind: 'marquee', from: this.clamp(p), to: this.clamp(p), area: true, add: { kind: 'none' } };
      h.redraw();
      return true;
    }
    if (h.tool !== 'select') return false;
    if (p.shift) {
      this.drag = { kind: 'marquee', from: this.clamp(p), to: this.clamp(p), area: false, add: h.selection };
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
    else if (d.kind === 'marquee' || d.kind === 'area') d.to = d.kind === 'area' ? [s.x, s.y] : this.clamp(s);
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
        const way = h.tool === 'corridor' ? this.wayOf(from, to) : null;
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
    if (a.w === 1 && a.h === 1 && this.last) {
      // a click: one object in or out, or the room of a bare floor
      const hit = this.hitAt(this.last);
      const ch = h.quest.map[a.y]?.[a.x] ?? '#';
      if (hit.kind in KINDS) h.onSelect(toggled(h.quest, d.add, hit as ObjectRef));
      else if (isRoomChar(ch)) h.onSelect({ kind: 'room', letter: ch });
      return;
    }
    h.onSelect(selectionOf([...(d.add.kind === 'many' || d.add.kind in KINDS ? objectsOf(h.quest, d.add) : []), ...objectsIn(h.quest, a, (k) => h.shut(k))]));
  }

  /** Where the pointer was last. */
  last: Spot | null = null;

  menu(p: Spot & { clientX: number; clientY: number }) {
    const h = this.host();
    const hit = this.hitAt(p);
    if (hit.kind === 'none') return;
    const sel = h.selection;
    // a click on what is selected keeps all of it
    const kept = sel.kind === 'area' ? inArea(sel, p.x, p.y) : sel.kind === 'many' && hit.kind in KINDS && sel.items.some((r) => refKey(r) === refKey(hit as ObjectRef));
    if (!kept) h.onSelect(hit);
    h.onMenu(p.clientX, p.clientY, [p.x, p.y], kept ? sel : hit);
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

  // -------------------------------------------------------------- what is worked out once

  private wayOf(from: Tile, to: Tile): Way {
    const { quest } = this.host();
    const key = `${from}:${to}`;
    if (this.way?.key !== key || this.way.quest !== quest) this.way = { key, quest, way: corridorWay(quest, from, to) };
    return this.way.way;
  }
  private measureOf(from: Tile, to: Tile): Measure {
    const { quest } = this.host();
    const key = `${from}:${to}`;
    if (this.measured?.key !== key || this.measured.quest !== quest) this.measured = { key, quest, m: measure(quest, from, to) };
    return this.measured.m;
  }
  private sightOf(from: Tile): Sight | null {
    const { quest } = this.host();
    const key = `${from}:${this.doorsOpen}`;
    if (this.seen?.key !== key || this.seen.quest !== quest) this.seen = { key, quest, s: sightFrom(quest, from, this.doorsOpen) };
    return this.seen.s;
  }

  // -------------------------------------------------------------- drawing

  /** Draws over the map; the context's origin is the map's corner, `z` pixels a tile. */
  draw(ctx: CanvasRenderingContext2D, z: number) {
    const h = this.host();
    if (h.tool !== this.tool) {
      this.tool = h.tool;
      this.reset();
    }
    ctx.save();
    this.drawSelection(ctx, z, h);
    if (h.tool === 'select' || h.tool === 'area') this.drawGrips(ctx, z, h.quest);
    const d = this.drag;
    if (d?.kind === 'marquee') rect(ctx, z, areaOf(...d.from, ...d.to), d.area ? '#7fb0ea' : ACCENT, true);
    if (d?.kind === 'side') this.drawSides(ctx, z, h.quest, d.sides);
    if (h.held) this.drawHeld(ctx, z, h.held);
    if (this.ends && TWO_POINTS.has(h.tool)) this.drawEnds(ctx, z, h);
    if (this.sightAt && h.tool === 'sight') this.drawSight(ctx, z, this.sightAt);
    ctx.restore();
  }

  private drawSelection(ctx: CanvasRenderingContext2D, z: number, h: GestureHost) {
    const sel = h.selection;
    if (sel.kind === 'area') {
      const d = this.drag?.kind === 'area' ? this.drag : null;
      const a = { ...sel, x: sel.x + (d ? d.to[0] - d.from[0] : 0), y: sel.y + (d ? d.to[1] - d.from[1] : 0) };
      if (d) rect(ctx, z, sel, 'rgba(127, 176, 234, 0.4)', false);
      rect(ctx, z, a, '#7fb0ea', true);
    }
    if (sel.kind !== 'many') return;
    ctx.strokeStyle = ACCENT;
    ctx.fillStyle = 'rgba(245, 160, 92, 0.16)';
    ctx.lineWidth = 2;
    for (const ref of sel.items) {
      const o = objectOf(h.quest, ref);
      if (o === undefined) continue;
      if (ref.kind === 'door') {
        const door = o as QuestDef['doors'][number];
        const dir = DIR_OF[door.d];
        ctx.beginPath();
        ctx.arc((door.x + 0.5 + DX[dir] / 2) * z, (door.y + 0.5 + DY[dir] / 2) * z, z * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      for (const [x, y] of tilesOf(h.quest, ref)) {
        ctx.fillRect(x * z, y * z, z, z);
        ctx.strokeRect(x * z + 1, y * z + 1, z - 2, z - 2);
      }
    }
    const box = boundsOf(h.quest, sel);
    if (box) {
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1;
      ctx.strokeRect(box.x * z - 3, box.y * z - 3, box.w * z + 6, box.h * z + 6);
      ctx.setLineDash([]);
    }
  }

  private drawGrips(ctx: CanvasRenderingContext2D, z: number, q: QuestDef) {
    const { w, h } = mapSize(q);
    ctx.fillStyle = 'rgba(201, 166, 107, 0.75)';
    for (const [x, y, across] of [[-7 / z, h / 2, true], [w + 7 / z, h / 2, true], [w / 2, -7 / z, false], [w / 2, h + 7 / z, false]] as const) {
      ctx.beginPath();
      ctx.roundRect(x * z - (across ? 2 : 14), y * z - (across ? 14 : 2), across ? 4 : 28, across ? 28 : 4, 2);
      ctx.fill();
    }
  }

  private drawSides(ctx: CanvasRenderingContext2D, z: number, q: QuestDef, s: Sides) {
    const { w, h } = mapSize(q);
    const a: Area = { x: -s.left, y: -s.top, w: w + s.left + s.right, h: h + s.top + s.bottom };
    const cut = s.left < 0 || s.top < 0 || s.right < 0 || s.bottom < 0;
    const lost = cut ? countObjects(q) - countObjects(resizeSides(q, s)) : 0;
    rect(ctx, z, a, lost ? '#f0705f' : ACCENT, false);
    label(ctx, (a.x + a.w / 2) * z, (a.y + a.h / 2) * z, `${a.w}×${a.h}${lost ? `, loses ${lost} object${lost > 1 ? 's' : ''}` : ''}`, lost ? '#f0705f' : ACCENT);
  }

  private drawHeld(ctx: CanvasRenderingContext2D, z: number, held: Held) {
    const { w, h } = mapSize(held.fragment.quest);
    ctx.save();
    ctx.translate(held.x * z, held.y * z);
    ctx.globalAlpha = 0.72;
    drawPlan(ctx, held.fragment.quest, z);
    ctx.restore();
    rect(ctx, z, { x: held.x, y: held.y, w, h }, held.misfit ? '#f0705f' : '#72c483', false);
  }

  private drawEnds(ctx: CanvasRenderingContext2D, z: number, h: GestureHost) {
    const { from, to } = this.ends!;
    const still = from[0] === to[0] && from[1] === to[1];
    const spot = (t: Tile, c: string) => rect(ctx, z, { x: t[0], y: t[1], w: 1, h: 1 }, c, false);
    if (h.tool === 'line') {
      ctx.fillStyle = 'rgba(245, 160, 92, 0.35)';
      const n = h.opts.brushSize;
      const off = -Math.floor((n - 1) / 2);
      for (const [x, y] of lineTiles(...from, ...to)) ctx.fillRect((x + off) * z, (y + off) * z, n * z, n * z);
      label(ctx, (to[0] + 0.5) * z, to[1] * z - 14, `${lineTiles(...from, ...to).length} tiles`, ACCENT);
      return;
    }
    if (h.tool === 'corridor') {
      spot(from, ACCENT);
      if (still) return;
      const way = this.wayOf(from, to);
      const c = way.path ? '#72c483' : '#f0705f';
      spot(to, c);
      if (way.path) trail(ctx, z, way.path, c);
      else label(ctx, (to[0] + 0.5) * z, to[1] * z - 14, way.reason, c);
      return;
    }
    spot(from, '#7fb0ea');
    spot(to, '#7fb0ea');
    if (still) return;
    const m = this.measureOf(from, to);
    ctx.strokeStyle = 'rgba(127, 176, 234, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo((from[0] + 0.5) * z, (from[1] + 0.5) * z);
    ctx.lineTo((to[0] + 0.5) * z, (to[1] + 0.5) * z);
    ctx.stroke();
    ctx.setLineDash([]);
    if (m.path) trail(ctx, z, m.path, '#72c483');
    const through = m.through.length ? `, through ${[...new Set(m.through)].join(' and ')}` : '';
    label(ctx, (to[0] + 0.5) * z, to[1] * z - 14, `${m.straight} straight · ${m.path ? `${m.steps} steps walking${through}` : 'no way on foot'}`, '#7fb0ea');
  }

  private drawSight(ctx: CanvasRenderingContext2D, z: number, from: Tile) {
    const s = this.sightOf(from);
    if (s) {
      for (let i = 0; i < s.seen.length; i++) {
        if (!s.seen[i]) continue;
        ctx.fillStyle = s.seen[i] === 2 ? 'rgba(255, 226, 130, 0.34)' : 'rgba(127, 176, 234, 0.2)';
        ctx.fillRect((i % s.w) * z, Math.floor(i / s.w) * z, z, z);
      }
    }
    rect(ctx, z, { x: from[0], y: from[1], w: 1, h: 1 }, '#ffe282', false);
    label(ctx, (from[0] + 0.5) * z, from[1] * z - 14, s ? `${s.seen.reduce((n, v) => n + (v === 2 ? 1 : 0), 0)} tiles in sight` : 'Solid rock', '#ffe282');
  }
}

function rect(ctx: CanvasRenderingContext2D, z: number, a: Area, colour: string, badge: boolean) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = colour;
  ctx.fillRect(a.x * z, a.y * z, a.w * z, a.h * z);
  ctx.globalAlpha = 1;
  ctx.strokeRect(a.x * z, a.y * z, a.w * z, a.h * z);
  if (badge) label(ctx, (a.x + a.w / 2) * z, a.y * z - 13, `${a.w}×${a.h}`, colour);
}

function trail(ctx: CanvasRenderingContext2D, z: number, path: readonly Tile[], colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, z * 0.12);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  path.forEach(([x, y], i) => (i ? ctx.lineTo((x + 0.5) * z, (y + 0.5) * z) : ctx.moveTo((x + 0.5) * z, (y + 0.5) * z)));
  ctx.stroke();
}

function label(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, colour: string) {
  ctx.font = '600 12px ui-monospace, monospace';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(18, 15, 12, 0.92)';
  ctx.fillRect(x - w / 2, y - 10, w, 20);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - w / 2, y - 10, w, 20);
  ctx.fillStyle = '#f5efe5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}

/** Rulers along the top and left of the view, whatever part of the map is in it. */
export function drawRulers(ctx: CanvasRenderingContext2D, view: { w: number; h: number; ox: number; oy: number; z: number }, map: { w: number; h: number }, hover: { x: number; y: number } | null, span: Area | null) {
  const { w, h, ox, oy, z } = view;
  const [left, top] = [RULER.w, RULER.h];
  ctx.save();
  ctx.fillStyle = '#0e0c0a';
  ctx.fillRect(0, 0, w, top);
  ctx.fillRect(0, 0, left, h);
  if (span) {
    ctx.fillStyle = 'rgba(245, 160, 92, 0.3)';
    ctx.fillRect(Math.max(left, ox + span.x * z), 0, Math.max(0, Math.min(w, ox + (span.x + span.w) * z) - Math.max(left, ox + span.x * z)), top);
    ctx.fillRect(0, Math.max(top, oy + span.y * z), left, Math.max(0, Math.min(h, oy + (span.y + span.h) * z) - Math.max(top, oy + span.y * z)));
  }
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => s * z >= 24) ?? 100;
  ctx.font = '600 9.5px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mark = (n: number, hot: boolean, x: number, y: number) => {
    ctx.fillStyle = hot ? '#f5a05c' : 'rgba(200, 184, 159, 0.72)';
    ctx.fillText(String(n), x, y);
  };
  for (let x = Math.max(0, Math.ceil((left - ox) / z / step - 0.5) * step); x < map.w; x += step) {
    const px = ox + (x + 0.5) * z;
    if (px > w) break;
    if (px > left && (!hover || Math.abs(hover.x - x) * z >= 18 || hover.x === x)) mark(x, false, px, top / 2 + 0.5);
  }
  for (let y = Math.max(0, Math.ceil((top - oy) / z / step - 0.5) * step); y < map.h; y += step) {
    const py = oy + (y + 0.5) * z;
    if (py > h) break;
    if (py > top && (!hover || Math.abs(hover.y - y) * z >= 11 || hover.y === y)) mark(y, false, left / 2, py);
  }
  if (hover && hover.x >= 0 && hover.y >= 0 && hover.x < map.w && hover.y < map.h) {
    const [px, py] = [ox + (hover.x + 0.5) * z, oy + (hover.y + 0.5) * z];
    if (px > left) mark(hover.x, true, px, top / 2 + 0.5);
    if (py > top) mark(hover.y, true, left / 2, py);
  }
  ctx.fillStyle = '#0e0c0a';
  ctx.fillRect(0, 0, left, top);
  ctx.strokeStyle = 'rgba(66, 57, 50, 0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, top + 0.5);
  ctx.lineTo(w, top + 0.5);
  ctx.moveTo(left + 0.5, 0);
  ctx.lineTo(left + 0.5, h);
  ctx.stroke();
  ctx.restore();
}
/** Their size in pixels (.ed-float-bar.is-ruled in editor.css keeps clear of them). */
const RULER = { w: 26, h: 17 };
