import { questPay } from '../../content/reckoning';
import type { PlaceId } from '../../content/world/places';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { ledgerWaits } from '../../engine/ending';
import { placeOf } from '../../content/world/places';
import type { QuestDef } from '../../engine/types';
import { t } from '../../i18n';
import type { QuestMark } from '../../render/menuState';
import { Icon } from '../forge/icons';
import { EndingNote } from '../ending/EndingNote';
import { chapterName } from '../text';
import { CampDifficulty } from './DifficultyButton';
import { QuestStatus } from './QuestPicker';

/** The chosen chapter: its goal and reward, and how to set out. */
export function QuestSheet({ campaign: c, quest: q, mark, sideways, onStart, onVale, act, onEnding, onAgain }: {
  campaign: Campaign;
  quest: QuestDef;
  mark: QuestMark;
  /** A phone on its side. */
  sideways: boolean;
  onStart(id: string): void;
  onVale(to?: PlaceId): void;
  act: CampDo;
  onEnding(): void;
  onAgain(): void;
}) {
  const open = mark !== 'locked';
  const done = mark === 'done';
  const at = placeOf(q.id);
  const byRoad = c.region !== undefined && open && !done;
  return (
    <article className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
      <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-6 pb-2 sm:px-6 sm:pt-7 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:pt-4">
        <EndingNote campaign={c} onEnding={onEnding} onAgain={onAgain} />
        <div>
          <p className="f-kicker flex flex-wrap items-center gap-2">
            {chapterName(q.id)} <QuestStatus mark={mark} />
          </p>
          <h2 className={`f-title leading-tight ${sideways ? 'text-[1.25rem]' : 'text-[1.6rem] max-[400px]:text-[1.4rem]'}`}>{t(`quest.${q.id}.title`)}</h2>
        </div>
        {/* (a phone has no room for it under the last choice, and it is done) */}
        <div className={`f-sheet px-4 py-3 ${ledgerWaits(c) ? 'max-sm:hidden' : ''}`}>
          {/* the chapter's story is told, and read aloud, at the quest's own door: here, what is asked */}
          <h3 className="font-display text-[0.78rem] font-bold tracking-[0.06em] text-[#7d2c0c] uppercase">{t('objective.label')}</h3>
          <p className="text-[1.02rem] leading-relaxed">{t(`quest.${q.id}.goal`)}</p>
        </div>
        <p className="flex items-center gap-1.5 text-[0.92rem] text-[#e8c27a]">
          <Icon name="coin" size={14} /> <span className="f-num">{t('campaign.reward', { n: questPay(q.reward, c) })}</span>
        </p>
        <CampDifficulty campaign={c} act={act} />
        {at && open && (
          <p className="flex items-center gap-1.5 text-[0.92rem] text-[#cdbb98]">
            <Icon name="boots" size={14} /> {t('campaign.where', { place: t(`place.${at}.name`) })}
          </p>
        )}
      </div>
      <div className={`flex gap-1.5 px-5 pt-1.5 pb-5 sm:px-6 ${sideways ? '' : 'flex-col'}`}>
        {/* (a quest won already asks for nothing: what glows is what waits; outside Harrow Vale a chapter is walked to, by the land's roads and rules) */}
        {byRoad ? (
          <button className={`f-btn f-btn-ember min-w-0 flex-1 ${sideways ? '!min-h-12' : '!min-h-[3.25rem] text-[1.02rem]'}`} onClick={() => onVale(at)}>
            <Icon name="boots" size={18} />
            {t('campaign.road')}
          </button>
        ) : (
          <button className={`f-btn min-w-0 flex-1 ${done ? '' : 'f-btn-ember'} ${sideways ? '!min-h-12' : done ? '!min-h-11' : '!min-h-[3.25rem] text-[1.02rem]'}`} disabled={!open} onClick={() => onStart(q.id)}>
            {!open && <Icon name="lock" size={16} />}
            {done ? t('campaign.replay') : open ? t('campaign.start') : t('campaign.locked')}
          </button>
        )}
        {at && open && !done && !byRoad && c.completed.length > 0 && (
          <button className={`f-btn ${sideways ? 'f-btn-icon !h-auto' : '!min-h-11'}`} onClick={() => onVale(at)} aria-label={t('campaign.travel')} title={t('campaign.travel')}>
            <Icon name="boots" size={16} />
            {!sideways && t('campaign.travel')}
          </button>
        )}
      </div>
    </article>
  );
}
