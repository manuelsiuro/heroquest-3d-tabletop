// The Deep Vaults' doors: how hard a door is to break down and how far the noise carries.
// Every number the rules and the help texts quote is here.

export const DOORS = {
  /** Hits (attack dice that come up as hits) a locked door takes before it gives way. */
  lockToughness: 3,
  /** Hits a swollen (stuck) door takes. */
  stuckToughness: 2,
  /** The Ash Tide rises this much with every blow at a door. */
  bashTide: 1,
  /** Sleeping monsters within this many squares (Chebyshev) wake at the noise. */
  wakeRange: 5,
  /** A rune seal broken by its switch: its ward's light pushes the Ash Tide back this much. */
  runeTide: -2,
};
