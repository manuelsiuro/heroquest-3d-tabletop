import type { DelveMutator, Difficulty } from '../engine/types';

export interface DifficultyDef {
  /** Extra starting maxBody for each hero. */
  heroBodyBonus: number;
  /** Give heroes with 0 draughts one free draught at the start of each quest. */
  freeDraught: boolean;
  /** The Ash Tide advances once every `dreadEvery` rounds (1 = every round, 2 = every other round). */
  dreadEvery: number;
  /** Multiplier applied to monster elite spawn chance. */
  eliteMult: number;
  /** The share of what the foes of the chapters and of the lands' places gain as a campaign goes on (HARDENED in ./elites.ts, ANSWERS in ./reckoning.ts). */
  foeShare: number;
  /** Starting Ash Tide dread value on non-tutorial quests. */
  startDread: number;
  /** Multiplier applied to quest completion gold reward. */
  rewardMult: number;
  /** Grimdark: fallen heroes return wounded (-1 maxBody per wound, capped at MAX_WOUNDS). */
  woundsOnFall: boolean;
  /** Rounds an ally has to help up a hero who goes down (one less for each fall before it, never none). */
  downRounds: number;
  /** Whether safe undo-last-move is permitted. */
  allowUndo: boolean;
}

export const DIFFICULTY_DEFS: Record<Difficulty, DifficultyDef> = {
  story: {
    heroBodyBonus: 2,
    freeDraught: true,
    dreadEvery: 2,
    eliteMult: 0.5,
    foeShare: 0.4,
    startDread: 0,
    rewardMult: 0.85,
    woundsOnFall: false,
    downRounds: 4,
    allowUndo: true,
  },
  standard: {
    heroBodyBonus: 0,
    freeDraught: false,
    dreadEvery: 1,
    eliteMult: 1,
    foeShare: 1,
    startDread: 0,
    rewardMult: 1,
    woundsOnFall: false,
    downRounds: 3,
    allowUndo: true,
  },
  grimdark: {
    heroBodyBonus: 0,
    freeDraught: false,
    dreadEvery: 1,
    eliteMult: 1.5,
    foeShare: 1,
    startDread: 2,
    rewardMult: 1.25,
    woundsOnFall: true,
    downRounds: 2,
    allowUndo: false,
  },
};

/**
 * Hard lessons: each defeat in a chapter not won yet teaches the company its foes, for the rest of the
 * campaign. What foes gain as it goes on (`foeShare`) shrinks by `ease` for each lesson. None on Grimdark.
 */
export const LESSONS = { most: 3, ease: 0.25 };

export interface MutatorDef {
  /** Added to the gold reward multiplier when active. */
  rewardBonus: number;
  /** Max vision radius in Chebyshev tiles (disables full-room auto-lighting). */
  visionRange?: number;
  /** Extra dread added each time the tide advances. */
  dreadBonus?: number;
  /** Override rounds between Ash Tide wanderer spawns. */
  tideEvery?: number;
  /** Minimum elite spawn chance. */
  minEliteChance?: number;
  /** Minimum number of non-boss elites on multi-monster floors. */
  minElites?: number;
}

export const MUTATOR_DEFS = {
  darker_vaults: { rewardBonus: 0.15, visionRange: 5 },
  rising_tide: { rewardBonus: 0.15, dreadBonus: 1, tideEvery: 4 },
  elite_patrols: { rewardBonus: 0.2, minEliteChance: 0.35, minElites: 2 },
} satisfies Record<DelveMutator, MutatorDef>;

/** Gold cost at the camp to tend one Grimdark battle wound. */
export const WOUND_HEAL_COST = 150;
/** Maximum accumulated Grimdark wounds per hero. */
export const MAX_WOUNDS = 2;

export const difficultyOf = (d?: Difficulty): Difficulty => d ?? 'standard';

export const hasMutator = (mutators: readonly DelveMutator[] | undefined, m: DelveMutator): boolean =>
  Boolean(mutators?.includes(m));

/** Combined reward multiplier from difficulty and any active Delve mutators. */
export function rewardMultiplier(difficulty?: Difficulty, mutators?: readonly DelveMutator[]): number {
  let mult = DIFFICULTY_DEFS[difficultyOf(difficulty)].rewardMult;
  if (mutators) {
    for (const m of new Set(mutators)) mult += MUTATOR_DEFS[m].rewardBonus;
  }
  return mult;
}
