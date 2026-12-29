// The five lands on screen: the emblem, the colour and the picture each is known by, and where the words
// of a screen go by the company's land.
import { PLACES, type PlaceId } from '../content/world/places';
import type { RegionId } from '../content/world/region';
import { REGIONS } from '../content/world/regions';
import type { World } from '../engine/vale';
import { t } from '../i18n';
import type { Ambience } from '../game/ambience/presets';
import type { IconName } from './forge/icons';

export const LAND_LOOK: Record<RegionId, { icon: IconName; tint: string; /** Its travel rule's sign. */ rule: IconName }> = {
  vale: { icon: 'landVale', tint: '#ff9a4a', rule: 'eye' },
  coast: { icon: 'landCoast', tint: '#6fc3d6', rule: 'hourglass' },
  dunes: { icon: 'landDunes', tint: '#f2b84b', rule: 'landDunes' },
  rime: { icon: 'landRime', tint: '#b9dcf5', rule: 'landRime' },
  deep: { icon: 'landDeep', tint: '#8fce7c', rule: 'candle' },
};

export const landName = (id: RegionId): string => t(`region.${id}.name`);

/** What its campaign is called at the camp, and the small line over it. */
export const storyName = (id: RegionId): string => t(id === 'vale' ? 'campaign.title' : `region.${id}.kicker`);
export const storyKicker = (id: RegionId): string => (id === 'vale' ? t('menu.campaign') : landName(id));

/** What the hour does to its roads: more dangerous at night, or safer where the nights are cool (`vale.riskWhy`, `vale.hint.2`). */
export const coolNights = (id: RegionId): boolean => REGIONS[id].rules.nightRisk < 0;
export const nightKey = (key: 'vale.riskWhy' | 'vale.hint.2', id: RegionId): string => (coolNights(id) ? `${key}.cool` : key);

/** Its picture (public/lands): its own map, from the air. (Its whole address: in a CSS variable a relative one is looked for beside the style sheet.) */
export const landPicture = (id: RegionId): string => new URL(`${import.meta.env.BASE_URL}lands/${id}.webp`, document.baseURI).href;

/** What its map is told of the company: its facts, and `done:<deed>` for each deed done at a place (the cage at the gibbet stands empty). */
export const deedsDone = (w: World): string[] => (Object.keys(w.deeds) as PlaceId[]).flatMap((p) => (PLACES[p].deed ? [`done:${PLACES[p].deed.id}`] : []));

/** The sounds and the song of its map. */
export const landScene = (id: RegionId = 'vale'): Ambience => (id === 'vale' ? 'vale' : `${id}map`);
