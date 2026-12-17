// Pure data types shared by the engine, the content and the UI.
// Nothing in src/engine may import React, Three.js or the DOM.

export type Dir = 0 | 1 | 2 | 3; // N E S W
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export type HeroClass = 'sellsword' | 'runesmith' | 'ranger' | 'arcanist';
export const HERO_ORDER: HeroClass[] = ['sellsword', 'runesmith', 'ranger', 'arcanist'];

export type MonsterType =
  | 'goblin'
  | 'orc'
  | 'skeleton'
  | 'ghoul'
  | 'hound'
  | 'cultist'
  | 'revenant'
  | 'sentinel'
  | 'hollow_king';

export type School = 'ember' | 'frost' | 'storm' | 'grove';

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
  | 'renewal';

export type SpellTarget = 'foe' | 'ally' | 'self' | 'tile';

export interface SpellDef {
  id: SpellId;
  school: School;
  target: SpellTarget;
  /** Attack dice rolled against the target's defence. */
  dice?: number;
  /** Dice rolled against each foe within `radius` of the target tile. */
  radius?: number;
  heal?: number;
  /** Foe rolls its Mind in dice; any block resists. */
  mindSave?: boolean;
}

export type Face = 'blade' | 'sun' | 'moon' | 'star';

export type WeaponId = 'short_sword' | 'broadsword' | 'war_axe' | 'crossbow' | 'staff';
export type ArmorId = 'helm' | 'buckler' | 'chain_mail' | 'plate';
/** Consumables any hero may carry on the belt and use as their action. */
export type BeltItem = 'fire_flask' | 'smoke_bomb' | 'ember_scroll' | 'lantern_oil';
export const BELT_ITEMS: BeltItem[] = ['fire_flask', 'smoke_bomb', 'ember_scroll', 'lantern_oil'];
export type ConsumableId = 'draught' | 'holy_water' | 'trap_kit' | BeltItem;
export type ItemId = WeaponId | ArmorId | ConsumableId;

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

export type TrapType = 'pit' | 'spear' | 'glyph';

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
  | 'well';

export type Theme = 'crypt' | 'hall' | 'library' | 'forge' | 'flooded' | 'shrine' | 'cell' | 'throne';

/** The setting of a whole quest: its stone, light, air and background sound. No effect on the rules. */
export type Biome = 'gate' | 'catacomb' | 'mine' | 'forge' | 'flooded' | 'throne';
export const BIOMES: Biome[] = ['gate', 'catacomb', 'mine', 'forge', 'flooded', 'throne'];

/**
 * Ground with rules. Water and rubble cost 2 movement to enter; a chasm cannot be stood on or
 * crossed (it blocks nothing for sight); embers burn whoever enters (1 damage); a monster on a
 * dark tile is seen only by a hero next to it. Stored per tile in GameState.terrain as
 * 0 (plain) or 1 + the index in TERRAINS.
 */
export type Terrain = 'water' | 'rubble' | 'chasm' | 'embers' | 'dark';
export const TERRAINS: Terrain[] = ['water', 'rubble', 'chasm', 'embers', 'dark'];

/** What a room shows the first time a hero steps in (nothing for 'quiet'). */
export type RoomKind = 'ambush' | 'omen' | 'shrine' | 'cache';

export type DreadCause = 'round' | 'search' | 'trap' | 'kindle' | 'seal' | 'oil' | 'shrine' | 'event';
export type HeroDamageCause = 'trap' | 'chest' | 'card' | 'spell' | 'fire' | 'hazard';
export type MonsterDamageCause = 'spell' | 'fire' | 'hazard';
export type SpawnCause = 'card' | 'trigger' | 'boss' | 'tide' | 'event' | 'room';

// ---------------------------------------------------------------- content

export interface DoorDef {
  x: number;
  y: number;
  d: 'N' | 'E' | 'S' | 'W';
  secret?: boolean;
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
}

export interface FurnitureDef {
  type: FurnitureType;
  x: number;
  y: number;
  w?: number;
  h?: number;
  rot?: 0 | 1 | 2 | 3;
}

export interface TrapDef {
  x: number;
  y: number;
  type: TrapType;
}

/** A ward altar (sealed by the `seal` objective) or a shrine (appears in a room; praying there heals once). */
export type PropType = 'ward_altar' | 'shrine';

export interface PropDef {
  id: string;
  type: PropType;
  x: number;
  y: number;
}

export type Objective =
  | { kind: 'escape' }
  | { kind: 'slay'; target: string }
  | { kind: 'rescue' }
  | { kind: 'retrieve'; relic: string }
  | { kind: 'seal' };

export type TriggerWhen = { kind: 'round'; n: number } | { kind: 'sealed'; count: number };

export interface TriggerDef {
  id: string;
  when: TriggerWhen;
  spawn: Array<{ type: MonsterType; x: number; y: number }>;
  /** i18n key of a chronicle line. */
  message?: string;
}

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
  terrain?: Array<{ type: Terrain; x: number; y: number; w?: number; h?: number }>;
  companion?: { x: number; y: number };
  objective: Objective;
  wanderer: MonsterType;
  triggers?: TriggerDef[];
  /** Coach steps shown in the tutorial. */
  tutorial?: boolean;
  reward: number;
}

// ---------------------------------------------------------------- state

export interface Equipment {
  weapon?: WeaponId;
  helm?: boolean;
  shield?: boolean;
  body?: 'chain_mail' | 'plate';
}

/** What a hero carries between quests. */
export interface PartyHero {
  cls: HeroClass;
  gold: number;
  equipment: Equipment;
  draughts: number;
  holyWater: number;
  trapKits: number;
  /** Fire flasks, smoke bombs, ember scrolls (absent in saves older than 0.6). */
  belt?: Partial<Record<BeltItem, number>>;
  schools: School[];
}

export interface HeroTurn {
  rolled: number | null;
  moveLeft: number;
  moveBonus: number;
  acted: boolean;
  done: boolean;
  /** Sellsword: 0 none, 1 a free strike is ready (after a kill), 2 used this turn. */
  cleave: 0 | 1 | 2;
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
  usedSpells: SpellId[];
  turn: HeroTurn;
  kindled: boolean;
  ward: number;
  veil: boolean;
  alive: boolean;
  escaped: boolean;
  relic?: string;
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
}

export interface DoorState {
  id: string;
  x: number;
  y: number;
  d: Dir;
  secret: boolean;
  found: boolean;
  open: boolean;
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

export interface GameState {
  v: 1;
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
  /** Treasure card indices still to draw. */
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
  /** The round in which monsters roll one more attack die (a king's voice), or 0. */
  empowered: number;
  /** Room regions a hero has stepped into. */
  entered: number[];
  /** Developer-tool switches (dev server only; never set in normal play). */
  dev?: { invulnerable?: boolean };
}

// ---------------------------------------------------------------- actions & events

export type Action =
  | { a: 'select'; hero: HeroClass }
  | { a: 'roll' }
  | { a: 'move'; x: number; y: number }
  | { a: 'door'; id: string }
  | { a: 'attack'; target: string }
  | { a: 'cast'; spell: SpellId; target?: string; x?: number; y?: number }
  | { a: 'searchTreasure' }
  | { a: 'searchTraps' }
  | { a: 'disarm'; trap: string }
  | { a: 'interact'; id: string }
  | { a: 'drink' }
  | { a: 'holyWater'; target: string }
  | { a: 'use'; item: BeltItem; target?: string; x?: number; y?: number }
  | { a: 'end' };

export type Actor = { kind: 'hero'; id: HeroClass } | { kind: 'monster'; id: string } | { kind: 'companion' };

export type GameEvent =
  | { t: 'select'; hero: HeroClass }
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
      /** Every attack die hit: one extra damage. */
      crit?: boolean;
    }
  | { t: 'damage'; to: Actor; amount: number; cause: HeroDamageCause }
  | { t: 'heal'; to: HeroClass; amount: number; cause: 'spell' | 'draught' | 'event' }
  /** `by`: the hero who felled a monster; `streak`: that hero's kills this turn, when 2 or more. */
  | { t: 'death'; who: Actor; by?: HeroClass; streak?: number }
  | { t: 'cast'; hero: HeroClass; spell: SpellId; target?: string; x?: number; y?: number }
  | { t: 'resist'; id: string; spell: SpellId; dice: Face[] }
  | { t: 'frozen'; id: string }
  | { t: 'thaw'; id: string }
  | { t: 'pushed'; id: string; x: number; y: number }
  | { t: 'buff'; to: HeroClass; buff: 'kindle' | 'ward' | 'veil' | 'haste'; amount?: number }
  | { t: 'trap'; hero: HeroClass; trap: TrapType; damage: number; dice?: Face[] }
  | { t: 'found'; traps: number; secrets: number; hero: HeroClass }
  | { t: 'disarm'; hero: HeroClass; trap: string; kit: boolean }
  | { t: 'chest'; hero: HeroClass; id: string; gold: number; items: ConsumableId[]; relic?: string; trap: number }
  | { t: 'card'; hero: HeroClass; card: string; gold?: number; damage?: number; gear?: ItemId; items?: ConsumableId[] }
  | { t: 'pickup'; hero: HeroClass; relic: string }
  | { t: 'drop'; hero: HeroClass; relic: string }
  | { t: 'lead'; hero: HeroClass }
  | { t: 'empty'; hero: HeroClass }
  | { t: 'spawn'; id: string; type: MonsterType; cause: SpawnCause }
  | { t: 'message'; key: string }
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
   */
  | { t: 'loot'; id: string; x: number; y: number; gold: number; items: ConsumableId[]; from: string }
  /** A hero picked loot up; `end` when it was gathered at victory. */
  | { t: 'gather'; hero: HeroClass; id: string; gold: number; items: ConsumableId[]; end?: boolean }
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
  | { t: 'room'; hero: HeroClass; room: number; kind: RoomKind }
  | { t: 'pray'; hero: HeroClass; id: string; heal: number }
  | { t: 'phase'; phase: 'heroes' | 'enemies'; round: number }
  | { t: 'won' }
  | { t: 'lost' };

export interface StepResult {
  state: GameState;
  events: GameEvent[];
  /** i18n key explaining why the action was refused. */
  error?: string;
}
