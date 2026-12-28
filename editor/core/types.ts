// Pure editor data types (no DOM, React, or Three.js).

import type { TraderId } from '../../src/content/traders';
import type { FolkId } from '../../src/content/world/folk';
import {
  BIOMES,
  type Biome,
  type ChestKind,
  type DoorDef,
  type FurnitureType,
  type KeyColor,
  type MonsterType,
  type PieceType,
  type PropType,
  type RoomShape,
  type SceneryDef,
  type SceneryKind,
  type Terrain,
  type Theme,
  type TrapType,
} from '../../src/engine/types';

/** `path`: a corridor (open ground) that shows a trodden path. */
export type PaintTarget = 'rock' | 'corridor' | 'path' | 'room';

export type ToolId =
  | 'select'
  | 'paint'
  | 'rect'
  | 'shape'
  | 'fill'
  | 'erase'
  | 'eyedropper'
  | 'door'
  | 'monster'
  | 'chest'
  | 'trader'
  | 'folk'
  | 'scenery'
  | 'furniture'
  | 'decor'
  | 'trap'
  | 'prop'
  | 'terrain'
  | 'piece'
  | 'key'
  | 'start'
  | 'exit'
  | 'companion'
  | 'triggerSpawn'
  // the map's own tools (ui/mapGestures.ts)
  | 'area'
  | 'line'
  | 'corridor'
  | 'measure'
  | 'sight';

export type DoorPreset = 'wood' | 'secret' | 'illusory' | 'portcullis' | 'locked' | 'stuck' | 'rune' | 'runeSecret';

export interface ToolOptions {
  paintTarget: PaintTarget;
  roomLetter: string;
  roomTheme: Theme;
  brushSize: 1 | 2 | 3;
  shape: RoomShape;
  shapeW: number;
  shapeH: number;
  shapeVariant: number;
  doorPreset: DoorPreset;
  doorLock: KeyColor;
  monsterType: MonsterType;
  monsterBoss: boolean;
  /** A story foe: the same in every game. */
  monsterFixed: boolean;
  monsterKey?: KeyColor;
  /** On open ground, the band it is drawn with; empty: none. */
  monsterBand: string;
  chestGold: number;
  chestKind?: ChestKind;
  chestBounty: boolean;
  traderType: TraderId;
  folkId: FolkId;
  sceneryKind: SceneryKind;
  sceneryW: number;
  sceneryH: number;
  sceneryFace: NonNullable<SceneryDef['face']>;
  furnitureType: FurnitureType;
  furnitureW: number;
  furnitureH: number;
  furnitureRot: 0 | 1 | 2 | 3;
  /** Dungeon scenery: a piece of src/content/scenery, and the side its back is to. */
  look: string;
  lookRot: 0 | 1 | 2 | 3;
  /** The looks of the doors, furniture and traps placed; empty: the plain one. */
  doorLook: string;
  furnitureLook: string;
  trapLook: string;
  trapType: TrapType;
  propType: PropType;
  terrainType: Exclude<Terrain, 'bridge'>;
  pieceType: PieceType;
  pieceDoor: string;
  pieceHidden?: boolean;
  keyColor: KeyColor;
  startIndex: 0 | 1 | 2 | 3;
  activeTriggerId: string | null;
}

export type Selection =
  | { kind: 'none' }
  | { kind: 'tile'; x: number; y: number }
  | { kind: 'room'; letter: string }
  | { kind: 'door'; index: number }
  | { kind: 'monster'; index: number }
  | { kind: 'chest'; index: number }
  | { kind: 'trader'; index: number }
  | { kind: 'folk'; index: number }
  | { kind: 'scenery'; index: number }
  | { kind: 'furniture'; index: number }
  | { kind: 'decor'; index: number }
  | { kind: 'trap'; index: number }
  | { kind: 'prop'; index: number }
  | { kind: 'piece'; index: number }
  | { kind: 'key'; index: number }
  | { kind: 'start'; index: number }
  | { kind: 'exit' }
  | { kind: 'companion' }
  | { kind: 'trigger'; index: number }
  | { kind: 'sidequest'; index: number }
  /** Several objects at once, moved and deleted as one. */
  | { kind: 'many'; items: ObjectRef[] }
  /** A piece of the map: its tiles and all that is on them. */
  | ({ kind: 'area' } & Area);

export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One object of the map. Each kind has its row in core/objects.ts. */
export type ObjectRef = Exclude<Selection, { kind: 'none' | 'tile' | 'room' | 'many' | 'area' }>;
export type ObjectKind = ObjectRef['kind'];

export interface LayerFlags {
  grid: boolean;
  rooms: boolean;
  terrain: boolean;
  furniture: boolean;
  doors: boolean;
  links: boolean;
  entities: boolean;
  traps: boolean;
  triggers: boolean;
  reachability: boolean;
  coords: boolean;
}

export const DEFAULT_LAYERS: LayerFlags = {
  grid: true,
  rooms: true,
  terrain: true,
  furniture: true,
  doors: true,
  links: true,
  entities: true,
  traps: true,
  triggers: true,
  reachability: false,
  coords: true,
};

export type IssueSeverity = 'error' | 'warning';

export type QuickFixId =
  | 'prune-unused-themes'
  | 'fix-fr-typography'
  | 'sync-strongbox-locks'
  | 'fill-missing-starts'
  | 'assign-missing-boss-id'
  | 'clear-chasm-conflicts'
  | 'move-traders'
  | 'move-folk'
  | 'settle-scenery'
  | 'plain-looks'
  | 'drop-decor'
  | 'peaceful-rules'
  | 'drop-unfit-habitats';

/** Where in the story workspace: a villager's talk (and one of its lines), or the table of texts (looking for a key). */
export type StoryPlace = { tab: 'talks'; folk?: FolkId; node?: string } | { tab: 'texts'; find?: string };

export interface EditorIssue {
  id: string;
  severity: IssueSeverity;
  source: 'engine' | 'i18n' | 'design' | 'story';
  message: string;
  tile?: [number, number];
  selection?: Selection;
  story?: StoryPlace;
  fixId?: QuickFixId;
  fixLabel?: string;
}

export type ViewMode = '2d' | 'split' | '3d';

export type DoorSide = DoorDef['d'];

export interface ResizeAnchorOpt {
  anchor: 'nw' | 'center' | 'se';
}

export const ALL_BIOMES: readonly Biome[] = BIOMES;

export const PAINTABLE_TERRAINS: readonly Exclude<Terrain, 'bridge'>[] = [
  'water',
  'rubble',
  'chasm',
  'embers',
  'dark',
  'mud',
  'ice',
  'brambles',
  'web',
  'bones',
  'acid',
  'grass',
  'oil',
];
