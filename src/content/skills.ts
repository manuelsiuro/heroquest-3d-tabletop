// The heroes' class skills: free (no action), once a quest; a shrine gives a spent one back.

import type { HeroSkillId, SpellTarget } from '../engine/types';

export const SKILLS: Record<HeroSkillId, { target: SpellTarget }> = {
  battle_cry: { target: 'self' },
  rune_aegis: { target: 'self' },
  pinning_shot: { target: 'foe' },
  ash_step: { target: 'tile' },
};

export const SKILL = {
  /** Battle Cry: the crier's ward (their next blow is kindled too). */
  cryWard: 1,
  /** Rune Aegis: the ward of the runesmith and every ally next to them. */
  aegisWard: 2,
  /** Pinning Shot: the wound, the reach, and the monster turns the foe cannot leave its tile. */
  pinDamage: 1,
  pinRange: 8,
  pinRounds: 2,
  /** Ash Step: how far the arcanist goes, and the ward they arrive with. */
  stepRange: 5,
  stepWard: 1,
};
