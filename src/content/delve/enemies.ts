// The Deep Vaults' own monsters on a generated floor. Once the generator has placed its band of
// ordinary monsters, some of them become one of the depths' own kinds (a gloom weaver, a murk
// wraith, a stonehide hulk) or a variant of their kind (a goblin hexer, a bone archer...), more
// often the deeper the floor (the chances: content/delve/upgrades.ts). Bosses stay as they are. This
// has its own dice, drawn from the floor's seed, so the rest of the floor comes out the same
// whatever is decided here.

import { UPGRADE, DEEP_KINDS, VARIANTS, type Upgrade } from './upgrades';
import { MONSTERS } from '../monsters';
import type { MonsterPlacement, MonsterType } from '../../engine/types';
import { floorRand, isLastFloor, STREAM, type DelveSpec } from './spec';
import type { Rand } from '../../lib/draw';

const chanceAt = (u: Upgrade, depth: number, k: number) => (depth < u.from ? 0 : Math.min(UPGRADE.chanceMax, u.chance + (depth - u.from) * u.perDepth) * k);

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
  const cap = Math.floor(monsters.length * UPGRADE.cap);
  const k = isLastFloor(spec) ? UPGRADE.lastFloor : 1;
  let changed = 0;
  for (const m of monsters) {
    if (m.boss || changed >= cap) continue;
    const kind = roll(r, DEEP_KINDS, depth, k) ?? roll(r, VARIANTS[m.type] ?? [], depth, k);
    if (!kind) continue;
    m.type = kind;
    changed++;
  }
  // Depth-based enemy stat scaling on deeper floors (non-bosses only)
  if (depth >= 2) {
    for (const m of monsters) {
      if (m.boss) continue;
      const base = MONSTERS[m.type];
      if (r() < 0.3) m.body = (m.body ?? base.body) + 1;
      if (depth >= 3) {
        if (r() < 0.25) m.atk = Math.min(5, (m.atk ?? base.atk) + 1);
        if (r() < 0.2) m.def = Math.min(5, (m.def ?? base.def) + 1);
      }
    }
  }
}
