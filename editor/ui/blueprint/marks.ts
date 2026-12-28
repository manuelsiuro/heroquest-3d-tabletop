// The strokes every layer of the blueprint shares: outlines, letters, plain shapes, and the two marks that the
// hovering ghost draws too.

import { DIR_OF } from '../../../src/engine/board';
import { DX, DY, type DecorDef, type SceneryDef, type TrapType } from '../../../src/engine/types';
import { SCENERY_CATALOG, TRAP_CATALOG } from '../../core/catalog';
import { PLACE_CATALOG, placeOf } from '../../core/looks';
import type { ObjectKind, Selection } from '../../core/types';
import { SCENERY_ART } from '../sceneryArt';

export const SELECTED = '#f5a05c';
export const REFUSED = '#f0705f';
/** The dark line round what stands on the floor. */
export const INK = '#120f0c';
export const PALE = '#f5efe5';
export const MONO = 'ui-monospace, monospace';
export const SANS = 'system-ui, sans-serif';

export const isSelected = (sel: Selection, kind: ObjectKind, index: number) => sel.kind === kind && 'index' in sel && sel.index === index;

/** Dark or pale, whichever reads on a colour. */
export function contrastText(hex: string): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})/i.exec(hex);
  if (!m) return '#120e0a';
  const lum = (0.2126 * parseInt(m[1], 16) + 0.7152 * parseInt(m[2], 16) + 0.0722 * parseInt(m[3], 16)) / 255;
  return lum > 0.42 ? '#120e0a' : PALE;
}

/** The pen for an object's outline: its own colour, or that of what is selected. */
export function pen(ctx: CanvasRenderingContext2D, selected: boolean, color: string, width: number, selectedWidth: number) {
  ctx.strokeStyle = selected ? SELECTED : color;
  ctx.lineWidth = selected ? selectedWidth : width;
}

/** A few letters centred on a point; `font` as CSS writes it. */
export function letters(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, font: string) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function circle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
}

export function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
}

export function dashedCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, dash: [number, number]) {
  ctx.setLineDash(dash);
  circle(ctx, cx, cy, r);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** What a trap is on the plan. */
export const trapLetter = (type: TrapType): string => ({ pit: 'P', spear: '!', glyph: 'G' } as Partial<Record<TrapType, string>>)[type] ?? TRAP_CATALOG[type].short[0].toLowerCase();

/** A villager: a head over shoulders, with the letters of their name. */
export function drawVillager(ctx: CanvasRenderingContext2D, cx: number, cy: number, z: number, color: string, short: string, selected: boolean) {
  const s = z * 0.38;
  ctx.fillStyle = color;
  pen(ctx, selected, INK, 1.6, 3);
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.5, s * 0.5, Math.PI * 0.75, Math.PI * 0.25);
  ctx.quadraticCurveTo(cx + s, cy + s * 0.1, cx + s, cy + s);
  ctx.lineTo(cx - s, cy + s);
  ctx.quadraticCurveTo(cx - s, cy + s * 0.1, cx - s * 0.35, cy - s * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  letters(ctx, short, cx, cy + s * 0.52, contrastText(color), `800 ${Math.max(7, z * 0.23)}px ${SANS}`);
}

/** A plot of scenery: its line drawing, and a bar along the side its front looks to. */
export function drawPlot(ctx: CanvasRenderingContext2D, s: SceneryDef, z: number, selected: boolean) {
  const { color } = SCENERY_CATALOG[s.kind];
  const [px, py, w, h] = [s.x * z, s.y * z, (s.w ?? 1) * z, (s.h ?? 1) * z];
  ctx.save();
  ctx.fillStyle = color + '66';
  pen(ctx, selected, color, 1.6, 3);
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

/** A piece of decor: a patch on the floor, a bar on its wall, a ring overhead. */
export function drawLook(ctx: CanvasRenderingContext2D, { look, x, y, rot = 0 }: DecorDef, z: number, selected: boolean) {
  const place = placeOf(look);
  const { color } = PLACE_CATALOG[place];
  const cx = (x + 0.5) * z;
  const cy = (y + 0.5) * z;
  ctx.fillStyle = color + 'bb';
  pen(ctx, selected, '#f0e2c8aa', 1, 2.5);
  if (place === 'wall') {
    const [bx, by] = [cx + DX[rot] * z * 0.4, cy + DY[rot] * z * 0.4];
    const [bw, bh] = rot % 2 ? [z * 0.12, z * 0.56] : [z * 0.56, z * 0.12];
    ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh);
    ctx.strokeRect(bx - bw / 2, by - bh / 2, bw, bh);
    return;
  }
  circle(ctx, cx, cy, z * (place === 'overhead' ? 0.36 : 0.2));
  if (place === 'floor') ctx.fill();
  else if (!selected) ctx.strokeStyle = color;
  ctx.stroke();
}
