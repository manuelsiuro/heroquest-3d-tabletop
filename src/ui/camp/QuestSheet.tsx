import { paidReward } from '../../content/difficulty';
import { QUESTS } from '../../content/quests';
import type { PlaceId } from '../../content/world/places';
import type { Campaign } from '../../engine/campaign';
import { placeOf } from '../../engine/journey';
import type { QuestDef } from '../../engine/types';
import { t } from '../../i18n';
import type { QuestMark } from '../../render/title';
import { Icon } from '../forge/icons';
import { chapterName } from '../vale/Errands';
import { QuestStatus } from './QuestPicker';

/** The chosen chapter: its briefing, goal and reward, and how to set out. */
export function QuestSheet({ campaign: c, quest: q, mark, sideways, onStart, onVale }: {
  campaign: Campaign;
  quest: QuestDef;
  mark: QuestMark;
  /** A phone on its side. */
  sideways: boolean;
  onStart(id: string): void;
  onVale(to?: PlaceId): void;
}) {
  const open = mark !== 'locked';
  const done = mark === 'done';
  const at = placeOf(q.id);
  return (
    <article className="f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
      <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-6 pb-2 sm:px-6 sm:pt-7 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:pt-4">
        {QUESTS.every((qq) => c.completed.includes(qq.id)) && <p className="text-[0.92rem] text-[#e8c27a]">{t('campaign.allDone')}</p>}
        <div>
          <p className="f-kicker flex flex-wrap items-center gap-2">
            {chapterName(q.order)} <QuestStatus mark={mark} />
            {c.difficulty && c.difficulty !== 'standard' && (
              <span className="rounded-sm border border-[rgba(255,154,74,0.45)] bg-[rgba(90,34,14,0.55)] px-1.5 py-0.5 text-[0.66rem] tracking-[0.14em] text-[#ffd4a6]">
                {t(`difficulty.${c.difficulty}`)}
              </span>
            )}
          </p>
          <h2 className={`f-title leading-tight ${sideways ? 'text-[1.25rem]' : 'text-[1.6rem] max-[400px]:text-[1.4rem]'}`}>{t(`quest.${q.id}.title`)}</h2>
        </div>
        <div className="f-sheet px-4 py-3">
          <p className="text-[0.98rem] leading-relaxed first-letter:float-left first-letter:mr-1.5 first-letter:font-display first-letter:text-[2.3rem] first-letter:leading-[0.9] first-letter:text-[#7d2c0c]">
            {t(`quest.${q.id}.brief`)}
          </p>
        </div>
        <p className="text-[0.95rem] leading-snug text-[#e3d3b4]">
          <span className="f-kicker mr-2 !text-[0.66rem] !text-[#ff9a4a]">{t('objective.label')}</span>
          {t(`quest.${q.id}.goal`)}
        </p>
        <p className="flex items-center gap-1.5 text-[0.92rem] text-[#e8c27a]">
          <Icon name="coin" size={14} /> <span className="f-num">{t('campaign.reward', { n: paidReward(q.reward, c.difficulty) })}</span>
        </p>
        {at && open && (
          <p className="flex items-center gap-1.5 text-[0.92rem] text-[#cdbb98]">
            <Icon name="boots" size={14} /> {t('campaign.where', { place: t(`place.${at}.name`) })}
          </p>
        )}
      </div>
      <div className={`flex gap-1.5 px-5 pt-1.5 pb-5 sm:px-6 ${sideways ? '' : 'flex-col'}`}>
        <button className={`f-btn f-btn-ember min-w-0 flex-1 ${sideways ? '!min-h-12' : '!min-h-[3.25rem] text-[1.02rem]'}`} disabled={!open} onClick={() => onStart(q.id)}>
          {!open && <Icon name="lock" size={16} />}
          {done ? t('campaign.replay') : open ? t('campaign.start') : t('campaign.locked')}
        </button>
        {at && open && !done && c.completed.length > 0 && (
          <button className={`f-btn ${sideways ? 'f-btn-icon !h-auto' : '!min-h-11'}`} onClick={() => onVale(at)} aria-label={t('campaign.travel')} title={t('campaign.travel')}>
            <Icon name="boots" size={16} />
            {!sideways && t('campaign.travel')}
          </button>
        )}
      </div>
    </article>
  );
}
