// Pure specification mapping editor (tool, opts, biome) to the exact 3D model preview descriptor.
// No DOM, React, or Three.js imports so it stays unit-testable in Node.

import type { TraderId } from '../../src/content/traders';
import type { FolkId } from '../../src/content/world/folk';
import {
  HERO_ORDER,
  OPEN_AIR,
  type Biome,
  type ChestKind,
  type DoorDef,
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
import { lookName, lookSize, PLACE_CATALOG, placeOf } from '../core/looks';
import type { DoorPreset, PaintTarget, Selection, ToolId, ToolOptions } from '../core/types';

const HERO_LABELS: Record<HeroClass, string> = {
  sellsword: 'Sellsword',
  runesmith: 'Runesmith',
  ranger: 'Ranger',
  arcanist: 'Arcanist',
};

/** What the preview shows, and what it is called. */
export type PreviewSpec = { title: string; badge: string } & (
  | { kind: 'surface'; target: PaintTarget; theme: Theme; biome: Biome }
  | { kind: 'shape'; shape: RoomShape; w: number; h: number; variant: number; theme: Theme; biome: Biome }
  | { kind: 'door'; preset: DoorPreset; lock: KeyColor; look?: string }
  | { kind: 'monster'; type: MonsterType; boss: boolean }
  | { kind: 'chest'; chestKind?: ChestKind }
  | { kind: 'trader'; trader: TraderId }
  | { kind: 'folk'; folk: FolkId }
  | { kind: 'scenery'; def: Required<Pick<SceneryDef, 'kind' | 'w' | 'h' | 'face'>> }
  | { kind: 'furniture'; type: FurnitureType; w: number; h: number; rot: 0 | 1 | 2 | 3; look?: string }
  | { kind: 'decor'; look: string; rot: 0 | 1 | 2 | 3 }
  | { kind: 'trap'; type: TrapType; look?: string }
  | { kind: 'prop'; type: PropType }
  | { kind: 'terrain'; type: Exclude<Terrain, 'bridge'>; brushSize: 1 | 2 | 3; biome: Biome }
  | { kind: 'piece'; type: PieceType }
  | { kind: 'key'; color: KeyColor }
  | { kind: 'start'; hero: HeroClass }
  | { kind: 'exit'; open: boolean }
  | { kind: 'companion' }
);

export const isOpenAir = (biome: Biome): boolean => OPEN_AIR.some((b) => b === biome);

// ---------------------------------------------------------------- one kind of thing each

const roomSpec = (theme: Theme, letter: string, biome: Biome, badge = BIOME_CATALOG[biome].label.toUpperCase()): PreviewSpec => ({
  kind: 'surface', target: 'room', theme, biome, title: `${THEME_CATALOG[theme].label} Room ${letter}`, badge,
});

function paintSpec(tool: 'paint' | 'rect' | 'fill', { paintTarget: target, roomTheme: theme, roomLetter, brushSize }: ToolOptions, biome: Biome): PreviewSpec {
  if (target === 'room') return roomSpec(theme, roomLetter, biome, tool === 'paint' ? `${brushSize}×${brushSize}` : undefined);
  const open = isOpenAir(biome);
  const [name, badge] = { rock: ['Rock', 'ROCK'], corridor: open ? ['Ground', 'OPEN'] : ['Corridor', 'HALL'], path: ['Path', 'PATH'] }[target];
  return { kind: 'surface', target, theme, biome, title: `${name} (${BIOME_CATALOG[biome].label})`, badge };
}

const monsterBadge = (type: MonsterType, boss: boolean, body?: number): string => {
  const { tier, stats } = MONSTER_CATALOG[type];
  return boss ? 'BOSS' : tier ? `TIER ${tier}` : `HP ${body ?? stats.body}`;
};

const monsterSpec = (type: MonsterType, boss: boolean, badge = monsterBadge(type, boss), title = MONSTER_CATALOG[type].label): PreviewSpec => ({ kind: 'monster', type, boss, title, badge });

const chestSpec = (chestKind: ChestKind | undefined, badge: string): PreviewSpec => ({ kind: 'chest', chestKind, title: chestKind ? CHEST_KIND_LABELS[chestKind] : 'Standard Chest', badge });

const traderSpec = (trader: TraderId): PreviewSpec => ({ kind: 'trader', trader, title: TRADER_CATALOG[trader].label, badge: 'trader' });

const folkSpec = (folk: FolkId, title = FOLK_CATALOG[folk].label): PreviewSpec => ({ kind: 'folk', folk, title, badge: 'villager' });

function scenerySpec(s: Pick<SceneryDef, 'kind' | 'w' | 'h' | 'face'>): PreviewSpec {
  const def = { kind: s.kind, w: s.w ?? 1, h: s.h ?? 1, face: s.face ?? 'S' };
  return { kind: 'scenery', def, title: SCENERY_CATALOG[s.kind].label, badge: `${def.w}×${def.h}` };
}

const furnitureSpec = (type: FurnitureType, w: number, h: number, rot: 0 | 1 | 2 | 3, look?: string): PreviewSpec => ({ kind: 'furniture', type, w, h, rot, look, title: lookName(look) ?? FURNITURE_CATALOG[type].label, badge: `${w}×${h}` });

/** A piece of dungeon scenery, as the tool would put it down. */
function lookSpec(look: string, rot: 0 | 1 | 2 | 3): PreviewSpec {
  if (placeOf(look) !== 'solid') return { kind: 'decor', look, rot, title: lookName(look) ?? look, badge: PLACE_CATALOG[placeOf(look)].label };
  const { w, h } = lookSize(look, rot);
  return furnitureSpec('fixture', w, h, rot, look);
}

const trapSpec = (type: TrapType, look?: string): PreviewSpec => ({ kind: 'trap', type, look, title: lookName(look) ?? TRAP_CATALOG[type].label, badge: type });

const propSpec = (type: PropType): PreviewSpec => ({ kind: 'prop', type, title: PROP_CATALOG[type].label, badge: type === 'ward_altar' ? 'altar' : 'shrine' });

const pieceSpec = (type: PieceType): PreviewSpec => ({ kind: 'piece', type, title: PIECE_CATALOG[type].label, badge: type });

const keySpec = (color: KeyColor): PreviewSpec => ({ kind: 'key', color, title: KEY_CATALOG[color].label, badge: color });

const startSpec = (slot: 0 | 1 | 2 | 3): PreviewSpec => ({ kind: 'start', hero: HERO_ORDER[slot], title: HERO_LABELS[HERO_ORDER[slot]], badge: `SLOT ${slot + 1}` });

/** Under the open sky the way out is a finger post. */
const exitSpec = (biome: Biome): PreviewSpec => (isOpenAir(biome) ? { kind: 'exit', open: true, title: 'Finger Post', badge: 'way out' } : { kind: 'exit', open: false, title: 'Exit Stair', badge: 'escape' });

const COMPANION: PreviewSpec = { kind: 'companion', title: 'Companion / Captive', badge: 'npc' };

function doorPreset(d: DoorDef): DoorPreset {
  if (d.rune) return d.secret ? 'runeSecret' : 'rune';
  if (d.illusory) return 'illusory';
  if (d.secret) return 'secret';
  if (d.portcullis) return 'portcullis';
  if (d.lock) return 'locked';
  return d.stuck ? 'stuck' : 'wood';
}

// ---------------------------------------------------------------- what is shown

/** What the tool in hand would make; null for a tool that makes nothing to look at. */
export function resolvePreviewSpec(tool: ToolId, opts: ToolOptions, biome: Biome = 'gate'): PreviewSpec | null {
  switch (tool) {
    case 'paint':
    case 'rect':
    case 'fill':
      return paintSpec(tool, opts, biome);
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
      return { kind: 'door', preset: opts.doorPreset, lock: opts.doorLock, look: opts.doorLook || undefined, title: lookName(opts.doorLook) ?? DOOR_PRESET_CATALOG[opts.doorPreset].label, badge: opts.doorPreset === 'locked' ? opts.doorLock : 'door' };
    case 'monster':
      return monsterSpec(opts.monsterType, opts.monsterBoss);
    case 'chest':
      return chestSpec(opts.chestKind, opts.chestKind ?? 'chest');
    case 'trader':
      return traderSpec(opts.traderType);
    case 'folk':
      return folkSpec(opts.folkId);
    case 'scenery':
      return scenerySpec({ kind: opts.sceneryKind, w: opts.sceneryW, h: opts.sceneryH, face: opts.sceneryFace });
    case 'furniture':
      return furnitureSpec(opts.furnitureType, opts.furnitureW, opts.furnitureH, opts.furnitureRot, opts.furnitureLook || undefined);
    case 'decor':
      return lookSpec(opts.look, opts.lookRot);
    case 'trap':
      return trapSpec(opts.trapType, opts.trapLook || undefined);
    case 'prop':
      return propSpec(opts.propType);
    case 'terrain':
      return { kind: 'terrain', type: opts.terrainType, brushSize: opts.brushSize, biome, title: TERRAIN_CATALOG[opts.terrainType].label, badge: `${opts.brushSize}×${opts.brushSize}` };
    case 'piece':
      return pieceSpec(opts.pieceType);
    case 'key':
      return keySpec(opts.keyColor);
    case 'start':
      return startSpec(opts.startIndex);
    case 'exit':
      return exitSpec(biome);
    case 'companion':
      return COMPANION;
    case 'triggerSpawn':
      return monsterSpec(opts.monsterType, false, 'SPAWN', `${MONSTER_CATALOG[opts.monsterType].label} (Wave)`);
    default:
      return null;
  }
}

/** The object selected; `who` says what the chapter calls a villager. */
export function resolveSelectionPreviewSpec(quest: QuestDef, sel: Selection | null, who?: (folk: FolkId) => string): PreviewSpec | null {
  switch (sel?.kind) {
    case 'room':
      return roomSpec(quest.themes[sel.letter] ?? 'hall', sel.letter, quest.biome);
    case 'door': {
      const d = quest.doors[sel.index];
      if (!d) return null;
      const preset = doorPreset(d);
      return { kind: 'door', preset, lock: d.lock ?? 'iron', look: d.look, title: `${lookName(d.look) ?? DOOR_PRESET_CATALOG[preset].label} (d${sel.index + 1})`, badge: d.lock ?? preset };
    }
    case 'monster': {
      const m = quest.monsters[sel.index];
      return m ? monsterSpec(m.type, Boolean(m.boss), monsterBadge(m.type, Boolean(m.boss), m.body)) : null;
    }
    case 'chest': {
      const c = quest.chests[sel.index];
      return c ? chestSpec(c.kind, c.relic ? 'RELIC' : `${c.gold}g`) : null;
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
      return f ? furnitureSpec(f.type, f.w ?? 1, f.h ?? 1, f.rot ?? 0, f.look) : null;
    }
    case 'decor': {
      const o = quest.decor?.[sel.index];
      return o ? lookSpec(o.look, o.rot ?? 0) : null;
    }
    case 'trap': {
      const t = quest.traps[sel.index];
      return t ? trapSpec(t.type, t.look) : null;
    }
    case 'prop': {
      const p = quest.props?.[sel.index];
      return p ? propSpec(p.type) : null;
    }
    case 'piece': {
      const p = quest.pieces?.[sel.index];
      return p ? pieceSpec(p.type) : null;
    }
    case 'key': {
      const k = quest.keys?.[sel.index];
      return k ? keySpec(k.key) : null;
    }
    case 'start':
      return startSpec(Math.min(3, Math.max(0, sel.index)) as 0 | 1 | 2 | 3);
    case 'exit':
      return exitSpec(quest.biome);
    case 'companion':
      return COMPANION;
    case 'trigger': {
      const tr = quest.triggers?.[sel.index];
      const first = tr?.spawn[0];
      return first ? monsterSpec(first.type, false, 'TRIGGER', `${tr.id} (${MONSTER_CATALOG[first.type].label})`) : null;
    }
    default:
      return null;
  }
}

const looked = (look: string | undefined) => (look ? `:${look}` : '');

/** The same for two specs that show the same model. */
export function previewSpecKey(spec: PreviewSpec): string {
  switch (spec.kind) {
    case 'surface':
      return `surface:${spec.target}:${spec.theme}:${spec.biome}`;
    case 'shape':
      return `shape:${spec.shape}:${spec.w}x${spec.h}:v${spec.variant}:${spec.theme}:${spec.biome}`;
    case 'door':
      return `door:${spec.preset}:${spec.lock}${looked(spec.look)}`;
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
      return `furniture:${spec.type}:${spec.w}x${spec.h}:${spec.rot}${looked(spec.look)}`;
    case 'decor':
      return `decor:${spec.look}:${spec.rot}`;
    case 'trap':
      return `trap:${spec.type}${looked(spec.look)}`;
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
