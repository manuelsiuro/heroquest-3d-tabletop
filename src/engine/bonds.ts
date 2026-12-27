// The heroes' bonds (content/bonds.ts): what two of them do for each other in a quest is counted from its
// events, and a quest won adds it up for the campaign. The talks a new rank opens: fireside.ts.

import { BOND, BOND_DEEDS, BOND_RANKS, PAIR_IDS, type BondDeed, type PairId } from '../content/bonds';
import type { FireId } from '../content/fireside';
import { cheb, type Board } from './board';
import type { Ctx } from './ctx';
import { lineOfSight } from './los';
import { onBoard } from './queries';
import type { GameEvent, GameState, HeroClass, HeroState } from './types';

/** What a campaign keeps of them. */
export interface Bonds {
  points: Partial<Record<PairId, number>>;
  /** The talks that are over, each with the lines that were said. */
  told: Partial<Record<FireId, string[]>>;
  /** Who went down in the last quest won. */
  fell?: HeroClass[];
}

/** What a quest knows of them (`GameState.bonds`): the ranks it began with, and what was done since. */
export interface QuestBonds {
  rank: Partial<Record<PairId, number>>;
  done: Partial<Record<PairId, Partial<Record<BondDeed, number>>>>;
  /** Pairs whose softened blow is spent. */
  eased: PairId[];
}

export const pairOf = (a: HeroClass, b: HeroClass): PairId => PAIR_IDS.find((p) => p === `${a}.${b}` || p === `${b}.${a}`)!;

export const rankOf = (points: number): number => BOND.ranks.filter((n) => points >= n).length;

export const questBonds = (b?: Bonds): QuestBonds => ({
  rank: Object.fromEntries(PAIR_IDS.map((p) => [p, rankOf(b?.points[p] ?? 0)])),
  done: {},
  eased: [],
});

/** Whether these two know each other this well (never in a quest that knows of no bonds). */
const close = (s: GameState, a: HeroClass, b: HeroClass, rank: number) => (s.bonds?.rank[pairOf(a, b)] ?? 0) >= rank;

/** More Body for h, when it is this friend who helps them up. */
export const raiseBonus = (s: GameState, by: HeroClass, h: HeroClass): number => (close(s, by, h, BOND.raiseRank) ? BOND.raiseBody : 0);

/** Side by side: within a tile, no wall or shut door between. */
const beside = (s: GameState, b: Board, h: HeroState, o: HeroState) => o !== h && onBoard(o) && cheb(o.x, o.y, h.x, h.y) <= 1 && lineOfSight(b, s.doors, o.x, o.y, h.x, h.y);

/** The friend beside h who takes the edge off this blow, if one can. */
export const easing = ({ s, b }: Ctx, h: HeroState, damage: number): HeroState | undefined =>
  damage < BOND.easeFrom ? undefined : s.heroes.find((o) => o !== h && close(s, o.id, h.id, BOND.easeRank) && !s.bonds!.eased.includes(pairOf(o.id, h.id)) && beside(s, b, h, o));

/** Counts what a step's events say the heroes did for each other. */
export function countBonds({ s, b, ev }: Pick<Ctx, 's' | 'b' | 'ev'>) {
  if (!s.bonds) return;
  const { done } = s.bonds;
  const count = (a: HeroClass, o: HeroClass, deed: BondDeed) => {
    const d = (done[pairOf(a, o)] ??= {});
    d[deed] = (d[deed] ?? 0) + 1;
  };
  // whose spell, skill or potion is at work
  let doer: HeroClass | null = null;
  const helped = new Set<HeroClass>();
  for (const e of ev) {
    if (e.t === 'phase') doer = null;
    else if (e.t === 'cast' || e.t === 'use' || e.t === 'findUse' || e.t === 'skill') doer = e.hero;
    else if (e.t === 'raise' && e.by) count(e.by, e.hero, 'raise');
    else if (isAid(e) && doer && e.to !== doer && !helped.has(e.to)) {
      helped.add(e.to);
      count(doer, e.to, 'aid');
    } else if (e.t === 'death' && e.who.kind === 'monster' && e.by) {
      const h = s.heroes.find((x) => x.id === e.by)!;
      for (const o of s.heroes) if (beside(s, b, h, o)) count(h.id, o.id, 'beside');
    }
  }
}

const isAid = (e: GameEvent): e is Extract<GameEvent, { t: 'heal' | 'mana' | 'buff' }> => (e.t === 'heal' && (e.cause === 'spell' || e.cause === 'item')) || e.t === 'mana' || (e.t === 'buff' && e.buff === 'ward');

/** Whether a pair did enough of this in the quest for it to count. */
const deedDone = (s: GameState, p: PairId, deed: BondDeed): boolean => (s.bonds?.done[p]?.[deed] ?? 0) >= (deed === 'beside' ? BOND.besideFoes : 1);

/** What a quest brings each pair. `again`: not the first time it was won, or a fight that never ends. */
function bondGains(s: GameState, again: boolean): Array<{ pair: PairId; points: number; deeds: BondDeed[] }> {
  return PAIR_IDS.flatMap((pair) => {
    const deeds = BOND_DEEDS.filter((d) => deedDone(s, pair, d));
    const all = deeds.reduce((n, d) => n + BOND.points[d], 0);
    const points = again ? Math.min(BOND.again, all) : all;
    return points ? [{ pair, points, deeds }] : [];
  });
}

/** The company's bonds once a quest is won. */
export function bondsAfter(b: Bonds | undefined, end: GameState, again: boolean): Bonds | undefined {
  if (!end.bonds) return b;
  const points = { ...b?.points };
  // (past the last rank there is nothing to count)
  for (const g of bondGains(end, again)) points[g.pair] = Math.min(BOND.ranks[BOND_RANKS.length - 1], (points[g.pair] ?? 0) + g.points);
  const fell = end.heroes.filter((h) => h.falls || !h.alive).map((h) => h.id);
  return { points, told: b?.told ?? {}, ...(fell.length ? { fell } : {}) };
}
