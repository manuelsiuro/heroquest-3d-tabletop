// Static metadata sourced from the game's content tables for palettes, swatches, and labels.

import { HABITATS, HABITAT_IDS, LORD_IDS, NAMED, type Habitat, type HabitatId } from '../../src/content/bestiary/habitats';
import { threatOf } from '../../src/content/bestiary/threat';
import { CATALOGUE } from '../../src/content/catalogue';
import { tierOf, tierWeight } from '../../src/content/bestiary/haunting';
import { questDepth } from '../../src/content/depth';
import { FINDS, FIND_IDS, type FindId } from '../../src/content/finds/finds';
import { isRelic } from '../../src/content/finds/legends';
import { slotOf, type FindSlot } from '../../src/content/finds/powers';
import { setOf } from '../../src/content/finds/sets';
import { MONSTERS, type MonsterDef } from '../../src/content/monsters';
import { TRADERS, type Trade, type TraderId } from '../../src/content/traders';
import { FOLK_HOME, FOLK_IDS, type FolkId } from '../../src/content/world/folk';
import type { RegionId } from '../../src/content/world/region';
import { regionOf } from '../../src/content/world/regions';
import {
  BELT_ITEMS,
  OPEN_AIR,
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
import { EN, FR } from './gameText';
import { byLand, LAND_LABELS, type LandGroup } from './lands';
import type { DoorPreset } from './types';
import type { LocaleText } from '../../src/scenario/pack';

export interface BiomeMeta {
  label: string;
  stone: string;
  accent: string;
  summary: string;
}

export const BIOME_CATALOG: Record<Biome, BiomeMeta> = {
  gate: { label: 'Ashgate', stone: BIOME_DEFS.gate.stone, accent: '#ff9a4a', summary: 'Ruined watchtower & dust' },
  catacomb: { label: 'Catacomb', stone: BIOME_DEFS.catacomb.stone, accent: '#9aa4ae', summary: 'Cold ossuaries & rubble' },
  mine: { label: 'Mine', stone: BIOME_DEFS.mine.stone, accent: '#d8a55a', summary: 'Timber props & mine shafts' },
  forge: { label: 'Forge', stone: BIOME_DEFS.forge.stone, accent: '#ff6a2a', summary: 'Soot, embers & furnace glow' },
  flooded: { label: 'Flooded', stone: BIOME_DEFS.flooded.stone, accent: '#56a3b5', summary: 'Mossy halls & standing water' },
  throne: { label: 'Throne', stone: BIOME_DEFS.throne.stone, accent: '#e05a3a', summary: 'Marble & royal ash courts' },
  graveyard: { label: 'Graveyard', stone: BIOME_DEFS.graveyard.stone, accent: '#9cb0d4', summary: 'Open night sky & broken walls' },
  cavern: { label: 'Cavern', stone: BIOME_DEFS.cavern.stone, accent: '#79b8a0', summary: 'Raw rock walls & deep chasms' },
  sunken: { label: 'Sunken', stone: BIOME_DEFS.sunken.stone, accent: '#4f8da8', summary: 'Drowned quarter & black tide' },
  ruin: { label: 'Ruin', stone: BIOME_DEFS.ruin.stone, accent: '#c9a66b', summary: 'Monumental collapsing hall' },
  village: { label: 'Village', stone: BIOME_DEFS.village.stone, accent: '#c8b06a', summary: 'Open air: meadow, lanes & houses' },
  forest: { label: 'Forest', stone: BIOME_DEFS.forest.stone, accent: '#6f9a55', summary: 'Open air: trees for walls' },
  peaks: { label: 'Peaks', stone: BIOME_DEFS.peaks.stone, accent: '#b9c8d8', summary: 'Open air: cliffs & snow' },
  streets: { label: 'Streets', stone: BIOME_DEFS.streets.stone, accent: '#b8a888', summary: 'Open air: a dead city, broken houses' },
  shore: { label: 'Shore', stone: BIOME_DEFS.shore.stone, accent: '#7fc4bd', summary: 'Open air: sand, dunes, tide pools & old hulls' },
  skerries: { label: 'Skerries', stone: BIOME_DEFS.skerries.stone, accent: '#8fb4c4', summary: 'Open air: black rock, weed & surf' },
  dunes: { label: 'Dunes', stone: BIOME_DEFS.dunes.stone, accent: '#f0c26a', summary: 'Open air: golden sand & half-buried stones' },
  canyon: { label: 'Canyon', stone: BIOME_DEFS.canyon.stone, accent: '#e0805a', summary: 'Open air: red rock walls & dry riverbeds' },
  tundra: { label: 'Tundra', stone: BIOME_DEFS.tundra.stone, accent: '#dfe8f0', summary: 'Open air: snow, stones & wind-bent pines' },
  glacier: { label: 'Glacier', stone: BIOME_DEFS.glacier.stone, accent: '#8fd4f2', summary: 'Open air: blue ice & crevasses' },
  greendeep: { label: 'Greendeep', stone: BIOME_DEFS.greendeep.stone, accent: '#7cc06a', summary: 'Open air: giant roots, ferns & stepped stone' },
  mire: { label: 'Mire', stone: BIOME_DEFS.mire.stone, accent: '#5fd0c0', summary: 'Open air: black water, lily pads & glowing fungi' },
};

export interface ThemeMeta {
  label: string;
  fill: string;
  stroke: string;
}

export const THEME_CATALOG: Record<Theme, ThemeMeta> = {
  hall: { label: 'Hall', fill: '#352e27', stroke: '#877664' },
  crypt: { label: 'Crypt', fill: '#272c33', stroke: '#6c7c91' },
  library: { label: 'Library', fill: '#332822', stroke: '#a0724d' },
  forge: { label: 'Forge', fill: '#3a221b', stroke: '#cc5d32' },
  flooded: { label: 'Flooded', fill: '#1f3138', stroke: '#4c8ca1' },
  shrine: { label: 'Shrine', fill: '#332d1e', stroke: '#c9a653' },
  cell: { label: 'Cell', fill: '#2b2625', stroke: '#7a6966' },
  throne: { label: 'Throne', fill: '#392227', stroke: '#ba4f60' },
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

/** Under the open sky no floor is dug, so the habitats name no such setting: those the lands' own places and ambushes there take their foes from, or most of them. */
const OPEN_HOMES: Record<(typeof OPEN_AIR)[number], readonly HabitatId[]> = {
  village: ['warrens', 'orcholds', 'wilds'],
  forest: ['warrens', 'orcholds', 'wilds'],
  peaks: ['wilds', 'giants', 'warrens'],
  streets: ['crypts', 'tombs', 'orcholds'],
  shore: ['shoals', 'warrens', 'crypts'],
  skerries: ['shoals', 'crypts', 'wilds'],
  dunes: ['tombs', 'wilds', 'serpents'],
  canyon: ['wilds', 'serpents', 'warrens'],
  tundra: ['giants', 'lair', 'warrens'],
  glacier: ['lair', 'giants', 'crypts'],
  greendeep: ['wilds', 'webs', 'warrens'],
  mire: ['swamp', 'slimes', 'webs'],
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
  /** A relic, which lies in one quest and is never found twice (content/finds/legends.ts); the set it is a piece of. */
  relic: boolean;
  set: string;
  search: string;
}

export const FIND_LIST: readonly FindMeta[] = FIND_IDS.map((id): FindMeta => {
  const name = nameOf(id, id);
  const relic = isRelic(id);
  const inSet = setOf(id);
  const set = inSet ? EN[`set.${inSet}.name`] : '';
  return {
    id,
    label: name.en,
    labelFr: name.fr,
    tier: tierOf(id),
    relic,
    set,
    category: slotOf(FINDS[id]) ?? 'use',
    search: foldText(`${name.en} ${name.fr} ${id.replace(/_/g, ' ')} ${relic ? 'relic' : ''} ${set}`),
  };
}).sort((a, b) => a.tier - b.tier || a.label.localeCompare(b.label));

export const FIND_CATALOG = Object.fromEntries(FIND_LIST.map((f) => [f.id, f])) as Record<FindId, FindMeta>;

export const filterFinds = (text: string, category: FindCategory | '', tier: number): FindMeta[] =>
  FIND_LIST.filter((f) => (!category || f.category === category) && (!tier || f.tier === tier) && matchesText(f.search, text));

// ---------------------------------------------------------------- traders

export interface TraderMeta {
  label: string;
  short: string;
  color: string;
}

export const TRADER_CATALOG: Record<TraderId, TraderMeta> = {
  smith: { label: 'Smith', short: 'Sm', color: '#c98a4b' },
  apothecary: { label: 'Apothecary', short: 'Ap', color: '#6fb58a' },
  jeweller: { label: 'Jeweller', short: 'Jw', color: '#7fb0e6' },
  scribe: { label: 'Scribe', short: 'Sc', color: '#b79be0' },
  peddler: { label: 'Peddler', short: 'Pe', color: '#d9c07a' },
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
  label: string;
  title: string;
  /** Where the game's own quests have them. */
  land: RegionId;
  home: string;
  short: string;
  color: string;
  /** What the search box looks in: name, trade, village and land. */
  search: string;
}

/** The people's colours in turn: neighbours in a village are easily told apart. */
const folkColor = (i: number): string => `hsl(${(i * 137) % 360}, 45%, 66%)`;

export const FOLK_CATALOG = Object.fromEntries(
  FOLK_IDS.map((id, i): [FolkId, FolkMeta] => {
    const label = EN[`folk.${id}.name`];
    const title = EN[`folk.${id}.title`];
    const home = EN[`place.${FOLK_HOME[id]}.name`];
    const land = regionOf(FOLK_HOME[id]).id;
    return [id, { label, title, land, home, short: initials(label), color: folkColor(i), search: foldText(`${label} ${FR[`folk.${id}.name`]} ${title} ${home} ${LAND_LABELS[land]} ${id}`) }];
  })
) as Record<FolkId, FolkMeta>;

/** The people whose name, trade, village or land has every word typed, village by village. */
export function folkGroups(text = '', among: readonly FolkId[] = FOLK_IDS): Array<LandGroup<FolkId>> {
  const found = among.filter((id) => matchesText(FOLK_CATALOG[id].search, text));
  const homes = [...new Set(found.map((id) => FOLK_HOME[id]))];
  return byLand(homes, (home) => regionOf(home).id).flatMap(({ land, label, items }) =>
    items.map((home) => ({ land, label: `${label} · ${EN[`place.${home}.name`]}`, items: found.filter((id) => FOLK_HOME[id] === home) }))
  );
}

export interface SceneryMeta {
  label: string;
  short: string;
  color: string;
  desc: string;
  /** Whose land it is made for: it stands in any. */
  land: RegionId;
  /** Its usual plot, and the smallest it is made for: along its front, and deep. */
  size: [number, number];
  min: [number, number];
}

export const SCENERY_CATALOG: Record<SceneryKind, SceneryMeta> = {
  cottage: { label: 'Cottage', short: 'CTG', color: '#b8925a', desc: 'Daub walls, a thatched roof and a smoking chimney', land: 'vale', size: [3, 3], min: [2, 2] },
  inn: { label: 'Inn', short: 'INN', color: '#d09a4e', desc: 'Two floors, a sign over the door, casks and a bench', land: 'vale', size: [5, 3], min: [4, 2] },
  chapel: { label: 'Chapel', short: 'CHP', color: '#a9a69c', desc: 'Stone under slate, with a bell over the front', land: 'vale', size: [4, 4], min: [3, 3] },
  smithy: { label: 'Smithy', short: 'SMY', color: '#cc6d3e', desc: 'An open forge that lights the ground before it', land: 'vale', size: [4, 3], min: [3, 3] },
  menhir: { label: 'Standing Stone', short: 'STN', color: '#8d9484', desc: 'A tall mossy stone', land: 'vale', size: [1, 1], min: [1, 1] },
  tent: { label: 'Tent', short: 'TNT', color: '#b8a878', desc: 'Patched canvas on a pole', land: 'vale', size: [2, 2], min: [2, 2] },
  kiln: { label: 'Charcoal Kiln', short: 'KLN', color: '#8f6a4a', desc: 'An earth mound, smoking and glowing at its mouth', land: 'vale', size: [2, 2], min: [2, 2] },
  beacon: { label: 'Beacon', short: 'BCN', color: '#9c9589', desc: 'A round stone tower with an iron basket', land: 'vale', size: [2, 2], min: [2, 2] },
  cart: { label: 'Cart', short: 'CRT', color: '#96734a', desc: 'Two wheels and a load of sacks', land: 'vale', size: [1, 1], min: [1, 1] },
  cairn: { label: 'Cairn', short: 'CRN', color: '#8a8478', desc: 'A heap of flat stones', land: 'vale', size: [1, 1], min: [1, 1] },
  stilthouse: { label: 'Stilt House', short: 'STH', color: '#7f9aa0', desc: 'Grey boards on posts, clear of the tide, with steps down to the sand', land: 'coast', size: [3, 3], min: [3, 2] },
  lighthouse: { label: 'Lighthouse', short: 'LTH', color: '#d8d4c8', desc: 'A round white tower with a lantern room', land: 'coast', size: [3, 3], min: [3, 3] },
  hull: { label: 'Wrecked Hull', short: 'HUL', color: '#7a6450', desc: 'A ship on its side, its ribs showing', land: 'coast', size: [3, 2], min: [3, 2] },
  netrack: { label: 'Net Rack', short: 'NET', color: '#9a8c6a', desc: 'Poles hung with nets to dry', land: 'coast', size: [2, 2], min: [2, 1] },
  claybrick: { label: 'Clay House', short: 'CLY', color: '#d0a070', desc: 'Leaning mud walls, a flat roof and a blue door', land: 'dunes', size: [3, 3], min: [3, 2] },
  awning: { label: 'Awning', short: 'AWN', color: '#c86a4a', desc: 'Striped cloth on poles, with wares laid out in its shade', land: 'dunes', size: [2, 2], min: [2, 2] },
  obelisk: { label: 'Obelisk', short: 'OBL', color: '#c8a878', desc: 'A stone needle cut with signs', land: 'dunes', size: [1, 1], min: [1, 1] },
  mirror: { label: 'Great Mirror', short: 'MIR', color: '#f0dc9a', desc: 'A polished disc on a stand, tilted to the sun', land: 'dunes', size: [1, 1], min: [1, 1] },
  longhouse: { label: 'Longhouse', short: 'LNG', color: '#8a7360', desc: 'Log walls under a snowy roof, with carved beams', land: 'rime', size: [5, 3], min: [4, 3] },
  icehut: { label: 'Ice Hut', short: 'ICE', color: '#c4e2f0', desc: 'Rings of cut snow round a small fire', land: 'rime', size: [2, 2], min: [2, 2] },
  bonegate: { label: 'Bone Gate', short: 'BNG', color: '#e2d8c0', desc: 'Two great tusks that meet over a way, with a skull between', land: 'rime', size: [1, 1], min: [1, 1] },
  frozenship: { label: 'Frozen Ship', short: 'FRZ', color: '#93b4c8', desc: 'A longship lifted by the ice that holds it', land: 'rime', size: [5, 2], min: [4, 2] },
  roothouse: { label: 'Root House', short: 'RTH', color: '#7c9a5a', desc: 'A round door between the roots of a stump, moss for a roof', land: 'deep', size: [4, 3], min: [3, 3] },
  treehouse: { label: 'Tree House', short: 'TRH', color: '#5f8a4e', desc: 'A hut on a round floor up a trunk, with steps winding to it', land: 'deep', size: [3, 3], min: [2, 2] },
  giantcap: { label: 'Giant Mushroom', short: 'CAP', color: '#5fc0c8', desc: 'A cap as wide as a room, that glows underneath', land: 'deep', size: [2, 2], min: [1, 1] },
  idol: { label: 'Idol', short: 'IDL', color: '#8d9a80', desc: 'A broad stone face under moss, with candles before it', land: 'deep', size: [2, 2], min: [1, 1] },
};

export interface FurnitureMeta {
  label: string;
  short: string;
  defaultW: number;
  defaultH: number;
  color: string;
}

export const FURNITURE_CATALOG: Record<FurnitureType, FurnitureMeta> = {
  table: { label: 'Table', short: 'TBL', defaultW: 2, defaultH: 1, color: '#8a623f' },
  bookcase: { label: 'Bookcase', short: 'BKS', defaultW: 2, defaultH: 1, color: '#754f34' },
  altar: { label: 'Altar', short: 'ALT', defaultW: 1, defaultH: 1, color: '#9c9284' },
  sarcophagus: { label: 'Sarcophagus', short: 'SRC', defaultW: 2, defaultH: 1, color: '#8f9399' },
  throne: { label: 'Throne', short: 'THR', defaultW: 1, defaultH: 1, color: '#a84f48' },
  weapon_rack: { label: 'Weapon Rack', short: 'RCK', defaultW: 2, defaultH: 1, color: '#7d6e60' },
  alchemy_bench: { label: 'Alchemy Bench', short: 'ALC', defaultW: 2, defaultH: 1, color: '#5c8a7a' },
  cage: { label: 'Cage', short: 'CAG', defaultW: 1, defaultH: 1, color: '#6b6f75' },
  brazier: { label: 'Brazier', short: 'BRZ', defaultW: 1, defaultH: 1, color: '#e8833a' },
  pillar: { label: 'Pillar', short: 'PIL', defaultW: 1, defaultH: 1, color: '#9c9589' },
  rubble: { label: 'Rubble Pile', short: 'RBL', defaultW: 1, defaultH: 1, color: '#756e65' },
  well: { label: 'Well', short: 'WLL', defaultW: 1, defaultH: 1, color: '#5b8294' },
  fountain: { label: 'Fountain', short: 'FNT', defaultW: 1, defaultH: 1, color: '#5fa0b8' },
  broken_statue: { label: 'Broken Statue', short: 'BST', defaultW: 1, defaultH: 1, color: '#8f897e' },
  candelabrum: { label: 'Candelabrum', short: 'CND', defaultW: 1, defaultH: 1, color: '#e0b35e' },
  crate_stack: { label: 'Crate Stack', short: 'CRT', defaultW: 1, defaultH: 1, color: '#8c6943' },
  fixture: { label: 'Scenery', short: 'SCN', defaultW: 1, defaultH: 1, color: '#a58d6f' },
};

export const TERRAIN_CATALOG: Record<Terrain, { label: string; color: string; stroke: string; short: string; desc: string }> = {
  water: { label: 'Water', color: 'rgba(42, 118, 152, 0.58)', stroke: '#62b3d4', short: '~', desc: 'Costs 2 move; chills on flood' },
  rubble: { label: 'Rubble', color: 'rgba(130, 116, 98, 0.52)', stroke: '#a89a85', short: ':', desc: 'Costs 2 move to enter' },
  chasm: { label: 'Chasm', color: 'rgba(6, 5, 7, 0.88)', stroke: '#4a3d4d', short: '_', desc: 'Impassable pit (LoS open)' },
  embers: { label: 'Embers', color: 'rgba(220, 82, 24, 0.52)', stroke: '#ff9042', short: '*', desc: 'Burns for 1 damage on entry' },
  dark: { label: 'Darkness', color: 'rgba(12, 10, 22, 0.72)', stroke: '#695c8a', short: '░', desc: 'Monsters seen only adjacent' },
  bridge: { label: 'Bridge', color: 'rgba(148, 108, 66, 0.72)', stroke: '#c9a66b', short: '=', desc: 'Cuttable span over a chasm' },
  mud: { label: 'Mud', color: 'rgba(92, 62, 36, 0.66)', stroke: '#a57a4c', short: 'm', desc: 'Costs 2 move to enter' },
  ice: { label: 'Ice', color: 'rgba(150, 200, 226, 0.5)', stroke: '#c4ecff', short: 'i', desc: 'A hero who stops or turns slides 1 tile on' },
  brambles: { label: 'Brambles', color: 'rgba(84, 66, 34, 0.62)', stroke: '#a68d4c', short: 'x', desc: 'Ends the move; fire clears it' },
  web: { label: 'Web', color: 'rgba(214, 216, 210, 0.34)', stroke: '#eef0ea', short: 'w', desc: 'Ends the move, then tears; fire clears it' },
  bones: { label: 'Bones', color: 'rgba(198, 184, 148, 0.42)', stroke: '#e0d2a8', short: 'n', desc: 'A hero’s step wakes foes within 4' },
  acid: { label: 'Acid', color: 'rgba(96, 200, 44, 0.52)', stroke: '#a8f26a', short: 'a', desc: '1 damage on entry; foes keep off' },
  grass: { label: 'Tall Grass', color: 'rgba(96, 118, 50, 0.52)', stroke: '#b2c86a', short: 'g', desc: 'Monsters seen only adjacent; fire clears it' },
  oil: { label: 'Oil', color: 'rgba(24, 18, 30, 0.8)', stroke: '#8a6cae', short: 'o', desc: 'Plain, until fire: 2 damage and embers' },
};

export const TRAP_CATALOG: Record<TrapType, { label: string; short: string; color: string }> = {
  pit: { label: 'Pit Trap', short: 'PIT', color: '#c4834b' },
  spear: { label: 'Spear Trap', short: 'SPR', color: '#e05a47' },
  glyph: { label: 'Glyph Trap', short: 'GLY', color: '#b48cff' },
  net: { label: 'Falling Net', short: 'NET', color: '#c2a56c' },
  gas: { label: 'Poison Vent', short: 'GAS', color: '#7fc25a' },
  alarm: { label: 'Alarm Bells', short: 'BEL', color: '#e8c25a' },
  frost: { label: 'Frost Rune', short: 'FRO', color: '#8fd0f2' },
  boulder: { label: 'Rolling Stone', short: 'BLD', color: '#a89a85' },
  whirl: { label: 'Whirl Rune', short: 'WHL', color: '#9a8cff' },
  drain: { label: 'Hungry Rune', short: 'DRN', color: '#cf7ae0' },
  lodestone: { label: 'Lodestone Plate', short: 'LOD', color: '#7f97b8' },
  maw: { label: 'Snapping Floor', short: 'MAW', color: '#d0785a' },
  ash: { label: 'Ash Spout', short: 'ASH', color: '#9a928a' },
};

export const PROP_CATALOG: Record<PropType, { label: string; short: string; color: string }> = {
  ward_altar: { label: 'Ward Altar', short: 'Ω', color: '#78b4ff' },
  shrine: { label: 'Shrine', short: '†', color: '#e8cf80' },
};

export const PIECE_CATALOG: Record<PieceType, { label: string; short: string; color: string; desc: string }> = {
  barrel: { label: 'Powder Barrel', short: 'B', color: '#d96b38', desc: 'Explodes in 1-tile radius' },
  chandelier: { label: 'Chandelier', short: '¤', color: '#f0c464', desc: 'Drops onto cross of tiles' },
  lever: { label: 'Lever', short: '/', color: '#c9a66b', desc: 'Operates a portcullis (d<n>)' },
  statue: { label: 'Statue', short: '&', color: '#b0a695', desc: 'Topples into room or rift' },
  bridge: { label: 'Bridge', short: '=', color: '#a87d4e', desc: 'Spans chasm tiles (click tiles)' },
  runestone: { label: 'Rune Stone', short: 'ᚱ', color: '#6fd4d4', desc: 'Unseals a rune door' },
  sconce: { label: 'Sconce', short: 'ı', color: '#e8a258', desc: 'Wall switch for rune door' },
  gong: { label: 'Bronze Gong', short: 'Go', color: '#d8a84a', desc: 'Wakes foes within 10; they lose a turn' },
  oil_jar: { label: 'Oil Jar', short: 'Oi', color: '#8a6cae', desc: 'Spills oil over 4 tiles' },
  mirror: { label: 'Turning Mirror', short: 'Mi', color: '#cfe2ea', desc: 'Shows the nearest unseen room' },
  spring: { label: 'Clear Spring', short: 'Sp', color: '#6ec8e0', desc: 'Heals one hero 2, once' },
  mana_crystal: { label: 'Humming Crystal', short: 'Cr', color: '#8c9cff', desc: 'Gives 3 mana, once' },
  valve: { label: 'Steam Valve', short: 'Va', color: '#c78a5a', desc: '2 damage down its longest line (4)' },
  bookstand: { label: 'Forbidden Book', short: 'Bk', color: '#a86ac0', desc: 'Shows the map within 9; tide +2' },
  grindstone: { label: 'Whetstone', short: 'Wh', color: '#a9a49a', desc: 'One more die on the next attack' },
  beast_pen: { label: 'Beast Pen', short: 'Pe', color: '#b8653a', desc: 'Lets out a hound that bites whoever is nearest' },
  offering: { label: 'Offering Stone', short: 'Of', color: '#e6cf80', desc: '50 gold: ward 1 for all, all quest long' },
  ballista: { label: 'Loaded Ballista', short: 'Ba', color: '#b98a54', desc: '4 dice down a line of 8, away from the hero' },
  coffin: { label: 'Rattling Coffin', short: 'Co', color: '#8f7a68', desc: '40 gold, or a skeleton' },
  bell_rope: { label: 'Bell Rope', short: 'Be', color: '#d8c08a', desc: 'The undead lose their next turn' },
  ladder: { label: 'Rope Ladder', short: 'La', color: '#c8a878', desc: 'Joins the other ladder: place two' },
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
