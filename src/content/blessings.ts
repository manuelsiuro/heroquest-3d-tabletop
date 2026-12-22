// A blessing rests on the whole company until its next victory: bought at the camp, or met on the
// road. The omen is the one nobody asks for. Names and rules: `blessing.<id>` texts.

export const BLESSING_IDS = ['vigour', 'calm', 'mercy', 'fortune', 'omen'] as const;
export type BlessingId = (typeof BLESSING_IDS)[number];

export const BLESSING = {
  /** Vigour: Body more for every hero. */
  body: 1,
  /** Calm: the Ash Tide does not rise with the rounds up to this one. */
  calmRounds: 6,
  /** Mercy: rounds more to reach a hero who is down, and Body more once helped up. */
  mercyRounds: 1,
  mercyBody: 1,
  /** Fortune: the gold fallen foes leave, times this. */
  gold: 1.5,
  /** Omen: the Ash Tide the quest begins with. */
  dread: 3,
};

/** The number each one's rule shows. */
export const BLESSING_N: Record<BlessingId, number> = {
  vigour: BLESSING.body,
  calm: BLESSING.calmRounds,
  mercy: BLESSING.mercyRounds,
  fortune: Math.round((BLESSING.gold - 1) * 100),
  omen: BLESSING.dread,
};

/** The blessings the camp sells, and their price. */
export const SOLD_BLESSINGS: readonly BlessingId[] = ['vigour', 'calm', 'mercy', 'fortune'];
export const BLESSING_COST = 180;
