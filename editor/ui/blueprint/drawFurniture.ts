// What furnishes the rooms and the open ground: scenery, bridges, furniture, traps and the room's own pieces.

import { DX, DY } from '../../../src/engine/types';
import { FURNITURE_CATALOG, PIECE_CATALOG, TRAP_CATALOG } from '../../core/catalog';
import { bridgeTiles } from '../../core/objects';
import { circle, contrastText, drawLook, drawPlot, isSelected, letters, MONO, PALE, pen, trapLetter } from './marks';
import type { BlueprintScene } from './scene';
import type { MapView } from './view';

export function drawScenery(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.scenery?.forEach((s, i) => {
    if (shows('scenery', s.x, s.y, s.w, s.h)) drawPlot(ctx, s, z, isSelected(selection, 'scenery', i));
  });
}

export function drawBridges(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.pieces?.forEach((p, i) => {
    if (p.type !== 'bridge') return;
    const tiles = bridgeTiles(p);
    if (!tiles.some(([x, y]) => shows('piece', x, y))) return;
    const selected = isSelected(selection, 'piece', i);
    for (const [x, y] of tiles) {
      ctx.fillStyle = '#8b6339';
      ctx.fillRect(x * z + 2, y * z + 2, z - 4, z - 4);
      pen(ctx, selected, '#d1ab73', 1.2, 2.5);
      ctx.strokeRect(x * z + 2, y * z + 2, z - 4, z - 4);
      if (z < 20) continue;
      ctx.strokeStyle = 'rgba(30,18,8,0.5)';
      ctx.lineWidth = 1;
      for (let k = 1; k < 4; k++) {
        const py = y * z + (z / 4) * k;
        ctx.beginPath();
        ctx.moveTo(x * z + 3, py);
        ctx.lineTo((x + 1) * z - 3, py);
        ctx.stroke();
      }
    }
  });
}

/** Footprints, with a dot on the side the piece looks to. */
export function drawFurniture(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.furniture.forEach((f, i) => {
    if (!shows('furniture', f.x, f.y, f.w, f.h)) return;
    const w = (f.w ?? 1) * z;
    const h = (f.h ?? 1) * z;
    const meta = FURNITURE_CATALOG[f.type];
    const pad = Math.max(2, z * 0.08);
    ctx.fillStyle = meta.color + 'cc';
    ctx.beginPath();
    ctx.roundRect(f.x * z + pad, f.y * z + pad, w - pad * 2, h - pad * 2, Math.max(2, z * 0.1));
    ctx.fill();
    pen(ctx, isSelected(selection, 'furniture', i), '#f0e2c8aa', 1, 2.5);
    ctx.stroke();

    const front = ((f.rot ?? 0) + 2) % 4;
    const cx = f.x * z + w / 2;
    const cy = f.y * z + h / 2;
    ctx.fillStyle = '#f5dfb8';
    circle(ctx, cx + DX[front] * (w * 0.34), cy + DY[front] * (h * 0.34), Math.max(1.8, z * 0.06));
    ctx.fill();
    if (z >= 20) letters(ctx, meta.short, cx, cy, contrastText(meta.color), `700 ${Math.max(8, Math.min(12, z * 0.25))}px ${MONO}`);
  });
}

/** Floor pieces as a leaf-coloured patch, wall pieces as a bar on their wall, overhead ones as a ring. */
export function drawDecor(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.decor?.forEach((o, i) => {
    if (shows('decor', o.x, o.y)) drawLook(ctx, o, z, isSelected(selection, 'decor', i));
  });
}

export function drawTraps(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.traps.forEach((t, i) => {
    if (!shows('trap', t.x, t.y)) return;
    const { color } = TRAP_CATALOG[t.type];
    const cx = (t.x + 0.5) * z;
    const cy = (t.y + 0.5) * z;
    const r = z * 0.34;
    ctx.fillStyle = color + '44';
    pen(ctx, isSelected(selection, 'trap', i), color, 1.4, 2.4);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy + r * 0.78);
    ctx.lineTo(cx - r, cy + r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (z >= 24) letters(ctx, trapLetter(t.type), cx, cy + r * 0.22, PALE, `700 ${Math.max(8, z * 0.22)}px ${MONO}`);
  });
}

/** Barrels, levers, statues... (bridges lie lower: drawBridges). */
export function drawPieces(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.pieces?.forEach((p, i) => {
    if (p.type === 'bridge' || !shows('piece', p.x, p.y)) return;
    const { color, short } = PIECE_CATALOG[p.type];
    const cx = (p.x + 0.5) * z;
    const cy = (p.y + 0.5) * z;
    // a chandelier hangs over the tile: what stands there shows through
    const hangs = p.type === 'chandelier';
    ctx.fillStyle = hangs ? 'rgba(240,196,100,0.22)' : color + 'dd';
    pen(ctx, isSelected(selection, 'piece', i), color, 1.5, 2.6);
    ctx.beginPath();
    if (hangs) ctx.arc(cx, cy, z * 0.36, 0, Math.PI * 2);
    else ctx.roundRect(cx - z * 0.3, cy - z * 0.3, z * 0.6, z * 0.6, z * 0.14);
    ctx.fill();
    ctx.stroke();
    letters(ctx, short, cx, cy + 0.5, hangs ? '#f5d27a' : contrastText(color), `700 ${Math.max(9, z * 0.32)}px ${MONO}`);
  });
}
