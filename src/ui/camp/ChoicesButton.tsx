import type { Campaign } from '../../engine/campaign';
import { choicesDue } from '../../engine/growth';
import { t } from '../../i18n';
import { Icon } from '../forge/icons';

/** The levels' choices put off: how many wait, and the way back to them. Nothing asks for them again. */
export const ChoicesButton = ({ campaign, onClick }: { campaign: Campaign; onClick(): void }) => (
  <button className="f-btn f-btn-ember !min-h-11 !px-3 !text-[0.84rem]" onClick={onClick}>
    <Icon name="crown" size={16} />
    {t('campaign.choices', { n: campaign.party.reduce((n, h) => n + choicesDue(h).length, 0) })}
  </button>
);
