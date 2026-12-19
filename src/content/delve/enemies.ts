// The Deep Vaults' own monsters on a generated floor. Once the generator has placed its band of
// ordinary monsters, some of them become one of the depths' own kinds (a gloom weaver, a murk
// wraith, a stonehide hulk) or a variant of their kind (a goblin hexer, a bone archer...), more
// often the deeper the floor (the chances: content/deepFoes.ts). Bosses stay as they are. This
// has its own dice, drawn from the floor's seed, so the rest of the floor comes out the same
// whatever is decided here.

import { DEEP_FOES, DEEP_KINDS, VARIANTS, type Upgrade } from '../deepFoes';
import type { MonsterPlacement, MonsterType } from '../../engine/types';
import type { Rand } from './grid';
import { floorRand, STREAM, type DelveSpec } from './spec';

const chanceAt = (u: Upgrade, depth: number, k: number) => (depth < u.from ? 0 : Math.min(DEEP_FOES.chanceMax, u.chance + (depth - u.from) * u.perDepth) * k);

/** One draw against a list of upgrades: the first whose chance comes up, or null. */
function roll(r: Rand, list: readonly Upgrade[], depth: number, k: number): MonsterType | null {
  for (const u of list) {
    const c = chanceAt(u, depth, k);
    if (c > 0 && r() < c) return u.kind;
  }
  return null;
}

/** Turns some of the placed monsters of a floor into the depths' kinds and variants (in place). */
export function deepenFoes(monsters: MonsterPlacement[], spec: DelveSpec, attempt: number, depth: number) {
  const r = floorRand(spec, attempt, STREAM.foes);
  const cap = Math.floor(monsters.length * DEEP_FOES.cap);
  const k = spec.floor === spec.floors - 1 ? DEEP_FOES.lastFloor : 1;
  let changed = 0;
  for (const m of monsters) {
    if (m.boss || changed >= cap) continue;
    const kind = roll(r, DEEP_KINDS, depth, k) ?? roll(r, VARIANTS[m.type] ?? [], depth, k);
    if (!kind) continue;
    m.type = kind;
    changed++;
  }
}
