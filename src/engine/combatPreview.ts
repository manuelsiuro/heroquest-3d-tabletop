// Pure analytical combat odds calculator for pre-commit UI previews.
// Computes exact hit/block/crit/kill probabilities from the rune die without touching RNG.

import { HEROES } from '../content/heroes';
import { CRIT_BONUS } from '../content/loot';
import { SPELLS } from '../content/spells';
import { TRINKET } from '../content/trinkets';
import { boardOfState, heroAtk, heroById, heroRanged, isConstruct, isUndead, monsterById, rangedTargets } from './queries';
import { spellDice, talentDice } from './growth';
import type { GameState, HeroClass, SpellId } from './types';

export interface AttackPreview {
  atkDice: number;
  defDice: number;
  pierce: number;
  fire: boolean;
  ranged: boolean;
  avgDamage: number;
  critChance: number;
  killChance: number;
  minDamage: number;
  maxDamage: number;
}

export interface SpellPreview {
  spell: SpellId;
  atkDice?: number;
  defDice?: number;
  pierce?: number;
  heal?: number;
  saveChance?: number;
  avgDamage?: number;
  critChance?: number;
  killChance?: number;
  aoeTiles: number[];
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
export function attackOdds(atkDice: number, defDice: number, targetBody: number, pierce = 0): Pick<AttackPreview, 'avgDamage' | 'critChance' | 'killChance' | 'minDamage' | 'maxDamage'> {
  const n = Math.max(0, atkDice);
  const d = Math.max(0, defDice);
  const hp = Math.max(1, targetBody);
  const pBlade = 3 / 6;
  const pStarNonBlade = 1 / 3; // among non-Blade faces (Sun, Moon, Star), 1/3 is Star
  const pBlock = 2 / 6;

  let avgDamage = 0;
  let critChance = 0;
  let killChance = 0;
  let minDamage = Infinity;
  let maxDamage = 0;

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
        const dmg = Math.max(0, hits - effective);
        const p = pairProb * (1 - pCritGivenHits);
        avgDamage += p * dmg;
        if (dmg >= hp) killChance += p;
        if (dmg < minDamage) minDamage = dmg;
        if (dmg > maxDamage) maxDamage = dmg;
      }
      if (pCritGivenHits > 0) {
        const dmg = Math.max(1, hits - effective) + CRIT_BONUS;
        const p = pairProb * pCritGivenHits;
        avgDamage += p * dmg;
        if (dmg >= hp) killChance += p;
        if (dmg < minDamage) minDamage = dmg;
        if (dmg > maxDamage) maxDamage = dmg;
      }
    }
  }

  return {
    avgDamage,
    critChance,
    killChance,
    minDamage: minDamage === Infinity ? 0 : minDamage,
    maxDamage,
  };
}

/** Exact preview for a hero's weapon/bow attack against monster `targetId`. */
export function previewAttack(s: GameState, heroId: HeroClass, targetId: string): AttackPreview | null {
  const h = heroById(s, heroId);
  const m = monsterById(s, targetId);
  if (!h || !m || !m.alive) return null;
  const ranged = rangedTargets(s, h).some((t) => t.id === m.id) && !(Math.abs(h.x - m.x) <= 1 && Math.abs(h.y - m.y) <= 1);
  let atkDice = ranged ? heroRanged(h, m) : heroAtk(h, m);
  if (isConstruct(m)) atkDice += HEROES[h.cls].constructDice ?? 0;
  atkDice += talentDice(h, m);
  const pierce = h.trinket === 'cinder_ring' && isUndead(m) ? TRINKET.ringPierce : 0;
  const fire = h.kindled;
  const odds = attackOdds(atkDice, m.def, m.body, pierce);
  return { atkDice, defDice: m.def, pierce, fire, ranged, ...odds };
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

/** Preview for casting a spell on a foe or tile. */
export function previewSpell(s: GameState, heroId: HeroClass, spellId: SpellId, targetId?: string, tx?: number, ty?: number): SpellPreview {
  const h = heroById(s, heroId);
  const def = SPELLS[spellId];
  const aoeTiles = def.target === 'tile' && tx !== undefined && ty !== undefined ? blastTiles(s, tx, ty, def.radius ?? 1) : [];
  if (def.heal) return { spell: spellId, heal: def.heal, aoeTiles };
  const m = targetId ? monsterById(s, targetId) : undefined;
  if (!m) return { spell: spellId, aoeTiles };
  if (def.mindSave) {
    // Monster resists if it rolls >= 1 Moon or Star (2/6 per die)
    const resistProb = 1 - (4 / 6) ** Math.max(0, m.mind);
    return { spell: spellId, saveChance: 1 - resistProb, aoeTiles };
  }
  if (def.dice) {
    const atkDice = spellDice(h, def);
    const pierce = (def.pierce ?? 0) + (h.trinket === 'cinder_ring' && isUndead(m) ? TRINKET.ringPierce : 0);
    return { spell: spellId, atkDice, defDice: m.def, pierce, ...attackOdds(atkDice, m.def, m.body, pierce), aoeTiles };
  }
  return { spell: spellId, aoeTiles };
}
