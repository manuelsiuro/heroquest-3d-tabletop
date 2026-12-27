// A map drawn small and plain: the ready pieces' pictures, the piece held under the pointer, the small map.

import { DIR_OF } from '../../src/engine/board';
import type { QuestDef } from '../../src/engine/types';
import { TERRAIN_CATALOG, THEME_CATALOG } from '../core/catalog';
import { regionAt } from '../core/digging';
import { isRoomChar, mapSize } from '../core/grid';
import { ALL_ROWS } from '../core/objects';
import { terrainMapFromQuest } from '../core/terrain';
import type { ObjectKind } from '../core/types';

/** Draws floors, walls, terrain, doors and objects at the canvas's origin, `z` pixels a tile. */
export function drawPlan(ctx: CanvasRenderingContext2D, q: QuestDef, z: number) {
  const { w, h } = mapSize(q);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = regionAt(q, x, y);
      if (r === '#') continue;
      ctx.fillStyle = r === '.' ? '#2f2a25' : THEME_CATALOG[q.themes[r] ?? 'hall'].fill;
      ctx.fillRect(x * z, y * z, z, z);
    }
  for (const [k, type] of terrainMapFromQuest(q)) {
    const [x, y] = k.split(',').map(Number);
    ctx.fillStyle = TERRAIN_CATALOG[type].color;
    ctx.fillRect(x * z, y * z, z, z);
  }
  ctx.strokeStyle = '#c8b89f';
  ctx.lineWidth = Math.max(1, z * 0.1);
  ctx.beginPath();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = regionAt(q, x, y);
      const [east, south] = [regionAt(q, x + 1, y), regionAt(q, x, y + 1)];
      const wall = (ax: number, ay: number, bx: number, by: number) => {
        ctx.moveTo(ax * z, ay * z);
        ctx.lineTo(bx * z, by * z);
      };
      if (r !== east) wall(x + 1, y, x + 1, y + 1);
      if (r !== south) wall(x, y + 1, x + 1, y + 1);
      if (x === 0 && r !== '#') wall(0, y, 0, y + 1);
      if (y === 0 && r !== '#') wall(x, 0, x + 1, 0);
    }
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.max(6, z * 0.36)}px system-ui, sans-serif`;
  for (const [kind, row] of ALL_ROWS)
    for (const o of row.list(q)) {
      const { color, short } = row.mark(o);
      if (kind === 'door') {
        const d = o as QuestDef['doors'][number];
        const dir = DIR_OF[d.d];
        const [cx, cy] = [(d.x + 0.5 + [0, 0.5, 0, -0.5][dir]) * z, (d.y + 0.5 + [-0.5, 0, 0.5, 0][dir]) * z];
        const [lw, lh] = dir % 2 ? [z * 0.22, z * 0.7] : [z * 0.7, z * 0.22];
        ctx.fillStyle = color;
        ctx.fillRect(cx - lw / 2, cy - lh / 2, lw, lh);
        continue;
      }
      const tiles = row.tiles(o);
      if (!tiles.length) continue;
      const pad = z * 0.14;
      ctx.fillStyle = color;
      for (const [x, y] of tiles) {
        ctx.beginPath();
        ctx.roundRect(x * z + pad, y * z + pad, z - pad * 2, z - pad * 2, kind === 'monster' ? z : z * 0.12);
        ctx.fill();
      }
      if (z >= 15) {
        ctx.fillStyle = '#120f0c';
        ctx.fillText(short.slice(0, 2), (tiles[0][0] + 0.5) * z, (tiles[0][1] + 0.5) * z);
      }
    }
}

/** Objects as plain dots: all there is to see of them from far off. */
export function drawSpecks(ctx: CanvasRenderingContext2D, q: QuestDef, z: number, shown: (kind: ObjectKind, x: number, y: number) => boolean) {
  for (const [kind, row] of ALL_ROWS)
    for (const o of row.list(q)) {
      const tiles = kind === 'door' ? row.tiles(o).slice(0, 1) : row.tiles(o);
      if (!tiles.length) continue;
      ctx.fillStyle = row.mark(o).color;
      for (const [x, y] of tiles) if (shown(kind, x, y)) ctx.fillRect((x + 0.15) * z, (y + 0.15) * z, z * 0.7, z * 0.7);
    }
}

const images = new WeakMap<string[], WeakMap<object, HTMLCanvasElement>>();
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The floors as a picture of one pixel a tile: what a map too big to draw tile by tile is shown with. */
export function floorImage(q: QuestDef): HTMLCanvasElement {
  const byThemes = images.get(q.map) ?? new WeakMap<object, HTMLCanvasElement>();
  images.set(q.map, byThemes);
  let c = byThemes.get(q.themes);
  if (c) return c;
  const { w, h } = mapSize(q);
  c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(c.width, c.height);
  const colours = new Map<string, number[]>([['#', [14, 12, 11]], ['.', [58, 51, 45]]]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = regionAt(q, x, y);
      let col = colours.get(r);
      if (!col) colours.set(r, (col = isRoomChar(r) ? rgb(THEME_CATALOG[q.themes[r] ?? 'hall'].fill) : [58, 51, 45]));
      img.data.set([...col, 255], (y * w + x) * 4);
    }
  ctx.putImageData(img, 0, 0);
  byThemes.set(q.themes, c);
  return c;
}
