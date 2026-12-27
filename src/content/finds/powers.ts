// The vocabulary of the finds (names, tiers and models: content/catalogue; rules:
// ./finds.ts; engine: engine/finds). A worn find, a set gem and a rune borne hold powers; a
// potion, a scroll, a wand, an evoker or a missile is used, in steps. Types only.

import type { HeroClass, School } from '../../engine/types';
import type { Ail } from '../bestiary/traits';

/** Where a find is worn; a hero wears one of each (a gem is set in the gear, a rune borne on the skin). */
export const FIND_SLOTS = ['weapon', 'armour', 'offhand', 'garb', 'ring', 'amulet', 'talisman', 'gem', 'rune'] as const;
export type FindSlot = (typeof FIND_SLOTS)[number];

export interface Powers {
  // ---- the four stats, Mind and Body (a worn weapon or armour stands in for the plain one)
  atk?: number;
  /** A bow's own ranged dice (the better of the hero's bows counts). */
  shot?: number;
  /** More ranged dice, with any bow. */
  aim?: number;
  def?: number;
  move?: number;
  mind?: number;
  body?: number;
  /** Strikes diagonally. */
  reach?: true;
  // ---- more attack dice against, or when
  undead?: number;
  construct?: number;
  lord?: number;
  /** a foe at full Body */
  fresh?: number;
  /** a wounded foe */
  cull?: number;
  /** no other hero next to the wearer */
  solo?: number;
  /** another hero next to the foe */
  gang?: number;
  /** the wearer at half Body or less */
  brink?: number;
  /** the Ash Tide at its second level or higher */
  gloam?: number;
  // ---- more defence dice against arrows, or at half Body or less
  guard?: number;
  brace?: number;
  // ---- spells
  spell?: number;
  school?: [School, number];
  /** More mana in the wearer's pool. */
  mana?: number;
  /** The first spells of each quest cost no mana. */
  recall?: number;
  // ---- when a blow or a shot wounds
  pierce?: number;
  /** More damage, of fire. */
  sear?: number;
  /** Chance (per cent) that the foe loses its next turn. */
  stun?: number;
  leech?: number;
  /** Dice against one other foe next to the wearer. */
  cleave?: number;
  /** Each wound takes one of the foe's defence dice for good, this many in all. */
  rend?: number;
  /** The same with its attack dice. */
  cow?: number;
  // ---- when the wearer fells a foe
  feast?: number;
  spoils?: number;
  hush?: number;
  surge?: number;
  // ---- when the wearer is struck
  spikes?: number;
  grit?: number;
  /** Chance (per cent) that a wounding blow misses. */
  slip?: number;
  /** Once a quest, the blow that would fell the wearer leaves this much Body. */
  saver?: number;
  // ---- always
  /** Starts every round warded. */
  ward?: number;
  /** Ailments that never take hold. */
  proof?: Ail[];
  /** Webs and roots never hold the wearer. */
  free?: true;
  /** Heals 1 Body every so many rounds. */
  regen?: number;
  /** More gold found, per cent. */
  purse?: number;
  /** Hidden traps this near are found after each step. */
  eyes?: number;
  /** More Body from each draught and poultice. */
  herbs?: number;
  /** More experience, per cent. */
  lore?: number;
}
export type PowerId = keyof Powers;

/** One step of a used find, on its user, the foe or the tile it is aimed at, or those around. */
export type UseStep =
  | ['heal', number]
  | ['healAll', number]
  | ['cure']
  | ['might', number]
  | ['mightAll', number]
  | ['ward', number]
  | ['wardAll', number]
  | ['move', number]
  | ['mind', number]
  | ['veil']
  | ['smoke', number]
  | ['flare']
  | ['tide', number]
  | ['gold', number]
  | ['lore', number]
  /** Mana, to every caster of the company. */
  | ['manaAll', number]
  | ['draught', number]
  /** Costs its user Body (never the last). */
  | ['cost', number]
  // on the foe aimed at
  | ['bolt', number, School | null]
  | ['hurt', number]
  | ['drain', number]
  | ['freeze']
  | ['weaken', number]
  | ['rend', number]
  | ['shove', number]
  /** Drags the foe next to its user. */
  | ['haul']
  /** Every other foe next to it takes this much. */
  | ['betray', number]
  // on every foe in sight within a range
  | ['hurtAll', number, number]
  | ['freezeAll', number]
  | ['cowAll', number, number]
  /** Undead only. */
  | ['banish', number, number]
  // on the tile aimed at: fire within a radius, ground, or its user appears there
  | ['blast', number, number]
  | ['ground', 'water' | 'embers' | 'rubble', number]
  | ['blink'];

/** Uses it holds, or the rounds it needs between two (an evoker, never used up). */
export interface UseRule {
  aim: 'self' | 'foe' | 'tile';
  range?: number;
  uses?: number;
  every?: number;
  steps: UseStep[];
}

export type FindRule =
  | { kind: 'worn'; slot: FindSlot; powers: Powers; forbidden?: HeroClass[] }
  | { kind: 'use'; use: UseRule }
  /** Set in the gem slot; traders pay its gold. */
  | { kind: 'gem'; gold: number; powers: Powers }
  /** Won, never bought or sold: the whole company learns it, and each hero bears one. */
  | { kind: 'rune'; powers: Powers };

/** The slot a find is worn in; null for one that is used. */
export const slotOf = (r: FindRule): FindSlot | null => (r.kind === 'use' ? null : r.kind === 'worn' ? r.slot : r.kind);
