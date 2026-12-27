// What a trader of the camp does besides trading: runes forged, finds broken down, a caster's focus, wounds tended,
// spell schools changed, a hero's levels chosen anew.
import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { BLESSING_COST, SOLD_BLESSINGS } from '../../content/blessings';
import { WOUND_HEAL_COST } from '../../content/difficulty';
import { CAMPAIGN } from '../../content/growth';
import { HEROES } from '../../content/heroes';
import { SCHOOLS } from '../../content/spells';
import type { TraderRule } from '../../content/traders';
import { bless, canBless, canHealWound, cannotForge, canRetrain, choicesMade, forgeUpgrade, healWound, retrain, retrainCost, setHeroSchools, type Campaign } from '../../engine/campaign';
import { forgeCost, forgedRunes, forgeTrophies, type ForgeKind } from '../../engine/gear';
import { trophiesIn } from '../../engine/pouch';
import type { HeroClass, School } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { SchoolIcon, schoolColor } from '../components/art';
import { LevelUp } from '../camp/LevelUp';
import { blessingRule } from '../camp/Road';
import { Confirm } from '../components/Modal';
import { Icon } from '../forge/icons';
import { BreakDown } from '../orders/BreakDown';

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

/** A hero's choices taken back for gold, then made again at once. */
function Retraining({ campaign, who, onChange }: { campaign: Campaign; who: HeroClass; onChange(c: Campaign): void }) {
  const [step, setStep] = useState<'ask' | 'choose' | null>(null);
  const h = campaign.party.find((x) => x.cls === who)!;
  const words = { hero: t(`hero.${who}.name`), n: choicesMade(h), gold: retrainCost(h), each: CAMPAIGN.retrain };
  return (
    <>
      <ServiceRow title={t('retrain.title')} rule={t('retrain.desc', words)} cost={words.gold} why={canRetrain(campaign, h)} onBuy={() => setStep('ask')} />
      {step &&
        // (out of the stall's panel, which would cut it)
        createPortal(
          step === 'ask' ? (
            <Confirm
              title={t('retrain.title')}
              text={t('retrain.sure', words)}
              yes={t('retrain.yes', words)}
              onNo={() => setStep(null)}
              onYes={() => {
                audio.play('buy');
                setStep('choose');
                onChange(retrain(campaign, who));
              }}
            />
          ) : (
            <LevelUp campaign={campaign} who={who} onChange={onChange} onLater={() => setStep(null)} onDone={() => setStep(null)} />
          ),
          document.body,
        )}
    </>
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
        .map((kind) => {
          const why = cannotForge(campaign, h, kind);
          const trophies = why === 'shop.owned' ? 0 : forgeTrophies(h, kind);
          return (
            <ServiceRow
              key={kind}
              title={t(`shop.${kind}`, { n: forgedRunes(h, kind) + (why === 'shop.owned' ? 0 : 1) })}
              rule={trophies ? t('forge.master', { n: trophies, have: trophiesIn(campaign.pouch?.held ?? {}) }) : t(`shop.${kind}.desc`)}
              cost={forgeCost(h, kind)}
              why={why}
              onBuy={() => pay('buy', forgeUpgrade(campaign, who, kind))}
            />
          );
        })}
      {services.includes('salvage') && <BreakDown key={who} campaign={campaign} who={who} onChange={onChange} />}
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
      {services.includes('retrain') && <Retraining key={who} campaign={campaign} who={who} onChange={onChange} />}
    </ul>
  );
}
