// A hero's trinket as a small medallion on the corner of their portrait; its name and rule on hover.
import type { TrinketId } from '../../engine/types';
import { t } from '../../i18n';
import { trinketRule } from '../contentText';
import { itemPicture } from './itemArt';
import { pair } from '../text';

/** Sits in a `relative` box (the portrait's wrapper), at its lower right corner. */
export function TrinketBadge({ id, size = 24 }: { id: TrinketId; size?: number }) {
  const name = t(`item.${id}.name`);
  return (
    <span
      className="absolute -right-1.5 -bottom-1 z-10 inline-flex items-center justify-center rounded-full bg-[radial-gradient(circle_at_50%_35%,#3a2a1c,#0f0b08_75%)] shadow-[0_0_0_1px_#8a6a3e,0_0_0_2px_#1a120c,0_0_8px_rgba(255,170,80,0.45)]"
      style={{ width: size, height: size }}
      title={`${name} · ${trinketRule(id)}`}
      role="img"
      aria-label={pair(t('trinket.slot'), name)}
    >
      <img src={itemPicture(id)} alt="" width={size - 4} height={size - 4} loading="lazy" decoding="async" draggable={false} className="pointer-events-none select-none" />
    </span>
  );
}
