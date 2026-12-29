// The sheet of a place: what it is, the quest it holds, and what the company can do there.
import type { Ref } from 'react';
import { questPay } from '../../content/reckoning';
import { PLACES, type PlaceId } from '../../content/world/places';
import { regionOf } from '../../content/world/regions';
import type { Campaign } from '../../engine/campaign';
import { errands, worldOf } from '../../engine/journey';
import type { LeadLine } from '../../engine/logbook';
import type { QuestDef } from '../../engine/types';
import { daysToReturn, deedOpen, type Trip } from '../../engine/vale';
import { t } from '../../i18n';
import { Icon } from '../forge/icons';
import { chapterAnd, questT } from '../text';
import { DEED_ICON, deedNote, Doing, type DoingProps } from './Doing';
import { Errands, storyOver } from './Errands';
import { newsAnywhere } from './guide';
import { TripCost } from './TripCost';

export function PlaceSheet({ campaign: c, leads, sel, here, walking, short, quest, again, words, trip, doings, button, onPick }: {
  campaign: Campaign;
  /** What the company was told of. */
  leads: readonly LeadLine[];
  sel: PlaceId;
  /** The company stands there. */
  here: boolean;
  walking: boolean;
  short: boolean;
  quest: QuestDef | null;
  /** That quest brings the company back to a place it won. */
  again: boolean;
  /** What the place is like now (an i18n key). */
  words: string;
  /** The way there. */
  trip: Trip | null;
  doings: DoingProps[];
  /** The thing to do first. */
  button: Ref<HTMLButtonElement>;
  onPick(p: PlaceId): void;
}) {
  const w = worldOf(c);
  const place = PLACES[sel];
  const { deed } = place;
  const quiet = daysToReturn(w, sel);
  const [main, ...others] = doings;
  return (
    <article className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
      <div className={`scroll-y flex min-h-0 flex-col ${short ? 'gap-1.5 px-5 pt-4 pb-1' : 'gap-3 px-7 pt-7 pb-2'}`}>
        <div>
          <p className="f-kicker !text-[0.66rem]">{here ? t('vale.here') : trip ? t('vale.trip', { when: t(`vale.when.${trip.arrival}`) }) : ' '}</p>
          <h2 className={`f-title leading-tight ${short ? 'text-[1.2rem]' : 'text-[1.45rem]'}`}>{t(`place.${sel}.name`)}</h2>
        </div>
        <p className={`text-[#e3d3b4] ${short ? 'text-[0.86rem] leading-snug' : 'text-[0.96rem] leading-relaxed'}`}>{t(words)}</p>
        {quest && (
          <p className="text-[0.92rem] leading-snug text-[#e3d3b4]">
            <span className="f-kicker mr-2 !text-[0.66rem] !text-[#ff9a4a]">{t('objective.label')}</span>
            {questT(quest.id, 'goal')}
            <span className="mt-1 flex flex-wrap items-center gap-x-4 text-[#e8c27a]">
              <span>{place.story ? chapterAnd(quest.id, questT(quest.id, 'title'), t(`place.${sel}.name`)) : again ? t('vale.again.desc', { n: quest.order }) : t('vale.level', { n: quest.order })}</span>
              {quest.reward > 0 && (
                <span className="f-num flex items-center gap-1.5">
                  <Icon name="coin" size={13} />
                  {t('campaign.reward', { n: questPay(quest.reward, c) })}
                </span>
              )}
            </span>
          </p>
        )}
        {!here && deed && deedOpen(w, sel) && (
          <p className="flex items-start gap-2 text-[0.88rem] leading-snug text-[#cdbb98]">
            <Icon name={DEED_ICON[deed.gives[0]]} size={15} className="mt-0.5 shrink-0 text-[#d9a35a]" />
            <span>
              <b className="text-[#f0dcb4]">{t(`vale.deed.${deed.id}`)}</b> · {deedNote(c, sel, deed)}
            </span>
          </p>
        )}
        {Boolean(quiet) && <p className="text-[0.86rem] text-[#a8977a] italic">{t('vale.again.wait', { n: quiet! })}</p>}
        {others.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {others.map((d) => (
              <Doing key={d.label} {...d} disabled={d.disabled || walking} />
            ))}
          </div>
        )}
        {here && <Errands all={errands(c)} at={w.at} over={storyOver(c)} heard={leads.filter((l) => !l.struck).length} news={newsAnywhere(c)} onPick={onPick} />}
      </div>
      {/* the thing to do first is always in sight */}
      <div className={`flex shrink-0 flex-col gap-1.5 pt-1.5 ${short ? 'px-4 pb-3.5' : 'px-6 pb-5'}`}>
        {trip && <TripCost land={regionOf(sel).id} trip={trip} food={w.food} brief={short} />}
        <Doing main button={button} {...main} disabled={main.disabled || walking} />
      </div>
    </article>
  );
}
