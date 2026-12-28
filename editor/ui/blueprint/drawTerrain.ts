// Water, rubble, chasms, embers and darkness over the floors, each with a few strokes of its own when near.

import { TERRAIN_CATALOG } from '../../core/catalog';
import type { PaintableTerrain } from '../../core/terrain';
import type { BlueprintScene } from './scene';
import type { MapView } from './view';

/** The strokes on a tile whose corner is at (px, py). */
const TEXTURES: Partial<Record<PaintableTerrain, { from: number; draw(ctx: CanvasRenderingContext2D, px: number, py: number, z: number): void }>> = {
  chasm: {
    from: 0,
    draw(ctx, px, py, z) {
      ctx.strokeStyle = 'rgba(130, 108, 138, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 2, py + z - 2);
      ctx.lineTo(px + z - 2, py + 2);
      ctx.moveTo(px + z * 0.5, py + z - 2);
      ctx.lineTo(px + z - 2, py + z * 0.5);
      ctx.moveTo(px + 2, py + z * 0.5);
      ctx.lineTo(px + z * 0.5, py + 2);
      ctx.stroke();
    },
  },
  water: {
    from: 20,
    draw(ctx, px, py, z) {
      ctx.strokeStyle = 'rgba(155, 224, 245, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + z * 0.18, py + z * 0.36);
      ctx.quadraticCurveTo(px + z * 0.5, py + z * 0.24, px + z * 0.82, py + z * 0.36);
      ctx.moveTo(px + z * 0.22, py + z * 0.68);
      ctx.quadraticCurveTo(px + z * 0.5, py + z * 0.56, px + z * 0.78, py + z * 0.68);
      ctx.stroke();
    },
  },
  embers: {
    from: 20,
    draw(ctx, px, py, z) {
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(px + z * 0.32, py + z * 0.4, 1.8, 0, Math.PI * 2);
      ctx.arc(px + z * 0.66, py + z * 0.62, 2.2, 0, Math.PI * 2);
      ctx.arc(px + z * 0.52, py + z * 0.28, 1.5, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  rubble: {
    from: 18,
    draw(ctx, px, py, z) {
      ctx.fillStyle = 'rgba(205, 192, 174, 0.42)';
      ctx.fillRect(px + z * 0.2, py + z * 0.25, z * 0.18, z * 0.16);
      ctx.fillRect(px + z * 0.56, py + z * 0.55, z * 0.22, z * 0.18);
      ctx.fillRect(px + z * 0.32, py + z * 0.66, z * 0.14, z * 0.14);
    },
  },
  dark: {
    from: 20,
    draw(ctx, px, py, z) {
      ctx.fillStyle = 'rgba(180, 140, 255, 0.16)';
      ctx.beginPath();
      ctx.arc(px + z / 2, py + z / 2, z * 0.2, 0, Math.PI * 2);
      ctx.fill();
    },
  },
};

export function drawTerrain(ctx: CanvasRenderingContext2D, { terrain }: BlueprintScene, { z, x0, y0, x1, y1 }: MapView) {
  for (const { x, y, type } of terrain) {
    if (x < x0 || y < y0 || x >= x1 || y >= y1) continue;
    ctx.fillStyle = TERRAIN_CATALOG[type].color;
    ctx.fillRect(x * z + 1, y * z + 1, z - 2, z - 2);
    const texture = TEXTURES[type];
    if (texture) {
      if (z >= texture.from) texture.draw(ctx, x * z, y * z, z);
    } else if (z >= 14) {
      ctx.fillStyle = TERRAIN_CATALOG[type].stroke;
      ctx.font = `${Math.round(z * 0.42)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(TERRAIN_CATALOG[type].short, (x + 0.5) * z, (y + 0.5) * z);
    }
  }
}
