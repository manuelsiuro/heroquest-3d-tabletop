// The gestures' own drawing over the map: what is selected by the many, the held piece, and each gesture's picture
// (mapGestures.ts) while it lasts.

import { DIR_OF } from '../../../src/engine/board';
import { DX, DY, type QuestDef } from '../../../src/engine/types';
import { lineTiles } from '../../core/digging';
import { mapSize, resizeSides, type Sides } from '../../core/grid';
import { countObjects, KINDS, objectOf, type Tile } from '../../core/objects';
import type { Area, ObjectRef } from '../../core/types';
import type { GesturePicture, Held } from '../mapGestures';
import { drawPlan } from '../plan';
import { circle, letters, MONO, PALE, REFUSED, SELECTED } from './marks';
import type { BlueprintScene } from './scene';
import type { Size } from './view';

const GOOD = '#72c483';
const BLUE = '#7fb0ea';
const SIGHT = '#ffe282';
const LABEL_FONT = `600 12px ${MONO}`;

/** `z`: pixels a tile; the context's origin is the map's corner. */
export function drawGestures(ctx: CanvasRenderingContext2D, scene: BlueprintScene, held: Held | null, g: GesturePicture, z: number) {
  const { selection: sel, tool, quest, size, opts } = scene;
  ctx.save();
  if (sel.kind === 'area') drawArea(ctx, z, sel, g.shift);
  if (sel.kind === 'many') drawMany(ctx, z, scene, sel.items);
  if (tool === 'select' || tool === 'area') drawGrips(ctx, z, size);
  if (g.marquee) box(ctx, z, g.marquee.box, g.marquee.tiles ? BLUE : SELECTED, true);
  if (g.sides) drawSides(ctx, z, quest, size, g.sides);
  if (held) drawHeld(ctx, z, held);
  if (g.ends) {
    if (tool === 'line') drawLine(ctx, z, g.ends.from, g.ends.to, opts.brushSize);
    else if (tool === 'corridor') drawCorridor(ctx, z, g.ends);
    else drawMeasure(ctx, z, g.ends);
  }
  if (g.sight) drawSight(ctx, z, g.sight);
  ctx.restore();
}

function drawArea(ctx: CanvasRenderingContext2D, z: number, area: Area, shift: Tile | null) {
  if (shift) box(ctx, z, area, 'rgba(127, 176, 234, 0.4)');
  const [dx, dy] = shift ?? [0, 0];
  box(ctx, z, { ...area, x: area.x + dx, y: area.y + dy }, BLUE, true);
}

function drawMany(ctx: CanvasRenderingContext2D, z: number, { quest: q, span }: BlueprintScene, items: readonly ObjectRef[]) {
  ctx.strokeStyle = SELECTED;
  ctx.fillStyle = 'rgba(245, 160, 92, 0.16)';
  ctx.lineWidth = 2;
  for (const ref of items) {
    const o = objectOf(q, ref);
    if (o === undefined) continue;
    if (ref.kind === 'door') {
      const door = q.doors[ref.index];
      const dir = DIR_OF[door.d];
      circle(ctx, (door.x + 0.5 + DX[dir] / 2) * z, (door.y + 0.5 + DY[dir] / 2) * z, z * 0.42);
      ctx.stroke();
      continue;
    }
    for (const [x, y] of KINDS[ref.kind].tiles(o)) {
      ctx.fillRect(x * z, y * z, z, z);
      ctx.strokeRect(x * z + 1, y * z + 1, z - 2, z - 2);
    }
  }
  if (!span) return;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  ctx.strokeRect(span.x * z - 3, span.y * z - 3, span.w * z + 6, span.h * z + 6);
  ctx.setLineDash([]);
}

/** The handles in the middle of the map's sides. */
function drawGrips(ctx: CanvasRenderingContext2D, z: number, { w, h }: Size) {
  ctx.fillStyle = 'rgba(201, 166, 107, 0.75)';
  for (const [x, y, across] of [[-7 / z, h / 2, true], [w + 7 / z, h / 2, true], [w / 2, -7 / z, false], [w / 2, h + 7 / z, false]] as const) {
    ctx.beginPath();
    ctx.roundRect(x * z - (across ? 2 : 14), y * z - (across ? 14 : 2), across ? 4 : 28, across ? 28 : 4, 2);
    ctx.fill();
  }
}

function drawSides(ctx: CanvasRenderingContext2D, z: number, q: QuestDef, { w, h }: Size, s: Sides) {
  const a: Area = { x: -s.left, y: -s.top, w: w + s.left + s.right, h: h + s.top + s.bottom };
  const cut = s.left < 0 || s.top < 0 || s.right < 0 || s.bottom < 0;
  const lost = cut ? countObjects(q) - countObjects(resizeSides(q, s)) : 0;
  const colour = lost ? REFUSED : SELECTED;
  box(ctx, z, a, colour);
  label(ctx, (a.x + a.w / 2) * z, (a.y + a.h / 2) * z, `${a.w}×${a.h}${lost ? `, loses ${lost} object${lost > 1 ? 's' : ''}` : ''}`, colour);
}

function drawHeld(ctx: CanvasRenderingContext2D, z: number, { fragment, x, y, misfit }: Held) {
  ctx.save();
  ctx.translate(x * z, y * z);
  ctx.globalAlpha = 0.72;
  drawPlan(ctx, fragment.quest, z);
  ctx.restore();
  box(ctx, z, { x, y, ...mapSize(fragment.quest) }, misfit ? REFUSED : GOOD);
}

const oneTile = ([x, y]: Tile): Area => ({ x, y, w: 1, h: 1 });
/** Over the tile a gesture ends on. */
const labelAt = (ctx: CanvasRenderingContext2D, z: number, [x, y]: Tile, text: string, colour: string) => label(ctx, (x + 0.5) * z, y * z - 14, text, colour);

function drawLine(ctx: CanvasRenderingContext2D, z: number, from: Tile, to: Tile, brush: number) {
  const tiles = lineTiles(...from, ...to);
  const off = Math.floor((brush - 1) / 2);
  ctx.fillStyle = 'rgba(245, 160, 92, 0.35)';
  for (const [x, y] of tiles) ctx.fillRect((x - off) * z, (y - off) * z, brush * z, brush * z);
  labelAt(ctx, z, to, `${tiles.length} tiles`, SELECTED);
}

function drawCorridor(ctx: CanvasRenderingContext2D, z: number, { from, to, way }: NonNullable<GesturePicture['ends']>) {
  box(ctx, z, oneTile(from), SELECTED);
  if (!way) return;
  const colour = way.path ? GOOD : REFUSED;
  box(ctx, z, oneTile(to), colour);
  if (way.path) trail(ctx, z, way.path, colour);
  else labelAt(ctx, z, to, way.reason, colour);
}

function drawMeasure(ctx: CanvasRenderingContext2D, z: number, { from, to, measure: m }: NonNullable<GesturePicture['ends']>) {
  box(ctx, z, oneTile(from), BLUE);
  box(ctx, z, oneTile(to), BLUE);
  if (!m) return;
  ctx.strokeStyle = 'rgba(127, 176, 234, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo((from[0] + 0.5) * z, (from[1] + 0.5) * z);
  ctx.lineTo((to[0] + 0.5) * z, (to[1] + 0.5) * z);
  ctx.stroke();
  ctx.setLineDash([]);
  if (m.path) trail(ctx, z, m.path, GOOD);
  const through = m.through.length ? `, through ${[...new Set(m.through)].join(' and ')}` : '';
  labelAt(ctx, z, to, `${m.straight} straight · ${m.path ? `${m.steps} steps walking${through}` : 'no way on foot'}`, BLUE);
}

function drawSight(ctx: CanvasRenderingContext2D, z: number, { from, sight }: NonNullable<GesturePicture['sight']>) {
  let clear = 0;
  sight?.seen.forEach((v, i) => {
    if (!v) return;
    if (v === 2) clear++;
    ctx.fillStyle = v === 2 ? 'rgba(255, 226, 130, 0.34)' : 'rgba(127, 176, 234, 0.2)';
    ctx.fillRect((i % sight.w) * z, Math.floor(i / sight.w) * z, z, z);
  });
  box(ctx, z, oneTile(from), SIGHT);
  labelAt(ctx, z, from, sight ? `${clear} tiles in sight` : 'Solid rock', SIGHT);
}

function box(ctx: CanvasRenderingContext2D, z: number, a: Area, colour: string, badge = false) {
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
  ctx.font = LABEL_FONT;
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(18, 15, 12, 0.92)';
  ctx.fillRect(x - w / 2, y - 10, w, 20);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - w / 2, y - 10, w, 20);
  letters(ctx, text, x, y + 0.5, PALE, LABEL_FONT);
}
