// The lists that open above the action row: the hero's spells and the belt.
import type { ReactNode } from 'react';
import { beltCount, canUse } from '../../engine/queries';
import { canCast, heroSpells, spellTargets } from '../../engine/spells';
import type { BeltItem, GameState, HeroState, SpellId } from '../../engine/types';
import { t } from '../../i18n';
import { beltError, beltRule, spellDesc } from '../contentText';
import { ItemArt } from '../forge/itemArt';
import { SpellArt } from '../forge/spellArt';

/**
 * The frame stays put and the list scrolls when it is taller than the room between the top bar and
 * the action bar (an Arcanist's six spells on a phone).
 */
function ListPanel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      className="f-panel pointer-events-auto anim-rise flex w-full max-w-2xl flex-col px-3 pt-3 pb-4"
      style={{ maxHeight: 'calc(100dvh - var(--topbar-h, 80px) - var(--toolbar-h, 80px) - var(--safe-bottom, 0px) - 24px)' }}
      role="menu"
      aria-label={label}
    >
      {children}
    </div>
  );
}

export function SpellList({ s, h, onCast }: { s: GameState; h: HeroState; onCast(spell: SpellId): void }) {
  return (
    <ListPanel label={t('act.spells')}>
      <div className="scroll-y grid min-h-0 gap-1.5 sm:grid-cols-2">
        {heroSpells(h).map((sp) => {
          const err = canCast(s, h, sp.id);
          const tg = err ? [] : spellTargets(s, h, sp.id);
          const ok = !err && tg.length > 0;
          const used = h.usedSpells.includes(sp.id);
          const why = err ?? (ok ? null : 'err.noSpellTarget');
          return (
            <button
              key={sp.id}
              role="menuitem"
              className="f-socket f-slot !flex-row !items-center !justify-start !gap-2.5 px-2.5 py-2 text-left"
              disabled={!ok}
              onClick={() => onCast(sp.id)}
              title={why ? t(why) : undefined}
            >
              <SpellArt id={sp.id} size={44} className={ok ? '' : '[&>img]:opacity-50 [&>img]:grayscale'} />
              <span className="min-w-0">
                <span className={`block text-[0.85rem] ${used ? 'line-through opacity-60' : ''}`}>{t(`spell.${sp.id}.name`)}</span>
                <span className="block font-[family-name:var(--font-book)] text-[0.8rem] leading-snug font-normal tracking-normal text-[#a9987a]">{spellDesc(sp.id)}</span>
                {why && !used && <span className="block font-[family-name:var(--font-book)] text-[0.78rem] leading-snug font-normal tracking-normal text-[#ff9c86] italic">{t(why)}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <p className="px-3 pt-1.5 text-[0.8rem] text-[#a9987a] italic">{t('spell.once')}</p>
    </ListPanel>
  );
}

/** One row per item carried; a disabled row says why. */
export function BeltList({ s, h, belt, live, onBelt }: { s: GameState; h: HeroState; belt: BeltItem[]; /** The hero may be given orders now. */ live: boolean; onBelt(item: BeltItem): void }) {
  return (
    <ListPanel label={t('act.belt')}>
      <div className="scroll-y flex min-h-0 flex-col gap-1.5 sm:flex-row">
        {belt.map((it) => {
          const why = live ? canUse(s, h, it) : 'err.acted';
          const err = why && beltError(it, why);
          return (
            <button
              key={it}
              role="menuitem"
              className="f-socket f-slot !flex-row !items-center !justify-start !gap-2.5 px-2.5 py-2 text-left sm:flex-1"
              disabled={Boolean(err)}
              onClick={() => onBelt(it)}
              title={err ? t(err) : undefined}
            >
              <ItemArt id={it} size={44} className={err ? '[&>img]:opacity-50 [&>img]:grayscale' : ''} />
              <span className="min-w-0">
                <span className="block text-[0.85rem]">
                  {t(`item.${it}.name`)} <span className="f-num text-[#e8c27a]">×{beltCount(h, it)}</span>
                </span>
                <span className="block font-[family-name:var(--font-book)] text-[0.8rem] leading-snug font-normal tracking-normal text-[#a9987a] normal-case">{beltRule(it)}</span>
                {err && <span className="block font-[family-name:var(--font-book)] text-[0.78rem] leading-snug font-normal tracking-normal text-[#ff9c86] italic normal-case">{t(err)}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </ListPanel>
  );
}
