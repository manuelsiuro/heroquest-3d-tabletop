// Pure editor data types (no DOM, React, or Three.js).

import type { TraderId } from '../../src/content/traders';
import type { Condition, FolkId } from '../../src/content/world/folk';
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
  type QuestDef,
  type RoomShape,
  type SceneryDef,
  type SceneryKind,
  type Terrain,
  type Theme,
  type TrapType,
} from '../../src/engine/types';

export interface LocaleText {
  en: string;
  fr: string;
}

export interface QuestLocalization {
  title: LocaleText;
  brief: LocaleText;
  goal: LocaleText;
  /** Keyed by `boss.<id>` (exact key stored in MonsterPlacement.name). */
  bosses: Record<string, LocaleText>;
  /** Keyed by relic id (without `relic.` prefix). */
  relics: Record<string, LocaleText>;
  /** Keyed by message key (exact key stored in TriggerDef.message). */
  messages: Record<string, LocaleText>;
  /** Keyed by captive id (without `captive.` prefix). */
  captives?: Record<string, LocaleText>;
  /** Keyed by champion id (without `champion.` prefix). */
  champions?: Record<string, LocaleText>;
  /** What the quest's master says when first seen (`foe.<quest>.line`). */
  line?: LocaleText;
  /** What the victory leads to, on the results screen (`result.<quest>.spoken`). */
  spoken?: LocaleText;
  /** The words and names of its people, by the exact text key (`talk.<folk>.<node>`, `talk.<folk>.<node>.<reply>`, a FolkDef's `name`). */
  talks?: Record<string, LocaleText>;
}

export interface ScenarioChapter {
  quest: QuestDef;
  i18n: QuestLocalization;
  notes?: string;
  /** A campaign's chapter is only played if this holds when its turn comes (else it is passed over): its facts are those of the chapters before, and `won:<quest id>`. */
  when?: Condition;
}

/** How the chapters are played as one campaign, in order, with one kept company. */
export interface CampaignSettings {
  /** The camp and its traders between two chapters. */
  camp: boolean;
  /** Told before the first chapter, and after the last. */
  prologue: LocaleText;
  epilogue: LocaleText;
}

export type PartyPreset = 'fresh' | 'mid' | 'veteran' | 'chapter';

export interface ScenarioPack {
  version: 1;
  id: string;
  title: LocaleText;
  author: string;
  description: LocaleText;
  partyPreset: PartyPreset;
  chapters: ScenarioChapter[];
  /** Absent (an older file): a camp between the chapters, and neither prologue nor epilogue. */
  campaign?: CampaignSettings;
  updatedAt: number;
}

/** Tiles a map may be wide or tall. */
export const MAP_MAX = 256;

/** Tiles a piece of scenery may be wide or deep. */
export const SCENERY_MAX = 12;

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

export const ALL_THEMES: readonly Theme[] = [
  'hall',
  'crypt',
  'library',
  'forge',
  'flooded',
  'shrine',
  'cell',
  'throne',
];

export const ALL_FURNITURE: readonly FurnitureType[] = [
  'table',
  'bookcase',
  'altar',
  'sarcophagus',
  'throne',
  'weapon_rack',
  'alchemy_bench',
  'cage',
  'brazier',
  'pillar',
  'rubble',
  'well',
  'fountain',
  'broken_statue',
  'candelabrum',
  'crate_stack',
];

export const ALL_TRAPS: readonly TrapType[] = ['pit', 'spear', 'glyph'];
export const ALL_PROPS: readonly PropType[] = ['ward_altar', 'shrine'];
export const PAINTABLE_TERRAINS: readonly Exclude<Terrain, 'bridge'>[] = [
  'water',
  'rubble',
  'chasm',
  'embers',
  'dark',
];
