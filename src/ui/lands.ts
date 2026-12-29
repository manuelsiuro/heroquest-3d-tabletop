// The five lands on screen: the emblem, the colour and the picture each is known by, and where the words
// of a screen go by the company's land.
import type { RegionId } from '../content/world/region';
import { t } from '../i18n';
import type { IconName } from './forge/icons';

export const LAND_LOOK: Record<RegionId, { icon: IconName; tint: string; /** Its travel rule's sign. */ rule: IconName }> = {
  vale: { icon: 'landVale', tint: '#ff9a4a', rule: 'eye' },
  coast: { icon: 'landCoast', tint: '#6fc3d6', rule: 'hourglass' },
  dunes: { icon: 'landDunes', tint: '#f2b84b', rule: 'flame' },
  rime: { icon: 'landRime', tint: '#b9dcf5', rule: 'landRime' },
  deep: { icon: 'landDeep', tint: '#8fce7c', rule: 'candle' },
};

export const landName = (id: RegionId): string => t(`region.${id}.name`);

/** Its picture (public/lands): its own map, from the air. */
export const landPicture = (id: RegionId): string => `${import.meta.env.BASE_URL}lands/${id}.webp`;
