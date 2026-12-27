// Static metadata sourced from the game's content tables for palettes, swatches, and labels.

import { HABITATS, HABITAT_IDS, LORD_IDS, NAMED, type Habitat, type HabitatId } from '../../src/content/bestiary/habitats';
import { threatOf } from '../../src/content/bestiary/threat';
import { CATALOGUE } from '../../src/content/catalogue';
import { tierOf, tierWeight } from '../../src/content/bestiary/haunting';
import { questDepth } from '../../src/content/depth';
import { FINDS, FIND_IDS, type FindId } from '../../src/content/finds/finds';
import { slotOf, type FindSlot } from '../../src/content/finds/powers';
import { MONSTERS, type MonsterDef } from '../../src/content/monsters';
import { SOLID_PIECE } from '../../src/content/pieces';
import { CAPTIVES, SIDE_RELICS } from '../../src/content/sidequests';
import { TRADERS, TRADER_IDS, type Trade, type TraderId } from '../../src/content/traders';
import { FOLK_HOME, FOLK_IDS, type FolkId } from '../../src/content/world/folk';
import {
  BELT_ITEMS,
  CHEST_KINDS,
  ELITE_TRAITS,
  KEY_COLORS,
  OPEN_AIR,
  PIECE_TYPES,
  ROOM_SHAPES,
  SIDEQUEST_KINDS,
  VALUABLES,
  type Biome,
  type ChestKind,
  type ConsumableId,
  type FurnitureType,
  type Goods,
  type KeyColor,
  type BaseMonster,
  type MonsterType,
  type Objective,
  type PieceType,
  type PropType,
  type QuestDef,
  type RoomShape,
  type SceneryKind,
  type SidequestKind,
  type Terrain,
  type Theme,
  type TrapType,
} from '../../src/engine/types';
import { BIOME_DEFS } from '../../src/render/biomes';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import type { DoorPreset } from './types';
import type { LocaleText } from '../../src/scenario/pack';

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
  village: { id: 'village', label: 'Village', stone: BIOME_DEFS.village.stone, trim: BIOME_DEFS.village.trim, accent: '#c8b06a', summary: 'Open air: meadow, lanes & houses' },
  forest: { id: 'forest', label: 'Forest', stone: BIOME_DEFS.forest.stone, trim: BIOME_DEFS.forest.trim, accent: '#6f9a55', summary: 'Open air: trees for walls' },
  peaks: { id: 'peaks', label: 'Peaks', stone: BIOME_DEFS.peaks.stone, trim: BIOME_DEFS.peaks.trim, accent: '#b9c8d8', summary: 'Open air: cliffs & snow' },
  streets: { id: 'streets', label: 'Streets', stone: BIOME_DEFS.streets.stone, trim: BIOME_DEFS.streets.trim, accent: '#b8a888', summary: 'Open air: a dead city, broken houses' },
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
  /** The English name: the editor's own language. */
  label: string;
  labelFr: string;
  short: string;
  color: string;
  /** 1 (the first quests) to 5; 0 for a base kind, which has none. */
  tier: number;
  /** Where it lives; none for a base kind, a named foe or a lord. */
  habitat: HabitatId | null;
  rank: 'base' | 'common' | 'named' | 'lord';
  /** How hard one of them is to beat (content/bestiary/threat.ts). */
  threat: number;
  stats: MonsterDef;
  /** What the search box looks in: both names and the id, folded. */
  search: string;
}

const MONSTER_LABELS: Record<BaseMonster, { short: string; color: string }> = {
  goblin: { short: 'G', color: '#7ea850' },
  orc: { short: 'O', color: '#5b8c47' },
  skeleton: { short: 'S', color: '#d8d0be' },
  ghoul: { short: 'Gh', color: '#8f9c88' },
  hound: { short: 'H', color: '#b86843' },
  cultist: { short: 'Cu', color: '#a06cd5' },
  revenant: { short: 'Rv', color: '#c4835f' },
  sentinel: { short: 'Sn', color: '#9ca8b8' },
  hollow_king: { short: 'K', color: '#ff6e40' },
  weaver: { short: 'Wv', color: '#7b5cb8' },
  wraith: { short: 'Wr', color: '#61c2c9' },
  hulk: { short: 'Hk', color: '#8a8275' },
  goblin_hexer: { short: 'Hx', color: '#a2c25b' },
  orc_crusher: { short: 'Cr', color: '#45753d' },
  bone_archer: { short: 'Ba', color: '#e6dcc8' },
  bone_knight: { short: 'Bk', color: '#b9b1a3' },
  hound_alpha: { short: 'Ha', color: '#d95b38' },
};

/** Text as the search boxes compare it: no case, no accents, plain apostrophes. */
const foldText = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/’/g, "'")
    .toLowerCase();

const EN = en as unknown as Record<string, string>;
const FR = fr as unknown as Record<string, string>;
const NAMES = new Map(CATALOGUE.map((e) => [e.id, { en: e.name.en.replace(/'/g, '’'), fr: e.name.fr.replace(/'/g, '’') }]));
const nameOf = (id: string, key: string): LocaleText => NAMES.get(id) ?? { en: EN[key] ?? id, fr: FR[key] ?? id };

export const HABITAT_LABELS = Object.fromEntries(HABITAT_IDS.map((id) => [id, EN[`habitat.${id}`]])) as Record<HabitatId, string>;

const HOME = new Map<string, HabitatId>(HABITAT_IDS.flatMap((h) => (HABITATS[h] as Habitat).kinds.map((k): [string, HabitatId] => [k, h])));
const NAMED_SET = new Set<string>(NAMED);
const LORD_SET = new Set<string>(LORD_IDS);

/** A colour for each habitat (evenly spread hues), violet for named foes, gold for lords. */
const habitatColor = (id: HabitatId): string => `hsl(${Math.round((HABITAT_IDS.indexOf(id) * 360) / HABITAT_IDS.length)}, 42%, 60%)`;

/** "Mudcreek Goblin": MG. */
export const initials = (label: string): string => {
  const words = label.split(/[^A-Za-z]+/).filter(Boolean);
  return words.length > 1 ? words[0][0] + words[words.length - 1][0] : label.slice(0, 2);
};

function monsterMeta(id: MonsterType): MonsterMeta {
  const name = nameOf(id, `monster.${id}`);
  const base = (MONSTER_LABELS as Partial<Record<MonsterType, { short: string; color: string }>>)[id];
  const habitat = HOME.get(id) ?? null;
  const rank = base ? 'base' : LORD_SET.has(id) ? 'lord' : NAMED_SET.has(id) ? 'named' : 'common';
  return {
    id,
    label: name.en,
    labelFr: name.fr,
    short: base?.short ?? initials(name.en),
    color: base?.color ?? (habitat ? habitatColor(habitat) : rank === 'lord' ? '#e8c35a' : '#b48cff'),
    tier: base ? 0 : tierOf(id),
    habitat,
    rank,
    threat: threatOf([{ type: id }]),
    stats: MONSTERS[id],
    search: foldText(`${name.en} ${name.fr} ${id.replace(/_/g, ' ')}`),
  };
}

/** Every kind: the base ones first, then the catalogue's creatures by tier. */
export const MONSTER_LIST: readonly MonsterMeta[] = (Object.keys(MONSTERS) as MonsterType[])
  .map(monsterMeta)
  .sort((a, b) => a.tier - b.tier || (a.tier ? a.threat - b.threat : 0));

export const MONSTER_CATALOG = Object.fromEntries(MONSTER_LIST.map((m) => [m.id, m])) as Record<MonsterType, MonsterMeta>;

export interface MonsterFilter {
  text: string;
  habitat: HabitatId | '';
  /** 1 to 5; 0 for any. */
  tier: number;
  rank: MonsterMeta['rank'] | '';
}

/** Every word typed must be in the name (either language) or the id. */
const matchesText = (search: string, text: string) => foldText(text).split(/\s+/).every((w) => search.includes(w));

export const filterMonsters = (f: MonsterFilter): MonsterMeta[] =>
  MONSTER_LIST.filter(
    (m) => (!f.habitat || m.habitat === f.habitat) && (!f.tier || m.tier === f.tier) && (!f.rank || m.rank === f.rank) && matchesText(m.search, f.text)
  );

// ---------------------------------------------------------------- habitats

/** The kinds of a habitat a quest of this depth may draw. */
const kindsAt = (id: HabitatId, depth: number) => (HABITATS[id] as Habitat).kinds.filter((k) => tierWeight(tierOf(k), depth) >= 1).length;

export interface HabitatFit {
  id: HabitatId;
  label: string;
  /** Whether it belongs in the quest's setting (the throne hall takes any). */
  biome: boolean;
  /** How many of its kinds are of the right strength for the quest's depth, out of all of them. */
  kinds: number;
  total: number;
}

/** Under the open sky no floor is dug, so the habitats name no such setting: those the vale's own places and ambushes there take their foes from. */
const OPEN_HOMES: Record<(typeof OPEN_AIR)[number], readonly HabitatId[]> = {
  village: ['warrens', 'orcholds', 'wilds'],
  forest: ['warrens', 'orcholds', 'wilds'],
  peaks: ['wilds', 'giants', 'warrens'],
  streets: ['crypts', 'tombs', 'orcholds'],
};

/** Below this many kinds of the right strength a habitat has too little to draw from (the generator's own rule). */
export const HABITAT_MIN_KINDS = 3;

/** How every habitat suits a quest, the best ones first. */
export function habitatFits(q: Pick<QuestDef, 'id' | 'order' | 'depth' | 'biome'>): HabitatFit[] {
  const depth = questDepth(q);
  const score = (f: HabitatFit) => (f.biome ? 2 : 0) + (f.kinds >= HABITAT_MIN_KINDS ? 1 : 0);
  return HABITAT_IDS.map((id): HabitatFit => {
    const h: Habitat = HABITATS[id];
    return { id, label: HABITAT_LABELS[id], biome: q.biome === 'throne' || (OPEN_HOMES as Partial<Record<Biome, readonly HabitatId[]>>)[q.biome]?.includes(id) || (h.biomes as readonly Biome[]).includes(q.biome), kinds: kindsAt(id, depth), total: h.kinds.length };
  }).sort((a, b) => score(b) - score(a));
}

// ---------------------------------------------------------------- finds

export type FindCategory = FindSlot | 'use';

export const FIND_CATEGORY_LABELS: Record<FindCategory, string> = {
  weapon: 'Weapon',
  armour: 'Armour',
  offhand: 'Other hand',
  garb: 'Clothing',
  ring: 'Ring',
  amulet: 'Amulet',
  talisman: 'Talisman',
  gem: 'Gem',
  rune: 'Rune',
  use: 'To use',
};

export interface FindMeta {
  id: FindId;
  label: string;
  labelFr: string;
  tier: number;
  category: FindCategory;
  search: string;
}

export const FIND_LIST: readonly FindMeta[] = FIND_IDS.map((id): FindMeta => {
  const name = nameOf(id, id);
  return {
    id,
    label: name.en,
    labelFr: name.fr,
    tier: tierOf(id),
    category: slotOf(FINDS[id]) ?? 'use',
    search: foldText(`${name.en} ${name.fr} ${id.replace(/_/g, ' ')}`),
  };
}).sort((a, b) => a.tier - b.tier || a.label.localeCompare(b.label));

export const FIND_CATALOG = Object.fromEntries(FIND_LIST.map((f) => [f.id, f])) as Record<FindId, FindMeta>;

export const filterFinds = (text: string, category: FindCategory | '', tier: number): FindMeta[] =>
  FIND_LIST.filter((f) => (!category || f.category === category) && (!tier || f.tier === tier) && matchesText(f.search, text));

// ---------------------------------------------------------------- traders

export interface TraderMeta {
  id: TraderId;
  label: string;
  short: string;
  color: string;
}

export const TRADER_CATALOG: Record<TraderId, TraderMeta> = {
  smith: { id: 'smith', label: 'Smith', short: 'Sm', color: '#c98a4b' },
  apothecary: { id: 'apothecary', label: 'Apothecary', short: 'Ap', color: '#6fb58a' },
  jeweller: { id: 'jeweller', label: 'Jeweller', short: 'Jw', color: '#7fb0e6' },
  scribe: { id: 'scribe', label: 'Scribe', short: 'Sc', color: '#b79be0' },
  peddler: { id: 'peddler', label: 'Peddler', short: 'Pe', color: '#d9c07a' },
};

const TRADE_LABELS: Record<Trade, string> = {
  arms: 'weapons, armour and clothing',
  remedies: 'potions and throwables',
  jewels: 'rings, amulets, talismans and gems',
  arcana: 'staves, wands, orbs and scrolls',
};

/** What a trader deals in, in one line. */
export const traderDeals = (id: TraderId): string => {
  const { trades } = TRADERS[id];
  const goods = trades.length === Object.keys(TRADE_LABELS).length ? 'a little of everything' : trades.map((t) => TRADE_LABELS[t]).join(', ');
  return `Deals in ${goods}.`;
};

/** An offer's or a chest's thing, by name. */
export function goodsLabel(g: Goods): string {
  if ('find' in g) return FIND_CATALOG[g.find].label;
  return EN[`${'item' in g ? `item.${g.item}` : `valuable.${g.valuable}`}.name`] ?? '?';
}

// ---------------------------------------------------------------- villagers & scenery

export interface FolkMeta {
  id: FolkId;
  label: string;
  title: string;
  /** Where the game's own quests have them. */
  home: string;
  short: string;
  color: string;
}

const FOLK_COLORS = ['#c9a66b', '#e0955a', '#b8b0d8', '#9cbf7a', '#a8806a', '#e8c35a', '#7fb0e6', '#8f9c88', '#d9c07a', '#b79be0'] as const;

export const FOLK_CATALOG = Object.fromEntries(
  FOLK_IDS.map((id, i): [FolkId, FolkMeta] => {
    const label = EN[`folk.${id}.name`];
    return [id, { id, label, title: EN[`folk.${id}.title`], home: FOLK_HOME[id] === 'alderwick' ? 'Alderwick' : 'Lastlight', short: initials(label), color: FOLK_COLORS[i] }];
  })
) as Record<FolkId, FolkMeta>;

export interface SceneryMeta {
  id: SceneryKind;
  label: string;
  short: string;
  color: string;
  desc: string;
  /** Its usual plot, and the smallest it is made for: along its front, and deep. */
  size: [number, number];
  min: [number, number];
}

export const SCENERY_CATALOG: Record<SceneryKind, SceneryMeta> = {
  cottage: { id: 'cottage', label: 'Cottage', short: 'CTG', color: '#b8925a', desc: 'Daub walls, a thatched roof and a smoking chimney', size: [3, 3], min: [2, 2] },
  inn: { id: 'inn', label: 'Inn', short: 'INN', color: '#d09a4e', desc: 'Two floors, a sign over the door, casks and a bench', size: [5, 3], min: [4, 2] },
  chapel: { id: 'chapel', label: 'Chapel', short: 'CHP', color: '#a9a69c', desc: 'Stone under slate, with a bell over the front', size: [4, 4], min: [3, 3] },
  smithy: { id: 'smithy', label: 'Smithy', short: 'SMY', color: '#cc6d3e', desc: 'An open forge that lights the ground before it', size: [4, 3], min: [3, 3] },
  menhir: { id: 'menhir', label: 'Standing Stone', short: 'STN', color: '#8d9484', desc: 'A tall mossy stone', size: [1, 1], min: [1, 1] },
  tent: { id: 'tent', label: 'Tent', short: 'TNT', color: '#b8a878', desc: 'Patched canvas on a pole', size: [2, 2], min: [2, 2] },
  kiln: { id: 'kiln', label: 'Charcoal Kiln', short: 'KLN', color: '#8f6a4a', desc: 'An earth mound, smoking and glowing at its mouth', size: [2, 2], min: [2, 2] },
  beacon: { id: 'beacon', label: 'Beacon', short: 'BCN', color: '#9c9589', desc: 'A round stone tower with an iron basket', size: [2, 2], min: [2, 2] },
  cart: { id: 'cart', label: 'Cart', short: 'CRT', color: '#96734a', desc: 'Two wheels and a load of sacks', size: [1, 1], min: [1, 1] },
  cairn: { id: 'cairn', label: 'Cairn', short: 'CRN', color: '#8a8478', desc: 'A heap of flat stones', size: [1, 1], min: [1, 1] },
};

export interface FurnitureMeta {
  id: FurnitureType;
  label: string;
  short: string;
  defaultW: number;
  defaultH: number;
  color: string;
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
  fountain: { id: 'fountain', label: 'Fountain', short: 'FNT', defaultW: 1, defaultH: 1, color: '#5fa0b8' },
  broken_statue: { id: 'broken_statue', label: 'Broken Statue', short: 'BST', defaultW: 1, defaultH: 1, color: '#8f897e' },
  candelabrum: { id: 'candelabrum', label: 'Candelabrum', short: 'CND', defaultW: 1, defaultH: 1, color: '#e0b35e' },
  crate_stack: { id: 'crate_stack', label: 'Crate Stack', short: 'CRT', defaultW: 1, defaultH: 1, color: '#8c6943' },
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
  runestone: { label: 'Rune Stone', short: 'ᚱ', color: '#6fd4d4', solid: SOLID_PIECE.runestone, desc: 'Unseals a rune door' },
  sconce: { label: 'Sconce', short: 'ı', color: '#e8a258', solid: SOLID_PIECE.sconce, desc: 'Wall switch for rune door' },
};

export const KEY_CATALOG: Record<KeyColor, { label: string; color: string; short: string }> = {
  iron: { label: 'Iron Key', color: '#9aa5b2', short: 'I' },
  brass: { label: 'Brass Key', color: '#e3b552', short: 'B' },
  bone: { label: 'Bone Key', color: '#e6dcc8', short: 'N' },
};

export const DOOR_PRESET_CATALOG: Record<DoorPreset, { label: string; color: string; desc: string }> = {
  wood: { label: 'Wooden Door', color: '#b58450', desc: 'Standard doorway' },
  secret: { label: 'Secret Door', color: '#c9a66b', desc: 'Hidden until searched' },
  illusory: { label: 'Illusory Wall', color: '#b48cff', desc: 'Secret walk-through wall' },
  portcullis: { label: 'Portcullis', color: '#8fa0b3', desc: 'Iron grille opened by a lever' },
  locked: { label: 'Locked Door', color: '#e3b552', desc: 'Needs matching key or bash' },
  stuck: { label: 'Stuck Door', color: '#c47451', desc: 'Must be broken down' },
  rune: { label: 'Rune Sealed', color: '#62d4d4', desc: 'Opened by rune stone' },
  runeSecret: { label: 'Hidden Passage', color: '#8a9fe8', desc: 'Secret rune door + sconce' },
};

export const OBJECTIVE_CATALOG: Record<Objective['kind'], { label: string; desc: string }> = {
  escape: { label: 'Escape', desc: 'Reach the exit stair' },
  slay: { label: 'Slay Boss', desc: 'Slay a named target monster' },
  rescue: { label: 'Rescue', desc: 'Free the companion and reach the exit' },
  retrieve: { label: 'Retrieve Relic', desc: 'Collect a relic chest and reach the exit' },
  seal: { label: 'Seal Altars', desc: 'Seal every ward altar' },
  slayEscape: { label: 'Slay & Escape', desc: 'Slay target, trigger collapse, then flee' },
  hold: { label: 'Hold Out', desc: 'Last a number of rounds (triggers bring the foes)' },
};

export const CHEST_KIND_LABELS: Record<ChestKind, string> = {
  small: 'Small Chest',
  ornate: 'Ornate Chest',
  strongbox: 'Strongbox (Locked)',
  trapped: 'Trapped Chest',
  pile: 'Loot Pile',
  rack: 'Weapon Rack Cache',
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


export {
  CHEST_KINDS,
  ELITE_TRAITS,
  KEY_COLORS,
  PIECE_TYPES,
  ROOM_SHAPES,
  SIDEQUEST_KINDS,
  VALUABLES,
  SIDE_RELICS,
  CAPTIVES,
  HABITAT_IDS,
  TRADER_IDS,
  FOLK_IDS,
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
