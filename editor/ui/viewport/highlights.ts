// What the 3D view lights up on the board: what is selected, and the tile under the pointer.

import { buildBoard } from '../../../src/engine/board';
import type { QuestDef } from '../../../src/engine/types';
import type { Highlights } from '../../../src/render/scene/world';
import { mapSize } from '../../core/grid';
import { isObject, tilesOf, type Tile } from '../../core/objects';
import type { Selection } from '../../core/types';

function roomTiles(q: QuestDef, letter: string): Tile[] {
  try {
    const b = buildBoard(q);
    return (b.roomTiles[b.letters.indexOf(letter)] ?? []).map((i) => [i % b.w, Math.floor(i / b.w)]);
  } catch {
    // a map being drawn may not make a board yet
    return [];
  }
}

function selectedTiles(q: QuestDef, sel: Selection): Tile[] {
  if (isObject(sel)) return tilesOf(q, sel);
  switch (sel.kind) {
    case 'tile':
      return [[sel.x, sel.y]];
    case 'room':
      return roomTiles(q, sel.letter);
    case 'area':
      return Array.from({ length: sel.w * sel.h }, (_, i): Tile => [sel.x + (i % sel.w), sel.y + Math.floor(i / sel.w)]);
    case 'many':
      return sel.items.flatMap((o) => tilesOf(q, o));
    default:
      return [];
  }
}

export function highlightsOf(q: QuestDef, sel: Selection, hover: number | null): Highlights {
  const { w, h } = mapSize(q);
  const tiles = selectedTiles(q, sel).flatMap(([x, y]) => (x >= 0 && y >= 0 && x < w && y < h ? [y * w + x] : []));
  const selected = tiles[0] ?? null;
  // a door is shown on its own side only
  return sel.kind === 'door' ? { hover, selected } : { hover, selected, tiles };
}
