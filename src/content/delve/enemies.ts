// The Deep Vaults' own monsters on a generated floor. Once the generator has placed its band of
// ordinary monsters, some of them become one of the depths' own kinds (a gloom weaver, a murk
// wraith, a stonehide hulk) or a variant of their kind (a goblin hexer, a bone archer...), more
// often the deeper the floor. Bosses stay as they are. This has its own dice, drawn from the
// floor's seed, so the rest of the floor comes out the same whatever is decided here.

import type { MonsterPlacement, MonsterType } from '../../engine/types';
import { rng } from '../../lib/math';
import type { DelveSpec } from './spec';

/** A kind a placed monster may become: its chance at depth `from`, and how much it grows a floor deeper. */
interface Upgrade {
  kind: MonsterType;
  chance: number;
  from: number;
  perDepth: number;
}

/** The depths' own kinds, tried first for every placed monster. */
export const DEEP_KINDS: Upgrade[] = [
  { kind: 'weaver', chance: 0.04, from: 0, perDepth: 0.02 },
  { kind: 'wraith', chance: 0.04, from: 1, perDepth: 0.02 },
  { kind: 'hulk', chance: 0.03, from: 2, perDepth: 0.015 },
];

/** Variants of a kind, tried when no depth kind was chosen. */
export const VARIANTS: Partial<Record<MonsterType, Upgrade[]>> = {
  goblin: [{ kind: 'goblin_hexer', chance: 0.2, from: 0, perDepth: 0.04 }],
  orc: [{ kind: 'orc_crusher', chance: 0.15, from: 1, perDepth: 0.05 }],
  skeleton: [
    { kind: 'bone_archer', chance: 0.18, from: 0, perDepth: 0.03 },
    { kind: 'bone_knight', chance: 0.12, from: 1, perDepth: 0.04 },
  ],
  hound: [{ kind: 'hound_alpha', chance: 0.12, from: 1, perDepth: 0.03 }],
};

/** No more than this share of a floor's monsters becomes something else (so a floor stays winnable). */
const CAP = 0.45;
/** The last floor already holds the Deep Warden: its chances are scaled by this. */
const LAST_FLOOR = 0.5;

const chanceAt = (u: Upgrade, depth: number, k: number) => (depth < u.from ? 0 : Math.min(0.5, u.chance + (depth - u.from) * u.perDepth) * k);

/** One draw against a list of upgrades: the first whose chance comes up, or null. */
function roll(r: () => number, list: readonly Upgrade[], depth: number, k: number): MonsterType | null {
  for (const u of list) {
    const c = chanceAt(u, depth, k);
    if (c > 0 && r() < c) return u.kind;
  }
  return null;
}

/** Turns some of the placed monsters of a floor into the depths' kinds and variants (in place). */
export function deepenFoes(monsters: MonsterPlacement[], spec: DelveSpec, attempt: number, depth: number) {
  const r = rng(spec.seed * 7919 + spec.floor * 104729 + attempt * 31 + 6007);
  const cap = Math.floor(monsters.length * CAP);
  const k = spec.floor === spec.floors - 1 ? LAST_FLOOR : 1;
  let changed = 0;
  for (const m of monsters) {
    if (m.boss || changed >= cap) continue;
    const kind = roll(r, DEEP_KINDS, depth, k) ?? roll(r, VARIANTS[m.type] ?? [], depth, k);
    if (!kind) continue;
    m.type = kind;
    changed++;
  }
}
