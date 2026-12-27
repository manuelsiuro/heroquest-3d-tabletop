// What the catalogue creatures' traits change in a fight without a move of their own: the dice a
// foe rolls, the harm it shrugs off, the ailments it leaves. Reads MONSTERS[type].traits; a kind
// without traits changes nothing and draws nothing.

import { findProof } from '../../content/finds/sum';
import { MONSTERS } from '../../content/monsters';
import type { Ail } from '../../content/bestiary/traits';
import { cheb } from '../board';
import type { Ctx } from '../ctx';
import { dreadLevel, nearestHero, onBoard, terrainAt } from '../queries';
import type { GameState, HeroState, MonsterState, School } from '../types';

export const traitsOf = (m: Pick<MonsterState, 'type'>) => MONSTERS[m.type].traits;

/** How often (or in which round) monster m last did `key`; undefined: never. */
export const did = (m: MonsterState, key: string): number | undefined => m.did?.[key];
export function mark(m: MonsterState, key: string, n: number) {
  (m.did ??= {})[key] = n;
}

/** The Body no single blow takes a boss below in its first act: the second one always comes. */
export const actFloor = (m: MonsterState): number => (m.boss && m.phase === 1 && m.phase2At !== undefined ? Math.min(m.body, m.phase2At) : 0);

/** The best aura of a kind another living foe casts over m. */
function aura(s: GameState, m: MonsterState, kind: 'rally' | 'bulwark'): number {
  let best = 0;
  for (const o of s.monsters) {
    if (o === m || !o.alive || o.lurking) continue;
    const a = traitsOf(o)?.[kind];
    if (a && a[0] > best && cheb(o.x, o.y, m.x, m.y) <= a[1]) best = a[0];
  }
  return best;
}

/** Attack dice hero h loses to a foe's gloom. */
export function gloomOn(s: GameState, h: HeroState): number {
  let worst = 0;
  for (const o of s.monsters) {
    if (!o.alive || !o.aware) continue;
    const g = traitsOf(o)?.gloom;
    if (g && g[0] > worst && cheb(o.x, o.y, h.x, h.y) <= g[1]) worst = g[0];
  }
  return worst;
}

/** The defence dice foe m rolls. */
export const foeDefence = (s: GameState, m: MonsterState, ranged = false): number => m.def + aura(s, m, 'bulwark') + (ranged ? (traitsOf(m)?.cover ?? 0) : 0);

/** Attack dice foe m adds to its own against hero h, having walked `walked` tiles this turn. */
export function foeDice(s: GameState, m: MonsterState, h: HeroState, walked = 0): number {
  let n = aura(s, m, 'rally');
  const t = traitsOf(m);
  if (!t) return n;
  if (t.charge && walked >= t.charge[0]) n += t.charge[1];
  if (t.rage && m.body <= t.rage[0]) n += t.rage[1];
  if (t.swims && terrainAt(s, m.x, m.y) === 'water') n += t.swims;
  if (t.hunts && t.hunts[0] === h.id) n += t.hunts[1];
  if (t.lone && !s.heroes.some((o) => o !== h && onBoard(o) && cheb(o.x, o.y, h.x, h.y) <= 1)) n += t.lone;
  if (t.night && dreadLevel(s) >= 2) n += t.night;
  if (t.scent && h.body < h.maxBody) n += t.scent;
  return n;
}

/** What is left of `damage` once foe m's hide (a blow's only) and its bond with a school have had their say. */
export function soak(m: MonsterState, damage: number, school: School | undefined, blow: boolean): number {
  const t = traitsOf(m);
  if (!t || damage <= 0) return damage;
  let n = damage;
  if (school && t.weak === school) n += 1;
  if (blow && t.hide) n = Math.max(1, n - t.hide);
  if (school && t.ward?.[0] === school) n = Math.max(0, n - t.ward[1]);
  return n;
}

/** An ailment takes hold of a hero through the next `rounds` rounds (the stronger and the longer of two). */
export function setAil(ctx: Ctx, h: HeroState, ail: Ail, n: number, rounds: number) {
  if (!onBoard(h) || ctx.s.dev?.invulnerable || findProof(h, ail)) return;
  const was = h.ails?.[ail];
  const left = Math.max(was?.left ?? 0, rounds);
  (h.ails ??= {})[ail] = { n: Math.max(was?.n ?? 0, n), left };
  ctx.ev.push({ t: 'ail', hero: h.id, ail, n: h.ails[ail]!.n, rounds: left });
}

/** Tiles between (x, y) and the nearest hero. */
export function heroGap(s: GameState, x: number, y: number): number {
  const h = nearestHero(s, x, y);
  return h ? cheb(h.x, h.y, x, y) : 99;
}
