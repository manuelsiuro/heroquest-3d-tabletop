// Somebody on the road (content/world/meetings.ts): the map comes close to the company and whoever
// stands before it, and this sheet beside it tells what is seen, what may be done, and what came of it.
import { useEffect, useRef, type ReactNode } from 'react';
import { MEETINGS, meetOption, type MeetEffect, type MeetingId } from '../../content/world/meetings';
import { ROAD_OPTIONS, type RoadChoice, type RoadEffect } from '../../content/road';
import type { Campaign } from '../../engine/campaign';
import { worldOf } from '../../engine/journey';
import { cannotSettle, known, type MeetGain } from '../../engine/meeting';
import { roadGold } from '../../engine/road';
import { useVoice } from '../../game/voice';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { EFFECT_ICON, effectText, Gain, Rules } from '../camp/Road';
import { useGoesOn } from '../components/device';
import { Icon, type IconName } from '../forge/icons';

export interface Outcome {
  choice: RoadChoice;
  ok: boolean;
  gains: MeetGain[];
}

const OWN_ICON: Record<'food' | 'scout' | 'place' | 'mark', IconName> = { food: 'bag', scout: 'eye', place: 'search', mark: 'speech' };
const isOwn = (k: string): k is keyof typeof OWN_ICON => k in OWN_ICON;

const words = (c: Campaign, e: MeetEffect): string => {
  switch (e[0]) {
    case 'food': return t('vale.gives.food', { n: e[1] });
    case 'scout': return t('meet.gain.scout', { n: e[1] });
    case 'place': return t('meet.gain.place', { place: t(`place.${e[1]}.name`) });
    case 'mark': return t('meet.gain.mark');
    case 'rest': return t('meet.gain.rest');
    default: return effectText(c, e as RoadEffect);
  }
};

/** What an option may bring: `odds` before it where it may not. */
function Brings({ c, effects, odds, bad }: { c: Campaign; effects: readonly MeetEffect[]; odds?: number; bad?: boolean }) {
  return (
    <span className={`flex flex-wrap items-center gap-x-2 ${bad ? 'text-[#ff9c86]' : 'text-[#e8c27a]'}`}>
      {odds !== undefined && <b className="f-num">{t('road.chance', { n: Math.round(odds * 100) })}</b>}
      {effects.filter((e) => !known(worldOf(c), e)).map((e, i) => (
        <span key={i} className={`flex items-center gap-1 ${e[1] === 'omen' ? 'text-[#ff9c86]' : ''}`}>
          <Icon name={isOwn(e[0]) ? OWN_ICON[e[0]] : EFFECT_ICON[e[0]]} size={12} className="shrink-0" />
          {words(c, e)}
        </span>
      ))}
    </span>
  );
}

function Got({ g }: { g: MeetGain }) {
  if (!isOwn(g.t)) return <Gain g={g as Parameters<typeof Gain>[0]['g']} />;
  const told: ReactNode =
    g.t === 'food' ? (g.n ? t('meet.got.food', { n: g.n }) : t('meet.got.full'))
    : g.t === 'scout' ? t('meet.got.scout', { n: g.n })
    : g.t === 'place' ? t('meet.got.place', { place: t(`place.${g.at}.name`) })
    : t('meet.got.mark');
  return (
    <li className="f-socket flex items-center gap-3 px-3 py-2">
      <span className="flex size-9 shrink-0 items-center justify-center">
        <Icon name={OWN_ICON[g.t as keyof typeof OWN_ICON]} size={22} className="text-[#ffcf7a]" />
      </span>
      <span className="min-w-0 text-[0.9rem] leading-snug text-[#e8d6b2]">{told}</span>
    </li>
  );
}

/** `campaign`: as it was when they met. */
export function Meeting({ campaign: c, id, done, onPick, onDone, className }: {
  campaign: Campaign;
  id: MeetingId;
  done: Outcome | null;
  onPick(choice: RoadChoice | null): void;
  onDone(): void;
  className: string;
}) {
  useLang();
  const { riddle, held } = MEETINGS[id];
  const words = done ? `meet.${id}.${done.choice}.${done.ok ? 'ok' : 'bad'}` : `meet.${id}.text`;
  useVoice(words);
  useGoesOn(done ? onDone : null, [words]);
  const box = useRef<HTMLElement>(null);
  // the keys go to the first thing that can be done now
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
    box.current!.firstElementChild!.scrollTop = 0;
  }, [done]);
  return (
    <article ref={box} role="dialog" aria-label={t(`meet.${id}`)} className={`f-panel anim-rise pointer-events-auto flex min-h-0 flex-col [--fw:20px] ${className}`}>
      <div className="scroll-y flex min-h-0 flex-1 flex-col gap-2 px-6 pt-5 pb-1 sm:gap-3 sm:px-7 sm:pt-7 sm:pb-2 [@media(max-height:520px)]:!gap-1.5 [@media(max-height:520px)]:!px-6 [@media(max-height:520px)]:!pt-4">
        <div>
          <p className="f-kicker !text-[0.62rem] [@media(max-height:520px)]:hidden">{t('meet.kicker')}</p>
          <h2 className="f-title text-[1.2rem] sm:text-[1.4rem] leading-tight [@media(max-height:520px)]:!text-[1.05rem]">{t(`meet.${id}`)}</h2>
        </div>
        <p className="text-[0.9rem] leading-[1.3] text-[#e9dabb] sm:text-[1rem] sm:leading-relaxed [@media(max-height:520px)]:!text-[0.88rem] [@media(max-height:520px)]:!leading-snug" aria-live="polite">
          {t(words)}
        </p>
        {done ? (
          <ul className="flex flex-col gap-1.5">
            {done.gains.map((g, i) => (
              <Got key={i} g={g} />
            ))}
          </ul>
        ) : (
          <ul className="flex flex-col gap-1.5 sm:gap-2 [@media(max-height:520px)]:!gap-1">
            {riddle && <li className="text-[0.82rem] leading-snug text-[#cdbb98] italic">{t('meet.riddle')}</li>}
            {ROAD_OPTIONS.map((o) => {
              const opt = meetOption(id, o);
              const why = cannotSettle(c, o);
              const costs = [opt.watches && t('vale.gives.time', { n: opt.watches }), opt.meals && t('meet.cost.meals', { n: opt.meals }), opt.gold && t('road.gain.gold', { n: roadGold(c, opt.gold) })].filter(Boolean);
              return (
                <li key={o}>
                  <button className={`f-socket f-slot w-full !min-h-11 !items-start !gap-0.5 px-3 py-1.5 text-left disabled:opacity-55 sm:px-3.5 sm:py-2 [@media(max-height:520px)]:!py-0.5 ${riddle ? '!justify-center' : '!justify-start'}`} disabled={Boolean(why)} onClick={() => onPick(o)} data-first={why ? undefined : true}>
                    <span className="block text-[0.86rem] leading-tight text-[#f0dcb4] sm:text-[0.95rem] [@media(max-height:520px)]:!text-[0.84rem]">{t(`meet.${id}.${o}`)}</span>
                    {/* the price, what it brings and what it may cost, on as few lines as they need */}
                    <span className="flex flex-wrap items-center gap-x-3 font-[family-name:var(--font-book)] text-[0.8rem] leading-snug font-normal tracking-normal normal-case">
                      {costs.length > 0 && <span className="text-[#cdbb98]">− {costs.join(' · ')}</span>}
                      {!riddle && <Brings c={c} effects={opt.ok} odds={opt.odds} />}
                      {!riddle && opt.bad && <Brings c={c} effects={opt.bad} odds={1 - opt.odds!} bad />}
                      {!riddle && <Rules effects={[...opt.ok, ...(opt.bad ?? [])]} />}
                      {why && <span className="text-[#ff9c86] italic">{t(why)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex shrink-0 justify-end px-6 pt-1 pb-4 sm:px-7 sm:pt-1.5 sm:pb-5 [@media(max-height:520px)]:!px-6 [@media(max-height:520px)]:!pt-1 [@media(max-height:520px)]:!pb-3.5">
        {done ? (
          <button className="f-btn f-btn-ember !min-h-12 w-full" onClick={onDone} data-first>
            <Icon name="boots" size={17} />
            {t('meet.on')}
          </button>
        ) : (
          !held && (
            <button className="f-btn !min-h-11" onClick={() => onPick(null)}>
              {t('meet.leave')}
            </button>
          )
        )}
      </div>
    </article>
  );
}
