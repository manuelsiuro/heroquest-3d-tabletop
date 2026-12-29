// Where finds (content/finds) turn up: in chests, by their kind and the depth, and on slain foes. A
// delve floor's chests are filled here, with one rune for the whole company on every floor but the
// last (dice of its own, STREAM.finds); a written quest's are, game by game, in engine/casting.ts.

import { FINDS, FIND_IDS, type FindId } from './finds';
import { NEVER_DRAWN } from './legends';
import type { ChestKind, QuestDef } from '../../engine/types';
import { tierOf, tierWeight } from '../bestiary/haunting';
import { delveObjective, floorRand, isLastFloor, STREAM, type DelveSpec } from '../delve/spec';
import { pick, type Rand } from '../../lib/draw';

export const FIND_LOOT = {
  /** Chance a chest of each kind holds a find, and what each floor deeper adds. */
  chest: { small: 0.12, ornate: 0.5, strongbox: 0.45, trapped: 0.3, pile: 0.12, rack: 0.4 } satisfies Record<ChestKind, number>,
  perDepth: 0.05,
  /** Chance a slain foe that drops loot leaves one: an ordinary foe, and an elite (a boss or a named foe always does). */
  foe: 0.12,
  elite: 0.4,
  /** However lucky a company is, no more often than this is a find a great one. */
  luckMost: 0.9,
  /** Of the finds drawn for a company that has begun a set, at least this share are among its missing pieces (all its sets together). */
  set: 0.15,
};

/** The tier from which a find is a great one (content/finds/grades.ts). */
export const GREAT_TIER = 4;

/** What a company's own finds mean for a draw (engine/finds/sets.ts): those never drawn for it, and those it leans toward. */
export interface Lean {
  never: ReadonlySet<FindId>;
  toward: ReadonlySet<FindId>;
}
const NO_LEAN: Lean = { never: new Set(), toward: new Set() };

type Group = 'arms' | 'jewels' | 'used' | 'gem';
const groupOf = (id: FindId): Group | 'rune' => {
  const r = FINDS[id];
  if (r.kind === 'worn') return r.slot === 'weapon' || r.slot === 'armour' || r.slot === 'offhand' ? 'arms' : 'jewels';
  return r.kind === 'use' ? 'used' : r.kind;
};

/** What each kind of chest tends to hold. */
const FAVOURS: Record<ChestKind | 'any', Record<Group, number>> = {
  any: { arms: 1, jewels: 1, used: 1.4, gem: 0.8 },
  small: { arms: 0.4, jewels: 1, used: 2, gem: 0.6 },
  ornate: { arms: 0.6, jewels: 2, used: 0.7, gem: 1 },
  strongbox: { arms: 1.2, jewels: 1, used: 0.5, gem: 1.5 },
  trapped: { arms: 0.8, jewels: 1.2, used: 1, gem: 1 },
  pile: { arms: 0.4, jewels: 0.4, used: 1.5, gem: 1.5 },
  rack: { arms: 3, jewels: 0, used: 0.3, gem: 0 },
};

/** The finds of a depth with their whole-number weights (the seeded draws take integers). No runes: those are a floor's prize; nor the relics of the lands, which lie in one place each. */
export function findTable(depth: number, from: ChestKind | 'any' = 'any'): Array<[FindId, number]> {
  const out: Array<[FindId, number]> = [];
  for (const id of FIND_IDS) {
    const g = groupOf(id);
    if (g === 'rune' || NEVER_DRAWN.has(id)) continue;
    const w = Math.round(tierWeight(tierOf(id), depth) * FAVOURS[from][g] * 10);
    if (w > 0) out.push([id, w]);
  }
  return out;
}

/** A table as it is for a company: without what it is never given (nor what was `met`), and leaning toward the sets it has begun, as far as the table holds their pieces. */
export function tableFor(table: Array<[FindId, number]>, { never, toward }: Lean, met?: ReadonlySet<FindId>): Array<[FindId, number]> {
  const rows = table.filter(([id]) => !never.has(id) && !met?.has(id));
  const wanted = rows.filter(([id]) => toward.has(id));
  if (!wanted.length) return rows;
  const sum = (list: Array<[FindId, number]>) => list.reduce((n, [, w]) => n + w, 0);
  const lacks = (FIND_LOOT.set * sum(rows) - sum(wanted)) / (1 - FIND_LOOT.set);
  const more = Math.max(0, Math.round(lacks / wanted.length));
  return rows.map(([id, w]) => [id, toward.has(id) ? w + more : w]);
}

/**
 * A find from a company's table (tableFor). `luck`: how much likelier than the table has it a great one
 * is (0.25: a quarter), up to nine times in ten.
 */
function pickFind(left: Array<[FindId, number]>, r: Rand, luck: number): FindId {
  if (!luck) return pick(r, left);
  const weight = (rows: typeof left) => rows.reduce((n, [, w]) => n + w, 0);
  const great = left.filter(([id]) => tierOf(id) >= GREAT_TIER);
  const plain = left.filter(([id]) => tierOf(id) < GREAT_TIER);
  if (!great.length || !plain.length) return pick(r, left);
  const chance = Math.min(FIND_LOOT.luckMost, (weight(great) / weight(left)) * (1 + luck));
  return pick(r, r() < chance ? great : plain);
}

/** The find a chest of this kind holds at a depth, if any (none of those `met`). */
export function chestFind(kind: ChestKind, depth: number, r: Rand, met: ReadonlySet<FindId>, luck = 0, lean = NO_LEAN): FindId | null {
  if (r() >= FIND_LOOT.chest[kind] + FIND_LOOT.perDepth * depth) return null;
  return pickFind(tableFor(findTable(depth, kind), lean, met), r, luck);
}

/** A find of a depth or a little better, of any kind but a rune (none of those `met`). */
export const drawFind = (depth: number, r: Rand, met: ReadonlySet<FindId>, luck = 0, lean = NO_LEAN): FindId => pickFind(tableFor(findTable(depth + 1), lean, met), r, luck);

const RUNES = FIND_IDS.filter((id) => groupOf(id) === 'rune');

/**
 * Puts the floor's finds in its chests (in place) and picks its rune: won with a floor's goal (the
 * altars, the reliquary, the captive), or, where the goal is only the stair, in the chest farthest
 * from the start.
 */
export function placeFinds(q: QuestDef, spec: DelveSpec, attempt: number, depth: number) {
  const r = floorRand(spec, attempt, STREAM.finds);
  const met = new Set<FindId>();
  for (const c of q.chests) {
    const id = c.kind && chestFind(c.kind, depth, r, met);
    if (!id) continue;
    met.add(id);
    c.finds = [id];
  }
  if (isLastFloor(spec)) return;
  // a run never meets the same rune twice: its floors walk one shuffled list (drawn from the seed alone)
  const list = floorRand({ ...spec, floor: 0 }, 0, STREAM.runes);
  const order = RUNES.map((id) => [list(), id] as const).sort((a, b) => a[0] - b[0]);
  q.rune = q.prize = order[spec.floor % order.length][1];
  if (delveObjective(spec) !== 'escape' && q.objective.kind !== 'escape') return;
  const [x, y] = q.start[0];
  const far = (c: { x: number; y: number }) => Math.abs(c.x - x) + Math.abs(c.y - y);
  const chests = q.chests.filter((c) => c.kind && !c.locked);
  if (!chests.length) return;
  const c = chests.reduce((a, b) => (far(b) > far(a) ? b : a));
  c.finds = [...(c.finds ?? []), q.rune];
  delete q.prize;
}

/** Whether the floor's rune waits in a chest (otherwise it is won with the floor). */
export const runeInChest = (q: Pick<QuestDef, 'rune' | 'chests'>): boolean => Boolean(q.rune && q.chests.some((c) => c.finds?.includes(q.rune!)));
