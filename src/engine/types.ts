// Pure data types shared by the engine, the content and the UI.
// Nothing in src/engine may import React, Three.js or the DOM.

import type { CreatureId } from '../content/bestiary/creatures';
import type { Ail, AilState, TraitId } from '../content/bestiary/traits';
import type { HabitatId } from '../content/bestiary/habitats';
import type { BlessingId } from '../content/blessings';
import type { OathId } from '../content/reckoning';
import type { MoveId } from '../content/bosses';
import type { FindId } from '../content/finds/finds';
import type { FindSlot } from '../content/finds/powers';
import type { TraderId } from '../content/traders';
import type { Parts, TrophyId } from '../content/trophies';
import type { HeroFinds } from '../content/finds/sum';
import type { Condition, FolkId } from '../content/world/folk';
import type { TalkNode } from '../content/world/talks';
import type { QuestBonds } from './bonds';

export type Dir = 0 | 1 | 2 | 3; // N E S W
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export const HERO_ORDER = ['sellsword', 'runesmith', 'ranger', 'arcanist'] as const;
export type HeroClass = (typeof HERO_ORDER)[number];

/**
 * The monster kinds. After the Hollow King come those a generated floor is spiced with
 * (content/delve/enemies.ts): three figures of their own, then variants drawn with another kind's
 * figure (`base` in content/monsters.ts). New kinds go at the end.
 */
export const MONSTER_TYPES = [
  'goblin',
  'orc',
  'skeleton',
  'ghoul',
  'hound',
  'cultist',
  'revenant',
  'sentinel',
  'hollow_king',
  'weaver',
  'wraith',
  'hulk',
  'goblin_hexer',
  'orc_crusher',
  'bone_archer',
  'bone_knight',
  'hound_alpha',
] as const;
/** The kinds with rules written one by one. */
export type BaseMonster = (typeof MONSTER_TYPES)[number];
/** Any kind: those, and the catalogue's creatures (content/bestiary). */
export type MonsterType = BaseMonster | CreatureId;

export type School = 'ember' | 'frost' | 'storm' | 'grove';

export type HeroSkillId = 'battle_cry' | 'rune_aegis' | 'pinning_shot' | 'ash_step';

export type SpellId =
  | 'cinder_bolt'
  | 'ember_burst'
  | 'kindle'
  | 'rime_lance'
  | 'frostbind'
  | 'glacial_ward'
  | 'chain_lightning'
  | 'gale'
  | 'tailwind'
  | 'mending_bloom'
  | 'verdant_veil'
  | 'renewal'
  | 'coalfield'
  | 'rallying_blaze'
  | 'frost_wave'
  | 'brittle'
  | 'tempest'
  | 'stormstep'
  | 'bramble_lash'
  | 'purify';

export type SpellTarget = 'foe' | 'ally' | 'self' | 'tile';

export interface SpellDef {
  id: SpellId;
  school: School;
  /** What casting it costs. */
  mana: number;
  target: SpellTarget;
  /** Attack dice rolled against the target's defence. */
  dice?: number;
  /** How far it spreads: round the target tile, or round the caster for a `self` spell (which then needs a foe that near). */
  radius?: number;
  /** Body every foe it reaches loses, without a roll. */
  hurt?: number;
  /** Defence dice its target loses for good (a foe with none left is no target). */
  rend?: number;
  /** The caster leaps to the target tile, at most this far. */
  leap?: number;
  /** Changes the ground of the tiles it spreads over: aimed at any tile with ground to change. */
  ground?: boolean;
  heal?: number;
  /** Frees its target of webs and ailments. */
  cures?: true;
  /** All it does is hold its target: a boss that shakes holds off is no target. */
  holds?: true;
  /** Foe rolls its Mind in dice; any block resists. */
  mindSave?: boolean;
  /** Burns: a skeleton it fells does not rise, and a tile spell's blast sets off the barrels it reaches. */
  fire?: boolean;
  /** Ignores this many of the target's blocks. */
  pierce?: number;
  /** Only an ally who still has a turn may be its target (haste). */
  needsTurn?: boolean;
}

export type Face = 'blade' | 'sun' | 'moon' | 'star';

export type WeaponId = 'short_sword' | 'broadsword' | 'war_axe' | 'crossbow' | 'staff';
export type ArmorId = 'helm' | 'buckler' | 'chain_mail' | 'plate';
/** Consumables any hero may carry on the belt and use as their action. */
export const BELT_ITEMS = ['fire_flask', 'smoke_bomb', 'ember_scroll', 'lantern_oil', 'poultice', 'glare_powder', 'warding_salt', 'cave_flare', 'snare_net', 'bull_tonic', 'mana_vial', 'mana_elixir'] as const;
export type BeltItem = (typeof BELT_ITEMS)[number];
export type ConsumableId = 'draught' | 'holy_water' | 'trap_kit' | BeltItem;
export type ItemId = WeaponId | ArmorId | ConsumableId;

/** A hero wears one trinket (see content/trinkets.ts); its picture is public/items/<id>.webp. */
export const TRINKETS = [
  'wayfarer_buckle',
  'bloodstone',
  'owl_lens',
  'iron_knot',
  'cinder_ring',
  'gamblers_coin',
  'ward_sigil',
  'hunters_fang',
  'lantern_shard',
  'quickdraw_glove',
  'magpie_charm',
  'picklock_ring',
  'herb_pouch',
  'thorn_band',
] as const;
export type TrinketId = (typeof TRINKETS)[number];

/**
 * Valuables: gems, idols and purses found in chests, that a trader pays gold for (VALUABLE_GOLD in
 * content/chests.ts). A hero who falls loses those they carried.
 */
export const VALUABLES = ['garnet', 'moonstone', 'coin_purse', 'jade_idol', 'gilt_chalice', 'star_sapphire'] as const;
export type ValuableId = (typeof VALUABLES)[number];

/**
 * Kinds of chest (a written quest's may have none: a plain one): a small chest, an
 * ornate one (better loot), a locked strongbox (a lock to pick), a trapped chest (looks plain), a
 * heap of loot and a weapon rack to search.
 */
export const CHEST_KINDS = ['small', 'ornate', 'strongbox', 'trapped', 'pile', 'rack'] as const;
export type ChestKind = (typeof CHEST_KINDS)[number];

/** What makes an elite monster stand out (see content/elites.ts). */
export const ELITE_TRAITS = ['burning', 'armoured', 'swift', 'vampiric'] as const;
export type EliteTrait = (typeof ELITE_TRAITS)[number];

/**
 * What a hero may gain on reaching a new level in the Deep Vaults (see content/growth.ts): one more
 * attack die, defence die, Mind or square of movement, or (at some levels) a talent of their class.
 */
export const GROWTH_STATS = ['atk', 'def', 'mind', 'move'] as const;
export type GrowthStat = (typeof GROWTH_STATS)[number];
/** What a level of the campaign may give for good, besides a talent (see content/growth.ts CAMPAIGN). */
export const RISE_STATS = ['body', 'mind', 'move'] as const;
export type RiseStat = (typeof RISE_STATS)[number];
/** Class talents, two paths of four a class (see content/growth.ts TALENT_PATHS). */
export const TALENTS = [
  'blood_rush', 'first_blood', 'hard_edge', 'reaping',
  'iron_hide', 'last_stand', 'vanguard', 'hold_the_line',
  'stoneward', 'field_medic', 'wide_aegis', 'living_wall',
  'rune_breaker', 'grudge', 'cracked_plate', 'aftershock',
  'keen_eye', 'steady_aim', 'needle_point', 'second_arrow',
  'fleetfoot', 'pathfinder', 'barbed_shot', 'hobble',
  'deep_well', 'afterburn', 'cinder_step', 'wildfire',
  'echo', 'ash_robe', 'heavy_words', 'ash_walker',
] as const;
export type TalentId = (typeof TALENTS)[number];
export type Gain = GrowthStat | TalentId;

/** Why a hero gained experience (other features add their own reasons here). */
export type XpReason = 'kill' | 'assist' | 'secret' | 'chest' | 'door' | 'seal' | 'sidequest' | 'dev';

/**
 * A hero's experience in one delve run (the Deep Vaults only; absent everywhere else). It carries from
 * floor to floor of the run and starts again with a new delve.
 */
export interface HeroGrowth {
  /** The run it belongs to (delveRun in content/delve/spec.ts). */
  run: string;
  xp: number;
  /** 1 to MAX_LEVEL. */
  level: number;
  /** The gain chosen at each level from 2 up; fewer than level - 1 while choices wait. */
  picks: Gain[];
}

export interface ItemDef {
  id: ItemId;
  slot: 'weapon' | 'helm' | 'shield' | 'body' | 'consumable';
  price: number;
  atk?: number;
  def?: number;
  move?: number;
  ranged?: number; // ranged attack dice
  reach?: boolean; // can strike diagonally adjacent foes
  twoHanded?: boolean;
  forbidden?: HeroClass[];
}

export const TRAP_TYPES = ['pit', 'spear', 'glyph', 'net', 'gas', 'alarm', 'frost', 'boulder', 'whirl', 'drain', 'lodestone', 'maw', 'ash'] as const;
export type TrapType = (typeof TRAP_TYPES)[number];

export type FurnitureType =
  | 'table'
  | 'bookcase'
  | 'altar'
  | 'sarcophagus'
  | 'throne'
  | 'weapon_rack'
  | 'alchemy_bench'
  | 'cage'
  | 'brazier'
  | 'pillar'
  | 'rubble'
  | 'well'
  /** Something solid for the eye only: its `look` says what. */
  | 'fixture'
  // scattered by the generator
  | 'fountain'
  | 'broken_statue'
  | 'candelabrum'
  | 'crate_stack';

export type Theme = 'crypt' | 'hall' | 'library' | 'forge' | 'flooded' | 'shrine' | 'cell' | 'throne';

/**
 * The outline of a generated room (delve floors): whole tiles inside its bounding box, the rest
 * stays rock, so walls step along tile edges. `pillared` and `ring` keep rock inside too (columns,
 * a solid core). Written quests have none.
 */
export const ROOM_SHAPES = ['rect', 'circle', 'oval', 'hex', 'triangle', 'cross', 'ell', 'ring', 'pillared', 'octagon', 'diamond'] as const;
export type RoomShape = (typeof ROOM_SHAPES)[number];

/**
 * The setting of a whole quest: its stone, light, air and background sound. No effect on the rules
 * (but for its dungeon event cards). Among them a churchyard at night (no ceiling, low broken walls),
 * raw caves with chasms and ledges, a drowned town quarter, a vast collapsing hall; and the open air of
 * the vale (render/biomes.ts `open`): a village, a forest, the high peaks, the streets of a dead city; and
 * of the four other lands (docs/worlds.md), two kinds of ground each.
 */
export const BIOMES = ['gate', 'catacomb', 'mine', 'forge', 'flooded', 'throne', 'graveyard', 'cavern', 'sunken', 'ruin', 'village', 'forest', 'peaks', 'streets', 'shore', 'skerries', 'dunes', 'canyon', 'tundra', 'glacier', 'greendeep', 'mire'] as const;
export type Biome = (typeof BIOMES)[number];
/** Under the open sky: no delve is dug there. */
export const OPEN_AIR = ['village', 'forest', 'peaks', 'streets', 'shore', 'skerries', 'dunes', 'canyon', 'tundra', 'glacier', 'greendeep', 'mire'] as const satisfies readonly Biome[];
export type VaultBiome = Exclude<Biome, (typeof OPEN_AIR)[number]>;

/**
 * Ground with rules. Water and rubble cost 2 movement to enter; a chasm cannot be stood on or
 * crossed (it blocks nothing for sight); embers burn whoever enters (1 damage); a monster on a
 * dark tile is seen only by a hero next to it; a bridge is plain ground over a chasm (a bridge
 * piece's tiles; cut, they turn to chasm). Stored per tile in GameState.terrain as 0 (plain) or
 * 1 + the index in TERRAINS (new terrains go at the end so the codes never change).
 */
export const TERRAINS = ['water', 'rubble', 'chasm', 'embers', 'dark', 'bridge', 'mud', 'ice', 'brambles', 'web', 'bones', 'acid', 'grass', 'oil'] as const;
export type Terrain = (typeof TERRAINS)[number];

/** What a room shows the first time a hero steps in (nothing for 'quiet'). */
export type RoomKind = 'ambush' | 'omen' | 'shrine' | 'cache' | 'reliquary';

export type DreadCause = 'round' | 'search' | 'trap' | 'kindle' | 'seal' | 'oil' | 'shrine' | 'event' | 'kill' | 'bash' | 'rune';
export type HeroDamageCause = 'trap' | 'chest' | 'card' | 'spell' | 'fire' | 'hazard' | 'poison';
export type MonsterDamageCause = 'spell' | 'fire' | 'hazard';
export type SpawnCause = 'card' | 'trigger' | 'boss' | 'tide' | 'event' | 'room' | 'ritual';

/**
 * Things to use in a room. Barrel, lever and statue stand on their tile (nobody else can); a
 * chandelier hangs over its tile; a bridge is a line of tiles over a chasm.
 */
/** Things a hero works once, from next to them (engine/tools.ts; the ladder, as often as wanted). */
export const TOOL_TYPES = ['gong', 'oil_jar', 'mirror', 'spring', 'mana_crystal', 'valve', 'bookstand', 'grindstone', 'beast_pen', 'offering', 'ballista', 'coffin', 'bell_rope', 'ladder'] as const;
export type ToolType = (typeof TOOL_TYPES)[number];
export const PIECE_TYPES = ['barrel', 'chandelier', 'lever', 'statue', 'bridge', 'runestone', 'sconce', ...TOOL_TYPES] as const;
export type PieceType = (typeof PIECE_TYPES)[number];

/**
 * The keys of the Deep Vaults' locked doors, told apart by colour (and by the shape of their bow):
 * one door per colour on a floor. A key lies on the floor, waits in a chest or is carried by a monster.
 */
export const KEY_COLORS = ['iron', 'brass', 'bone'] as const;
export type KeyColor = (typeof KEY_COLORS)[number];

/**
 * Side quests a delve floor may carry (never a written quest): free a prisoner and lead them to
 * the stair, carry a relic off the floor, slay a named champion, light braziers to open a vault.
 * Numbers and names in content/sidequests.ts, rules in engine/sidequest.ts.
 */
export const SIDEQUEST_KINDS = ['rescue', 'relic', 'champion', 'braziers'] as const;
export type SidequestKind = (typeof SIDEQUEST_KINDS)[number];

// ---------------------------------------------------------------- content

/** One side quest of a delve floor. Its marker on the level map is (x, y). */
export interface SidequestDef {
  /** `q<n>`, in the floor's order. */
  id: string;
  kind: SidequestKind;
  /** rescue: the prisoner's cell (the quest's companion); relic: its chest; champion: where it waits; braziers: the vault's chest. */
  x: number;
  y: number;
  /** rescue: who is held there (text `captive.<id>`). */
  captive?: string;
  /** relic: its id (text `relic.<id>`), in the chest at (x, y). */
  relic?: string;
  /** champion: the monster's id, and the elite trait it always has. */
  target?: string;
  trait?: EliteTrait;
  /** braziers: the braziers to light (`f<index>` in the furniture list) and the vault's portcullis (`d<n>`). */
  braziers?: string[];
  vault?: string;
  /** Paid when it is done, as a pile of loot (braziers: the vault's chest is the treasure). */
  gold: number;
  items?: ConsumableId[];
}

export interface DoorDef {
  x: number;
  y: number;
  d: 'N' | 'E' | 'S' | 'W';
  secret?: boolean;
  /** An iron grille: blocks movement but not sight, opened and closed only by its lever. */
  portcullis?: boolean;
  // ---- the Deep Vaults' doors (never on a written quest)
  /** Locked: only the key of this colour opens it (or a hero breaks it down). */
  lock?: KeyColor;
  /** Swollen in its frame: it does not open; a hero must break it down. */
  stuck?: boolean;
  /** Hits that break a locked or stuck door down (default DOORS.lockToughness or stuckToughness). */
  toughness?: number;
  /**
   * Sealed by runes: only its switch opens it (a rune stone, or a hidden sconce for a secret one),
   * and it cannot be broken down. A secret rune door is a hidden passage: searching never finds it.
   */
  rune?: boolean;
  /** A secret door that is an illusory wall: once found, figures walk through it (it never opens or shuts). */
  illusory?: boolean;
  /** A faint sign of a secret door a careful eye can spot: a draught, or cracks in the wall. */
  hint?: 'draught' | 'cracks';
  // ---- what the company did in its land (content/world/echoes.ts)
  /** Stands open from the start; a secret one, known from the start. */
  open?: true;
  known?: true;
  look?: string;
}

export interface MonsterPlacement {
  id?: string;
  type: MonsterType;
  x: number;
  y: number;
  /** i18n key for a unique name, e.g. 'boss.matron'. */
  name?: string;
  boss?: boolean;
  body?: number;
  atk?: number;
  def?: number;
  /** When body drops to this value or below the first time, the boss enters phase 2. */
  phase2At?: number;
  phase2Summon?: MonsterType[];
  /** Phase 2 begins elsewhere: it goes to ground and comes up near this tile. Text: `<name>.lair`. */
  lair?: [number, number];
  /** The boss's move, and the one it changes to in phase 2 (none: its name's or its kind's, content/bosses.ts). */
  move?: MoveId;
  move2?: MoveId;
  /** Carries a key, dropped where it falls (the Deep Vaults). */
  key?: KeyColor;
  /** A written quest's story foe: the same in every game (a boss, a key carrier and one with an id always are). */
  fixed?: true;
  /** Lies in wait: it hunts the company from the first round, seen or not. */
  awake?: true;
  /** On open ground, where there are no rooms: the foes of one band are drawn together (engine/casting.ts). */
  band?: string;
}

export interface ChestDef {
  id?: string;
  x: number;
  y: number;
  gold: number;
  items?: ConsumableId[];
  /** Quest objective item carried by whoever opens it. */
  relic?: string;
  trap?: number;
  /** Holds a key (the Deep Vaults). */
  key?: KeyColor;
  /** The kind of chest (none: a plain one), its valuables, a lock, gear (a rack's cache) or a trinket to choose. */
  kind?: ChestKind;
  valuables?: ValuableId[];
  locked?: boolean;
  gear?: boolean;
  trinket?: boolean;
  /** Finds (content/finds) inside, always the same. */
  finds?: FindId[];
  /** Always holds a find, drawn anew each game (a written quest's other chests may: engine/casting.ts). */
  bounty?: true;
}

/** A trader standing on a quest's map (content/traders.ts). */
export interface TraderDef {
  trader: TraderId;
  x: number;
  y: number;
}

export interface FurnitureDef {
  type: FurnitureType;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** Its back is to the north, east, south or west (0 to 3). */
  rot?: 0 | 1 | 2 | 3;
  /** How it looks: a piece of content/scenery (none: its type's own look). */
  look?: string;
}

/** Something for the eye only, on the floor, on a wall or overhead: nobody notices it but the player. */
export interface DecorDef {
  /** A piece of content/scenery. */
  look: string;
  x: number;
  y: number;
  /** Its back is to the north, east, south or west (0 to 3), as furniture's; on a wall, the wall it hangs on. */
  rot?: 0 | 1 | 2 | 3;
}

export interface TerrainDef {
  type: Terrain;
  x: number;
  y: number;
  w?: number;
  h?: number;
}

export interface TrapDef {
  x: number;
  y: number;
  type: TrapType;
  look?: string;
}

/** A ward altar (sealed by the `seal` objective) or a shrine (appears in a room; praying there heals once). */
export type PropType = 'ward_altar' | 'shrine';

export interface PropDef {
  id: string;
  type: PropType;
  x: number;
  y: number;
}

export interface PieceDef {
  type: PieceType;
  /** The piece's tile (a bridge: its first tile). */
  x: number;
  y: number;
  /** Bridge: every tile it spans (x, y included). */
  tiles?: Array<[number, number]>;
  /** Lever: the id (`d<n>`) of the portcullis door it works; rune stone, sconce: the rune-sealed door it opens. */
  door?: string;
  /** A sconce that is a hidden switch: unseen as such until a hero searches its room. */
  hidden?: boolean;
}

/**
 * `slayEscape`: slaying the target does not win; it starts the collapse (see GameState.collapse)
 * and every living hero must then leave by the exit. Won once no living hero is left on the board
 * and at least one escaped. `hold`: won when that many rounds are over with a hero still standing.
 */
export type Objective =
  | { kind: 'escape' }
  | { kind: 'slay'; target: string }
  | { kind: 'rescue' }
  | { kind: 'retrieve'; relic: string }
  | { kind: 'seal' }
  | { kind: 'slayEscape'; target: string }
  | { kind: 'hold'; rounds: number };

/** Objectives the party completes (or ends, fleeing the collapse) by reaching the quest's exit. */
export const OBJECTIVE_NEEDS_EXIT = {
  escape: true,
  slay: false,
  rescue: true,
  retrieve: true,
  seal: false,
  slayEscape: true,
  hold: false,
} as const satisfies Record<Objective['kind'], boolean>;

/**
 * When a trigger fires: at the start of round n; when `count` altars are sealed; or (`every`) at the
 * start of each round r ≥ from with (r - from) % n === 0 (`from` defaults to n). Only an `every`
 * trigger fires more than once.
 */
export type TriggerWhen = { kind: 'round'; n: number } | { kind: 'sealed'; count: number } | { kind: 'every'; n: number; from?: number };

export interface TriggerDef {
  id: string;
  when: TriggerWhen;
  /** Who comes (`body`, `atk`: instead of its kind's own). */
  spawn: Array<{ type: MonsterType; x: number; y: number; body?: number; atk?: number }>;
  /**
   * The water rises: up to `spread` plain floor tiles next to water flood (never a start tile, the
   * exit, or a tile with furniture, a piece, a chest or an altar on it); then every hero standing in
   * water takes `chill` damage (cause 'hazard').
   */
  flood?: { spread: number; chill?: number };
  /** i18n key of a chronicle line. */
  message?: string;
}

/** A key lying on a tile. */
export interface KeyDef {
  key: KeyColor;
  x: number;
  y: number;
}

/**
 * A quest. A game saved mid-quest refers to its doors (`d<n>`, and by index), traps (`t<n>`),
 * chests and monsters without an id (`c<n>`, `m<n>`), furniture (`f<index>`: kindled braziers) and
 * pieces (`s<n>`) by their place in these lists: once a quest has shipped, add to the end of a list,
 * never reorder or remove an entry.
 */
export interface QuestDef {
  id: string;
  order: number;
  map: string[];
  themes: Record<string, Theme>;
  biome: Biome;
  start: Array<[number, number]>;
  exit?: [number, number];
  doors: DoorDef[];
  monsters: MonsterPlacement[];
  chests: ChestDef[];
  furniture: FurnitureDef[];
  traps: TrapDef[];
  props?: PropDef[];
  /** Terrain rectangles (w, h default 1). */
  terrain?: TerrainDef[];
  /** `figure`: who they are to look at, when it is somebody else than the usual captive. */
  /** `figure`: whose they wear, if not the usual one (content/sidequests.ts). */
  companion?: { x: number; y: number; figure?: FolkId | 'captive' | 'lad' };
  objective: Objective;
  wanderer: MonsterType;
  triggers?: TriggerDef[];
  /** Barrels, chandeliers, levers, statues and bridges (state ids `s<n>`, in this order from 1). */
  pieces?: PieceDef[];
  /** Keys lying on the floor (the Deep Vaults). */
  keys?: KeyDef[];
  /** Coach steps shown in the tutorial. */
  tutorial?: boolean;
  reward: number;
  /** Delve floors: each room's outline, by room letter (absent on written quests). */
  roomShapes?: Record<string, RoomShape>;
  /** Delve floors: their side quests; a written quest: the vault of a puzzle. */
  sidequests?: SidequestDef[];
  /**
   * The habitats whose creatures hold some of its rooms. On a delve floor the generator has placed
   * them; on a written quest every game draws them anew for the monsters that are not `fixed`.
   */
  habitats?: HabitatId[];
  /** How rich and how hard, 0 to 2 (content/depth.ts); a written quest's comes from its order unless it says so. */
  depth?: number;
  /** A find won with the quest: this one, or one drawn anew each game. */
  prize?: FindId | 'random';
  /** A delve floor's rune: in a chest, or won with the floor. */
  rune?: FindId;
  traders?: TraderDef[];
  /** A place of one of the lands (content/world): it is won apart from the campaign's chapters, and its foes harden with its order. */
  world?: true;
  /** No foes, tide nor events: a village. Any hero leaving by the exit takes the company along. */
  peaceful?: true;
  /** People to talk to (content/world/talks.ts). */
  folk?: FolkDef[];
  /** A scenario's own conversations, in place of the lands' own (content/world/talks.ts), by who says them. */
  talks?: Partial<Record<FolkId, TalkNode[]>>;
  /** What stands on its rock tiles, for the eye only: houses, stones, tents (render/scene/outdoors.ts). */
  scenery?: SceneryDef[];
  /** Modelled things for the eye only (content/scenery). */
  decor?: DecorDef[];
}

/** A villager standing on the map: solid, like a trader. */
export interface FolkDef {
  id: FolkId;
  x: number;
  y: number;
  /** i18n key of a name of their own (a scenario's); none: `folk.<id>.name`. */
  name?: string;
  /** Not there until this holds (engine/folk.ts): quests won or things said before, for nothing said on the board may change who stands on it. */
  when?: Condition;
}

export const SCENERY = [
  'cottage', 'inn', 'chapel', 'smithy', 'menhir', 'tent', 'kiln', 'beacon', 'cart', 'cairn',
  // the coast, the waste, the marches, the great wood
  'stilthouse', 'lighthouse', 'hull', 'netrack',
  'claybrick', 'awning', 'obelisk', 'mirror',
  'longhouse', 'icehut', 'bonegate', 'frozenship',
  'roothouse', 'treehouse', 'giantcap', 'idol',
] as const;
export type SceneryKind = (typeof SCENERY)[number];
export interface SceneryDef {
  kind: SceneryKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** The side its door or front looks to (default 'S'). */
  face?: 'N' | 'E' | 'S' | 'W';
}

// ---------------------------------------------------------------- state

export interface Equipment {
  weapon?: WeaponId;
  helm?: boolean;
  shield?: boolean;
  body?: 'chain_mail' | 'plate';
  /** Forged +1 rune on equipped weapon (cleared when replaced/unequipped). */
  weaponRune?: number;
  /** Forged +1 rune on equipped body armour (cleared when replaced/unequipped). */
  armorRune?: number;
  /** Caster's forged arcane focus (+1 attack spell die). */
  focus?: number;
}

/** What a hero carries between quests. */
export interface PartyHero {
  cls: HeroClass;
  gold: number;
  equipment: Equipment;
  draughts: number;
  holyWater: number;
  trapKits: number;
  /** Fire flasks, smoke bombs, ember scrolls and the like. */
  belt: Partial<Record<BeltItem, number>>;
  schools: School[];
  /** Spells carried of a school, where the player changed them (content/spells.ts carriedSpells). */
  spells?: Partial<Record<School, SpellId[]>>;
  /** The one trinket the hero wears. */
  trinket?: TrinketId;
  /** Experience, level and gains in a delve run (Deep Vaults only). */
  growth?: HeroGrowth;
  /** The level reached in the campaign (none: the first). It stays, whatever a delve's levels do (engine/campaign.ts risen). */
  level?: number;
  /** What the campaign's levels gave, choice by choice; and the talents learnt. Both count everywhere. */
  rises?: RiseStat[];
  talents?: TalentId[];
  /** Finds the hero had honed for their hand, and how often (engine/gear.ts). */
  honed?: Partial<Record<FindId, number>>;
  /** Finds, worn and carried (content/finds). */
  finds: HeroFinds;
  /** Valuables carried, to sell to a trader. */
  valuables: ValuableId[];
  /** Grimdark battle wounds (each lowers starting maxBody by 1, up to 2). */
  wounds?: number;
}

export interface HeroTurn {
  rolled: number | null;
  moveLeft: number;
  moveBonus: number;
  acted: boolean;
  done: boolean;
  /** After a kill, for who has one: 0 none, 1 a free strike (or shot) is ready, 2 used this turn. */
  cleave: 0 | 1 | 2;
  /** Ice already carried the hero on this turn. */
  slid?: boolean;
  /** Foes this hero felled this turn. */
  kills: number;
}

export interface HeroState extends PartyHero {
  id: HeroClass;
  x: number;
  y: number;
  body: number;
  maxBody: number;
  mind: number;
  /** Left to cast spells with (the most: engine/mana.ts maxMana). */
  mana: number;
  /** The once-per-quest class skill is spent. */
  usedSkill?: boolean;
  /** The round it comes back in, for an Ash Walker. */
  skillBack?: number;
  turn: HeroTurn;
  kindled: boolean;
  ward: number;
  veil: boolean;
  alive: boolean;
  /** Down but not dead (`alive` is false): the last round in which an ally may help them up. */
  downed?: number;
  /** How often this hero went down in this quest (each fall leaves a round less for help). */
  falls?: number;
  escaped: boolean;
  relic?: string;
  /** The ward sigil already saved this hero in this quest. */
  sigilUsed?: boolean;
  /** Keys carried (the Deep Vaults; they stay on the floor they open). */
  keys?: KeyColor[];
  /** A bull tonic drunk: attack dice added to the hero's next attack. */
  might?: number;
  /** Caught in a gloom weaver's web: the round in which this hero cannot move. */
  webbed?: number;
  /** Ailments a catalogue creature left (content/bestiary/traits.ts): their strength and the rounds left. */
  ails?: Partial<Record<Ail, AilState>>;
  /** The echo talent kept a spell already on this floor. */
  echoed?: boolean;
  /** Last Stand has kept this hero up once. */
  stood?: boolean;
  /** On guard until their next turn (engine/guard.ts): the tile they took the stance on; `struck`: its one blow is spent. */
  guard?: { at: number; struck?: true };
}

/** A boss's move announced ahead. */
export interface Omen {
  /** The round at whose end it lands. */
  due: number;
  /** The tiles it falls on (none for one that follows the heroes). */
  tiles: number[];
  /** The one hero a move that follows them is aimed at. */
  hero?: HeroClass;
  /** Body the boss must still lose for the move to break. */
  left: number;
}

export interface MonsterState {
  id: string;
  type: MonsterType;
  name?: string;
  x: number;
  y: number;
  body: number;
  maxBody: number;
  atk: number;
  def: number;
  mind: number;
  aware: boolean;
  frozen: boolean;
  alive: boolean;
  boss: boolean;
  phase: 1 | 2;
  phase2At?: number;
  phase2Summon?: MonsterType[];
  /** The moves its placement gives it (MonsterPlacement). */
  move?: MoveId;
  move2?: MoveId;
  /** The move it prepares, already announced (engine/traits/omens.ts). */
  omen?: Omen;
  /** A boss that was held: the last round in which it shakes off another hold (engine/hold.ts). */
  steady?: number;
  /** An elite: one more Body and a trait (see content/elites.ts). */
  elite?: EliteTrait;
  /** A skeleton that already rose from its bones once: its next death is final. */
  risen?: boolean;
  /** A beast let out of its pen: it bites whoever is nearest, foe or hero (engine/tools.ts). */
  feral?: true;
  /** Called up by another foe: it leaves no loot. */
  called?: true;
  /** A ghoul hidden by a sarcophagus: unseen and unaware until a hero comes next to it. */
  lurking?: boolean;
  /** A cultist's ritual under way: the round it began. */
  ritual?: number;
  /** Rituals this cultist completed. */
  rites?: number;
  /** A key it carries, dropped where it falls. */
  key?: KeyColor;
  /** A gloom weaver: the round it last cast its web. */
  webAt?: number;
  /** Deep Vaults: the tiers of Body it gained, unmet, as the company's levels rose (engine/growth.ts matchFoes). */
  matched?: number;
  /** A catalogue creature: the round it last used each of its ways, and how often it used up the limited ones. */
  did?: Record<string, number>;
  /** The last round in which it cannot leave its tile (a ranger's pinning shot). */
  pinned?: number;
}

export interface DoorState {
  id: string;
  x: number;
  y: number;
  d: Dir;
  secret: boolean;
  found: boolean;
  open: boolean;
  /** An iron grille (see DoorDef.portcullis). */
  portcullis: boolean;
  // the Deep Vaults' doors (see DoorDef); absent on a written quest's doors
  lock?: KeyColor;
  stuck?: boolean;
  /** Hits still needed to break it down (a locked or stuck door). */
  toughness?: number;
  rune?: boolean;
  illusory?: boolean;
  /** Broken down: open for good. */
  broken?: boolean;
}

export interface PieceState {
  id: string;
  type: PieceType;
  x: number;
  y: number;
  /** Bridge: its tiles (y * w + x). */
  tiles?: number[];
  /** Lever: the portcullis door id; rune stone, sconce: the sealed door id. */
  door?: string;
  /** Lever: pulled (its portcullis is open); rune stone, sconce: used (its door is open); a tool: spent. */
  on?: boolean;
  /** A hidden switch not found yet. */
  hidden?: boolean;
  /** Exploded, fallen, sunk into a chasm or cut: no longer there. */
  gone?: boolean;
}

/** Bones a skeleton left: it rises from them at the start of the next enemy phase. */
export interface BonesState {
  /** The skeleton's monster id. */
  id: string;
  x: number;
  y: number;
}

/** A collapse under way (see GameState.collapse). */
export interface CollapseState {
  /** The round in which the target fell. */
  from: number;
}

/** Trinkets offered to one hero (a fallen boss, a reliquary). */
export interface TrinketOffer {
  hero: HeroClass;
  options: TrinketId[];
  source: 'boss' | 'reliquary';
}

export interface TrapState {
  id: string;
  x: number;
  y: number;
  type: TrapType;
  found: boolean;
  spent: boolean;
}

export interface ChestState {
  id: string;
  x: number;
  y: number;
  gold: number;
  items: ConsumableId[];
  relic?: string;
  trap: number;
  opened: boolean;
  key?: KeyColor;
  /** See ChestDef. */
  kind?: ChestKind;
  valuables?: ValuableId[];
  locked?: boolean;
  gear?: boolean;
  trinket?: boolean;
  finds?: FindId[];
  /** Failed tries at its lock: each makes the next easier. */
  picks?: number;
  /** Its trap was found by a search: opening it is safe. */
  trapFound?: boolean;
}

export interface PropState {
  id: string;
  type: PropType;
  x: number;
  y: number;
  sealed: boolean;
}

export interface CompanionState {
  x: number;
  y: number;
  freed: boolean;
  leader: HeroClass | null;
  escaped: boolean;
}

/** Gold and consumables a slain monster left on its tile; a hero gathers them by stepping there. */
export interface LootState {
  id: string;
  x: number;
  y: number;
  gold: number;
  items: ConsumableId[];
  /** Finds it left (always one from a boss or a named foe). */
  finds?: FindId[];
  trophies?: TrophyId[];
}

/** The trophies of a quest (content/trophies.ts): how many its foes may still leave, how many of those the ordinary ones, and what was picked up. */
export interface HuntState {
  left: number;
  common: number;
  got: Parts;
}

/** Where a side quest stands (the quest's SidequestDef of the same id). */
export interface SidequestState {
  id: string;
  status: 'open' | 'done' | 'failed';
  /** rescue: the prisoner's Body. */
  body?: number;
}

/** A smoke cloud: heroes within Chebyshev distance r of its centre are hidden. */
export interface SmokeState {
  x: number;
  y: number;
  r: number;
  /** The last round it lasts. */
  until: number;
}

export type Phase = 'heroes' | 'enemies' | 'won' | 'lost';

export const DIFFICULTIES = ['story', 'standard', 'grimdark'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DELVE_MUTATORS = ['darker_vaults', 'rising_tide', 'elite_patrols'] as const;
export type DelveMutator = (typeof DELVE_MUTATORS)[number];

/** Something bought or sold: a plain item, a find, a valuable. */
export type Goods = { item: ItemId } | { find: FindId } | { valuable: ValuableId };

/** What a trader sells: once, or as often as asked. */
export interface Offer {
  goods: Goods;
  price: number;
  once?: true;
}

/** A trader on the map: where they stand, and what they still have for sale. */
export interface TraderState extends TraderDef {
  /** `v1`, `v2`… in the quest's order. */
  id: string;
  stock: Offer[];
}

export interface GameState {
  v: 2;
  questId: string;
  round: number;
  phase: Phase;
  rng: number;
  active: HeroClass;
  heroes: HeroState[];
  monsters: MonsterState[];
  doors: DoorState[];
  traps: TrapState[];
  chests: ChestState[];
  props: PropState[];
  companion: CompanionState | null;
  /** 1 where a tile has ever been seen. */
  explored: number[];
  searchedRooms: number[];
  /** Treasure card indices still to draw (into CARDS). */
  deck: number[];
  /** Relics dropped by a fallen hero, picked up by stepping on the tile. */
  dropped: Array<{ x: number; y: number; relic: string }>;
  fired: string[];
  nextId: number;
  /** Loot lying on the board. */
  loot: LootState[];
  /** Consecutive monster deaths that dropped nothing (the next drop is guaranteed after a few). */
  dry: number;
  smoke: SmokeState[];
  /** Ground a spell (or a boss's move) set alight, until the end of round `until`. */
  coals?: Array<{ tiles: number[]; until: number }>;
  /** The Offering Stone's blessing: every hero's ward is at least this, each round. */
  blessed?: number;
  /** Per tile: 0 plain, else 1 + index in TERRAINS. */
  terrain: number[];
  /** The Ash Tide, 0..DREAD.max (see content/dread.ts). */
  dread: number;
  /** Ids of kindled braziers (`f<index>` in the quest's furniture list). */
  kindled: string[];
  /** Dungeon event draw pile: indices into EVENT_CARDS (empty in the tutorial). */
  events: number[];
  /** Tiles marked by a vent rumble: they erupt at the start of this round's enemy phase. */
  vents: number[];
  /** Tiles marked by falling masonry: stones crash down on them at the start of this round's enemy phase. */
  masonry: number[];
  /** The round in which monsters roll one more attack die (a king's voice), or 0. */
  empowered: number;
  /** Room regions a hero has stepped into. */
  entered: number[];
  /** Trinkets waiting for a hero's choice (the `pick` action), or null. */
  offer: TrinketOffer | null;
  /** Barrels, chandeliers, levers, statues and bridges. */
  pieces: PieceState[];
  /** Skeleton bones waiting to rise. */
  bones: BonesState[];
  /** The collapse (a `slayEscape` quest once its target fell): the round it began, or null. */
  collapse: CollapseState | null;
  /** Tiles (y * w + x) marked to fall into the chasm at the start of the next round. */
  cracks: number[];
  /** Keys lying on the floor (only on a floor with locked doors). */
  keys?: KeyDef[];
  /** The side quests of a delve floor or of a chapter's puzzle (absent where there are none). */
  sidequests?: SidequestState[];
  /** Difficulty mode (absent: 'standard'). */
  difficulty?: Difficulty;
  /** Optional Deep Vaults mutators active on this run. */
  mutators?: DelveMutator[];
  /** What rests on the company in this quest (content/blessings.ts). */
  blessing?: BlessingId;
  /** Which Reckoning it is played in, and the oaths kept in it (content/reckoning.ts; absent: the first time, none). */
  cycle?: number;
  oaths?: OathId[];
  /** The kind that wanders in, drawn with the quest's creatures. */
  wanderer: MonsterType;
  /** The habitats holding this game's rooms. */
  habitats: HabitatId[];
  /** The find won with the quest, if any. */
  prize: FindId | null;
  traders: TraderState[];
  /** What the company has said, promised and done in its land (not in the Deep Vaults), and what it came upon because of it. */
  facts?: string[];
  /** What of that is felt on this board, and its puzzles (ids of content/world/echoes.ts): settled as the game begins. */
  echoes?: string[];
  /** What the company's heroes are to each other (engine/bonds.ts; absent: a company that knows of no bonds). */
  bonds?: QuestBonds;
  /** Absent: this quest gives no trophies. */
  hunt?: HuntState;
  /** The watch of the day the company came in (World.watch): the light of an open-air board. */
  hour?: number;
  /** Developer-tool switches (dev server only; never set in normal play). */
  dev?: { invulnerable?: boolean; /** chests were spawned during play: the board must treat them as solid */ chests?: boolean };
}

// ---------------------------------------------------------------- actions & events

export type Action =
  | { a: 'select'; hero: HeroClass }
  | { a: 'roll' }
  | { a: 'move'; x: number; y: number }
  /**
   * With no foe in sight the company walks together, `hero` in front, towards (x, y): known ground,
   * or something to use there. No die: each covers their pace. One leg; if it falls short the round
   * ends, and the same action goes on from there (engine/travel.ts travelGoesOn).
   */
  | { a: 'travel'; hero: HeroClass; x: number; y: number }
  | { a: 'door'; id: string }
  | { a: 'attack'; target: string }
  /** Stand guard until the hero's next turn (the hero's action, and the end of their turn). */
  | { a: 'guard' }
  | { a: 'cast'; spell: SpellId; target?: string; x?: number; y?: number }
  | { a: 'searchTreasure' }
  | { a: 'searchTraps' }
  | { a: 'disarm'; trap: string }
  | { a: 'interact'; id: string }
  | { a: 'drink' }
  | { a: 'holyWater'; target: string }
  | { a: 'use'; item: BeltItem; target?: string; x?: number; y?: number }
  /** Break down a locked or stuck door next to the hero (the hero's action). */
  | { a: 'bash'; id: string }
  /** Wear an offered trinket (null: decline). Costs no action. */
  | { a: 'pick'; trinket: TrinketId | null }
  /** A delve hero spends a level's choice (costs no action). */
  | { a: 'grow'; hero: HeroClass; gain: Gain }
  /** A hero uses their once-per-quest class skill (costs no action). */
  | { a: 'skill'; target?: string; x?: number; y?: number }
  /** Finds: wear one carried, take off a slot, hand one over (these cost no action), use one. */
  | { a: 'wearFind'; hero: HeroClass; find: FindId }
  | { a: 'shedFind'; hero: HeroClass; slot: FindSlot }
  | { a: 'giveFind'; hero: HeroClass; to: HeroClass; find: FindId }
  | { a: 'useFind'; find: FindId; target?: string; x?: number; y?: number }
  /** Trade with a trader next to the hero (costs no action): `offer` is an index into their stock. */
  | { a: 'buy'; hero: HeroClass; trader: string; offer: number }
  | { a: 'sell'; hero: HeroClass; trader: string; goods: Goods }
  /** Answer a villager next to the hero: reply `reply` to what they say at `node` (costs no action). */
  | { a: 'talk'; hero: HeroClass; folk: FolkId; node: string; reply: string }
  /** The company leaves a peaceful place, from wherever it stands. */
  | { a: 'depart' }
  | { a: 'end' };

export type Actor = { kind: 'hero'; id: HeroClass } | { kind: 'monster'; id: string } | { kind: 'companion' };

export type GameEvent =
  | { t: 'select'; hero: HeroClass }
  | { t: 'talk'; hero: HeroClass; folk: FolkId; node: string; reply: string; gold?: number; items?: ConsumableId[] }
  | { t: 'roll'; hero: HeroClass; die: number; base: number; total: number }
  | { t: 'step'; who: Actor; x: number; y: number }
  | { t: 'monsterRoll'; id: string; die: number; total: number }
  | { t: 'door'; hero: HeroClass; id: string }
  | { t: 'spotted'; ids: string[] }
  | { t: 'ambush'; hero: HeroClass; id: string }
  | {
      t: 'attack';
      from: Actor;
      to: Actor;
      ranged: boolean;
      spell?: SpellId;
      atk: Face[];
      def: Face[];
      hits: number;
      blocks: number;
      damage: number;
      /** A hero's critical: it always wounds, and deals CRIT_BONUS more (combat.ts). */
      crit?: boolean;
    }
  | { t: 'guard'; hero: HeroClass }
  /** A foe's step meets a hero on guard; their blow or shot follows (one who Holds the Line may have spent it). */
  | { t: 'guardMeets'; hero: HeroClass; id: string; ranged?: true; stops?: boolean }
  | { t: 'damage'; to: Actor; amount: number; cause: HeroDamageCause }
  | { t: 'heal'; to: HeroClass; amount: number; cause: 'spell' | 'draught' | 'event' | 'trinket' | 'item' | 'talent' }
  /** A hero's death: nobody helped them up in time. `by`: the hero who felled a monster; `streak`: that hero's kills this turn, when 2 or more. */
  | { t: 'death'; who: Actor; by?: HeroClass; streak?: number }
  | { t: 'cast'; hero: HeroClass; spell: SpellId; target?: string; x?: number; y?: number }
  | { t: 'resist'; id: string; spell: SpellId; dice: Face[] }
  | { t: 'mindSave'; hero: HeroClass; cause: 'web' | 'chill' | 'glyph' | 'whispers' | 'boss' | 'grave_mist' | 'hex' | 'gaze'; dice: Face[] }
  | { t: 'skill'; hero: HeroClass; skill: HeroSkillId; target?: string }
  /** A foe is pinned to its tile. */
  | { t: 'pinned'; id: string }
  /** A hero goes down; allies have `rounds` more rounds to help them up. */
  | { t: 'down'; hero: HeroClass; rounds: number }
  /** A downed hero stands again on (x, y), with `body` Body: helped up `by` an ally, or carried out of a won quest. */
  | { t: 'raise'; hero: HeroClass; by?: HeroClass; body: number; x: number; y: number }
  /** `friend`'s bond with `hero` shows (content/bonds.ts): `n` more Body as they help them up, or less lost to the blow just struck. */
  | { t: 'bond'; hero: HeroClass; friend: HeroClass; how: 'raise' | 'ease'; n: number }
  /** The company sets out together behind `hero`. */
  | { t: 'travel'; hero: HeroClass }
  | { t: 'frozen'; id: string }
  | { t: 'thaw'; id: string }
  | { t: 'pushed'; id: string; x: number; y: number }
  | { t: 'buff'; to: HeroClass; buff: 'kindle' | 'ward' | 'veil' | 'haste' | 'might'; amount?: number }
  /** `tiles`: where it strikes besides (a rolling stone's way); `n`: what it does besides (foes woken, mana drunk). */
  | { t: 'trap'; hero: HeroClass; trap: TrapType; damage: number; dice?: Face[]; tiles?: number[]; n?: number }
  /** Bones crack under a hero: the foes it woke. */
  | { t: 'crack'; hero: HeroClass; woke: string[] }
  /** A beast from a pen bites another foe. */
  | { t: 'maul'; id: string; target: string; damage: number }
  /** A hero is moved without walking: a slide on ice, a whirl rune, a lodestone's pull, a ladder. */
  | { t: 'shift'; hero: HeroClass; x: number; y: number; how: 'slide' | 'whirl' | 'pull' | 'climb' }
  /** A hero works a tool of the room: `n` what it gives or does, `tiles` where it strikes or shows, `dice` a ballista's. */
  | { t: 'tool'; hero: HeroClass; id: string; tool: ToolType; n?: number; tiles?: number[]; dice?: Face[] }
  | { t: 'found'; traps: number; secrets: number; hero: HeroClass }
  | { t: 'disarm'; hero: HeroClass; trap: string; kit: boolean }
  | {
      t: 'chest';
      hero: HeroClass;
      id: string;
      gold: number;
      items: ConsumableId[];
      relic?: string;
      trap: number;
      /** Valuables found, gear worn from a rack. */
      valuables?: ValuableId[];
      gear?: ItemId;
    }
  /** A hero tries a strongbox's lock: d6 + bonus against `need`. */
  | { t: 'lockpick'; hero: HeroClass; id: string; die: number; bonus: number; need: number; ok: boolean; key?: KeyColor }
  /** A cave flare lights the ground around (x, y) out to r. */
  | { t: 'flare'; hero: HeroClass; x: number; y: number; r: number }
  | { t: 'card'; hero: HeroClass; card: string; gold?: number; damage?: number; gear?: ItemId; items?: ConsumableId[] }
  | { t: 'pickup'; hero: HeroClass; relic: string }
  | { t: 'drop'; hero: HeroClass; relic: string }
  | { t: 'lead'; hero: HeroClass }
  | { t: 'empty'; hero: HeroClass }
  | { t: 'spawn'; id: string; type: MonsterType; cause: SpawnCause; elite?: EliteTrait }
  | { t: 'message'; key: string }
  /** The company comes upon something it did in its land, or a puzzle's clue (content/world/echoes.ts), as it is seen or felt. */
  | { t: 'echo'; id: string }
  | { t: 'free'; hero: HeroClass }
  | { t: 'seal'; hero: HeroClass; id: string; sealed: number; total: number }
  | { t: 'escape'; who: Actor }
  | { t: 'cleave'; hero: HeroClass }
  | { t: 'bossPhase'; id: string }
  | { t: 'holyWater'; hero: HeroClass; target: string }
  /** Emitted before the item's effects. */
  | { t: 'use'; hero: HeroClass; item: BeltItem; target?: string; x?: number; y?: number }
  /**
   * A slain monster (`from`, a monster id) dropped loot; merged into a pile already there (same id,
   * new totals). `from` is 'event' for a pile a dungeon event left, 'room' for a room's cache.
   * `left`: the trophy this drop added.
   */
  | { t: 'loot'; id: string; x: number; y: number; gold: number; items: ConsumableId[]; from: string; finds?: FindId[]; trophies?: TrophyId[]; left?: TrophyId }
  /** A hero picked loot up; `end` when it was gathered at victory. */
  | { t: 'gather'; hero: HeroClass; id: string; gold: number; items: ConsumableId[]; finds?: FindId[]; trophies?: TrophyId[]; end?: boolean }
  | { t: 'smoke'; x: number; y: number; r: number }
  | { t: 'smokeFade'; x: number; y: number }
  /** Tiles (y*w+x) whose terrain changed to `terrain` (null: plain again). */
  | { t: 'terrain'; tiles: number[]; terrain: Terrain | null }
  /** A monster pushed into a chasm; a `death` follows. */
  | { t: 'fall'; id: string }
  | { t: 'kindle'; hero: HeroClass; id: string }
  | { t: 'dread'; value: number; delta: number; level: number; cause: DreadCause }
  | { t: 'dreadLevel'; level: number; rising: boolean }
  /** A dungeon event card is drawn; its own events follow. */
  | { t: 'dungeon'; card: string }
  | { t: 'cart'; tiles: number[] }
  | { t: 'vents'; tiles: number[] }
  | { t: 'erupt'; tiles: number[] }
  /** Tiles where loose stones will fall when the monsters act (falling masonry). */
  | { t: 'masonry'; tiles: number[] }
  /** The stones fall on the marked tiles (damage follows; the tiles turn to rubble). */
  | { t: 'masonryFall'; tiles: number[] }
  | { t: 'room'; hero: HeroClass; room: number; kind: RoomKind }
  /** An Ash Walker's class skill is ready again. */
  | { t: 'skillBack'; hero: HeroClass }
  | { t: 'pray'; hero: HeroClass; id: string; heal: number; mana?: number; restored?: 'skill' }
  /** A caster gets mana back (what comes with each round is not told). */
  | { t: 'mana'; to: HeroClass; amount: number }
  /** Trinkets offered to a hero; a `pick` event follows the choice. */
  | { t: 'offer'; hero: HeroClass; options: TrinketId[]; source: 'boss' | 'reliquary' }
  | { t: 'pick'; hero: HeroClass; trinket: TrinketId | null }
  /** The ward sigil kept a hero standing at 1 Body (in place of their death). */
  | { t: 'sigil'; hero: HeroClass }
  /** Last Stand: the blow that should have felled the hero left them standing. */
  | { t: 'lastStand'; hero: HeroClass }
  /** A vampiric elite drank `amount` Body back from the blow it dealt. */
  | { t: 'drain'; id: string; amount: number }
  /** A barrel blows up; its blast damage follows. */
  | { t: 'explode'; id: string; x: number; y: number }
  | { t: 'chandelier'; id: string; x: number; y: number }
  | { t: 'lever'; id: string; on: boolean }
  /** A portcullis (door id) rises or falls. */
  | { t: 'gate'; id: string; open: boolean }
  /** A statue pushed to (x, y); `filled`: it sank into the chasm there, now rubble. */
  | { t: 'shove'; id: string; x: number; y: number; filled?: boolean }
  /** A bridge is cut: its tiles turn to chasm (a `terrain` event follows, then any falls). */
  | { t: 'cut'; id: string; tiles: number[] }
  /** A skeleton (monster id) fell and left its bones, which rise next enemy phase. */
  | { t: 'bones'; id: string; x: number; y: number }
  | { t: 'rise'; id: string; x: number; y: number }
  /** A hero stood on the bones when they stirred: crushed for good. */
  | { t: 'crush'; id: string; hero: HeroClass }
  /** A lurking ghoul bursts out next to a hero (its attack follows). */
  | { t: 'lurk'; id: string; hero: HeroClass }
  | { t: 'ritual'; id: string; stage: 'begin' | 'done' | 'broken' }
  /** A gloom weaver (monster id) casts its web over a hero, who cannot move next turn. */
  | { t: 'web'; id: string; hero: HeroClass }
  /** A webbed hero tries to move: the web holds (their roll gives no movement). */
  | { t: 'stuck'; hero: HeroClass }
  /** A hulk's blow throws a hero back to (x, y); `slam`: something was in the way (same tile, a `damage` follows). */
  | { t: 'knock'; id: string; hero: HeroClass; x: number; y: number; slam?: boolean }
  /** A wraith's touch chills a hero: `amount` Mind lost for this quest. */
  | { t: 'chill'; id: string; hero: HeroClass; amount: number }
  // ---- the catalogue's creatures (engine/traits)
  /** An ailment takes hold of a hero: its strength, and the rounds it lasts. */
  | { t: 'ail'; hero: HeroClass; ail: Ail; n: number; rounds: number }
  /** A trait shows itself (its other effects follow as events of their own); `n`: Body healed, gold taken. */
  | { t: 'trait'; id: string; trait: TraitId; hero?: HeroClass; n?: number }
  /** A lord or a named foe uses its signature move; what it does follows. */
  | { t: 'signature'; id: string }
  /** A boss announces a move (`move`: its name's i18n key), loses it (to wounds, or `held`), or lets it fall on nobody. */
  | { t: 'omen'; id: string; stage: 'begin'; move: string }
  | { t: 'omen'; id: string; stage: 'broken'; held?: true }
  | { t: 'omen'; id: string; stage: 'missed' }
  /** A boss held not long ago shakes off a hold. */
  | { t: 'steady'; id: string }
  /** A creature vanishes and appears on (x, y). */
  | { t: 'blink'; id: string; x: number; y: number }
  /** A creature drags a hero to its side. */
  | { t: 'drag'; id: string; hero: HeroClass; x: number; y: number }
  /** A creature roots a hero, who cannot move on their next turn. */
  | { t: 'root'; id: string; hero: HeroClass }
  /** A hero bought from a trader (or, with `sold`, sold to them). `gold`: paid, or received when `sold`; a purchase below zero gave gold back (trade-in worth more). */
  | { t: 'trade'; hero: HeroClass; trader: string; goods: Goods; gold: number; sold?: true }
  // ---- finds (engine/finds)
  | { t: 'findGain'; hero: HeroClass; id: FindId }
  /** Worn (`id`), or the slot emptied. */
  | { t: 'findWear'; hero: HeroClass; id?: FindId; slot: FindSlot }
  | { t: 'findGive'; hero: HeroClass; to: HeroClass; id: FindId }
  | { t: 'findUse'; hero: HeroClass; id: FindId; target?: string; x?: number; y?: number }
  /** Step `i` of the find just used takes effect (shown only; what it does follows as events of their own). */
  | { t: 'findStep'; hero: HeroClass; id: FindId; i: number }
  /** A worn find's power shows in a fight, on foe `foe` if any; what it does follows. */
  | { t: 'findPower'; hero: HeroClass; power: 'sear' | 'stun' | 'spikes' | 'leech' | 'feast'; foe?: string }
  /** A foe loses attack or defence dice for good. */
  | { t: 'findFoe'; id: string; stat: 'atk' | 'def'; n: number }
  /** A find turns the blow that would fell its wearer, or makes it miss. */
  | { t: 'findSave'; hero: HeroClass; id: FindId | null }
  /** The deed of a relic the hero wears is done: its second power wakes. */
  | { t: 'relicWake'; hero: HeroClass; id: FindId }
  /** A hero vanishes and appears on (x, y). */
  | { t: 'warp'; hero: HeroClass; x: number; y: number }
  /** The target of a `slayEscape` quest fell: the place begins to collapse; every hero must reach the exit. */
  | { t: 'collapse' }
  /** Tiles (y*w+x) that crack: they fall into the chasm at the start of the next round. */
  | { t: 'cracks'; tiles: number[] }
  /** The ground fell under a hero, who scrambled to (x, y), nearer the exit (a `damage` follows). */
  | { t: 'tumble'; hero: HeroClass; x: number; y: number }
  /** A hero turned a key in a locked door (a `door` event follows) and the key is spent. */
  | { t: 'unlock'; hero: HeroClass; id: string; key: KeyColor }
  /** A hero threw their weight at a door: `left` hits still to break it; `woke`: monsters the noise woke. */
  | { t: 'bash'; hero: HeroClass; id: string; dice: Face[]; hits: number; left: number; woke: string[] }
  /** The door gave way (open for good). */
  | { t: 'break'; hero: HeroClass; id: string }
  /** A hero took a key: from the floor at (x, y), or from a chest (`chest`: its id). */
  | { t: 'key'; hero: HeroClass; key: KeyColor; x: number; y: number; chest?: string }
  /** A key fell to the floor at (x, y): a monster that carried it fell, or a hero. */
  | { t: 'keyDrop'; key: KeyColor; x: number; y: number }
  /** A hero worked a rune stone or a hidden sconce (piece id); an `unseal` follows. */
  | { t: 'switch'; hero: HeroClass; id: string; door: string }
  /** A rune-sealed door (or a hidden passage) opens. */
  | { t: 'unseal'; id: string }
  /** A delve hero gained experience (`xp`: their total now). */
  | { t: 'xp'; hero: HeroClass; amount: number; reason: XpReason; xp: number }
  /** A delve hero reached a new level: one more Body, and a choice waits (the `grow` action). */
  | { t: 'levelUp'; hero: HeroClass; level: number }
  /** A delve hero chose a level's gain. */
  | { t: 'grow'; hero: HeroClass; gain: Gain; level: number }
  /**
   * A side quest moves on: a brazier lit (`progress`, n of total), done (its reward follows as a
   * pile of loot and a gather) or failed. `hero`: who did it, when one hero did; `xp`: what a done one is worth.
   */
  | { t: 'sidequest'; id: string; kind: SidequestKind; status: 'progress' | 'done' | 'failed'; hero?: HeroClass; n?: number; total?: number; xp?: number }
  | { t: 'phase'; phase: 'heroes' | 'enemies'; round: number }
  | { t: 'won' }
  | { t: 'lost' };

export interface StepResult {
  state: GameState;
  events: GameEvent[];
  /** i18n key explaining why the action was refused. */
  error?: string;
}
