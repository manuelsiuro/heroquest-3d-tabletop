// Rulers along the top and left of the view, whatever part of the map is in it.

import type { Area } from '../../core/types';
import { MONO, SELECTED } from './marks';
import { onMap, type MapView, type Size } from './view';

/** Their width and height in pixels (.ed-float-bar.is-ruled in editor.css keeps clear of them). */
const [left, top] = [26, 17];

/** Drawn over the pane itself, not over the map. `span`: what is selected, marked along both. */
export function drawRulers(ctx: CanvasRenderingContext2D, view: MapView, map: Size, hover: { x: number; y: number } | null, span: Area | null) {
  const { w, h, ox, oy, z } = view;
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
  ctx.font = `600 9.5px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mark = (n: number, hot: boolean, x: number, y: number) => {
    ctx.fillStyle = hot ? SELECTED : 'rgba(200, 184, 159, 0.72)';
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
  if (hover && onMap(hover.x, hover.y, map)) {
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
