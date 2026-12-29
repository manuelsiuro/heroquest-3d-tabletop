// What there is to mark on the board of a boss's announced move (omenMarks.ts draws it): plain data.
import { moveKey } from '../../content/bosses';
import { monsterVisible, steady, visibleOf } from '../../engine/queries';
import { omenHavens, omens, omenTiles } from '../../engine/traits/omens';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';

export interface OmenSign {
  id: string;
  /** The tiles the move falls on. */
  tiles: number[];
  /** The tiles a hero is safe on, for a move that falls on whoever left them. */
  havens: number[];
  /** It falls at the end of this round. */
  now: boolean;
  /** The move's name and the Body to take before it breaks. */
  move?: { name: string; left: number };
  /** It resists holds for now. */
  steady: boolean;
}

/** What there is to mark for each boss the company sees (the tiles it has explored). */
export function omenSigns(s: GameState): OmenSign[] {
  const vis = visibleOf(s);
  const plotting: OmenSign[] = omens(s).map((m) => ({
    id: m.id,
    tiles: omenTiles(s, m).filter((i) => s.explored[i] === 1),
    havens: omenHavens(m).filter((i) => s.explored[i] === 1),
    now: m.omen!.due <= s.round,
    move: { name: t(moveKey(m)!), left: m.omen!.left },
    steady: steady(s, m),
  }));
  const braced = s.monsters.filter((m) => m.alive && !m.omen && steady(s, m) && monsterVisible(s, vis, m)).map((m) => ({ id: m.id, tiles: [], havens: [], now: false, steady: true }));
  return [...plotting, ...braced];
}
