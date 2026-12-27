// What a hero about to end their turn could still do that matters: the game asks before letting it go.
import { attackTargets, canAct, foesInSight, interactTargets } from '../../../engine/queries';
import { guardBlock } from '../../../engine/guard';
import type { GameState, HeroState } from '../../../engine/types';

/** What else than ending the turn a question may lead to: standing guard, with nothing to strike and foes about. */
export const mayGuard = (s: GameState, h: HeroState): boolean => !guardBlock(s, h) && foesInSight(s) && !attackTargets(s, h).length;

/** The question to ask (an i18n key with `hero`), or null when nothing worth a word is left. */
export function leftUndone(s: GameState, h: HeroState): string | null {
  if (!canAct(s, h)) return null;
  if (interactTargets(s, h).some((x) => x.kind === 'fallen')) return 'hud.endConfirm.fallen';
  if (attackTargets(s, h).length) return 'hud.endConfirm.attack';
  return foesInSight(s) && (h.turn.rolled == null || h.turn.moveLeft > 0) ? 'hud.endConfirm' : null;
}
