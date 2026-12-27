import { HeroClass, HeroSkillId, School } from '../engine/types';

export interface HeroClassDef {
  cls: HeroClass;
  body: number;
  mind: number;
  atk: number;
  def: number;
  /** Movement is base + 1d6. */
  speed: number;
  /** How many spell schools this class picks. */
  schools: number;
  defaultSchools: School[];
  /** Built-in bow: ranged dice (Ranger). */
  bow?: number;
  /** Disarms discovered traps without a kit. */
  runecraft?: boolean;
  /** Extra attack dice against constructs (the Runesmith's runecraft). */
  constructDice?: number;
  /** Draughts a new party's hero sets out with. */
  startDraughts?: number;
  /** And its mana vials. */
  startVials?: number;
  /** A free extra strike after a kill, once per turn. */
  cleave?: boolean;
  /** The class skill: free, once a quest (content/skills.ts). */
  skill: HeroSkillId;
  color: string;
}

export const HEROES: Record<HeroClass, HeroClassDef> = {
  sellsword: {
    cls: 'sellsword',
    body: 8,
    mind: 2,
    atk: 3,
    def: 2,
    speed: 3,
    schools: 0,
    defaultSchools: [],
    cleave: true,
    skill: 'battle_cry',
    color: '#c0392b',
  },
  runesmith: {
    cls: 'runesmith',
    body: 7,
    mind: 3,
    atk: 2,
    def: 3,
    speed: 2,
    schools: 0,
    defaultSchools: [],
    runecraft: true,
    constructDice: 1,
    skill: 'rune_aegis',
    color: '#d4a017',
  },
  ranger: {
    cls: 'ranger',
    body: 6,
    mind: 4,
    atk: 2,
    def: 2,
    speed: 4,
    schools: 1,
    defaultSchools: ['grove'],
    bow: 2,
    skill: 'pinning_shot',
    color: '#2e8b57',
  },
  arcanist: {
    cls: 'arcanist',
    body: 4,
    mind: 6,
    atk: 1,
    def: 2,
    speed: 3,
    schools: 2,
    defaultSchools: ['ember', 'frost'],
    startDraughts: 1,
    startVials: 1,
    skill: 'ash_step',
    color: '#3b6fd8',
  },
};
