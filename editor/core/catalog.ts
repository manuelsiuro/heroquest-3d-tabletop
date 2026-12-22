// Static metadata sourced from the game's content tables for palettes, swatches, and labels.

import { ITEMS } from '../../src/content/items';
import { MONSTERS, type MonsterDef } from '../../src/content/monsters';
import { SOLID_PIECE } from '../../src/content/pieces';
import { CAPTIVES, CHAMPIONS, SIDE_RELICS } from '../../src/content/sidequests';
import {
  BELT_ITEMS,
  CHEST_KINDS,
  ELITE_TRAITS,
  KEY_COLORS,
  MONSTER_TYPES,
  PIECE_TYPES,
  ROOM_SHAPES,
  SIDEQUEST_KINDS,
  VALUABLES,
  type Biome,
  type ChestKind,
  type ConsumableId,
  type FurnitureType,
  type KeyColor,
  type BaseMonster,
  type MonsterType,
  type Objective,
  type PieceType,
  type PropType,
  type RoomShape,
  type SidequestKind,
  type Terrain,
  type Theme,
  type TrapType,
} from '../../src/engine/types';
import { BIOME_DEFS } from '../../src/render/biomes';
import type { DoorPreset } from './types';

export interface BiomeMeta {
  id: Biome;
  label: string;
  stone: string;
  trim: string;
  accent: string;
  summary: string;
}

export const BIOME_CATALOG: Record<Biome, BiomeMeta> = {
  gate: { id: 'gate', label: 'Ashgate', stone: BIOME_DEFS.gate.stone, trim: BIOME_DEFS.gate.trim, accent: '#ff9a4a', summary: 'Ruined watchtower & dust' },
  catacomb: { id: 'catacomb', label: 'Catacomb', stone: BIOME_DEFS.catacomb.stone, trim: BIOME_DEFS.catacomb.trim, accent: '#9aa4ae', summary: 'Cold ossuaries & rubble' },
  mine: { id: 'mine', label: 'Mine', stone: BIOME_DEFS.mine.stone, trim: BIOME_DEFS.mine.trim, accent: '#d8a55a', summary: 'Timber props & mine shafts' },
  forge: { id: 'forge', label: 'Forge', stone: BIOME_DEFS.forge.stone, trim: BIOME_DEFS.forge.trim, accent: '#ff6a2a', summary: 'Soot, embers & furnace glow' },
  flooded: { id: 'flooded', label: 'Flooded', stone: BIOME_DEFS.flooded.stone, trim: BIOME_DEFS.flooded.trim, accent: '#56a3b5', summary: 'Mossy halls & standing water' },
  throne: { id: 'throne', label: 'Throne', stone: BIOME_DEFS.throne.stone, trim: BIOME_DEFS.throne.trim, accent: '#e05a3a', summary: 'Marble & royal ash courts' },
  graveyard: { id: 'graveyard', label: 'Graveyard', stone: BIOME_DEFS.graveyard.stone, trim: BIOME_DEFS.graveyard.trim, accent: '#9cb0d4', summary: 'Open night sky & broken walls' },
  cavern: { id: 'cavern', label: 'Cavern', stone: BIOME_DEFS.cavern.stone, trim: BIOME_DEFS.cavern.trim, accent: '#79b8a0', summary: 'Raw rock walls & deep chasms' },
  sunken: { id: 'sunken', label: 'Sunken', stone: BIOME_DEFS.sunken.stone, trim: BIOME_DEFS.sunken.trim, accent: '#4f8da8', summary: 'Drowned quarter & black tide' },
  ruin: { id: 'ruin', label: 'Ruin', stone: BIOME_DEFS.ruin.stone, trim: BIOME_DEFS.ruin.trim, accent: '#c9a66b', summary: 'Monumental collapsing hall' },
};

export interface ThemeMeta {
  id: Theme;
  label: string;
  fill: string;
  stroke: string;
  glyph: string;
}

export const THEME_CATALOG: Record<Theme, ThemeMeta> = {
  hall: { id: 'hall', label: 'Hall', fill: '#352e27', stroke: '#877664', glyph: 'H' },
  crypt: { id: 'crypt', label: 'Crypt', fill: '#272c33', stroke: '#6c7c91', glyph: 'C' },
  library: { id: 'library', label: 'Library', fill: '#332822', stroke: '#a0724d', glyph: 'L' },
  forge: { id: 'forge', label: 'Forge', fill: '#3a221b', stroke: '#cc5d32', glyph: 'F' },
  flooded: { id: 'flooded', label: 'Flooded', fill: '#1f3138', stroke: '#4c8ca1', glyph: 'W' },
  shrine: { id: 'shrine', label: 'Shrine', fill: '#332d1e', stroke: '#c9a653', glyph: 'S' },
  cell: { id: 'cell', label: 'Cell', fill: '#2b2625', stroke: '#7a6966', glyph: 'P' },
  throne: { id: 'throne', label: 'Throne', fill: '#392227', stroke: '#ba4f60', glyph: 'T' },
};

export interface MonsterMeta {
  id: MonsterType;
  label: string;
  short: string;
  color: string;
  deep: boolean;
  stats: MonsterDef;
}

const MONSTER_LABELS: Record<BaseMonster, { label: string; short: string; color: string }> = {
  goblin: { label: 'Goblin', short: 'G', color: '#7ea850' },
  orc: { label: 'Orc', short: 'O', color: '#5b8c47' },
  skeleton: { label: 'Skeleton', short: 'S', color: '#d8d0be' },
  ghoul: { label: 'Ghoul', short: 'Gh', color: '#8f9c88' },
  hound: { label: 'Hound', short: 'H', color: '#b86843' },
  cultist: { label: 'Cultist', short: 'Cu', color: '#a06cd5' },
  revenant: { label: 'Revenant', short: 'Rv', color: '#c4835f' },
  sentinel: { label: 'Sentinel', short: 'Sn', color: '#9ca8b8' },
  hollow_king: { label: 'Hollow King', short: 'K', color: '#ff6e40' },
  weaver: { label: 'Gloom Weaver', short: 'Wv', color: '#7b5cb8' },
  wraith: { label: 'Murk Wraith', short: 'Wr', color: '#61c2c9' },
  hulk: { label: 'Stonehide Hulk', short: 'Hk', color: '#8a8275' },
  goblin_hexer: { label: 'Goblin Hexer', short: 'Hx', color: '#a2c25b' },
  orc_crusher: { label: 'Orc Crusher', short: 'Cr', color: '#45753d' },
  bone_archer: { label: 'Bone Archer', short: 'Ba', color: '#e6dcc8' },
  bone_knight: { label: 'Bone Knight', short: 'Bk', color: '#b9b1a3' },
  hound_alpha: { label: 'Hound Alpha', short: 'Ha', color: '#d95b38' },
};

/** A catalogue creature's label: no written quest holds one, and the pickers list MONSTER_TYPES only. */
const creatureLabel = (id: MonsterType) => ({ label: id.replace(/_/g, ' '), short: id.slice(0, 2), color: '#8d93a1' });

export const MONSTER_CATALOG: Record<MonsterType, MonsterMeta> = Object.fromEntries(
  (Object.keys(MONSTERS) as MonsterType[]).map((id) => [
    id,
    {
      id,
      ...((MONSTER_LABELS as Partial<Record<MonsterType, (typeof MONSTER_LABELS)['goblin']>>)[id] ?? creatureLabel(id)),
      deep: Boolean(MONSTERS[id].deep),
      stats: MONSTERS[id],
    },
  ])
) as Record<MonsterType, MonsterMeta>;

export interface FurnitureMeta {
  id: FurnitureType;
  label: string;
  short: string;
  defaultW: number;
  defaultH: number;
  color: string;
  deep?: boolean;
}

export const FURNITURE_CATALOG: Record<FurnitureType, FurnitureMeta> = {
  table: { id: 'table', label: 'Table', short: 'TBL', defaultW: 2, defaultH: 1, color: '#8a623f' },
  bookcase: { id: 'bookcase', label: 'Bookcase', short: 'BKS', defaultW: 2, defaultH: 1, color: '#754f34' },
  altar: { id: 'altar', label: 'Altar', short: 'ALT', defaultW: 1, defaultH: 1, color: '#9c9284' },
  sarcophagus: { id: 'sarcophagus', label: 'Sarcophagus', short: 'SRC', defaultW: 2, defaultH: 1, color: '#8f9399' },
  throne: { id: 'throne', label: 'Throne', short: 'THR', defaultW: 1, defaultH: 1, color: '#a84f48' },
  weapon_rack: { id: 'weapon_rack', label: 'Weapon Rack', short: 'RCK', defaultW: 2, defaultH: 1, color: '#7d6e60' },
  alchemy_bench: { id: 'alchemy_bench', label: 'Alchemy Bench', short: 'ALC', defaultW: 2, defaultH: 1, color: '#5c8a7a' },
  cage: { id: 'cage', label: 'Cage', short: 'CAG', defaultW: 1, defaultH: 1, color: '#6b6f75' },
  brazier: { id: 'brazier', label: 'Brazier', short: 'BRZ', defaultW: 1, defaultH: 1, color: '#e8833a' },
  pillar: { id: 'pillar', label: 'Pillar', short: 'PIL', defaultW: 1, defaultH: 1, color: '#9c9589' },
  rubble: { id: 'rubble', label: 'Rubble Pile', short: 'RBL', defaultW: 1, defaultH: 1, color: '#756e65' },
  well: { id: 'well', label: 'Well', short: 'WLL', defaultW: 1, defaultH: 1, color: '#5b8294' },
  fountain: { id: 'fountain', label: 'Fountain', short: 'FNT', defaultW: 1, defaultH: 1, color: '#5fa0b8', deep: true },
  broken_statue: { id: 'broken_statue', label: 'Broken Statue', short: 'BST', defaultW: 1, defaultH: 1, color: '#8f897e', deep: true },
  candelabrum: { id: 'candelabrum', label: 'Candelabrum', short: 'CND', defaultW: 1, defaultH: 1, color: '#e0b35e', deep: true },
  crate_stack: { id: 'crate_stack', label: 'Crate Stack', short: 'CRT', defaultW: 1, defaultH: 1, color: '#8c6943', deep: true },
};

export const TERRAIN_CATALOG: Record<Terrain, { label: string; color: string; stroke: string; short: string; desc: string }> = {
  water: { label: 'Water', color: 'rgba(42, 118, 152, 0.58)', stroke: '#62b3d4', short: '~', desc: 'Costs 2 move; chills on flood' },
  rubble: { label: 'Rubble', color: 'rgba(130, 116, 98, 0.52)', stroke: '#a89a85', short: ':', desc: 'Costs 2 move to enter' },
  chasm: { label: 'Chasm', color: 'rgba(6, 5, 7, 0.88)', stroke: '#4a3d4d', short: '_', desc: 'Impassable pit (LoS open)' },
  embers: { label: 'Embers', color: 'rgba(220, 82, 24, 0.52)', stroke: '#ff9042', short: '*', desc: 'Burns for 1 damage on entry' },
  dark: { label: 'Darkness', color: 'rgba(12, 10, 22, 0.72)', stroke: '#695c8a', short: '░', desc: 'Monsters seen only adjacent' },
  bridge: { label: 'Bridge', color: 'rgba(148, 108, 66, 0.72)', stroke: '#c9a66b', short: '=', desc: 'Cuttable span over a chasm' },
};

export const TRAP_CATALOG: Record<TrapType, { label: string; short: string; color: string }> = {
  pit: { label: 'Pit Trap', short: 'PIT', color: '#c4834b' },
  spear: { label: 'Spear Trap', short: 'SPR', color: '#e05a47' },
  glyph: { label: 'Glyph Trap', short: 'GLY', color: '#b48cff' },
};

export const PROP_CATALOG: Record<PropType, { label: string; short: string; color: string }> = {
  ward_altar: { label: 'Ward Altar', short: 'Ω', color: '#78b4ff' },
  shrine: { label: 'Shrine', short: '†', color: '#e8cf80' },
};

export const PIECE_CATALOG: Record<PieceType, { label: string; short: string; color: string; solid: boolean; desc: string }> = {
  barrel: { label: 'Powder Barrel', short: 'B', color: '#d96b38', solid: SOLID_PIECE.barrel, desc: 'Explodes in 1-tile radius' },
  chandelier: { label: 'Chandelier', short: '¤', color: '#f0c464', solid: SOLID_PIECE.chandelier, desc: 'Drops onto cross of tiles' },
  lever: { label: 'Lever', short: '/', color: '#c9a66b', solid: SOLID_PIECE.lever, desc: 'Operates a portcullis (d<n>)' },
  statue: { label: 'Statue', short: '&', color: '#b0a695', solid: SOLID_PIECE.statue, desc: 'Topples into room or rift' },
  bridge: { label: 'Bridge', short: '=', color: '#a87d4e', solid: SOLID_PIECE.bridge, desc: 'Spans chasm tiles (click tiles)' },
  runestone: { label: 'Rune Stone', short: 'ᚱ', color: '#6fd4d4', solid: SOLID_PIECE.runestone, desc: 'Unseals a rune door (Delve)' },
  sconce: { label: 'Sconce', short: 'ı', color: '#e8a258', solid: SOLID_PIECE.sconce, desc: 'Wall switch for rune door (Delve)' },
};

export const KEY_CATALOG: Record<KeyColor, { label: string; color: string; short: string }> = {
  iron: { label: 'Iron Key', color: '#9aa5b2', short: 'I' },
  brass: { label: 'Brass Key', color: '#e3b552', short: 'B' },
  bone: { label: 'Bone Key', color: '#e6dcc8', short: 'N' },
};

export const DOOR_PRESET_CATALOG: Record<DoorPreset, { label: string; color: string; desc: string }> = {
  wood: { label: 'Wooden Door', color: '#b58450', desc: 'Standard doorway' },
  secret: { label: 'Secret Door', color: '#c9a66b', desc: 'Hidden until searched' },
  illusory: { label: 'Illusory Wall', color: '#b48cff', desc: 'Secret walk-through wall (Delve)' },
  portcullis: { label: 'Portcullis', color: '#8fa0b3', desc: 'Iron grille opened by a lever' },
  locked: { label: 'Locked Door', color: '#e3b552', desc: 'Needs matching key or bash (Delve)' },
  stuck: { label: 'Stuck Door', color: '#c47451', desc: 'Must be broken down (Delve)' },
  rune: { label: 'Rune Sealed', color: '#62d4d4', desc: 'Opened by rune stone (Delve)' },
  runeSecret: { label: 'Hidden Passage', color: '#8a9fe8', desc: 'Secret rune door + sconce (Delve)' },
};

export const OBJECTIVE_CATALOG: Record<Objective['kind'], { label: string; desc: string }> = {
  escape: { label: 'Escape', desc: 'Reach the exit stair' },
  slay: { label: 'Slay Boss', desc: 'Slay a named target monster' },
  rescue: { label: 'Rescue', desc: 'Free the companion and reach the exit' },
  retrieve: { label: 'Retrieve Relic', desc: 'Collect a relic chest and reach the exit' },
  seal: { label: 'Seal Altars', desc: 'Seal every ward altar' },
  slayEscape: { label: 'Slay & Escape', desc: 'Slay target, trigger collapse, then flee' },
};

export const CHEST_KIND_LABELS: Record<ChestKind, string> = {
  small: 'Small Chest',
  ornate: 'Ornate Chest',
  strongbox: 'Strongbox (Locked)',
  trapped: 'Trapped Chest',
  pile: 'Loot Pile',
  rack: 'Weapon Rack',
};

export const SIDEQUEST_LABELS: Record<SidequestKind, string> = {
  rescue: 'Rescue Prisoner',
  relic: 'Carry Relic',
  champion: 'Slay Champion',
  braziers: 'Light Braziers',
};

export const CONSUMABLE_IDS: readonly ConsumableId[] = ['draught', 'holy_water', 'trap_kit', ...BELT_ITEMS];

export const consumableLabel = (id: ConsumableId): string =>
  id
    .split('_')
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(' ');

export const consumablePrice = (id: ConsumableId): number => ITEMS[id].price;

export {
  CHEST_KINDS,
  ELITE_TRAITS,
  KEY_COLORS,
  MONSTER_TYPES,
  PIECE_TYPES,
  ROOM_SHAPES,
  SIDEQUEST_KINDS,
  VALUABLES,
  SIDE_RELICS,
  CAPTIVES,
  CHAMPIONS,
};
export type { RoomShape };

export const ROOM_SHAPE_LABELS: Record<RoomShape, string> = {
  rect: 'Rectangle',
  circle: 'Circle',
  oval: 'Oval',
  hex: 'Hexagon',
  triangle: 'Triangle',
  cross: 'Cross',
  ell: 'L-Shape',
  ring: 'Ring',
  pillared: 'Pillared',
  octagon: 'Octagon',
  diamond: 'Diamond',
};
