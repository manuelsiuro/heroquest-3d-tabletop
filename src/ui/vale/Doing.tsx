// One thing to do at a place, and what the places' deeds bring in a few words.
import type { Ref } from 'react';
import { PLACES, type DeedEffect, type PlaceDeed, type PlaceId } from '../../content/world/places';
import type { Campaign } from '../../engine/campaign';
import { runeFor, worldOf, type DeedGain } from '../../engine/journey';
import { deedReady } from '../../engine/vale';
import { t } from '../../i18n';
import { blessingRule } from '../camp/Road';
import { Icon, type IconName } from '../forge/icons';
import { pair } from '../text';

export interface DoingProps {
  icon: IconName;
  label: string;
  note?: string;
  cost?: number;
  disabled?: boolean;
  onClick(): void;
}

/** `main`: the thing to do first. */
export function Doing(props: DoingProps & { main?: boolean; button?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={props.button}
      className={`f-btn w-full !justify-start gap-3 !px-4 text-left ${props.main ? 'f-btn-ember !min-h-[3.25rem] [@media(max-height:520px)]:!min-h-11' : '!min-h-12'}`}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <Icon name={props.icon} size={18} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.95rem] leading-tight">{props.label}</span>
        {props.note && <span className={`block font-[family-name:var(--font-book)] text-[0.82rem] leading-snug font-normal tracking-normal normal-case opacity-85 [@media(max-height:520px)]:text-[0.74rem] [@media(max-height:520px)]:leading-tight`}>{props.note}</span>}
      </span>
      {Boolean(props.cost) && (
        <span className="f-num flex shrink-0 items-center gap-1 text-[0.86rem]">
          <Icon name="coin" size={13} />
          {props.cost}
        </span>
      )}
    </button>
  );
}

export const DEED_ICON: Record<DeedEffect[0], IconName> = { food: 'bag', purse: 'coin', item: 'flask', find: 'search', blessing: 'candle', scout: 'eye', rune: 'rune', fact: 'flame' };

const brings = (c: Campaign, p: PlaceId, e: DeedEffect): string => {
  switch (e[0]) {
    case 'food': return t('vale.gives.food', { n: e[1] });
    case 'purse': return t('road.gain.gold', { n: e[1] });
    case 'item': return t('road.gain.item', { n: e[2], item: t(`item.${e[1]}.name`) });
    case 'find': return t('road.gain.find');
    case 'blessing': return pair(t(`blessing.${e[1]}`), blessingRule(e[1]));
    case 'scout': return t('vale.gives.scout', { n: e[1] });
    case 'fact': return t(`vale.gives.fact.${p}`);
    case 'rune': {
      const hero = runeFor(c);
      return hero ? t('vale.gives.rune', { hero: t(`hero.${hero}.name`) }) : t('vale.noRune');
    }
  }
};

/** What a deed brings and how long it takes, or when it can be done again. */
export function deedNote(c: Campaign, p: PlaceId, deed: PlaceDeed): string {
  const w = worldOf(c);
  if (!deedReady(w, p)) return deed.days ? t('vale.deed.wait', { n: deed.days - (w.day - w.deeds[p]!) }) : t('vale.deed.over');
  const what = brings(c, p, deed.gives);
  return deed.watches ? `${what} · ${t('vale.gives.time', { n: deed.watches })}` : what;
}

/** What came of a deed, told. */
export function deedWords(p: PlaceId, gains: readonly DeedGain[]): string {
  const g = gains[0];
  const words = t(`vale.done.${PLACES[p].deed!.id}`, { n: 'n' in g ? g.n : 0, hero: 'hero' in g ? t(`hero.${g.hero}.name`) : '' });
  return g.t === 'item' || g.t === 'find' ? `${words} ${t('road.got.item', { hero: t(`hero.${g.hero}.name`), item: t(`item.${g.id}.name`) })}` : words;
}
