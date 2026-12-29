// The campaign's end as the camp shows it: the last choice while it waits (a campaign finished before
// there was one too), then the way back to the pages it led to.
import { regionIn } from '../../content/world/regions';
import { endingKey } from '../../content/world/regions/keys';
import type { Campaign } from '../../engine/campaign';
import { ledgerOf, ledgerWaits } from '../../engine/ending';
import { landKey, t } from '../../i18n';
import { Icon } from '../forge/icons';

export function EndingNote({ campaign, onEnding, onAgain }: { campaign: Campaign; onEnding(): void; onAgain(): void }) {
  const waits = ledgerWaits(campaign);
  const land = regionIn(campaign);
  if (!waits && !ledgerOf(campaign)) return null;
  return (
    <div className="f-socket flex flex-col gap-2 px-3.5 py-3">
      <p className="text-[0.92rem] leading-snug text-[#e8c27a]">{t(waits ? endingKey(land, 'waits') : landKey('campaign.allDone', land.id))}</p>
      <button className={`f-btn !min-h-11 ${waits ? 'f-btn-ember' : ''}`} onClick={onEnding}>
        <Icon name="book" size={16} />
        {t(waits ? 'ending.decideNow' : 'ending.again')}
      </button>
      {!waits && (
        <button className="f-btn !min-h-11" onClick={onAgain}>
          <Icon name="scroll" size={16} />
          {t('ending.on.again')}
        </button>
      )}
    </div>
  );
}
