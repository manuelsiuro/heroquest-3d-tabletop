// How hard a monster or a band is to beat, as one plain number: what the generator weighs the
// catalogue's creatures by (content/bestiary/haunting.ts), and the lords (content/delve/spec.ts).

import type { MonsterPlacement } from '../../engine/types';
import { MONSTERS } from '../monsters';

type Fighter = Pick<MonsterPlacement, 'type' | 'body' | 'atk' | 'def'>;

/** What a monster deals and how long it lasts, as two plain numbers (its ways counted roughly). */
function mettle(m: Fighter): { deals: number; lasts: number } {
  const d = MONSTERS[m.type];
  const t = d.traits;
  let deals = Math.max(m.atk ?? d.atk, (d.ranged?.dice ?? 0) + 0.5);
  let lasts = (m.body ?? d.body) + (m.def ?? d.def) * 0.5;
  // each strike more is a whole attack
  if (t?.flurry) deals *= 1 + 0.6 * t.flurry;
  if (t?.breath) deals += t.breath[0] * 0.5;
  if (t?.poison || t?.burn || t?.hex) deals += 0.8;
  if (t?.sweep || d.heavy) deals += 0.5;
  if (t?.summon) deals += 2.5;
  if (t?.leech || t?.mend) lasts += 1;
  // a move of its own; every foe it calls is one more to fight
  if (d.signature) deals += d.signature.aim === 'all' ? 1.3 : 0.8;
  for (const st of d.signature?.steps ?? []) if (st[0] === 'call') deals += 1.8 * st[2];
  if (t?.regen || t?.second || t?.split) lasts += 1;
  if (t?.hide || d.phases) lasts *= 1.3;
  if (t?.dodge) lasts *= 1 + t.dodge / 100;
  return { deals, lasts };
}

/** How hard a band is to beat. All strike at first, and fewer as they fall, so numbers count for more than their sum. */
export function threatOf(band: readonly Fighter[]): number {
  let deals = 0;
  let lasts = 0;
  for (const m of band) {
    const x = mettle(m);
    deals += x.deals;
    lasts += x.lasts;
  }
  return band.length ? (deals * lasts * (1 + 1 / band.length)) / 2 : 0;
}
