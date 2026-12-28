// The whole blueprint, layer over layer. It runs at every frame of a pan: what takes long is worked out before
// (scene.ts), and only what is in view is drawn.

import { ALL_ROWS } from '../../core/objects';
import type { GesturePicture, Held } from '../mapGestures';
import { drawSpecks } from '../plan';
import { drawDoors, drawLinks } from './drawDoors';
import { drawChests, drawCompanion, drawExit, drawFolk, drawKeys, drawMonsters, drawProps, drawSidequests, drawSpawns, drawStarts, drawTraders } from './drawEntities';
import { drawBridges, drawDecor, drawFurniture, drawPieces, drawScenery, drawTraps } from './drawFurniture';
import { drawGestures } from './drawGestures';
import { drawGhost, drawRectangle, type Corners, type Hover } from './drawGhost';
import { drawBorder, drawFloors, drawGrid, drawHeat, drawReach, drawRoomNames, drawSelectedTile, drawWalls } from './drawGround';
import { drawRulers } from './drawRulers';
import { drawTerrain } from './drawTerrain';
import type { BlueprintScene } from './scene';
import type { MapView } from './view';

const LAYER_OF = new Map(ALL_ROWS.map(([kind, row]) => [kind, row.layer]));

/** What the pointer is about: it changes between two scenes. */
export interface PointerPicture {
  hover: Hover | null;
  /** The rectangle being dragged with the Rectangle tool. */
  rect: Corners | null;
  held: Held | null;
  gesture: GesturePicture;
}

/** Draws on a context whose origin is the pane's corner. */
export function drawBlueprint(ctx: CanvasRenderingContext2D, scene: BlueprintScene, view: MapView, pointer: PointerPicture) {
  ctx.save();
  ctx.translate(view.ox, view.oy);
  drawMap(ctx, scene, view);
  if (pointer.rect) drawRectangle(ctx, pointer.rect, view);
  else if (pointer.hover) drawGhost(ctx, scene, pointer.hover, view);
  drawGestures(ctx, scene, pointer.held, pointer.gesture, view.z);
  ctx.restore();
  if (scene.layers.coords) drawRulers(ctx, view, scene.size, pointer.hover, scene.span);
}

function drawMap(ctx: CanvasRenderingContext2D, scene: BlueprintScene, view: MapView) {
  const { layers, quest, hidden } = scene;
  drawBorder(ctx, scene, view);
  drawFloors(ctx, scene, view);
  if (layers.reachability) drawReach(ctx, scene, view);
  drawHeat(ctx, scene, view);
  if (layers.terrain) drawTerrain(ctx, scene, view);
  if (layers.grid) drawGrid(ctx, view);
  drawSelectedTile(ctx, scene, view);
  if (layers.rooms) drawRoomNames(ctx, scene, view);
  drawWalls(ctx, scene, view);
  // from far off every object is a dot, and the layers of objects below draw nothing
  if (view.far) drawSpecks(ctx, quest, view.z, (kind, x, y) => layers[LAYER_OF.get(kind)!] && !hidden.has(kind) && view.inView(x, y));

  if (layers.furniture) {
    drawScenery(ctx, scene, view);
    drawDecor(ctx, scene, view);
    drawBridges(ctx, scene, view);
    drawFurniture(ctx, scene, view);
  }
  if (layers.traps) drawTraps(ctx, scene, view);
  if (layers.furniture) drawPieces(ctx, scene, view);
  if (layers.entities) {
    drawProps(ctx, scene, view);
    drawChests(ctx, scene, view);
    drawFolk(ctx, scene, view);
    drawTraders(ctx, scene, view);
    drawKeys(ctx, scene, view);
    drawSidequests(ctx, scene, view);
    drawStarts(ctx, scene, view);
    drawExit(ctx, scene, view);
    drawCompanion(ctx, scene, view);
  }
  if (layers.triggers) drawSpawns(ctx, scene, view);
  if (layers.entities) drawMonsters(ctx, scene, view);
  if (layers.doors) drawDoors(ctx, scene, view);
  if (layers.links) drawLinks(ctx, scene, view);
}
