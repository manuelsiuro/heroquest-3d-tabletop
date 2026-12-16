export type HeroClass = 'barbarian' | 'dwarf' | 'elf' | 'wizard';

export type MonsterType =
  | 'goblin'
  | 'orc'
  | 'skeleton'
  | 'zombie'
  | 'mummy'
  | 'fimir'
  | 'chaos_warrior'
  | 'gargoyle';

export type FurnitureType =
  | 'table'
  | 'sorcerer_table'
  | 'bookcase'
  | 'alchemist_bench'
  | 'tomb'
  | 'throne'
  | 'weapon_rack';

export type CombatDieFace = 'skull' | 'white_shield' | 'black_shield';

export interface SpellDef {
  id: string;
  name: string;
  element: 'Fire' | 'Water' | 'Earth' | 'Air';
  description: string;
  targetType: 'enemy' | 'ally' | 'self';
  range: 'los' | 'adjacent' | 'self';
  damageDice?: number;
  healAmount?: number;
  effect?: 'sleep' | 'rock_skin' | 'courage' | 'veil_of_mist' | 'swift_wind' | 'pass_rock';
}

export interface Hero {
  id: string;
  name: string;
  heroClass: HeroClass;
  x: number;
  y: number;
  body: number;
  maxBody: number;
  mind: number;
  maxMind: number;
  attackDice: number;
  defendDice: number;
  gold: number;
  potions: number;
  spells: SpellDef[];
  usedSpells: string[];
  hasMoved: boolean;
  hasActed: boolean;
  movementRolled: number | null;
  movementLeft: number;
  buffs: {
    rockSkin: boolean;
    courage: boolean;
    veilOfMist: boolean;
  };
  alive: boolean;
  escaped: boolean;
  hasObjectiveItem: boolean;
}

export interface Monster {
  id: string;
  name: string;
  type: MonsterType;
  x: number;
  y: number;
  body: number;
  maxBody: number;
  mind: number;
  attackDice: number;
  defendDice: number;
  moveRange: number;
  revealed: boolean;
  asleep: boolean;
  isBoss?: boolean;
  alive: boolean;
}

export interface Door {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  open: boolean;
  isSecret?: boolean;
  discovered?: boolean;
}

export interface Chest {
  id: string;
  x: number;
  y: number;
  roomId: number;
  opened: boolean;
  gold: number;
  potion?: boolean;
  objectiveItem?: string;
  trapDamage?: number;
  revealed: boolean;
}

export interface Furniture {
  id: string;
  type: FurnitureType;
  x: number;
  y: number;
  width: number; // in tiles along x
  depth: number; // in tiles along y
  rotation: number; // 0, 1, 2, 3 * 90deg
  roomId: number;
  revealed: boolean;
}

export interface Trap {
  id: string;
  x: number;
  y: number;
  type: 'pit' | 'spear';
  discovered: boolean;
  triggered: boolean;
  disarmed: boolean;
}

export interface Companion {
  id: string;
  name: string;
  x: number;
  y: number;
  rescued: boolean;
  revealed: boolean;
}

export interface QuestDefinition {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  briefing: string;
  objectiveSummary: string;
  objectiveType: 'defeat_boss' | 'rescue_ragnar' | 'find_artifact';
  bossName?: string;
  artifactName?: string;
  stairway: { x: number; y: number };
  heroSpawns: Array<{ x: number; y: number }>;
  doors: Omit<Door, 'open'>[];
  monsters: Omit<Monster, 'revealed' | 'asleep' | 'alive'>[];
  chests: Omit<Chest, 'opened' | 'revealed'>[];
  furniture: Omit<Furniture, 'revealed'>[];
  traps: Omit<Trap, 'discovered' | 'triggered' | 'disarmed'>[];
  companion?: Omit<Companion, 'rescued' | 'revealed'>;
  roomTreasureSearched: number[];
}

export interface DiceRollEvent {
  id: number;
  label: string;
  actorName: string;
  kind: 'movement' | 'attack' | 'defend';
  movementDice?: [number, number];
  combatDice?: CombatDieFace[];
  summary: string;
}

export interface CombatLogEntry {
  id: number;
  turn: number;
  text: string;
  tone: 'info' | 'combat' | 'treasure' | 'danger' | 'victory';
}

export type TurnPhase = 'HERO_TURN' | 'ZARGON_TURN' | 'QUEST_WON' | 'QUEST_LOST';

export type ActionMode =
  | 'default'
  | 'move'
  | 'attack'
  | 'spell_target'
  | 'open_door';

export type CameraPreset = 'tabletop' | 'isometric' | 'topdown' | 'follow';

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: number;
}
