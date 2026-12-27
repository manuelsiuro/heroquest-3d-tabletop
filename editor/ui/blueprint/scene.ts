// What the blueprint draws, gathered once a change: the quest with what is worked out from it, and how it is shown.

import type { FolkId } from '../../../src/content/world/folk';
import { buildBoard, EDGE_WALL, type Board } from '../../../src/engine/board';
import type { Cast } from '../../../src/engine/casting';
import type { QuestDef } from '../../../src/engine/types';
import { mapSize } from '../../core/grid';
import { terrainMapFromQuest, type PaintableTerrain } from '../../core/terrain';
import type { Area, LayerFlags, ObjectKind, Selection, ToolId, ToolOptions } from '../../core/types';
import type { ReachabilityMap } from '../../core/validate';
import type { Heat } from '../HeatBar';
import type { Size } from './view';

/** What is worked out from the quest alone: a big map takes a while. */
export interface Ground {
  size: Size;
  /** Null when the map cannot be read as a board: nothing is drawn. */
  board: Board | null;
  /** All the walls, in tiles. */
  walls: Path2D | null;
  letters: Array<{ letter: string; x: number; y: number; size: number }>;
  terrain: Array<{ x: number; y: number; type: PaintableTerrain }>;
}

export interface BlueprintScene extends Ground {
  quest: QuestDef;
  /** What this chapter calls a villager. */
  who(folk: FolkId): string;
  layers: LayerFlags;
  /** Kinds the outliner hides. */
  hidden: ReadonlySet<ObjectKind>;
  selection: Selection;
  /** The rectangle the selection takes on the map. */
  span: Area | null;
  tool: ToolId;
  opts: ToolOptions;
  /** What one game would draw, shown instead of what was placed. */
  cast: Cast | null;
  reachability: ReachabilityMap | null;
  /** What the simulated games did here, tile by tile. */
  heat: Heat | null;
  pickMode: 'door' | 'tile' | null;
  /** A piece is in hand: the tool shows nothing under the pointer. */
  holding: boolean;
}

export function groundOf(quest: QuestDef): Ground {
  const board = boardOf(quest);
  const terrain = [...terrainMapFromQuest(quest)].map(([key, type]) => {
    const [x, y] = key.split(',').map(Number);
    return { x, y, type };
  });
  return { size: mapSize(quest), board, walls: board && wallPath(board), letters: board ? roomSpots(board) : [], terrain };
}

function boardOf(quest: QuestDef): Board | null {
  try {
    return buildBoard(quest);
  } catch {
    return null;
  }
}

function wallPath(b: Board): Path2D {
  const path = new Path2D();
  const { w, h } = b;
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    path.moveTo(x0, y0);
    path.lineTo(x1, y1);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (b.region[i] < 0) continue;
      if (b.edge[i * 4] === EDGE_WALL) line(x, y, x + 1, y);
      if (b.edge[i * 4 + 3] === EDGE_WALL) line(x, y, x, y + 1);
      if (x + 1 >= w || b.region[i + 1] < 0) line(x + 1, y, x + 1, y + 1);
      if (y + 1 >= h || b.region[i + w] < 0) line(x, y + 1, x + 1, y + 1);
    }
  return path;
}

/** Where each room's letter goes: on its tile nearest its middle, for a room may be bent. */
function roomSpots(b: Board): Ground['letters'] {
  return b.letters.flatMap((letter, r) => {
    const tiles = r ? b.roomTiles[r].map((t) => [t % b.w, Math.floor(t / b.w)]) : [];
    if (!tiles.length) return [];
    const mean = (k: 0 | 1) => tiles.reduce((n, t) => n + t[k], 0) / tiles.length;
    const [ax, ay] = [mean(0), mean(1)];
    const off = (t: number[]) => (t[0] - ax) ** 2 + (t[1] - ay) ** 2;
    const [x, y] = tiles.reduce((a, t) => (off(t) < off(a) ? t : a));
    return [{ letter, x, y, size: tiles.length }];
  });
}
