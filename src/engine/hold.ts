// Holding a foe: ice, a net, a stun, a pinning arrow. Any foe but a boss loses its whole next turn.
// A boss loses the move it prepares, or else its walk, and then shakes every hold off for a while.
// One rule for all that hold: the spells, the belt items, the finds and the skills come here.

import { BOSS } from '../content/bosses';
import type { Ctx } from './ctx';
import { steady } from './queries';
import { breakOmen } from './traits/omens';
import type { MonsterState } from './types';

/** Holds foe m. */
export function hold(ctx: Ctx, m: MonsterState) {
  if (m.boss) return holdBoss(ctx, m);
  m.frozen = true;
  ctx.ev.push({ t: 'frozen', id: m.id });
}

function holdBoss(ctx: Ctx, m: MonsterState) {
  const { s } = ctx;
  if (steady(s, m)) {
    ctx.ev.push({ t: 'steady', id: m.id });
    return;
  }
  m.steady = s.round + BOSS.steadyRounds;
  if (m.omen) return breakOmen(ctx, m, true);
  m.pinned = s.round;
  ctx.ev.push({ t: 'pinned', id: m.id });
}

/** Pins foe m to its tile through `rounds` monster turns; a boss is held instead, like by anything else. */
export function pin(ctx: Ctx, m: MonsterState, rounds: number) {
  if (m.boss) return holdBoss(ctx, m);
  m.pinned = ctx.s.round + rounds - 1;
  ctx.ev.push({ t: 'pinned', id: m.id });
}
