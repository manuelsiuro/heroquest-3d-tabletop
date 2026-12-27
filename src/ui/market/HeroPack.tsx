// A hero's finds between quests: worn, taken off, handed to a companion; and their gold, shared.
import { useState, type ReactNode } from 'react';
import { campGive, campShed, campWear, transferGold, type Campaign } from '../../engine/campaign';
import { HERO_ORDER, type HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { Modal } from '../components/Modal';
import { Finds, hasFinds } from '../hud/Finds';
import { HeroLevel } from '../camp/LevelUp';
import { HeroStats, HeroTabs } from './HeroBar';

function GiveGold({ campaign, who, onChange }: { campaign: Campaign; who: HeroClass; onChange(c: Campaign): void }) {
  const others = HERO_ORDER.filter((c) => c !== who);
  const [chosen, setChosen] = useState<HeroClass>(others[0]);
  const to = chosen === who ? others[0] : chosen;
  const { gold } = campaign.party.find((x) => x.cls === who)!;
  const amounts = [50, 100].filter((n) => n < gold);
  return (
    <section className="mt-5">
      <h3 className="f-kicker mb-2">{t('shop.transfer')}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="min-h-11 rounded-sm border border-[rgba(200,160,110,0.3)] bg-[#14100d] px-2 text-[0.9rem] text-[#eadbbf]"
          value={to}
          aria-label={t('shop.transferTo')}
          onChange={(e) => setChosen(e.target.value as HeroClass)}
        >
          {others.map((c) => (
            <option key={c} value={c}>
              {t(`hero.${c}.name`)}
            </option>
          ))}
        </select>
        {[...amounts, gold].map((n) => (
          <button
            key={n}
            className="f-btn !min-h-11 !px-3 !text-[0.8rem]"
            disabled={gold <= 0}
            onClick={() => {
              audio.play('buy');
              onChange(transferGold(campaign, who, to, n));
            }}
          >
            {t('shop.transferAmount', { n })}
          </button>
        ))}
      </div>
    </section>
  );
}

/** `children`: what else the screen it opens on has to show of the hero. */
export function HeroPack({ campaign, who, onWho, onChange, onClose, children }: { campaign: Campaign; who: HeroClass; onWho(c: HeroClass): void; onChange(c: Campaign): void; onClose(): void; children?: ReactNode }) {
  const h = campaign.party.find((x) => x.cls === who)!;
  const change = (next: Campaign) => {
    audio.play('click');
    onChange(next);
  };
  return (
    <Modal title={t(`hero.${who}.name`)} kicker={t('market.pack')} onClose={onClose}>
      <HeroTabs party={campaign.party} who={who} onPick={onWho} size={48} />
      <div className="mt-3 mb-4">
        <HeroStats h={h} />
      </div>
      <HeroLevel h={h} camp={{ campaign, onChange }} />
      {children}
      {hasFinds(h) ? (
        <Finds
          h={h}
          others={HERO_ORDER.filter((c) => c !== who)}
          free
          on={{
            wear: (c, id) => change(campWear(campaign, c, id)),
            shed: (c, slot) => change(campShed(campaign, c, slot)),
            give: (c, to, id) => change(campGive(campaign, c, to, id)),
          }}
        />
      ) : (
        <p className="text-[0.92rem] text-[#cdbb98] italic">{t('market.noFinds')}</p>
      )}
      <GiveGold campaign={campaign} who={who} onChange={onChange} />
    </Modal>
  );
}
