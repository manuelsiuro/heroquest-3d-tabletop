// The company on the road: its gear, levels, spells and finds, seen to anywhere. Buying waits for a village.
import { useState } from 'react';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import type { HeroClass } from '../../engine/types';
import { t } from '../../i18n';
import { CampfireButton } from '../camp/Campfire';
import { HeroPack } from '../market/HeroPack';
import { SpellBookButton } from '../market/SpellBook';

export function Company({ campaign, act, first = 'sellsword', onClose }: { campaign: Campaign; act: CampDo; /** Whose bags are open first. */ first?: HeroClass; onClose(): void }) {
  const [who, setWho] = useState<HeroClass>(first);
  const { equipment: e, trinket } = campaign.party.find((h) => h.cls === who)!;
  const gear = [e.weapon, e.helm && 'helm', e.shield && 'buckler', e.body, trinket].filter(Boolean).map((id) => t(`item.${id}.name`));
  return (
    <HeroPack campaign={campaign} who={who} onWho={setWho} act={act} onClose={onClose}>
      <div className="mb-4 flex flex-col gap-3">
        {gear.length > 0 && (
          <p className="text-[0.9rem] text-[#e8d6b2]">
            <span className="f-kicker mr-2 !text-[0.66rem]">{t('vale.company.gear')}</span>
            {gear.join(' · ')}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <SpellBookButton campaign={campaign} act={act} />
          <CampfireButton campaign={campaign} act={act} />
        </div>
      </div>
    </HeroPack>
  );
}
