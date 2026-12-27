import type { BlessingId } from '../../content/blessings';
import { t } from '../../i18n';
import { Icon } from '../forge/icons';
import { blessingRule } from './Road';

/** The blessing (or the omen) the company sets out with. */
export function BlessingChip({ id }: { id: BlessingId }) {
  return (
    <span className={`f-plate pointer-events-auto flex min-h-10 items-center gap-1.5 px-3 text-[0.84rem] ${id === 'omen' ? 'text-[#ff9c86]' : 'text-[#ffe2ac]'}`} title={blessingRule(id)}>
      <Icon name="candle" size={15} />
      {t(`blessing.${id}`)}
    </span>
  );
}
