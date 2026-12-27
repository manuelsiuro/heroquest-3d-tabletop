// Pure specification mapping editor (tool, opts, biome) to the exact 3D model preview descriptor.
// No DOM, React, or Three.js imports so it stays unit-testable in Node.

import type { TraderId } from '../../src/content/traders';
import type { FolkId } from '../../src/content/world/folk';
import {
  HERO_ORDER,
  OPEN_AIR,
  type Biome,
  type ChestKind,
  type FurnitureType,
  type HeroClass,
  type KeyColor,
  type MonsterType,
  type PieceType,
  type PropType,
  type QuestDef,
  type RoomShape,
  type SceneryDef,
  type Terrain,
  type Theme,
  type TrapType,
} from '../../src/engine/types';
import {
  BIOME_CATALOG,
  CHEST_KIND_LABELS,
  DOOR_PRESET_CATALOG,
  FOLK_CATALOG,
  FURNITURE_CATALOG,
  KEY_CATALOG,
  MONSTER_CATALOG,
  PIECE_CATALOG,
  PROP_CATALOG,
  ROOM_SHAPE_LABELS,
  SCENERY_CATALOG,
  TERRAIN_CATALOG,
  THEME_CATALOG,
  TRADER_CATALOG,
  TRAP_CATALOG,
} from '../core/catalog';
import type { DoorPreset, PaintTarget, Selection, ToolId, ToolOptions } from '../core/types';

export const MODEL_PREVIEW_TOOLS: readonly ToolId[] = [
  'paint',
  'rect',
  'shape',
  'fill',
  'door',
  'monster',
  'chest',
  'trader',
  'folk',
  'scenery',
  'furniture',
  'trap',
  'prop',
  'terrain',
  'piece',
  'key',
  'start',
  'exit',
  'companion',
  'triggerSpawn',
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
  | {
      kind: 'surface';
      tool: 'paint' | 'rect' | 'fill';
      target: PaintTarget;
      theme: Theme;
      biome: Biome;
      roomLetter: string;
      title: string;
      badge: string;
    }
  | {
      kind: 'shape';
      shape: RoomShape;
      w: number;
      h: number;
      variant: number;
      theme: Theme;
      biome: Biome;
      title: string;
      badge: string;
    }
  | { kind: 'door'; preset: DoorPreset; lock: KeyColor; title: string; badge: string }
  | { kind: 'monster'; type: MonsterType; boss: boolean; title: string; badge: string }
  | { kind: 'chest'; chestKind?: ChestKind; title: string; badge: string }
  | { kind: 'trader'; trader: TraderId; title: string; badge: string }
  | { kind: 'folk'; folk: FolkId; title: string; badge: string }
  | { kind: 'scenery'; def: Required<Pick<SceneryDef, 'kind' | 'w' | 'h' | 'face'>>; title: string; badge: string }
  | { kind: 'furniture'; type: FurnitureType; w: number; h: number; rot: 0 | 1 | 2 | 3; title: string; badge: string }
  | { kind: 'trap'; type: TrapType; title: string; badge: string }
  | { kind: 'prop'; type: PropType; title: string; badge: string }
  | { kind: 'terrain'; type: Exclude<Terrain, 'bridge'>; brushSize: 1 | 2 | 3; biome: Biome; title: string; badge: string }
  | { kind: 'piece'; type: PieceType; title: string; badge: string }
  | { kind: 'key'; color: KeyColor; title: string; badge: string }
  | { kind: 'start'; hero: HeroClass; slot: 0 | 1 | 2 | 3; title: string; badge: string }
  | { kind: 'exit'; open: boolean; title: string; badge: string }
  | { kind: 'companion'; title: string; badge: string };

const traderSpec = (trader: TraderId): PreviewSpec => ({ kind: 'trader', trader, title: TRADER_CATALOG[trader].label, badge: 'trader' });

const folkSpec = (folk: FolkId, title = FOLK_CATALOG[folk].label): PreviewSpec => ({ kind: 'folk', folk, title, badge: 'villager' });

function scenerySpec(s: Pick<SceneryDef, 'kind' | 'w' | 'h' | 'face'>): PreviewSpec {
  const def = { kind: s.kind, w: s.w ?? 1, h: s.h ?? 1, face: s.face ?? 'S' };
  return { kind: 'scenery', def, title: SCENERY_CATALOG[s.kind].label, badge: `${def.w}×${def.h}` };
}

export const isOpenAir = (biome: Biome): boolean => OPEN_AIR.some((b) => b === biome);

/** Under the open sky the way out is a finger post. */
const exitSpec = (biome: Biome): PreviewSpec => (isOpenAir(biome) ? { kind: 'exit', open: true, title: 'Finger Post', badge: 'way out' } : { kind: 'exit', open: false, title: 'Exit Stair', badge: 'escape' });

export function resolvePreviewSpec(tool: ToolId, opts: ToolOptions, biome: Biome = 'gate'): PreviewSpec | null {
  switch (tool) {
    case 'paint':
    case 'rect':
    case 'fill': {
      const target = opts.paintTarget;
      const title =
        target === 'rock'
          ? `Rock (${BIOME_CATALOG[biome].label})`
          : target === 'corridor'
            ? `${isOpenAir(biome) ? 'Ground' : 'Corridor'} (${BIOME_CATALOG[biome].label})`
            : target === 'path'
              ? `Path (${BIOME_CATALOG[biome].label})`
            : `${THEME_CATALOG[opts.roomTheme].label} Room ${opts.roomLetter}`;
      const badge =
        target === 'rock'
          ? 'ROCK'
          : target === 'corridor'
            ? isOpenAir(biome) ? 'OPEN' : 'HALL'
            : target === 'path'
              ? 'PATH'
            : tool === 'paint'
              ? `${opts.brushSize}×${opts.brushSize}`
              : BIOME_CATALOG[biome].label.toUpperCase();
      return {
        kind: 'surface',
        tool,
        target,
        theme: opts.roomTheme,
        biome,
        roomLetter: opts.roomLetter,
        title,
        badge,
      };
    }
    case 'shape':
      return {
        kind: 'shape',
        shape: opts.shape,
        w: opts.shapeW,
        h: opts.shapeH,
        variant: opts.shapeVariant,
        theme: opts.roomTheme,
        biome,
        title: `${ROOM_SHAPE_LABELS[opts.shape]} (${THEME_CATALOG[opts.roomTheme].label})`,
        badge: `${opts.shapeW}×${opts.shapeH}`,
      };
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
        badge: opts.monsterBoss ? 'BOSS' : m.tier ? `TIER ${m.tier}` : `HP ${m.stats.body}`,
      };
    }
    case 'chest':
      return {
        kind: 'chest',
        chestKind: opts.chestKind,
        title: opts.chestKind ? CHEST_KIND_LABELS[opts.chestKind] : 'Standard Chest',
        badge: opts.chestKind ?? 'chest',
      };
    case 'trader':
      return traderSpec(opts.traderType);
    case 'folk':
      return folkSpec(opts.folkId);
    case 'scenery':
      return scenerySpec({ kind: opts.sceneryKind, w: opts.sceneryW, h: opts.sceneryH, face: opts.sceneryFace });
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
        brushSize: opts.brushSize,
        biome,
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
      return exitSpec(biome);
    case 'companion':
      return {
        kind: 'companion',
        title: 'Companion / Captive',
        badge: 'npc',
      };
    case 'triggerSpawn': {
      const m = MONSTER_CATALOG[opts.monsterType];
      return {
        kind: 'monster',
        type: opts.monsterType,
        boss: false,
        title: `${m.label} (Wave)`,
        badge: 'SPAWN',
      };
    }
    default:
      return null;
  }
}

export function resolveSelectionPreviewSpec(quest: QuestDef, sel: Selection | null, who?: (folk: FolkId) => string): PreviewSpec | null {
  if (!sel || sel.kind === 'none' || sel.kind === 'tile') return null;
  switch (sel.kind) {
    case 'room': {
      const theme = quest.themes[sel.letter] ?? 'hall';
      return {
        kind: 'surface',
        tool: 'fill',
        target: 'room',
        theme,
        biome: quest.biome,
        roomLetter: sel.letter,
        title: `${THEME_CATALOG[theme].label} Room ${sel.letter}`,
        badge: BIOME_CATALOG[quest.biome].label.toUpperCase(),
      };
    }
    case 'door': {
      const d = quest.doors[sel.index];
      if (!d) return null;
      const preset: DoorPreset = d.rune && d.secret
        ? 'runeSecret'
        : d.rune
          ? 'rune'
          : d.illusory
            ? 'illusory'
            : d.secret
              ? 'secret'
              : d.portcullis
                ? 'portcullis'
                : d.lock
                  ? 'locked'
                  : d.stuck
                    ? 'stuck'
                    : 'wood';
      return {
        kind: 'door',
        preset,
        lock: d.lock ?? 'iron',
        title: `${DOOR_PRESET_CATALOG[preset].label} (d${sel.index + 1})`,
        badge: d.lock ?? preset,
      };
    }
    case 'monster': {
      const m = quest.monsters[sel.index];
      if (!m) return null;
      const meta = MONSTER_CATALOG[m.type];
      return {
        kind: 'monster',
        type: m.type,
        boss: Boolean(m.boss),
        title: meta.label,
        badge: m.boss ? 'BOSS' : meta.tier ? `TIER ${meta.tier}` : `HP ${m.body ?? meta.stats.body}`,
      };
    }
    case 'chest': {
      const c = quest.chests[sel.index];
      if (!c) return null;
      return {
        kind: 'chest',
        chestKind: c.kind,
        title: c.kind ? CHEST_KIND_LABELS[c.kind] : 'Standard Chest',
        badge: c.relic ? 'RELIC' : `${c.gold}g`,
      };
    }
    case 'trader': {
      const t = quest.traders?.[sel.index];
      return t ? traderSpec(t.trader) : null;
    }
    case 'folk': {
      const f = quest.folk?.[sel.index];
      return f ? folkSpec(f.id, who?.(f.id)) : null;
    }
    case 'scenery': {
      const s = quest.scenery?.[sel.index];
      return s ? scenerySpec(s) : null;
    }
    case 'furniture': {
      const f = quest.furniture[sel.index];
      if (!f) return null;
      const fw = f.w ?? 1;
      const fh = f.h ?? 1;
      return {
        kind: 'furniture',
        type: f.type,
        w: fw,
        h: fh,
        rot: f.rot ?? 0,
        title: FURNITURE_CATALOG[f.type].label,
        badge: `${fw}×${fh}`,
      };
    }
    case 'trap': {
      const t = quest.traps[sel.index];
      if (!t) return null;
      return {
        kind: 'trap',
        type: t.type,
        title: TRAP_CATALOG[t.type].label,
        badge: t.type,
      };
    }
    case 'prop': {
      const p = quest.props?.[sel.index];
      if (!p) return null;
      return {
        kind: 'prop',
        type: p.type,
        title: PROP_CATALOG[p.type].label,
        badge: p.type === 'ward_altar' ? 'altar' : 'shrine',
      };
    }
    case 'piece': {
      const p = quest.pieces?.[sel.index];
      if (!p) return null;
      return {
        kind: 'piece',
        type: p.type,
        title: PIECE_CATALOG[p.type].label,
        badge: p.type,
      };
    }
    case 'key': {
      const k = quest.keys?.[sel.index];
      if (!k) return null;
      return {
        kind: 'key',
        color: k.key,
        title: KEY_CATALOG[k.key].label,
        badge: k.key,
      };
    }
    case 'start': {
      const slot = Math.min(3, Math.max(0, sel.index)) as 0 | 1 | 2 | 3;
      const hero = HERO_ORDER[slot];
      return {
        kind: 'start',
        hero,
        slot,
        title: HERO_LABELS[hero],
        badge: `SLOT ${slot + 1}`,
      };
    }
    case 'exit':
      return exitSpec(quest.biome);
    case 'companion':
      return { kind: 'companion', title: 'Companion / Captive', badge: 'npc' };
    case 'trigger': {
      const tr = quest.triggers?.[sel.index];
      const first = tr?.spawn[0];
      if (!tr || !first) return null;
      return {
        kind: 'monster',
        type: first.type,
        boss: false,
        title: `${tr.id} (${MONSTER_CATALOG[first.type].label})`,
        badge: 'TRIGGER',
      };
    }
    default:
      return null;
  }
}

export function previewSpecKey(spec: PreviewSpec): string {
  switch (spec.kind) {
    case 'surface':
      return `surface:${spec.target}:${spec.theme}:${spec.biome}`;
    case 'shape':
      return `shape:${spec.shape}:${spec.w}x${spec.h}:v${spec.variant}:${spec.theme}:${spec.biome}`;
    case 'door':
      return `door:${spec.preset}:${spec.lock}`;
    case 'monster':
      return `monster:${spec.type}:${spec.boss ? 1 : 0}`;
    case 'chest':
      return `chest:${spec.chestKind ?? 'plain'}`;
    case 'trader':
      return `trader:${spec.trader}`;
    case 'folk':
      return `folk:${spec.folk}`;
    case 'scenery':
      return `scenery:${spec.def.kind}:${spec.def.w}x${spec.def.h}:${spec.def.face}`;
    case 'furniture':
      return `furniture:${spec.type}:${spec.w}x${spec.h}:${spec.rot}`;
    case 'trap':
      return `trap:${spec.type}`;
    case 'prop':
      return `prop:${spec.type}`;
    case 'terrain':
      return `terrain:${spec.type}:${spec.brushSize}:${spec.biome}`;
    case 'piece':
      return `piece:${spec.type}`;
    case 'key':
      return `key:${spec.color}`;
    case 'start':
      return `start:${spec.hero}`;
    case 'exit':
      return spec.open ? 'waymark' : 'exit';
    case 'companion':
      return 'companion';
  }
}
