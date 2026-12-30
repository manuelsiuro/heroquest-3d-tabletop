// Today's vault: the floor of the day, its company and its twist, and the best score so far.
import { useState } from 'react';
import { DAILY_SCORE, dailyOf, dayOf } from '../../engine/daily';
import { loadBook } from '../../game/book';
import { loadDaily } from '../../game/saves';
import { getLang, t } from '../../i18n';
import { useLang } from '../useLang';
import { TALENT_ICON } from '../camp/Talents';
import { gainName, gainRule } from '../contentText';
import { findText } from '../findText';
import { Icon } from '../forge/icons';
import { FindArt } from '../forge/itemArt';
import { FramedPortrait } from '../forge/parts';
import { ScreenHeader, StatSocket } from '../forge/screen';
import { useMenuStage } from '../stage/menuStage';
import { pair } from '../text';

export function DailyScreen({ onPlay, onResume, onBack }: { onPlay(day: string): void; onResume(day: string): void; onBack(): void }) {
  useLang();
  useMenuStage('gate');
  // the day is read once: a player who looks at midnight plays the vault they are looking at
  const [day] = useState(() => dayOf(new Date()));
  const [daily] = useState(() => dailyOf(day));
  const [record] = useState(() => loadBook().days[day]);
  const [save] = useState(() => loadDaily(day));
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.35)_20%,rgba(8,6,5,0.85)_80%)]" />
      <div className="relative px-4">
        <ScreenHeader kicker={new Date(`${day}T12:00`).toLocaleDateString(getLang(), { weekday: 'long', day: 'numeric', month: 'long' })} title={t('daily.title')} onBack={onBack} />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pt-2" style={{ paddingBottom: 'calc(var(--safe-bottom) + 14px)' }}>
        <article className="f-panel anim-rise pointer-events-auto flex max-h-full min-h-0 w-full max-w-2xl flex-col [--fw:20px]">
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-7 sm:px-6 pb-2">
            <p className="px-2 text-[0.98rem] leading-relaxed text-[#e3d3b4]">{t('daily.intro')}</p>
            {daily.mutators.map((m) => (
              <div key={m} className="f-socket flex items-center gap-3 px-3 py-2">
                <Icon name="flame" size={22} className="shrink-0 text-[#ff9a4a]" />
                <p className="text-[0.88rem] leading-snug text-[#cdbb98]">
                  <b className="font-display text-[#f0dcb4]">{t(`mutator.${m}`)}</b> · {t(`mutator.${m}.desc`)}
                </p>
              </div>
            ))}
            <ul className="grid gap-2 sm:grid-cols-2" aria-label={t('campaign.party')}>
              {daily.party.map((h) => (
                <li key={h.cls} className="f-socket flex items-start gap-3 px-3 py-2">
                  <FramedPortrait cls={h.cls} size={46} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[0.82rem] text-[#e8c27a]" title={gainRule(h.talents![0])}>
                      <Icon name={TALENT_ICON[h.talents![0]]} size={13} />
                      <b className="font-display">{gainName(h.talents![0])}</b>
                    </p>
                    <p className="mt-1 flex flex-wrap gap-1">
                      {Object.values(h.finds.worn).map((id) => (
                        <span key={id} title={pair(t(`item.${id}.name`), findText(id))}>
                          <FindArt id={id} size={34} />
                        </span>
                      ))}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="grid grid-cols-2 gap-1.5">
              <StatSocket label={t('daily.best')} value={record?.best ?? '—'} />
              <StatSocket label={t('daily.tries')} value={record?.tries ?? 0} />
            </dl>
            <p className="text-[0.82rem] leading-snug text-[#a8977a] italic">{t('daily.score', { won: DAILY_SCORE.won, foe: DAILY_SCORE.foe, round: DAILY_SCORE.round, fall: DAILY_SCORE.fall })}</p>
          </div>
          <div className="flex flex-wrap gap-2 px-5 pt-1.5 pb-5 sm:px-6">
            {save && (
              <button className="f-btn !min-h-[3.25rem]" onClick={() => onPlay(day)}>
                {t('daily.again')}
              </button>
            )}
            <button className="f-btn f-btn-ember !min-h-[3.25rem] flex-1 text-[1.02rem]" onClick={() => (save ? onResume(day) : onPlay(day))} data-autofocus>
              <Icon name="forward" size={18} />
              {save ? t('daily.resume', { round: save.state.round }) : t('daily.play')}
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}
