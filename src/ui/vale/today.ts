// The day on a land's map: its weather, and what the land's own rule makes of the day and the hour.
import { VALE } from '../../content/world/places';
import type { RegionDef } from '../../content/world/region';
import { regionOf } from '../../content/world/regions';
import { weatherOf, weatherOn, type BoardWeather, type Weather } from '../../content/world/weather';
import type { World } from '../../engine/vale';
import { t } from '../../i18n';
import type { IconName } from '../forge/icons';

const SKY: Record<BoardWeather, IconName> = { clear: 'sun', mist: 'mist', rain: 'rain', snow: 'landRime', drizzle: 'droplet', sand: 'wind' };

/** The weather on the roads from where the company stands. */
const skyAt = (w: World): BoardWeather => weatherOn(w.day, regionOf(w.at).tracks.find((x) => x.a === w.at || x.b === w.at)!.land);

/** The sky the map is to show: the day's, which a land's recipe makes its own; only the marches' frost falls from a clear one. */
export const mapSky = (w: World): Weather => (skyAt(w) === 'snow' && weatherOf(w.day) === 'clear' ? 'snow' : weatherOf(w.day));

export function skyOf(w: World): { icon: IconName; words: string } {
  const sky = skyAt(w);
  return { icon: SKY[sky], words: t(`weather.${sky}`) };
}

/** What the land's rule means now; `good`: it helps, `sky`: the weather does it, and is named with it. Null: nothing today. */
export function ruleNow(w: World): { words: string; good: boolean; sky?: true } | null {
  const land = regionOf(w.at);
  const { slow, noonMeals } = land.rules;
  const hours = hoursOf(land);
  if (hours) {
    const good = hours.includes(w.watch);
    return { words: t(`region.${land.id}.${good ? 'open' : 'shut'}`), good };
  }
  if (slow && weatherOn(w.day, slow.land) === slow.weather) return { words: t(`region.${land.id}.today`, { n: slow.watches }), good: false, sky: true };
  if (noonMeals && w.watch === VALE.noon) return { words: t(`region.${land.id}.today`, { n: noonMeals }), good: false };
  return null;
}

/** The hours its special roads can be walked, if it has any. */
const hoursOf = ({ tracks }: RegionDef) => tracks.find((x) => x.open)?.open;
