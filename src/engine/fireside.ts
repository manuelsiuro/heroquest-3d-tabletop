// The talks by the fire (content/fireside.ts): which wait, what is said in them as things stand, and what the
// company remembers of them.

import { BOND, BOND_RANKS, heroesOf, PAIR_IDS, type BondRank, type PairId } from '../content/bonds';
import { FIRESIDE, type FireId, type FireLine } from '../content/fireside';
import { rankOf, type Bonds } from './bonds';
import type { Campaign } from './campaign';
import { holds } from './folk';
import { worldOf } from './journey';
import type { HeroClass } from './types';

export type FireWay = 'a' | 'b';

const none: Bonds = { points: {}, told: {} };
const talkId = (p: PairId, rank: BondRank): FireId => `${p}.${rank}`;

/** What a talk by the fire may know of. */
function fireFacts(c: Campaign): string[] {
  const { told, fell = [] } = c.bonds ?? none;
  return [...worldOf(c).facts, ...(c.region ? ['land:away'] : []), ...Object.keys(told).map((id) => `fire:${id}`), ...fell.map((h) => `fell:${h}`)];
}

export interface BondLine {
  pair: PairId;
  heroes: [HeroClass, HeroClass];
  points: number;
  rank: number;
  /** Points the next rank begins at (none: there is no other). */
  next?: number;
  /** The talk to have now. */
  waits?: FireId;
  /** The next talk is open, but not before this fact. */
  until?: string;
  /** Those that can be read again. */
  told: FireId[];
}

/** The company's six bonds. A pair's talks come in their order, one at a time. */
export function bondsOf(c: Campaign): BondLine[] {
  const b = c.bonds ?? none;
  const facts = fireFacts(c);
  return PAIR_IDS.map((pair): BondLine => {
    const points = b.points[pair] ?? 0;
    const rank = rankOf(points);
    const ids = BOND_RANKS.map((r) => talkId(pair, r));
    const open = ids.slice(0, rank).find((id) => !b.told[id]);
    const { needs } = open ? FIRESIDE[open] : {};
    const until = needs && !c.region && !facts.includes(needs) ? needs : undefined;
    return { pair, heroes: heroesOf(pair), points, rank, ...(rank < BOND.ranks.length ? { next: BOND.ranks[rank] } : {}), ...(until ? { until } : open ? { waits: open } : {}), told: ids.filter((id) => b.told[id]) };
  });
}

/** The talks waiting for a fire, one a pair at most. */
export const talksWaiting = (c: Campaign): FireId[] => bondsOf(c).flatMap((b) => b.waits ?? []);

/** `bond:<pair>` for each two who have had their last talk. */
export const settledBonds = (c: Campaign): string[] => PAIR_IDS.filter((p) => c.bonds?.told[talkId(p, 3)]).map((p) => `bond:${p}`);

/** What is said, as things stand: up to the player's choice, or with one made (`way`) to the end. */
export function fireLines(id: FireId, facts: readonly string[], way?: FireWay): FireLine[] {
  const { lines, ask, end = [] } = FIRESIDE[id];
  const said = [...lines, ...(ask ? (way ? [[ask.who, way] as const, ...ask[way], ...end] : []) : end)];
  return said.filter(([, , when]) => holds(when, facts));
}

export const fireLinesFor = (c: Campaign, id: FireId, way?: FireWay): FireLine[] => fireLines(id, fireFacts(c), way);

/** A talk as it was, line by line. */
export function toldLines(c: Campaign, id: FireId): FireLine[] {
  const { lines, ask, end = [] } = FIRESIDE[id];
  const all: FireLine[] = [...lines, ...(ask ? [[ask.who, 'a'] as const, ...ask.a, [ask.who, 'b'] as const, ...ask.b] : []), ...end];
  const said = c.bonds?.told[id] ?? [];
  return all.filter(([, line]) => said.includes(line));
}

/** The talk is over: what was said in it is remembered. */
export function talkOver(c: Campaign, id: FireId, way?: FireWay): Campaign {
  const b = c.bonds ?? none;
  return { ...c, bonds: { ...b, told: { ...b.told, [id]: fireLinesFor(c, id, way).map(([, line]) => line) } } };
}
