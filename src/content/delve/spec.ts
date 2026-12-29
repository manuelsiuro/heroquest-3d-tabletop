// What names a delve floor: its size, how many floors the delve has, which floor, the seed.
// The quest id spells all of it out, so a saved game regenerates the same floor.

import type { MonsterType } from '../../engine/types';
import { LORDS, LORD_IDS } from '../bestiary/habitats';
import { CREATURE_RULES } from '../bestiary/creatures';
import { threatOf } from '../bestiary/threat';
import { rng } from '../../lib/math';

/**
 * The generator's generation: a saved delve game keeps only its state and makes its floor again
 * from the id, so a save from another generation would find another map under its doors, chests
 * and explored tiles. A save remembers this number and is dropped when it differs (storage.ts).
 * Bump DELVE_GEN when a floor's output changes (the delve-gen lines of `npm run rules:hash` move).
 */
export const DELVE_GEN = 7;

export const DELVE_SIZE_IDS = ['long', 'vast', 'huge', 'stress', 'colossal', 'shapes'] as const;
export type DelveSize = (typeof DELVE_SIZE_IDS)[number];
/** The sizes and numbers of floors a company may choose (the other sizes are for the developer's tools). */
export const COMPANY_SIZES: readonly DelveSize[] = ['long', 'vast', 'huge'];
export const COMPANY_FLOORS: readonly number[] = [1, 2, 3];

export interface DelveSpec {
  size: DelveSize;
  /** 1 to 3 (the stress map may have more). */
  floors: number;
  /** 0-based. */
  floor: number;
  /** A positive integer. */
  seed: number;
}

/**
 * Grid size, how many rooms to try for, how much deeper than its floor number it plays, how big
 * a room's band of foes is (1: as drawn), and (a floor too big to cross before the tide rises too
 * high) how many steps from the start the stair down is, at most: otherwise it is in the farthest
 * room. A vast floor's stair is in its farthest room, a long walk with the tide rising: its bands
 * are a little smaller. A huge floor's stair is nearer than a vast one's: its bands are bigger.
 */
export const DELVE_SIZES: Record<DelveSize, { w: number; h: number; rooms: number; depthBonus: number; foes: number; exitWalk?: number }> = {
  long: { w: 44, h: 34, rooms: 16, depthBonus: 0, foes: 1 },
  vast: { w: 72, h: 56, rooms: 40, depthBonus: 0, foes: 0.95 },
  huge: { w: 112, h: 96, rooms: 90, depthBonus: 0, foes: 1.5, exitWalk: 110 },
  // the developer's stress maps: about twelve, then fifty times the floor of the biggest written quest
  stress: { w: 128, h: 128, rooms: 150, depthBonus: 1, foes: 1, exitWalk: 110 },
  colossal: { w: 256, h: 256, rooms: 600, depthBonus: 1, foes: 1, exitWalk: 110 },
  // the developer's shape gallery: every room shape in turn (roomShapes.ts)
  shapes: { w: 60, h: 44, rooms: 24, depthBonus: 0, foes: 1 },
};

export interface DelveBossDef {
  name: string;
  type: MonsterType;
  body: number;
  atk: number;
  def: number;
  phase2At: number;
  phase2Summon: MonsterType[];
}

/**
 * A lord as a floor's master: its own numbers, held to what a company can face at the end of a
 * delve, then lowered (Body and attack in turn) until it is no harder than `threat`: its ways and
 * its own move count too, so a hydra of many mouths bites with fewer dice than a slow giant.
 */
const LORD = { body: 6, atk: 4, def: 3, minBody: 4, minAtk: 2, threat: 30, phase2At: 2 };
const lord = (id: (typeof LORD_IDS)[number]): DelveBossDef => {
  const r = CREATURE_RULES[id];
  const m = { type: id, body: Math.min(r.body, LORD.body), atk: Math.min(r.atk, LORD.atk), def: Math.min(r.def, LORD.def) };
  for (let turn = 0; threatOf([m]) > LORD.threat && (m.body > LORD.minBody || m.atk > LORD.minAtk); turn++) {
    if ((turn % 2 && m.atk > LORD.minAtk) || m.body <= LORD.minBody) m.atk--;
    else m.body--;
  }
  return { name: `monster.${id}`, ...m, phase2At: LORD.phase2At, phase2Summon: [LORDS[id]] };
};

/** Rotating final-floor masters (all placed with id 'deep_warden' for objective/UI compatibility). */
export const DELVE_BOSSES: readonly DelveBossDef[] = [
  { name: 'boss.deepWarden', type: 'revenant', body: 5, atk: 4, def: 3, phase2At: 2, phase2Summon: ['skeleton'] },
  { name: 'boss.ashTyrant', type: 'sentinel', body: 6, atk: 4, def: 4, phase2At: 3, phase2Summon: ['goblin_hexer'] },
  { name: 'boss.boneSovereign', type: 'bone_knight', body: 6, atk: 5, def: 3, phase2At: 3, phase2Summon: ['bone_archer'] },
  { name: 'boss.hollowRegent', type: 'hollow_king', body: 6, atk: 4, def: 3, phase2At: 2, phase2Summon: ['wraith'] },
  ...LORD_IDS.map(lord),
];

/** The rule numbers a delve floor is built with. */
export const DELVE = {
  /** The default final-floor master, the Deep Warden (DELVE_BOSSES[0]). */
  warden: DELVE_BOSSES[0],
  /** Gold a floor pays: the last floor `last + lastPerFloor × floors`, any other `floor + floorPerDepth × depth`. */
  reward: { last: 150, lastPerFloor: 60, floor: 60, floorPerDepth: 30 },
  /** A floor's place in the campaign (QuestDef.order: how often its foes are elites): `1 + perDepth × depth`, at most `max`. */
  order: { perDepth: 2, max: 8 },
};

/** Picks the rotating final-floor boss for this delve run (adds +1 body on 3+ floor delves). */
export function delveBossFor(spec: DelveSpec): DelveBossDef {
  const base = DELVE_BOSSES[(spec.seed + spec.floors) % DELVE_BOSSES.length];
  return spec.floors >= 3 ? { ...base, body: base.body + 1 } : base;
}

export type DelveFloorObjective = 'escape' | 'seal' | 'retrieve' | 'rescue';

/** Objective kind for a delve floor (floor 0 and dev/stress sizes stay 'escape'; middle floors rotate). */
export function delveObjective(spec: DelveSpec): 'slay' | DelveFloorObjective {
  if (isLastFloor(spec)) return 'slay';
  if (spec.floor === 0 || spec.size === 'shapes' || spec.size === 'stress' || spec.size === 'colossal') return 'escape';
  const pool: readonly DelveFloorObjective[] = ['seal', 'retrieve', 'rescue', 'escape'];
  return pool[(spec.seed + spec.floor) % pool.length];
}

/** The last floor of a delve (a delve of one floor too): the Deep Warden waits there, and there is no stair down. */
export const isLastFloor = (spec: DelveSpec) => spec.floor === spec.floors - 1;

/** How deep a floor plays: its number from 0, plus its size's depth bonus. */
export const depthOf = (spec: DelveSpec) => spec.floor + DELVE_SIZES[spec.size].depthBonus;

/**
 * Each step of building a floor draws from a random stream of its own (named by its salt), so a
 * change in one step leaves what the others draw alone.
 */
export const STREAM = {
  /** Rooms, corridors, furniture, chests, terrain, pieces, monsters, traps (generate.ts). */
  floor: 17,
  /** Room shapes (roomShapes.ts). */
  shapes: 4243,
  /** Treasure (loot.ts). */
  loot: 5003,
  /** Doors and secrets (doors.ts). */
  doors: 6007,
  /** The depths' own monsters and variants (enemies.ts). */
  foes: 7177,
  /** Side quests (sidequests.ts). */
  sidequests: 8209,
  /** The catalogue's creatures (bestiary/haunting.ts). */
  creatures: 9311,
  /** Finds in chests (finds/placing.ts), and a run's runes. */
  finds: 10007,
  runes: 11003,
  /** The depths' own traps, grounds and tools (hazards.ts). */
  hazards: 13009,
  /** How it all looks (looks.ts). */
  looks: 12007,
} as const;

/** The random stream `salt` (STREAM) of a floor's try number `attempt`. */
export const floorRand = (spec: DelveSpec, attempt: number, salt: number) => rng(spec.seed * 7919 + spec.floor * 104729 + attempt * 31 + salt);

const DELVE_PREFIX = 'delve-';

export const delveId = (s: DelveSpec) => `${DELVE_PREFIX}${s.size}-${s.floors}-${s.floor}-${s.seed}`;

export function parseDelveId(id: string): DelveSpec | null {
  const m = new RegExp(`^${DELVE_PREFIX}(${DELVE_SIZE_IDS.join('|')})-(\\d+)-(\\d+)-(\\d+)$`).exec(id);
  if (!m) return null;
  const spec: DelveSpec = { size: m[1] as DelveSize, floors: Number(m[2]), floor: Number(m[3]), seed: Number(m[4]) };
  // one id a floor: no leading zeros (delve-long-3-02-1 would be another floor's twin, made and kept apart)
  return spec.floors >= 1 && spec.floor < spec.floors && delveId(spec) === id ? spec : null;
}

/** The run a floor belongs to: the floors of one delve share its size, floor count and seed. */
export const delveRun = (d: DelveSpec) => `${d.size}-${d.floors}-${d.seed}`;

export const isDelve = (id: string) => id.startsWith(DELVE_PREFIX);
