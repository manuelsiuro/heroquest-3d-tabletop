// Mana as the interface shows it: what a spell costs, and why one cannot be cast.
import { MANA } from '../../content/spells';
import { maxMana, manaCost, roundsToCast } from '../../engine/mana';
import { steadyInSight } from '../../engine/queries';
import { canCast, spellTargets } from '../../engine/spells';
import type { GameState, HeroState, SpellDef } from '../../engine/types';
import { t } from '../../i18n';

/** A spell's price: a blue gem and a number (`short`: more than the hero has). */
export function ManaCost({ n, short, className = '' }: { n: number; short?: boolean; className?: string }) {
  return (
    <span className={`f-num inline-flex shrink-0 items-center gap-1 text-[0.85rem] leading-none ${short ? 'text-[#ff9c86]' : 'text-[#a9d2ff]'} ${className}`} title={t('mana.cost', { n })}>
      <span className="f-gem is-mana" style={{ width: 10, height: 10 }} aria-hidden="true" />
      <span aria-hidden="true">{n}</span>
      <span className="sr-only">{t('mana.cost', { n })}</span>
    </span>
  );
}

/** "Mana 4/6 · 1 comes back every round" */
export const manaLine = (h: HeroState): string => `${t('stat.manaShort', { n: h.mana, max: maxMana(h) })} · ${t('mana.back', { n: MANA.perRound })}`;

/** Why the hero cannot cast a spell now, in words (null: they can). */
export function whyNotCast(s: GameState, h: HeroState, sp: SpellDef): string | null {
  const err = canCast(s, h, sp.id);
  if (err === 'err.noMana') {
    const p = { cost: manaCost(h, sp.id), n: h.mana };
    const wait = roundsToCast(h, sp.id);
    return wait === null ? t('mana.never', { cost: p.cost, max: maxMana(h) }) : `${t('mana.short', p)} ${t('mana.wait', { n: wait })}`;
  }
  if (err) return t(err);
  if (spellTargets(s, h, sp.id).length) return null;
  return t(sp.heal ? 'err.noHurt' : sp.holds && steadyInSight(s) ? 'err.steady' : 'err.noSpellTarget');
}
