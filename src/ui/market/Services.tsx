// What a trader of the camp does besides trading: runes forged, a caster's focus, wounds tended,
// spell schools changed.
import type { CSSProperties } from 'react';
import { BLESSING_COST, SOLD_BLESSINGS } from '../../content/blessings';
import { WOUND_HEAL_COST } from '../../content/difficulty';
import { HEROES } from '../../content/heroes';
import { SCHOOLS } from '../../content/spells';
import type { TraderRule } from '../../content/traders';
import { bless, canBless, canHealWound, forgeUpgrade, healWound, setHeroSchools, type Campaign } from '../../engine/campaign';
import { canForge, forgeCost, forgedRunes, type ForgeKind } from '../../engine/gear';
import type { HeroClass, School } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { SchoolIcon, schoolColor } from '../components/art';
import { blessingRule } from '../camp/Road';
import { Icon } from '../forge/icons';

export type Service = NonNullable<TraderRule['services']>[number];

/** One service with its price: done already, for sale, or why not. */
function ServiceRow({ title, rule, cost, why, have = 'shop.owned', onBuy }: { title: string; rule: string; cost: number; why: string | null; have?: string; onBuy(): void }) {
  const owned = why === 'shop.owned';
  return (
    <li className="f-socket flex items-center gap-2.5 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <h4 className="font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{title}</h4>
        <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{rule}</p>
        {why && !owned && <p className="text-[0.76rem] text-[#ff9c86] italic">{t(why)}</p>}
      </div>
      {owned ? (
        <span className="flex shrink-0 items-center gap-1 font-display text-[0.76rem] font-bold text-[#d9a35a]">
          <Icon name="check" size={13} />
          {t(have)}
        </span>
      ) : (
        <button className={`f-btn shrink-0 !min-h-11 !px-2.5 !text-[0.82rem] ${why ? '' : 'f-btn-ember'}`} disabled={Boolean(why)} aria-label={t('market.serviceFor', { service: title, gold: cost })} onClick={onBuy}>
          <Icon name="coin" size={13} />
          <span className="f-num">{cost}</span>
        </button>
      )}
    </li>
  );
}

function Schools({ campaign, who, onChange }: { campaign: Campaign; who: HeroClass; onChange(c: Campaign): void }) {
  const limit = HEROES[who].schools;
  const cur = campaign.party.find((x) => x.cls === who)!.schools;
  if (!limit) return null;
  // picking one more than the hero may know lets the oldest go
  const pick = (sc: School) => {
    if (cur.includes(sc)) return;
    audio.play('click');
    onChange(setHeroSchools(campaign, who, [...cur, sc].slice(-limit)));
  };
  return (
    <li className="f-socket flex flex-col gap-2 px-3 py-2.5">
      <h4 className="font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{t('shop.schools')}</h4>
      <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{t('shop.schoolsDesc', { n: limit })}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {SCHOOLS.map((sc) => {
          const on = cur.includes(sc);
          return (
            <button
              key={sc}
              className={`f-choice flex min-h-11 items-center gap-1.5 px-2.5 py-1 text-[0.8rem] ${on ? 'is-on' : ''}`}
              style={{ '--c': schoolColor(sc) } as CSSProperties}
              aria-pressed={on}
              onClick={() => pick(sc)}
            >
              <SchoolIcon school={sc} size={14} />
              <span>{t(`school.${sc}`)}</span>
              {on && <Icon name="check" size={12} className="ml-auto text-[#ffcf8a]" />}
            </button>
          );
        })}
      </div>
    </li>
  );
}

const FORGE: Partial<Record<Service, ForgeKind[]>> = { forge: ['weaponRune', 'armorRune'], focus: ['focus'] };

export function Services({ campaign, who, services, onChange }: { campaign: Campaign; who: HeroClass; services: readonly Service[]; onChange(c: Campaign): void }) {
  const h = campaign.party.find((x) => x.cls === who)!;
  const pay = (sound: string, next: Campaign) => {
    audio.play(sound);
    onChange(next);
  };
  return (
    <ul className="flex flex-col gap-2">
      {services
        .flatMap((s) => FORGE[s] ?? [])
        .map((kind) => (
          <ServiceRow
            key={kind}
            title={t(`shop.${kind}`, { n: forgedRunes(h, kind) + (canForge(h, kind) === 'shop.owned' ? 0 : 1) })}
            rule={t(`shop.${kind}.desc`)}
            cost={forgeCost(h, kind)}
            why={canForge(h, kind)}
            onBuy={() => pay('buy', forgeUpgrade(campaign, who, kind))}
          />
        ))}
      {services.includes('heal') && (
        <ServiceRow title={t('wound.heal')} rule={h.wounds ? t('wound.badge', { n: h.wounds }) : t('wound.heal.desc')} cost={WOUND_HEAL_COST} why={canHealWound(h)} onBuy={() => pay('heal', healWound(campaign, who))} />
      )}
      {services.includes('blessing') && (
        <>
          <li className="px-1 pt-2">
            <h4 className="f-kicker">{t('blessing.title')}</h4>
            <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{t('blessing.intro')}</p>
          </li>
          {SOLD_BLESSINGS.map((id) => (
            <ServiceRow key={id} title={t(`blessing.${id}`)} rule={blessingRule(id)} cost={BLESSING_COST} why={canBless(campaign, id)} have="blessing.have" onBuy={() => pay('ward', bless(campaign, id))} />
          ))}
        </>
      )}
      {services.includes('schools') && <Schools campaign={campaign} who={who} onChange={onChange} />}
    </ul>
  );
}
