// The lowest layers of the blueprint: the drafting table, floors, what is laid over them tile by tile, the grid,
// the rooms' letters and the walls.

import { THEME_CATALOG } from '../../core/catalog';
import { isFloorChar } from '../../core/grid';
import { floorImage } from '../plan';
import type { BlueprintScene } from './scene';
import type { MapView } from './view';

/** The drafting table under the map, over the whole pane. */
export function drawTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bg = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#161310');
  bg.addColorStop(1, '#090807');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
}

export function drawBorder(ctx: CanvasRenderingContext2D, { size }: BlueprintScene, { z }: MapView) {
  ctx.strokeStyle = 'rgba(201, 166, 107, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-0.5, -0.5, size.w * z + 1, size.h * z + 1);
}

/** Tile by tile, or from far off as one picture. */
export function drawFloors(ctx: CanvasRenderingContext2D, { quest, layers, size }: BlueprintScene, { z, x0, y0, x1, y1, far }: MapView) {
  if (far) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(floorImage(quest), 0, 0, size.w * z, size.h * z);
    return;
  }
  for (let y = y0; y < y1; y++) {
    const row = quest.map[y];
    for (let x = x0; x < x1; x++) {
      const ch = row[x] ?? '#';
      const px = x * z;
      const py = y * z;
      const even = (x + y) % 2 === 0;
      if (!isFloorChar(ch)) {
        ctx.fillStyle = '#0e0c0b';
        ctx.fillRect(px, py, z, z);
        if (z >= 20) {
          ctx.fillStyle = 'rgba(255,255,255,0.018)';
          ctx.fillRect(px + 2, py + 2, z - 4, z - 4);
        }
      } else if (ch === '.') {
        ctx.fillStyle = even ? '#2b2622' : '#26221e';
        ctx.fillRect(px, py, z, z);
      } else if (ch === ',') {
        ctx.fillStyle = even ? '#57452f' : '#50402c';
        ctx.fillRect(px, py, z, z);
      } else {
        ctx.fillStyle = layers.rooms ? THEME_CATALOG[quest.themes[ch] ?? 'hall'].fill : '#2f2924';
        ctx.fillRect(px, py, z, z);
        if (even) {
          ctx.fillStyle = 'rgba(255,255,255,0.025)';
          ctx.fillRect(px, py, z, z);
        }
      }
    }
  }
}

/** Which floors can be reached: at once, by a secret, with a key, or not at all. */
export function drawReach(ctx: CanvasRenderingContext2D, { quest, reachability }: BlueprintScene, { z, x0, y0, x1, y1 }: MapView) {
  if (!reachability) return;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      if (!isFloorChar(quest.map[y][x] ?? '#')) continue;
      const i = y * reachability.w + x;
      ctx.fillStyle = reachability.strictReach[i]
        ? 'rgba(72, 196, 114, 0.24)'
        : reachability.foundReach[i]
          ? 'rgba(130, 196, 238, 0.28)'
          : reachability.allReach[i]
            ? 'rgba(227, 181, 82, 0.30)'
            : 'rgba(240, 96, 80, 0.34)';
      ctx.fillRect(x * z, y * z, z, z);
    }
}

export function drawHeat(ctx: CanvasRenderingContext2D, { heat, size }: BlueprintScene, { z }: MapView) {
  if (!heat) return;
  // the root: a few tiles of the way everybody takes would leave all the others pale
  const most = Math.sqrt(Math.max(1, ...Object.values(heat.counts)));
  for (const [k, n] of Object.entries(heat.counts)) {
    const i = Number(k);
    ctx.fillStyle = `rgba(${heat.rgb}, ${0.12 + 0.7 * (Math.sqrt(n) / most)})`;
    ctx.fillRect((i % size.w) * z, Math.floor(i / size.w) * z, z, z);
  }
}

export function drawGrid(ctx: CanvasRenderingContext2D, { z, x0, y0, x1, y1, far }: MapView) {
  if (far) return;
  ctx.strokeStyle = 'rgba(255, 240, 220, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x <= x1; x++) {
    ctx.moveTo(x * z, y0 * z);
    ctx.lineTo(x * z, y1 * z);
  }
  for (let y = y0; y <= y1; y++) {
    ctx.moveTo(x0 * z, y * z);
    ctx.lineTo(x1 * z, y * z);
  }
  ctx.stroke();
}

/** The bare tile that is selected. */
export function drawSelectedTile(ctx: CanvasRenderingContext2D, { selection: sel, size }: BlueprintScene, { z }: MapView) {
  if (sel.kind !== 'tile' || sel.x < 0 || sel.y < 0 || sel.x >= size.w || sel.y >= size.h) return;
  ctx.fillStyle = 'rgba(245, 196, 110, 0.16)';
  ctx.strokeStyle = '#f5c46e';
  ctx.lineWidth = 2.2;
  ctx.fillRect(sel.x * z + 1, sel.y * z + 1, z - 2, z - 2);
  ctx.strokeRect(sel.x * z + 1, sel.y * z + 1, z - 2, z - 2);
}

/** Each room's letter, and its theme when there is space for it. */
export function drawRoomNames(ctx: CanvasRenderingContext2D, { quest, letters, selection }: BlueprintScene, { z, inView }: MapView) {
  if (z < 18) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const large = `700 ${Math.max(11, Math.min(28, z * 0.58))}px Cinzel, Georgia, serif`;
  const small = `600 ${Math.max(9, z * 0.2)}px system-ui, sans-serif`;
  ctx.font = large;
  for (const { letter, x, y, size } of letters) {
    if (!inView(x, y)) continue;
    const cx = (x + 0.5) * z;
    const cy = (y + 0.5) * z;
    ctx.fillStyle = selection.kind === 'room' && selection.letter === letter ? 'rgba(245, 160, 92, 0.78)' : 'rgba(255, 244, 224, 0.24)';
    ctx.fillText(letter, cx, cy);
    if (z < 30 || size < 6) continue;
    const theme = THEME_CATALOG[quest.themes[letter] ?? 'hall'];
    ctx.font = small;
    ctx.fillStyle = theme.stroke + 'aa';
    ctx.fillText(theme.label.toUpperCase(), cx, cy + z * 0.42);
    ctx.font = large;
  }
}

export function drawWalls(ctx: CanvasRenderingContext2D, { walls }: BlueprintScene, { z, far }: MapView) {
  if (!walls) return;
  ctx.save();
  ctx.scale(z, z);
  ctx.strokeStyle = '#c8b89f';
  ctx.lineWidth = Math.max(far ? 1 : 2, z * 0.12) / z;
  ctx.lineCap = 'square';
  ctx.stroke(walls);
  ctx.restore();
}
