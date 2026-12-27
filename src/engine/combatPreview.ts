// Pure analytical combat odds calculator for pre-commit UI previews.
// Computes exact hit/block/crit/kill probabilities from the rune die without touching RNG.

import { findSum } from '../content/finds/sum';
import type { FoePlan } from './ai';
import { besideFoe, blowDice, blowPierce } from './finds/blow';
import { CRIT_BONUS } from '../content/loot';
import { SPELLS } from '../content/spells';
import { boardOfState, heroById, meleeTargets, monsterById, rangedTargets, steady } from './queries';
import { burnDamage, spellDice, wordsMind } from './growth';
import { actFloor, did, foeDefence, gloomOn, soak, traitsOf } from './traits/passive';
import type { GameState, HeroClass, HeroState, MonsterState, School, SpellId } from './types';

export interface AttackPreview {
  atkDice: number;
  defDice: number;
  pierce: number;
  fire: boolean;
  ranged: boolean;
  /** The hero whose place beside the foe is worth a die. */
  beside?: HeroClass;
  avgDamage: number;
  critChance: number;
  killChance: number;
}

/** A spell on a foe: its dice and odds, or the chance the foe does not shake it off. */
export type SpellPreview = ({ landChance?: undefined; atkDice: number; defDice: number; pierce: number } & Odds) | { landChance: number; atkDice?: undefined; /** A boss that resists holds just now. */ steady?: true; /** What the hold takes from a boss: the move it prepares, or its walk. */ takes?: 'omen' | 'walk' };

type Odds = Pick<AttackPreview, 'avgDamage' | 'critChance' | 'killChance'>;

/** What a creature's ways and the hero's finds make of a blow. */
interface FoeWays {
  /** What its hide and its bond with a school leave of the damage. */
  take?: (damage: number) => number;
  /** The chance (per cent) it slips the blow altogether. */
  dodge?: number;
  /** A wound burns it for this much more at once (a find's sear). */
  sear?: number;
  /** It gets up once more with this much Body. */
  second?: number;
  /** A boss in its first act: no blow fells it. */
  acts?: boolean;
}

/** Binomial distribution P(X = k) for n fair trials with success probability p. */
function binom(n: number, k: number, p: number): number {
  if (n <= 0) return k === 0 ? 1 : 0;
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - i + 1)) / i;
  return c * p ** k * (1 - p) ** (n - k);
}

/**
 * Exact rune-die combat distribution (Blade 3/6, Star 1/6, foe block Moon|Star 2/6).
 * Matches resolveAttack() in src/engine/combat.ts including the monotonic crit rule:
 * dice >= 3 && hits >= 3 && (hits === dice || at least one Star rolled).
 */
export function attackOdds(atkDice: number, defDice: number, targetBody: number, pierce = 0, foe: FoeWays = {}): Odds {
  // what a creature's hide leaves of a blow, and the chance it slips it altogether
  const take = foe.take ?? ((x: number) => x);
  const sear = foe.sear ?? 0;
  const fells = (dmg: number) => (foe.acts ? false : foe.second ? dmg >= hp && sear >= foe.second : dmg > 0 && dmg + sear >= hp);
  // (a foe the blow itself fells does not burn)
  const dealt = (dmg: number) => dmg + (dmg > 0 && (dmg < hp || foe.second || foe.acts) ? sear : 0);
  const lands = 1 - (foe.dodge ?? 0) / 100;
  const n = Math.max(0, atkDice);
  const d = Math.max(0, defDice);
  const hp = Math.max(1, targetBody);
  const pBlade = 3 / 6;
  const pStarNonBlade = 1 / 3; // among non-Blade faces (Sun, Moon, Star), 1/3 is Star
  const pBlock = 2 / 6;

  let avgDamage = 0;
  let critChance = 0;
  let killChance = 0;

  for (let hits = 0; hits <= n; hits++) {
    const pHits = binom(n, hits, pBlade);
    if (pHits === 0) continue;

    // Probability of crit conditioned on rolling `hits` Blades out of `n` dice
    let pCritGivenHits = 0;
    if (n >= 3 && hits >= 3) {
      if (hits === n) pCritGivenHits = 1;
      else pCritGivenHits = 1 - (1 - pStarNonBlade) ** (n - hits);
    }
    critChance += pHits * pCritGivenHits;

    for (let blocks = 0; blocks <= d; blocks++) {
      const pBlocks = binom(d, blocks, pBlock);
      const effective = Math.max(0, blocks - pierce);
      const pairProb = pHits * pBlocks;

      if (pCritGivenHits < 1) {
        const dmg = take(Math.max(0, hits - effective));
        const p = pairProb * (1 - pCritGivenHits) * lands;
        avgDamage += p * dealt(dmg);
        if (fells(dmg)) killChance += p;
      }
      if (pCritGivenHits > 0) {
        const dmg = take(Math.max(1, hits - effective) + CRIT_BONUS);
        const p = pairProb * pCritGivenHits * lands;
        avgDamage += p * dealt(dmg);
        if (fells(dmg)) killChance += p;
      }
    }
  }

  return { avgDamage, critChance: critChance * lands, killChance };
}

/** The ways of foe m, and what the hero's finds add to a wound (combat.ts heroWound), for a blow of `school`. */
const waysOf = (h: HeroState, m: MonsterState, school: School | undefined, burn = 0): FoeWays => ({
  take: (n) => soak(m, n, school, true),
  dodge: traitsOf(m)?.dodge,
  sear: soak(m, findSum(h, 'sear'), 'ember', false) + soak(m, burn, 'ember', false),
  second: did(m, 'second') ? undefined : traitsOf(m)?.second,
  acts: actFloor(m) > 0,
});

/** Exact preview for a hero's weapon/bow attack against monster `targetId`. */
export function previewAttack(s: GameState, heroId: HeroClass, targetId: string): AttackPreview | null {
  const h = heroById(s, heroId);
  const m = monsterById(s, targetId);
  if (!h || !m || !m.alive) return null;
  // as the attack itself chooses (reducer.ts): a blow when one reaches
  const ranged = !meleeTargets(s, h).some((t) => t.id === m.id) && rangedTargets(s, h).some((t) => t.id === m.id);
  return oddsOf(s, h, m, ranged);
}

/** The odds of the guard's answer to foe `met` (ai.ts foePlans) on the tile where they meet; null when their blow is spent on another. */
export function previewMet(s: GameState, targetId: string, met: NonNullable<FoePlan['met']>): AttackPreview | null {
  const h = heroById(s, met.by);
  const m = monsterById(s, targetId);
  if (!h || !m || !met.strikes) return null;
  const { w } = boardOfState(s);
  return oddsOf(s, h, { ...m, x: met.tile % w, y: Math.floor(met.tile / w) }, met.ranged);
}

function oddsOf(s: GameState, h: HeroState, m: MonsterState, ranged: boolean): AttackPreview {
  const dice = blowDice(s, h, m, ranged);
  const atkDice = Math.max(Math.min(1, dice), dice - gloomOn(s, h));
  const pierce = blowPierce(h, m);
  const fire = h.kindled;
  const defDice = foeDefence(s, m, ranged);
  const odds = attackOdds(atkDice, defDice, m.body, pierce, waysOf(h, m, fire ? 'ember' : undefined));
  const beside = ranged ? undefined : besideFoe(s, h, m)?.id;
  return { atkDice, defDice, pierce, fire, ranged, ...(beside ? { beside } : {}), ...odds };
}

/** Square Chebyshev AoE tile indices inside the board around (cx, cy). */
export function blastTiles(s: GameState, cx: number, cy: number, radius = 1): number[] {
  const b = boardOfState(s);
  const out: number[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 0 && y >= 0 && x < b.w && y < b.h) {
        const i = y * b.w + x;
        if (b.region[i] >= 0) out.push(i);
      }
    }
  }
  return out;
}

/** What a spell cast on foe `targetId` may do; null when it neither rolls dice nor leaves the foe a Mind test. */
export function previewSpell(s: GameState, heroId: HeroClass, spellId: SpellId, targetId: string): SpellPreview | null {
  const h = heroById(s, heroId);
  const m = monsterById(s, targetId);
  const def = SPELLS[spellId];
  // a boss held not long ago shakes the hold off, whatever its Mind
  if (m && def.mindSave && steady(s, m)) return { landChance: 0, steady: true };
  // a foe resists on any Moon or Star, one die for each Mind (2 faces in 6)
  if (m && def.mindSave) return { landChance: (4 / 6) ** wordsMind(h, m), ...(m.boss ? { takes: m.omen ? 'omen' : 'walk' } : {}) };
  if (!m || !def.dice) return null;
  const atkDice = spellDice(h, def);
  const pierce = (def.pierce ?? 0) + blowPierce(h, m);
  const defDice = foeDefence(s, m);
  return { atkDice, defDice, pierce, ...attackOdds(atkDice, defDice, m.body, pierce, waysOf(h, m, def.school, burnDamage(h))) };
}
