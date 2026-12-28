// What the tool in hand would do, shown under the pointer before the press.

import { shapeMask } from '../../../src/content/delve/roomShapes';
import { DIR_OF, furnitureTiles, type Board } from '../../../src/engine/board';
import { DX, DY, type QuestDef } from '../../../src/engine/types';
import { DOOR_PRESET_CATALOG, FOLK_CATALOG, FURNITURE_CATALOG, KEY_CATALOG, MONSTER_CATALOG, PIECE_CATALOG, PROP_CATALOG, TRADER_CATALOG, TRAP_CATALOG } from '../../core/catalog';
import { isFloorChar, resolveChar } from '../../core/grid';
import { lookSize, PLACE_CATALOG, placeOf } from '../../core/looks';
import { areaOf } from '../../core/objects';
import { doorAtEdge, doorIsPreset } from '../../core/ops';
import { placeScenery } from '../../core/places';
import type { Area, ToolId, ToolOptions } from '../../core/types';
import { circle, contrastText, drawLook, drawPlot, drawVillager, letters, MONO, REFUSED, SANS, SELECTED, trapLetter } from './marks';
import type { BlueprintScene } from './scene';
import { closestEdge, edgeMiddle, onMap, type MapView } from './view';

/** Where the pointer is on the map, in tiles: the tile, and the very point. */
export interface Hover {
  x: number;
  y: number;
  wx: number;
  wy: number;
}

/** A rectangle being dragged, by two of its corners. */
export interface Corners {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Tools that draw their own preview (mapGestures.ts), or none. */
const NO_GHOST: ReadonlySet<ToolId> = new Set(['corridor', 'measure', 'sight', 'area']);
/** Tools that may be used on rock. */
const ON_ROCK: ReadonlySet<ToolId> = new Set(['paint', 'rect', 'fill', 'select', 'erase', 'scenery', 'eyedropper']);

/** The rectangle being filled, with its size. */
export function drawRectangle(ctx: CanvasRenderingContext2D, r: Corners, { z }: MapView) {
  const { x, y, w, h } = areaOf(r.x0, r.y0, r.x1, r.y1);
  ctx.fillStyle = 'rgba(232, 131, 58, 0.24)';
  ctx.strokeStyle = SELECTED;
  ctx.lineWidth = 2;
  ctx.fillRect(x * z, y * z, w * z, h * z);
  ctx.strokeRect(x * z, y * z, w * z, h * z);
  const label = `${w}×${h}`;
  ctx.font = `700 11px ${MONO}`;
  const width = ctx.measureText(label).width + 10;
  const left = (x + w / 2) * z - width / 2;
  const top = y * z - 22;
  ctx.fillStyle = 'rgba(18, 15, 12, 0.9)';
  ctx.fillRect(left, top, width, 18);
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, width, 18);
  letters(ctx, label, (x + w / 2) * z, top + 9, '#f5d2a4', `700 11px ${MONO}`);
}

export function drawGhost(ctx: CanvasRenderingContext2D, scene: BlueprintScene, hover: Hover, { z }: MapView) {
  const { tool, size, pickMode, holding } = scene;
  if (pickMode) {
    if (pickMode === 'tile' && onMap(hover.x, hover.y, size)) drawPickedTile(ctx, hover, z);
  } else if (holding || NO_GHOST.has(tool)) return;
  else if (tool === 'door') drawDoorGhost(ctx, scene, hover, z);
  else if (!onMap(hover.x, hover.y, size)) return;
  else if (tool === 'shape') drawShapeGhost(ctx, scene, hover, z);
  else drawFootprint(ctx, scene, hover, z);
}

function drawPickedTile(ctx: CanvasRenderingContext2D, { x, y }: Hover, z: number) {
  ctx.strokeStyle = '#ffcf56';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x * z + 1, y * z + 1, z - 2, z - 2);
}

function drawDoorGhost(ctx: CanvasRenderingContext2D, { quest, size, board, opts }: BlueprintScene, hover: Hover, z: number) {
  const at = closestEdge(hover.wx, hover.wy, size);
  if (!at || !board) return;
  const [mx, my] = edgeMiddle(at.x, at.y, at.d);
  const there = doorAtEdge(quest, at.x, at.y, at.d);
  const removes = there >= 0 && doorIsPreset(quest.doors[there], opts.doorPreset, opts.doorLock, opts.doorLook || undefined);
  const fits = hasWall(quest, board, at.x, at.y, DIR_OF[at.d]);
  const half = Math.max(4, z * 0.1);
  ctx.save();
  ctx.translate(mx * z, my * z);
  if (at.d === 'E' || at.d === 'W') ctx.rotate(Math.PI / 2);
  ctx.fillStyle = removes ? 'rgba(240, 86, 72, 0.8)' : fits ? DOOR_PRESET_CATALOG[opts.doorPreset].color + 'aa' : 'rgba(240, 112, 95, 0.65)';
  ctx.strokeStyle = removes ? '#ff5a4a' : fits ? '#72c483' : REFUSED;
  ctx.lineWidth = 2;
  ctx.fillRect(-z * 0.36, -half, z * 0.72, half * 2);
  ctx.strokeRect(-z * 0.36, -half, z * 0.72, half * 2);
  ctx.restore();
}

/** Whether there is a wall between two floors on that side of a tile. */
function hasWall(q: QuestDef, b: Board, x: number, y: number, dir: number): boolean {
  const [nx, ny] = [x + DX[dir], y + DY[dir]];
  return onMap(nx, ny, b) && isFloorChar(q.map[y][x] ?? '#') && isFloorChar(q.map[ny][nx] ?? '#') && b.region[y * b.w + x] !== b.region[ny * b.w + nx];
}

function drawShapeGhost(ctx: CanvasRenderingContext2D, { size, opts }: BlueprintScene, hover: Hover, z: number) {
  const { shapeW: w, shapeH: h } = opts;
  const mask = shapeMask(opts.shape, w, h, opts.shapeVariant);
  const x0 = hover.x - Math.floor(w / 2);
  const y0 = hover.y - Math.floor(h / 2);
  ctx.fillStyle = 'rgba(232, 131, 58, 0.28)';
  ctx.strokeStyle = 'rgba(245, 160, 92, 0.75)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x] || !onMap(x0 + x, y0 + y, size)) continue;
      ctx.fillRect((x0 + x) * z, (y0 + y) * z, z, z);
      ctx.strokeRect((x0 + x) * z, (y0 + y) * z, z, z);
    }
}

/** The tiles a press would change. */
function footprintOf({ quest, tool, opts }: BlueprintScene, { x, y }: Hover): Area {
  if (tool === 'furniture') return { x, y, w: opts.furnitureW, h: opts.furnitureH };
  if (tool === 'decor') return { x, y, ...(placeOf(opts.look) === 'solid' ? lookSize(opts.look, opts.lookRot) : { w: 1, h: 1 }) };
  if (tool === 'scenery') {
    // the piece that stands there is changed where it stands
    const there = quest.scenery?.find((s) => furnitureTiles(s).some(([sx, sy]) => sx === x && sy === y)) ?? { x, y };
    return { x: there.x, y: there.y, w: opts.sceneryW, h: opts.sceneryH };
  }
  const n = tool === 'paint' || tool === 'terrain' ? opts.brushSize : 1;
  const off = Math.floor((n - 1) / 2);
  return { x: x - off, y: y - off, w: n, h: n };
}

function allFloor(q: QuestDef, a: Area): boolean {
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) if (!isFloorChar(q.map[y]?.[x] ?? '#')) return false;
  return true;
}

function drawFootprint(ctx: CanvasRenderingContext2D, scene: BlueprintScene, hover: Hover, z: number) {
  const { quest, tool, opts } = scene;
  const a = footprintOf(scene, hover);
  const plot = tool === 'scenery' ? placeScenery(quest, hover.x, hover.y, opts.sceneryKind, { w: opts.sceneryW, h: opts.sceneryH, face: opts.sceneryFace }) : null;
  const ok = tool === 'scenery' ? plot !== null : ON_ROCK.has(tool) || allFloor(quest, a);
  ctx.save();
  ctx.strokeStyle = ok ? SELECTED : REFUSED;
  ctx.fillStyle = ok ? 'rgba(245, 160, 92, 0.14)' : 'rgba(240, 112, 95, 0.22)';
  ctx.lineWidth = 2;
  ctx.fillRect(a.x * z, a.y * z, a.w * z, a.h * z);
  ctx.strokeRect(a.x * z, a.y * z, a.w * z, a.h * z);
  if (ok && z >= 20) {
    ctx.globalAlpha = 0.72;
    if (plot) drawPlot(ctx, plot.quest.scenery![plot.index], z, false);
    else drawToolMark(ctx, tool, opts, a, z);
  }
  ctx.restore();
}

/** What the tool puts down, in the middle of its footprint. */
function drawToolMark(ctx: CanvasRenderingContext2D, tool: ToolId, opts: ToolOptions, a: Area, z: number) {
  const cx = (a.x + a.w / 2) * z;
  const cy = (a.y + a.h / 2) * z;
  const font = (weight: number, least: number, part: number, family = MONO) => `${weight} ${Math.max(least, z * part)}px ${family}`;
  switch (tool) {
    case 'monster':
    case 'triggerSpawn': {
      const { color, short } = MONSTER_CATALOG[opts.monsterType];
      ctx.fillStyle = color;
      circle(ctx, cx, cy, z * (opts.monsterBoss && tool === 'monster' ? 0.38 : 0.31));
      ctx.fill();
      return letters(ctx, short, cx, cy + 0.5, contrastText(color), font(800, 8, 0.25, SANS));
    }
    case 'furniture': {
      const { color, short } = FURNITURE_CATALOG[opts.furnitureType];
      ctx.fillStyle = color + '88';
      ctx.fillRect(a.x * z + 3, a.y * z + 3, a.w * z - 6, a.h * z - 6);
      ctx.fillStyle = '#f5dfb8';
      circle(ctx, cx - DX[opts.furnitureRot] * (a.w * z * 0.34), cy - DY[opts.furnitureRot] * (a.h * z * 0.34), 3);
      ctx.fill();
      return letters(ctx, short, cx, cy, contrastText(color), font(700, 8, 0.24));
    }
    case 'decor': {
      const place = placeOf(opts.look);
      if (place !== 'solid') return drawLook(ctx, { look: opts.look, x: a.x, y: a.y, rot: opts.lookRot }, z, false);
      ctx.fillStyle = PLACE_CATALOG.solid.color + '88';
      ctx.fillRect(a.x * z + 3, a.y * z + 3, a.w * z - 6, a.h * z - 6);
      ctx.fillStyle = '#f5dfb8';
      circle(ctx, cx - DX[opts.lookRot] * (a.w * z * 0.34), cy - DY[opts.lookRot] * (a.h * z * 0.34), 3);
      return ctx.fill();
    }
    case 'trader': {
      const { color, short } = TRADER_CATALOG[opts.traderType];
      ctx.fillStyle = color;
      ctx.fillRect(cx - z * 0.3, cy - z * 0.3, z * 0.6, z * 0.6);
      return letters(ctx, short, cx, cy + 0.5, contrastText(color), font(800, 8, 0.25, SANS));
    }
    case 'folk':
      return drawVillager(ctx, cx, cy, z, FOLK_CATALOG[opts.folkId].color, FOLK_CATALOG[opts.folkId].short, false);
    case 'key':
      ctx.fillStyle = KEY_CATALOG[opts.keyColor].color;
      circle(ctx, cx, cy, z * 0.22);
      return ctx.fill();
    case 'chest':
      ctx.fillStyle = '#d49d46';
      return ctx.fillRect(cx - z * 0.26, cy - z * 0.2, z * 0.52, z * 0.4);
    case 'paint':
    case 'rect':
    case 'fill':
      return letters(ctx, resolveChar(opts.paintTarget, opts.roomLetter), cx, cy, '#f5e4c3', font(700, 9, 0.28));
    case 'trap':
      return letters(ctx, trapLetter(opts.trapType), cx, cy, TRAP_CATALOG[opts.trapType].color, font(700, 9, 0.28));
    case 'prop':
      return letters(ctx, PROP_CATALOG[opts.propType].short, cx, cy, PROP_CATALOG[opts.propType].color, font(700, 10, 0.32, 'Georgia, serif'));
    case 'piece':
      return letters(ctx, PIECE_CATALOG[opts.pieceType].short, cx, cy, PIECE_CATALOG[opts.pieceType].color, font(700, 9, 0.28));
    case 'start':
      return letters(ctx, String(opts.startIndex + 1), cx, cy, '#d4f5db', font(700, 10, 0.3));
  }
}
