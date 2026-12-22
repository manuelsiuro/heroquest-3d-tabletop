/** A hero at 0 Body is down, not dead: an ally next to them may spend an action to help them up (how long they have: content/difficulty.ts downRounds). */
export const DOWNED = {
  /** Body of a hero helped up, and the ward that covers them until the next round. */
  body: 2,
  ward: 1,
  /** Body of a hero carried out, still down, when the quest is won. */
  carriedBody: 1,
};
