// The vocabulary of the catalogue creatures' rules. A creature's rule is a
// handful of traits with their numbers (./creatures.ts), and for lords and named foes a signature
// move made of steps. The rules live in engine/traits/, the texts in i18n (`trait.*`, `step.*`).
// Types and small numbers only: no imports but types.

import type { HeroClass, School } from '../../engine/types';

/** What a foe can leave on a hero for some rounds. */
export const AILS = ['poison', 'burn', 'slow', 'weak', 'sunder'] as const;
export type Ail = (typeof AILS)[number];

/** An ailment on a hero: its strength and the rounds left. */
export interface AilState {
  n: number;
  left: number;
}

/** Rounds a wounding blow's slow, weakness or broken guard lasts. */
export const AIL_ROUNDS = 2;

/** Ground a creature may leave behind. */
type Ground = 'embers' | 'water' | 'rubble';

/** Every trait, with its numbers. `every`: rounds between two uses; ranges are in tiles. */
export interface Traits {
  // ---- on its turn
  /** Heals this much Body. */
  regen?: number;
  /** [dice, range, every]: strikes every hero in sight. */
  breath?: [number, number, number];
  /** [kind, every, most]: calls one to its side, so many times in all. */
  summon?: [string, number, number];
  /** [Body, range, every]: heals the most wounded other foe. */
  mend?: [number, number, number];
  /** [ailment, strength, rounds, range, every]: curses a hero in sight; a Mind test resists. */
  hex?: [Ail, number, number, number, number];
  /** [range, every]: a stare that roots a hero for a turn; a Mind test resists. */
  gaze?: [number, number];
  /** [range, every]: drags a hero to its side, then acts. */
  pull?: [number, number];
  /** [range, every]: vanishes and appears next to a hero, then acts. */
  blink?: [number, number];
  /** [steps, dice]: after walking that far, its blow has more dice. */
  charge?: [number, number];
  /** More blows in the same turn. */
  flurry?: number;
  /** Its blow also strikes every other hero next to it. */
  sweep?: true;
  // ---- around it
  /** [dice, range]: other foes near attack with more dice. */
  rally?: [number, number];
  /** [dice, range]: other foes near defend with more dice. */
  bulwark?: [number, number];
  /** [dice, range]: heroes near attack with fewer dice. */
  gloom?: [number, number];
  // ---- when its blow or shot wounds
  poison?: number;
  burn?: number;
  slow?: number;
  weaken?: number;
  sunder?: number;
  root?: true;
  /** Heals this much Body. */
  leech?: number;
  /** Takes up to this much gold. */
  rob?: number;
  /** Takes a draught. */
  pilfer?: true;
  /** Raises the Ash Tide. */
  tide?: number;
  /** [Body, damage]: a hero left at that Body or less takes more. */
  finish?: [number, number];
  // ---- when it is struck
  /** A hero who strikes it hand to hand takes this much. */
  thorns?: number;
  /** Every blow deals it this much less (never below 1). */
  hide?: number;
  /** [school, n]: that school's harm is lessened (it may come to nothing). */
  ward?: [School, number];
  /** That school's harm deals 1 more. */
  weak?: School;
  /** Wounded with this much Body or more left, it splits in two. */
  split?: number;
  /** Chance (per cent) that a blow misses it. */
  dodge?: number;
  /** Wounded, it vanishes to a free tile up to this far away. */
  slip?: number;
  /** [Body, dice]: at that Body or less, more attack dice. */
  rage?: [number, number];
  /** More defence dice against arrows and bolts. */
  cover?: number;
  // ---- when it dies
  /** [damage, radius]. */
  burst?: [number, number];
  /** [kind, n]: that many come out of it. */
  brood?: [string, number];
  leaves?: Ground;
  /** [ailment, strength, rounds] on the hero who felled it. */
  curse?: [Ail, number, number];
  /** Gets up once with this much Body. */
  second?: number;
  // ---- how it moves
  /** Water, rubble and embers do not hinder it. */
  flies?: true;
  /** The ground it leaves where it stood. */
  trail?: Ground;
  /** Waits unseen until a hero comes next to it. */
  ambush?: true;
  // ---- more attack dice when
  /** it stands in water */
  swims?: number;
  /** [class, dice] its prey is of that class */
  hunts?: [HeroClass, number];
  /** its prey has no other hero next to them */
  lone?: number;
  /** the Ash Tide is at its second level or higher */
  night?: number;
  /** its prey is wounded */
  scent?: number;
}
export type TraitId = keyof Traits;

/** One step of a signature move, on each hero it reaches (or on the foe itself). */
export type SigStep =
  | ['strike', number]
  | ['hurt', number]
  | ['ail', Ail, number, number]
  | ['root']
  | ['push']
  | ['pull']
  | ['strip']
  | ['pilfer']
  | ['mind', number]
  /** The ground cracks under them: stones fall there on the next monster turn. */
  | ['stones']
  /** The same with a burst of fire. */
  | ['fires']
  | ['call', string, number]
  | ['heal', number]
  | ['tide', number]
  /** Every foe attacks with one more die on the next monster turn. */
  | ['fury']
  | ['blink']
  /** The marked tiles (bare ones) turn to rubble, or to embers that cool. */
  | ['ground', 'rubble' | 'embers'];

/**
 * The tiles a move announced a round ahead will strike. Each asks for its own answer: step off
 * them (`under` each aimed hero and `n` tiles round; a `line` through one; the foe's rows and
 * columns, `cross`), step away from the foe (`round`, n tiles) or close to it (`far`, all beyond n),
 * break its line of `sight`, stand by a wall or a pillar (`open`) or away from both (`walls`), leave
 * the `water` and its edge, step a tile in or out (`waves`, every second ring round the foe), stand a
 * knight's move off its rows, columns and diagonals (`star`), leave the row an aimed hero stands in
 * (`beam`), pass to the foe's other side (`side`, the half of the board its target stands on).
 * Others follow the heroes: `lone` strikes the aimed hero unless a friend stands beside them, `apart`
 * every hero with nobody beside them, `together` every hero with somebody beside them, `still` whoever
 * has left the tile they stood on; `all` strikes everybody wherever they are, so only breaking the
 * move answers it.
 */
export type Mark = ['under', number] | ['round', number] | ['far', number] | ['line'] | ['cross'] | ['sight'] | ['open'] | ['walls'] | ['water'] | ['waves'] | ['star'] | ['beam'] | ['side'] | ['lone'] | ['apart'] | ['together'] | ['still'] | ['all'];
export type MarkKind = Mark[0];

/** Whom a signature reaches: every hero in sight within range, or one of them. */
export type SigAim = 'all' | 'nearest' | 'weakest' | 'farthest';

/** A lord's or a named foe's own move, once every few rounds, in place of its other actions. */
export interface Signature {
  name: { en: string; fr: string };
  every: number;
  range: number;
  aim: SigAim;
  steps: SigStep[];
  /** Announced on these tiles before it lands (a boss's move only); none: it comes at once. */
  mark?: Mark;
  /** The share of the foe's full Body that, lost before it lands, breaks it (none: BOSS.breaks). */
  breaks?: number;
  /** Rounds between its announcement and its landing (none: one). */
  wait?: number;
}

/** A creature's fighting numbers and ways; `src/content/monsters.ts` makes its MonsterDef of it. */
export interface CreatureRule {
  body: number;
  mind: number;
  atk: number;
  def: number;
  speed: number;
  traits: Traits;
  undead?: boolean;
  construct?: boolean;
  ranged?: { dice: number; range: number };
  rises?: boolean;
  pack?: boolean;
  leads?: boolean;
  webs?: boolean;
  phases?: boolean;
  chills?: boolean;
  knocks?: boolean;
  heavy?: boolean;
  signature?: Signature;
}
