// The company's pouch: the trophies its foes leave (./loot.ts) and the fittings of the finds it breaks
// down (./orders.ts), and how much a won quest adds to it.

import type { OrderId } from '../content/orders';
import { PART_IDS, TROPHY, type PartId, type Parts } from '../content/trophies';
import { isDelve, parseDelveId } from '../content/delve/spec';
import { isWorld, parseWorldId } from '../content/world/ids';
import type { GameState } from './types';

export interface Pouch {
  held: Parts;
  /** Orders made, in their order. */
  filled: OrderId[];
  /** The order the company works towards. */
  goal?: OrderId;
  /** Trophies the last descent into the Deep Vaults gave, all its floors together. */
  delve?: { run: string; n: number };
  /** Those the vale's roads and places fought for again gave since the last first victory. */
  road?: number;
}
export const emptyPouch = (): Pouch => ({ held: {}, filled: [] });

export const partsIn = (parts: Parts): number => PART_IDS.reduce((n, id) => n + (parts[id] ?? 0), 0);

/** Two lots of parts together (`sign` -1: the second taken from the first). */
export const plusParts = (a: Parts, b: Parts, sign: 1 | -1 = 1): Parts =>
  Object.fromEntries(PART_IDS.map((id): [PartId, number] => [id, (a[id] ?? 0) + sign * (b[id] ?? 0)]).filter(([, n]) => n > 0));

/** A descent's floors count together. */
const runOf = (questId: string): string => {
  const d = parseDelveId(questId)!;
  return `${d.size}-${d.floors}-${d.seed}`;
};
/** An ambush, or a place of the vale fought for again. */
const onRoad = (questId: string): boolean => {
  const id = parseWorldId(questId);
  return Boolean(id?.wild || id?.again);
};

/** The most trophies a quest may give (`first`: the company never won it), so that nothing can be farmed. */
export function trophiesLeft({ delve, road = 0 }: Pouch, questId: string, first: boolean): number {
  if (isDelve(questId)) return Math.max(0, TROPHY.delve - (delve?.run === runOf(questId) ? delve.n : 0));
  if (onRoad(questId)) return Math.max(0, TROPHY.road - road);
  return first ? TROPHY.quest : 0;
}

/** The pouch after a won quest: what was picked up there, and what the next ones may still give. */
export function pouchAfter(pouch: Pouch, { questId, hunt }: GameState, first: boolean): Pouch {
  const got = hunt?.got ?? {};
  const n = partsIn(got);
  const next: Pouch = { ...pouch, held: plusParts(pouch.held, got) };
  if (first) delete next.road;
  else if (n && isDelve(questId)) next.delve = { run: runOf(questId), n: n + (pouch.delve?.run === runOf(questId) ? pouch.delve.n : 0) };
  else if (n && isWorld(questId)) next.road = (pouch.road ?? 0) + n;
  return next;
}
