// The company at a trader's: who buys (their purse under the portrait), and the chosen hero's dice.
import { HERO_ORDER, type HeroClass, type PartyHero } from '../../engine/types';
import { choicesDue } from '../../engine/growth';
import { heroAtk, heroDef, heroSpeed } from '../../engine/stats';
import { newFinds } from '../../engine/finds/carry';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { NewDot } from '../forge/grade';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { TrinketBadge } from '../forge/trinket';
import { LevelBadge } from '../hud/Growth';

export const Purse = ({ gold }: { gold: number }) => (
  <span className="f-num flex items-center gap-1 text-[0.8rem] tracking-normal text-[#e8c27a]">
    <Icon name="coin" size={11} />
    <span className="sr-only">{t('stat.gold')}</span>
    {gold}
  </span>
);

export function HeroTabs({ party, who, onPick, size, names }: { party: PartyHero[]; who: HeroClass | null; onPick(c: HeroClass): void; size: number; names?: boolean }) {
  return (
    <div className="pointer-events-auto flex justify-center gap-2 sm:gap-4 [@media(max-height:520px)]:gap-1.5" role="tablist" aria-label={t('campaign.party')}>
      {HERO_ORDER.map((c) => {
        const h = party.find((x) => x.cls === c)!;
        const on = c === who;
        return (
          <button
            key={c}
            role="tab"
            aria-selected={on}
            aria-label={names ? undefined : `${t(`hero.${c}.name`)}, ${t('stat.gold')} ${h.gold}${h.level ? `, ${t('xp.level', { n: h.level })}` : ''}`}
            className="f-tab"
            onClick={() => {
              if (on) return;
              audio.play('click');
              onPick(c);
            }}
          >
            <span className="relative flex">
              <FramedPortrait cls={c} size={size} hot={on} dim={who !== null && !on} />
              {h.level && <LevelBadge level={h.level} waiting={choicesDue(h).length > 0} className="absolute -top-1 -left-1 z-10" />}
              {h.trinket && <TrinketBadge id={h.trinket} size={22} />}
            </span>
            {names && <span className="max-w-[4.875rem] truncate">{t(`hero.${c}.name`)}</span>}
            <Purse gold={h.gold} />
          </button>
        );
      })}
    </div>
  );
}

/** The hero's dice, wounds, and the way into their bags. */
export function HeroStats({ h, onPack }: { h: PartyHero; onPack?(): void }) {
  const fresh = newFinds(h).length;
  return (
    <div className="flex items-center gap-x-3 text-[0.78rem] text-[#cdbb98] [@media(max-height:520px)]:flex-wrap [@media(max-height:520px)]:gap-y-2">
      <div className="flex min-w-0 flex-auto flex-wrap gap-x-3 gap-y-0.5 font-display text-[0.74rem] tracking-[0.04em]">
        <span>
          {t('stat.abbr.attack')} <strong className="text-[#f0dcb4]">{heroAtk(h)}</strong>
        </span>
        <span>
          {t('stat.abbr.defence')} <strong className="text-[#f0dcb4]">{heroDef(h)}</strong>
        </span>
        <span>
          {t('stat.abbr.speed')} <strong className="text-[#f0dcb4]">{heroSpeed(h)}+</strong>
        </span>
        {Boolean(h.wounds) && <span className="font-bold text-[#ff9c86]">{t('wound.badge', { n: h.wounds! })}</span>}
      </div>
      {onPack && (
        <button className="f-btn shrink-0 !min-h-11 !px-3 !text-[0.8rem]" onClick={onPack}>
          <Icon name="bag" size={16} />
          {t('market.pack')}
          {fresh > 0 && (
            <>
              <NewDot />
              <span className="sr-only">, {t('find.newCount', { n: fresh })}</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
