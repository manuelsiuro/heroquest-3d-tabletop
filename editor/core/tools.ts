// What each tool does to the tile it is used on.

import type { QuestDef } from '../../src/engine/types';
import { MONSTER_CATALOG, SCENERY_CATALOG } from './catalog';
import { placeLook } from './looks';
import { floodFillTile, paintTile, resolveChar, stampRoomShape } from './grid';
import { addTriggerSpawn, placeChest, placeFurniture, placeKey, placeMonster, placePiece, placeProp, placeTrader, placeTrap, setCompanionTile, setExitTile, setStartTile, toggleBridgeTile } from './ops';
import { placeFolk, placeScenery } from './places';
import { paintTerrainTile } from './terrain';
import type { ObjectKind, Selection, ToolId, ToolOptions } from './types';

export const INITIAL_OPTS: ToolOptions = {
  paintTarget: 'room',
  roomLetter: 'A',
  roomTheme: 'hall',
  brushSize: 1,
  shape: 'circle',
  shapeW: 7,
  shapeH: 7,
  shapeVariant: 0,
  doorPreset: 'wood',
  doorLock: 'iron',
  monsterType: 'goblin',
  monsterBoss: false,
  monsterFixed: false,
  monsterBand: '',
  chestGold: 50,
  chestBounty: false,
  traderType: 'smith',
  folkId: 'innkeeper',
  sceneryKind: 'cottage',
  sceneryW: 3,
  sceneryH: 3,
  sceneryFace: 'S',
  furnitureType: 'table',
  furnitureW: 2,
  furnitureH: 1,
  furnitureRot: 0,
  look: 'feast_table',
  lookRot: 0,
  doorLook: '',
  furnitureLook: '',
  trapLook: '',
  trapType: 'spear',
  propType: 'ward_altar',
  terrainType: 'water',
  pieceType: 'barrel',
  pieceDoor: '',
  pieceHidden: false,
  keyColor: 'iron',
  startIndex: 0,
  activeTriggerId: null,
};

export interface ToolUse {
  quest: QuestDef;
  /** What was put down. */
  placed?: Selection;
  /** What else is to be selected. */
  selection?: Selection;
  /** Options for the next use. */
  opts?: Partial<ToolOptions>;
  /** Something to tell the author. */
  said?: string;
}

/** The theme a brush gives the room it paints. */
export const brushTheme = (opts: ToolOptions) => (opts.paintTarget === 'room' ? opts.roomTheme : undefined);
/** The letter a brush paints with. */
export const brushChar = (opts: ToolOptions) => resolveChar(opts.paintTarget, opts.roomLetter);

/** Uses a tool on a tile. Tools with a gesture of their own (doors, rectangles, lines) do nothing here. */
export function applyTool(q: QuestDef, tool: ToolId, x: number, y: number, opts: ToolOptions, selection: Selection): ToolUse {
  const put = (kind: Exclude<ObjectKind, 'exit' | 'companion'>, { quest, index }: { quest: QuestDef; index: number }): ToolUse => ({ quest, placed: { kind, index } as Selection });
  switch (tool) {
    case 'paint':
      return { quest: paintTile(q, x, y, brushChar(opts), opts.brushSize, brushTheme(opts)) };
    case 'fill':
      return { quest: floodFillTile(q, x, y, brushChar(opts), brushTheme(opts)) };
    case 'shape':
      return { quest: stampRoomShape(q, x, y, opts.shape, opts.shapeW, opts.shapeH, opts.shapeVariant, opts.roomLetter, opts.roomTheme) };
    case 'terrain':
      return { quest: paintTerrainTile(q, x, y, opts.terrainType, opts.brushSize) };
    case 'monster':
      return put('monster', placeMonster(q, x, y, opts.monsterType, { boss: opts.monsterBoss, key: opts.monsterKey, fixed: opts.monsterFixed, band: opts.monsterBand }));
    case 'chest':
      return put('chest', placeChest(q, x, y, { gold: opts.chestGold, kind: opts.chestKind, bounty: opts.chestBounty }));
    case 'trader':
      return put('trader', placeTrader(q, x, y, opts.traderType));
    case 'folk':
      return put('folk', placeFolk(q, x, y, opts.folkId));
    case 'furniture':
      return put('furniture', placeFurniture(q, x, y, opts.furnitureType, { w: opts.furnitureW, h: opts.furnitureH, rot: opts.furnitureRot, look: opts.furnitureLook || undefined }));
    case 'decor': {
      const { kind, ...laid } = placeLook(q, x, y, opts.look, opts.lookRot);
      return put(kind, laid);
    }
    case 'trap':
      return put('trap', placeTrap(q, x, y, opts.trapType, opts.trapLook || undefined));
    case 'prop':
      return put('prop', placeProp(q, x, y, opts.propType));
    case 'key':
      return put('key', placeKey(q, x, y, opts.keyColor));
    case 'piece':
      // a bridge that is selected grows, tile by tile
      if (opts.pieceType === 'bridge' && selection.kind === 'piece' && q.pieces?.[selection.index]?.type === 'bridge') return { quest: toggleBridgeTile(q, selection.index, x, y) };
      return put('piece', placePiece(q, x, y, opts.pieceType, { door: opts.pieceDoor || undefined, hidden: opts.pieceHidden || undefined }));
    case 'scenery': {
      const laid = placeScenery(q, x, y, opts.sceneryKind, { w: opts.sceneryW, h: opts.sceneryH, face: opts.sceneryFace });
      return laid ? put('scenery', laid) : { quest: q, said: `No room for a ${SCENERY_CATALOG[opts.sceneryKind].label.toLowerCase()} here: something stands in its way, or the map ends.` };
    }
    case 'start':
      return { quest: setStartTile(q, opts.startIndex, x, y), placed: { kind: 'start', index: opts.startIndex }, opts: { startIndex: ((opts.startIndex + 1) % 4) as ToolOptions['startIndex'] } };
    case 'exit': {
      const quest = setExitTile(q, x, y);
      return { quest, selection: { kind: quest.exit ? 'exit' : 'none' } };
    }
    case 'companion': {
      const quest = setCompanionTile(q, x, y);
      return { quest, selection: { kind: quest.companion ? 'companion' : 'none' } };
    }
    case 'triggerSpawn': {
      const id = opts.activeTriggerId ?? q.triggers?.[0]?.id;
      if (!id || !q.triggers?.some((t) => t.id === id)) return { quest: q, said: 'Add a trigger in the Events tab first.' };
      return { quest: addTriggerSpawn(q, id, opts.monsterType, x, y), said: `Added ${MONSTER_CATALOG[opts.monsterType].label} spawn to "${id}"` };
    }
    default:
      return { quest: q };
  }
}
