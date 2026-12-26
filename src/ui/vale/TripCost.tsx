// What a way costs, at a glance: time, meals and danger, and a word of warning.
import type { Trip } from '../../engine/vale';
import { t } from '../../i18n';
import { Icon, type IconName } from '../forge/icons';

const AMBER = 'text-[#ffcf8a]';
const RED = 'text-[#ff9c86]';
const GREEN = 'text-[#b8c98a]';
const PLAIN = 'text-[#e3d3b4]';

/** `brief`: numbers alone and the gravest word, for a phone on its side. */
export function TripCost({ trip, food, brief }: { trip: Trip; food: number; brief: boolean }) {
  const left = food - trip.meals;
  const danger = trip.risk > 0.35 ? RED : trip.risk > 0.15 ? AMBER : GREEN;
  const words = [
    trip.hungry ? { text: t('vale.trip.hungry'), tint: RED } : trip.meals && !left ? { text: t('vale.trip.last'), tint: AMBER } : null,
    trip.waits ? { text: t('vale.trip.waits', { place: t(`place.${trip.waits}.name`) }), tint: RED } : trip.sure ? { text: t('vale.trip.clear'), tint: GREEN } : trip.dark ? { text: t('vale.trip.dark'), tint: AMBER } : null,
  ].filter((x) => x !== null);
  const costs: Array<{ icon: IconName; words: string; short: string; tint: string; title?: string }> = [
    { icon: 'hourglass', words: t('vale.gives.time', { n: trip.watches }), short: `${trip.watches}`, tint: PLAIN },
    { icon: 'bag', words: t('vale.trip.meals', { n: trip.meals, have: food }), short: `${trip.meals}/${food}`, tint: trip.hungry ? RED : PLAIN },
    { icon: 'eye', words: t('vale.trip.risk', { n: Math.round(trip.risk * 100) }), short: `${Math.round(trip.risk * 100)}%`, tint: danger, title: t('vale.riskWhy') },
  ];
  return (
    <div className="px-1 text-[0.86rem] leading-snug">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-0.5">
        {costs.map((x) => (
          <li key={x.icon} className={`flex items-center gap-1.5 ${x.tint}`} title={x.title ?? x.words} aria-label={x.words}>
            <Icon name={x.icon} size={14} /> {brief ? x.short : x.words}
          </li>
        ))}
      </ul>
      {(brief ? words.slice(0, 1) : words).map((x) => <p key={x.text} className={x.tint}>{x.text}</p>)}
    </div>
  );
}
