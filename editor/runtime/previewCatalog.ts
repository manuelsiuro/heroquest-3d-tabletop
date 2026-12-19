// Pure specification mapping editor (tool, opts) to the exact 3D model preview descriptor.
// No DOM, React, or Three.js imports so it stays unit-testable in Node.

import {
  HERO_ORDER,
  type ChestKind,
  type FurnitureType,
  type HeroClass,
  type KeyColor,
  type MonsterType,
  type PieceType,
  type PropType,
  type Terrain,
  type TrapType,
} from '../../src/engine/types';
import {
  CHEST_KIND_LABELS,
  DOOR_PRESET_CATALOG,
  FURNITURE_CATALOG,
  KEY_CATALOG,
  MONSTER_CATALOG,
  PIECE_CATALOG,
  PROP_CATALOG,
  TERRAIN_CATALOG,
  TRAP_CATALOG,
} from '../core/catalog';
import type { DoorPreset, ToolId, ToolOptions } from '../core/types';

export const MODEL_PREVIEW_TOOLS: readonly ToolId[] = [
  'door',
  'monster',
  'chest',
  'furniture',
  'trap',
  'prop',
  'terrain',
  'piece',
  'key',
  'start',
  'exit',
  'companion',
];

const MODEL_PREVIEW_SET = new Set<ToolId>(MODEL_PREVIEW_TOOLS);

export function hasModelPreview(tool: ToolId): boolean {
  return MODEL_PREVIEW_SET.has(tool);
}

const HERO_LABELS: Record<HeroClass, string> = {
  sellsword: 'Sellsword',
  runesmith: 'Runesmith',
  ranger: 'Ranger',
  arcanist: 'Arcanist',
};

export type PreviewSpec =
  | { kind: 'door'; preset: DoorPreset; lock: KeyColor; title: string; badge: string }
  | { kind: 'monster'; type: MonsterType; boss: boolean; title: string; badge: string }
  | { kind: 'chest'; chestKind?: ChestKind; title: string; badge: string }
  | { kind: 'furniture'; type: FurnitureType; w: number; h: number; rot: 0 | 1 | 2 | 3; title: string; badge: string }
  | { kind: 'trap'; type: TrapType; title: string; badge: string }
  | { kind: 'prop'; type: PropType; title: string; badge: string }
  | { kind: 'terrain'; type: Exclude<Terrain, 'bridge'>; title: string; badge: string }
  | { kind: 'piece'; type: PieceType; title: string; badge: string }
  | { kind: 'key'; color: KeyColor; title: string; badge: string }
  | { kind: 'start'; hero: HeroClass; slot: 0 | 1 | 2 | 3; title: string; badge: string }
  | { kind: 'exit'; title: string; badge: string }
  | { kind: 'companion'; title: string; badge: string };

export function resolvePreviewSpec(tool: ToolId, opts: ToolOptions): PreviewSpec | null {
  switch (tool) {
    case 'door':
      return {
        kind: 'door',
        preset: opts.doorPreset,
        lock: opts.doorLock,
        title: DOOR_PRESET_CATALOG[opts.doorPreset].label,
        badge: opts.doorPreset === 'locked' ? opts.doorLock : 'door',
      };
    case 'monster': {
      const m = MONSTER_CATALOG[opts.monsterType];
      return {
        kind: 'monster',
        type: opts.monsterType,
        boss: opts.monsterBoss,
        title: m.label,
        badge: opts.monsterBoss ? 'BOSS' : m.deep ? 'DELVE' : `HP ${m.stats.body}`,
      };
    }
    case 'chest':
      return {
        kind: 'chest',
        chestKind: opts.chestKind,
        title: opts.chestKind ? CHEST_KIND_LABELS[opts.chestKind] : 'Standard Chest',
        badge: opts.chestKind ?? 'chest',
      };
    case 'furniture': {
      const f = FURNITURE_CATALOG[opts.furnitureType];
      return {
        kind: 'furniture',
        type: opts.furnitureType,
        w: opts.furnitureW,
        h: opts.furnitureH,
        rot: opts.furnitureRot,
        title: f.label,
        badge: `${opts.furnitureW}×${opts.furnitureH}`,
      };
    }
    case 'trap':
      return {
        kind: 'trap',
        type: opts.trapType,
        title: TRAP_CATALOG[opts.trapType].label,
        badge: opts.trapType,
      };
    case 'prop':
      return {
        kind: 'prop',
        type: opts.propType,
        title: PROP_CATALOG[opts.propType].label,
        badge: opts.propType === 'ward_altar' ? 'altar' : 'shrine',
      };
    case 'terrain':
      return {
        kind: 'terrain',
        type: opts.terrainType,
        title: TERRAIN_CATALOG[opts.terrainType].label,
        badge: `${opts.brushSize}×${opts.brushSize}`,
      };
    case 'piece':
      return {
        kind: 'piece',
        type: opts.pieceType,
        title: PIECE_CATALOG[opts.pieceType].label,
        badge: opts.pieceType,
      };
    case 'key':
      return {
        kind: 'key',
        color: opts.keyColor,
        title: KEY_CATALOG[opts.keyColor].label,
        badge: opts.keyColor,
      };
    case 'start': {
      const hero = HERO_ORDER[opts.startIndex];
      return {
        kind: 'start',
        hero,
        slot: opts.startIndex,
        title: HERO_LABELS[hero],
        badge: `SLOT ${opts.startIndex + 1}`,
      };
    }
    case 'exit':
      return {
        kind: 'exit',
        title: 'Exit Stair',
        badge: 'escape',
      };
    case 'companion':
      return {
        kind: 'companion',
        title: 'Companion / Captive',
        badge: 'npc',
      };
    default:
      return null;
  }
}

export function previewSpecKey(spec: PreviewSpec): string {
  switch (spec.kind) {
    case 'door':
      return `door:${spec.preset}:${spec.lock}`;
    case 'monster':
      return `monster:${spec.type}:${spec.boss ? 1 : 0}`;
    case 'chest':
      return `chest:${spec.chestKind ?? 'plain'}`;
    case 'furniture':
      return `furniture:${spec.type}:${spec.w}x${spec.h}:${spec.rot}`;
    case 'trap':
      return `trap:${spec.type}`;
    case 'prop':
      return `prop:${spec.type}`;
    case 'terrain':
      return `terrain:${spec.type}`;
    case 'piece':
      return `piece:${spec.type}`;
    case 'key':
      return `key:${spec.color}`;
    case 'start':
      return `start:${spec.hero}`;
    case 'exit':
      return 'exit';
    case 'companion':
      return 'companion';
  }
}
