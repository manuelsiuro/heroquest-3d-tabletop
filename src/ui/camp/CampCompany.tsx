import type { ReactNode } from 'react';
import type { Campaign } from '../../engine/campaign';
import { heroDef, heroSpeed } from '../../engine/stats';
import { choicesDue } from '../../engine/growth';
import { t } from '../../i18n';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { TrinketBadge } from '../forge/trinket';
import { LevelBadge } from '../hud/Growth';
import { SpellBookButton } from '../market/SpellBook';
import { untried } from './untried';
import { CampfireButton } from './Campfire';

/** Phones: an icon button with its name under it, on the line of the heroes' gold. */
const Named = ({ label, children }: { label: string; children: ReactNode }) => (
  <span className="flex flex-col items-center gap-0.5">
    {children}
    <span className="font-display text-[0.72rem] font-bold text-[#cdbb98] [text-shadow:0_1px_3px_#000]" aria-hidden="true">
      {label}
    </span>
  </span>
);

/** The company under the war table: its wounds, trinkets and gold, the market and the spell book. */
export function CampCompany({ campaign: c, tall, onMarket, onCampaign }: { campaign: Campaign; tall: boolean; onMarket(): void; onCampaign(c: Campaign): void }) {
  return (
    <div className={`pointer-events-auto flex items-end ${tall ? 'gap-1.5' : 'flex-wrap justify-center gap-x-2'}`}>
      <ul className={`flex ${tall ? 'gap-1' : 'gap-1.5'}`} aria-label={t('campaign.party')}>
        {c.party.map((p) => {
          const def = heroDef(p);
          const gear = [p.equipment.weapon && t(`item.${p.equipment.weapon}.name`), p.equipment.body && t(`item.${p.equipment.body}.name`), p.trinket && t(`item.${p.trinket}.name`)]
            .filter(Boolean)
            .join(' · ');
          return (
            <li
              key={p.cls}
              className="flex flex-col items-center gap-0.5"
              title={`${t(`hero.${p.cls}.name`)} — ${gear || t(`hero.${p.cls}.class`)}${p.level ? ` · ${t('xp.level', { n: p.level })}` : ''} · ${t('stat.defence')} ${def} · ${t('stat.speed')} ${heroSpeed(p)}+${p.wounds ? ` · ${t('wound.badge', { n: p.wounds })}` : ''}`}
            >
              <span className="relative flex">
                <FramedPortrait cls={p.cls} size={tall ? 40 : 52} />
                {p.level && <LevelBadge level={p.level} waiting={choicesDue(p).length > 0} className="absolute -top-1 -left-1 z-10" />}
                {p.trinket && <TrinketBadge id={p.trinket} size={tall ? 20 : 22} />}
                {Boolean(p.wounds) && (
                  <span
                    className="absolute -top-1 -right-1 rounded-full border border-[#ff7a6a] bg-[#5a140e] px-1 text-[0.65rem] font-bold leading-tight text-[#ffd5ce]"
                    aria-label={t('wound.badge', { n: p.wounds! })}
                  >
                    −{p.wounds}
                  </span>
                )}
              </span>
              <span className="f-num flex items-center gap-1 text-[0.78rem] text-[#e8c27a] [text-shadow:0_1px_3px_#000]">
                <Icon name="coin" size={11} />
                {p.gold}
              </span>
            </li>
          );
        })}
      </ul>
      {!untried(c) && (
        <>
          {tall ? (
            <Named label={t('campaign.market')}>
              <button className="f-btn f-btn-icon" onClick={onMarket} aria-label={t('campaign.market')}>
                <Icon name="coin" size={20} />
              </button>
            </Named>
          ) : (
            <button className="f-btn mb-5" onClick={onMarket}>
              <Icon name="coin" size={18} />
              {t('campaign.market')}
            </button>
          )}
          {tall ? (
            <Named label={t('spells.title')}>
              <SpellBookButton icon campaign={c} onChange={onCampaign} />
            </Named>
          ) : (
            <SpellBookButton className="mb-5" campaign={c} onChange={onCampaign} />
          )}
          {tall ? (
            <Named label={t('fire.name')}>
              <CampfireButton icon campaign={c} onChange={onCampaign} />
            </Named>
          ) : (
            <CampfireButton className="mb-5" campaign={c} onChange={onCampaign} />
          )}
        </>
      )}
    </div>
  );
}
