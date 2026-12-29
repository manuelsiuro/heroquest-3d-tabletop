// What the bot makes of a boss's announced move (engine/traits/omens.ts): it leaves the tiles, or
// stands by the one friend the move is aimed at, or stays where it is. Breaking one is among its actions (actions.ts).

import { cheb } from '../src/engine/board';
import { lineOfSight } from '../src/engine/los';
import { activeHero, boardOfState, onBoard, reachable, steady } from '../src/engine/queries';
import { omenHavens, omenHeroes, omens } from '../src/engine/traits/omens';
import type { GameState, HeroState, MonsterState } from '../src/engine/types';
import { hazardsOn } from './plan';
import { act, type BotRun, moveTo } from './run';

/** The announced moves that fall at the end of this round. */
const falling = (s: GameState): MonsterState[] => omens(s).filter((m) => m.omen!.due <= s.round);

/** The tiles marked to be struck at the end of this round. */
export const markedNow = (s: GameState): Set<number> => new Set(falling(s).flatMap((m) => (omenHavens(m).length ? [] : m.omen!.tiles)));

/** The hero stands where a move about to fall spares only those who have not left their tile. */
export function staysPut(s: GameState, h: HeroState): boolean {
  const i = h.y * boardOfState(s).w + h.x;
  return onBoard(h) && falling(s).some((m) => omenHavens(m).includes(i));
}

/** A hold does something for the company there: any foe but a boss, or a boss with a move to lose. */
export const worthHolding = (s: GameState, m: MonsterState): boolean => !m.boss || (m.omen !== undefined && !steady(s, m));

/** How many of the moves that fall this round would catch the company were hero h on tile i. */
function caughtAt(s: GameState, h: HeroState, i: number): number {
  const { w } = boardOfState(s);
  const at = { ...h, x: i % w, y: Math.floor(i / w) };
  const then = { ...s, heroes: s.heroes.map((o) => (o === h ? at : o)) };
  return falling(s).reduce((n, m) => n + omenHeroes(then, m).length, 0);
}

/** At the end of its turn, with steps left: the hero goes where a move about to fall catches fewest, still next to a foe if it can. */
export function dodge(run: BotRun) {
  const s = run.state;
  const h = activeHero(s);
  if (!onBoard(h) || !falling(s).length) return;
  const b = boardOfState(s);
  const now = caughtAt(s, h, h.y * b.w + h.x);
  if (!now) return;
  if (h.turn.rolled === null && !act(run, { a: 'roll' })) return;
  const me = activeHero(run.state);
  if (me.turn.moveLeft <= 0) return;
  const ranged = me.cls === 'ranger' || me.cls === 'arcanist';
  const beside = (i: number) => run.state.monsters.some((m) => m.alive && m.aware && cheb(m.x, m.y, i % b.w, Math.floor(i / b.w)) <= 1 && lineOfSight(b, run.state.doors, m.x, m.y, i % b.w, Math.floor(i / b.w)));
  const best = [...reachable(run.state, me.id)]
    .filter(([, walk]) => !hazardsOn(run.state, walk))
    .map(([i, walk]) => ({ i, score: caughtAt(run.state, me, i) * 100 + (beside(i) === ranged ? 10 : 0) + walk.length }))
    .sort((p, q) => p.score - q.score)[0];
  if (best && best.score < now * 100) moveTo(run, best.i);
}
