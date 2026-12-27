// What a hero about to end their turn could still do that matters: the game asks before letting it go.
import { guardBlock } from '../../../engine/guard';
import { attackTargets, canAct, foesInSight, interactTargets, onBoard } from '../../../engine/queries';
import { omenHeroes, omens } from '../../../engine/traits/omens';
import type { GameState, HeroState } from '../../../engine/types';

/** What else than ending the turn a question may lead to: standing guard, with nothing to strike and foes about. */
export const mayGuard = (s: GameState, h: HeroState): boolean => !guardBlock(s, h) && foesInSight(s) && !attackTargets(s, h).length;

/** The question to ask (an i18n key with `hero`), or null when nothing worth a word is left. */
export function leftUndone(s: GameState, h: HeroState): string | null {
  const steps = h.turn.rolled == null || h.turn.moveLeft > 0;
  if (onBoard(h) && steps && omens(s).some((m) => m.omen!.due <= s.round && omenHeroes(s, m).includes(h))) return 'hud.endConfirm.omen';
  if (!canAct(s, h)) return null;
  if (interactTargets(s, h).some((x) => x.kind === 'fallen')) return 'hud.endConfirm.fallen';
  if (attackTargets(s, h).length) return 'hud.endConfirm.attack';
  return foesInSight(s) && steps ? 'hud.endConfirm' : null;
}
