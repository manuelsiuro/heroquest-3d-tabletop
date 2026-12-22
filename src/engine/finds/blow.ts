// What the finds do in a fight: the dice against this foe, what a wound leaves on it, what a
// wound on the wearer meets. Only a power that asks for a die draws one.

import { FINDS, type FindId } from '../../content/finds/finds';
import { activePowers, findSum } from '../../content/finds/sum';
import { MONSTERS } from '../../content/monsters';
import { cheb } from '../board';
import type { Ctx } from '../ctx';
import { dreadLevel, onBoard } from '../queries';
import { next } from '../rng';
import type { GameState, HeroState, MonsterState } from '../types';
import { did, mark } from '../traits/passive';

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => cheb(a.x, a.y, b.x, b.y) <= 1;

/** Attack dice the hero's finds add against foe m, besides those of heroStatParts. */
export function findDice(s: GameState, h: HeroState, m: MonsterState): number {
  if (!h.finds) return 0;
  const { undead, construct } = MONSTERS[m.type];
  let n = 0;
  if (undead) n += findSum(h, 'undead');
  if (construct) n += findSum(h, 'construct');
  if (m.boss) n += findSum(h, 'lord');
  if (m.body < m.maxBody) n += findSum(h, 'cull');
  if (!s.heroes.some((o) => o !== h && onBoard(o) && near(o, h))) n += findSum(h, 'solo');
  if (s.heroes.some((o) => o !== h && onBoard(o) && near(o, m))) n += findSum(h, 'gang');
  if (h.body * 2 <= h.maxBody) n += findSum(h, 'brink');
  if (dreadLevel(s) >= 2) n += findSum(h, 'gloam');
  return n;
}

/** What is left of a blow at hero h: a slip (a die drawn only by a wearer of one), then grit. */
export function findGuard(ctx: Ctx, h: HeroState, damage: number): number {
  if (!h.finds || damage <= 0) return damage;
  const pct = findSum(h, 'slip');
  if (pct > 0 && next(ctx.s) * 100 < pct) return 0;
  return Math.max(1, damage - findSum(h, 'grit'));
}

/** After hero h wounded foe m, which still lives: stun, rend and cow. */
export function findWound(ctx: Ctx, h: HeroState, m: MonsterState) {
  if (!h.finds || !m.alive) return;
  const pct = findSum(h, 'stun');
  if (pct > 0 && !m.frozen && next(ctx.s) * 100 < pct) {
    m.frozen = true;
    ctx.ev.push({ t: 'frozen', id: m.id });
  }
  for (const [key, stat, floor] of [['rend', 'def', 0], ['cow', 'atk', 1]] as const) {
    if (m[stat] <= floor || (did(m, key) ?? 0) >= findSum(h, key)) continue;
    mark(m, key, (did(m, key) ?? 0) + 1);
    m[stat] -= 1;
    ctx.ev.push({ t: 'findFoe', id: m.id, stat, n: 1 });
  }
}

/** A saver not yet spent on this floor: the find and the Body it leaves. */
export function findSaver(h: HeroState): { id: FindId; body: number } | null {
  for (const { id, powers } of activePowers(h)) if (powers.saver && !h.finds!.saved?.includes(id)) return { id, body: powers.saver };
  return null;
}

/** What the gems a hero carries sell for. */
export const gemGold = (h: Pick<HeroState, 'finds'>): number =>
  (h.finds?.gems ?? []).reduce((n, id) => {
    const r = FINDS[id];
    return n + (r.kind === 'gem' ? r.gold : 0);
  }, 0);
