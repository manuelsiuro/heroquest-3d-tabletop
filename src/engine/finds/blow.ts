// What the finds do in a fight: the dice against this foe, what a wound leaves on it, what a
// wound on the wearer meets. Only a power that asks for a die draws one.

import { type FindId } from '../../content/finds/finds';
import { isSet } from '../../content/finds/sets';
import { activePowers, findSum } from '../../content/finds/sum';
import { TALENT } from '../../content/growth';
import { TOGETHER } from '../../content/guard';
import { HEROES } from '../../content/heroes';
import { MONSTERS } from '../../content/monsters';
import { TRINKET } from '../../content/trinkets';
import { cheb } from '../board';
import type { Ctx } from '../ctx';
import { hasTalent, talentDice, talentPierce } from '../growth';
import { hold } from '../hold';
import { boardOfState, dreadLevel, onBoard, steady, touching } from '../queries';
import { next } from '../rng';
import { heroAtk, heroRanged } from '../stats';
import type { GameState, HeroState, MonsterState } from '../types';
import { did, mark } from '../traits/passive';

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => cheb(a.x, a.y, b.x, b.y) <= 1;

/** Attack dice the hero's finds add against foe m, besides those of heroStatParts. */
export function findDice(s: GameState, h: HeroState, m: MonsterState): number {
  const { undead, construct } = MONSTERS[m.type];
  let n = 0;
  if (undead) n += findSum(h, 'undead');
  if (construct) n += findSum(h, 'construct');
  if (m.boss) n += findSum(h, 'lord');
  if (m.body < m.maxBody) n += findSum(h, 'cull');
  if (!s.heroes.some((o) => o !== h && onBoard(o) && near(o, h))) n += findSum(h, 'solo');
  if (h.body * 2 <= h.maxBody) n += findSum(h, 'brink');
  if (dreadLevel(s) >= 2) n += findSum(h, 'gloam');
  return n;
}

/** The standing ally who touches foe m too: a blow of hero h's there is struck together. */
export const besideFoe = (s: GameState, h: HeroState, m: MonsterState): HeroState | undefined => s.heroes.find((o) => o !== h && onBoard(o) && touching(s, boardOfState(s), o.x, o.y, m.x, m.y));

/** Attack dice for the others beside foe m: a blow struck together, and the finds that ask for company, never more than TOGETHER.most in all. */
const togetherDice = (s: GameState, h: HeroState, m: MonsterState, ranged: boolean): number =>
  Math.min(TOGETHER.most, (!ranged && besideFoe(s, h, m) ? TOGETHER.dice : 0) + (s.heroes.some((o) => o !== h && onBoard(o) && near(o, m)) ? findSum(h, 'gang') : 0));

/** All the attack dice of hero h's own blow (or, `ranged`, shot) at foe m, before any gloom. */
export const blowDice = (s: GameState, h: HeroState, m: MonsterState, ranged: boolean): number =>
  (ranged ? heroRanged(h, m) : heroAtk(h, m)) + (MONSTERS[m.type].construct ? (HEROES[h.cls].constructDice ?? 0) : 0) + talentDice(h, m, ranged) + findDice(s, h, m) + togetherDice(s, h, m, ranged);

/** The blocks of foe m that whatever hero h strikes with goes through: the cinder ring's (the dead only), the finds' and the talents'. */
export const blowPierce = (h: HeroState, m: MonsterState): number => (h.trinket === 'cinder_ring' && MONSTERS[m.type].undead ? TRINKET.ringPierce : 0) + findSum(h, 'pierce') + talentPierce(h);

/** What is left of a blow at hero h: a slip (a die drawn only by a wearer of one), then grit. */
export function findGuard(ctx: Ctx, h: HeroState, damage: number): number {
  if (damage <= 0) return damage;
  const pct = findSum(h, 'slip');
  if (pct > 0 && next(ctx.s) * 100 < pct) return 0;
  return Math.max(1, damage - findSum(h, 'grit'));
}

/** After hero h wounded foe m, which still lives: stun (if the wound `mayHold` it), rend and cow. */
export function findWound(ctx: Ctx, h: HeroState, m: MonsterState, mayHold: boolean) {
  if (!m.alive) return;
  const pct = findSum(h, 'stun');
  if (mayHold && pct > 0 && !m.frozen && !steady(ctx.s, m) && next(ctx.s) * 100 < pct) {
    ctx.ev.push({ t: 'findPower', hero: h.id, power: 'stun', foe: m.id });
    hold(ctx, m);
  }
  const crack = hasTalent(h, 'cracked_plate') ? TALENT.crackDice : 0;
  for (const [key, stat, floor, most] of [['rend', 'def', 0, findSum(h, 'rend') + crack], ['cow', 'atk', 1, findSum(h, 'cow')]] as const) {
    if (m[stat] <= floor || (did(m, key) ?? 0) >= most) continue;
    mark(m, key, (did(m, key) ?? 0) + 1);
    m[stat] -= 1;
    ctx.ev.push({ t: 'findFoe', id: m.id, stat, n: 1 });
  }
}

/** A saver not yet spent on this floor: the find and the Body it leaves. */
export function findSaver(h: HeroState): { id: FindId; body: number } | null {
  // (no set holds one)
  for (const { id, powers } of activePowers(h)) if (powers.saver && !isSet(id) && !h.finds.saved?.includes(id)) return { id, body: powers.saver };
  return null;
}
