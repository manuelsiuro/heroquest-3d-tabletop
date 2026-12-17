/**
 * The collapse that follows the fall of a `slayEscape` quest's target: every number its rules and
 * the help text use.
 */
export const COLLAPSE = {
  /** At each round start the collapse marks this many floor tiles, the farthest from the exit first. */
  band: 24,
  /** Damage (cause 'hazard') to a hero whose ground falls away; they scramble nearer the exit. */
  tumbleDamage: 2,
  /** Tiles this many steps from the exit or nearer never crack. */
  safe: 3,
};
