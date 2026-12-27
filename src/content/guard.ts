// Guard, the stance an action not spent on a blow buys, and the die two heroes on one foe share.
// The rules are in engine/guard.ts and engine/finds/blow.ts.

export const GUARD = {
  /** How far off (in squares, no diagonals) a guard with a bow shoots whoever comes into view. */
  range: 6,
  /** A boss is not stopped by a guard: it loses this many squares of its walk. */
  bossSlow: 3,
};

export const TOGETHER = {
  /** Attack dice more for a blow at a foe another standing hero touches too. */
  dice: 1,
  /** The most dice the heroes beside a foe are worth to one blow, those of the finds that ask for them included. */
  most: 2,
};
