import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { aftermath, questT, reckoningName } from '../text';
import { cycleOf, cyclePay, oathPay, questPay } from '../../content/reckoning';
import { LESSONS } from '../../content/difficulty';
import { questById } from '../../content/quests';
import { parseDelveId } from '../../content/delve/spec';
import type { CampDo } from '../../engine/camp/step';
import { findsGained, pendingOffer, type Campaign } from '../../engine/campaign';
import { wokenSince } from '../../engine/finds/deeds';
import { deedsFelt } from '../../engine/echoes';
import type { HeroClass, TrinketId } from '../../engine/types';
import type { Written } from '../../game/book';
import { audio } from '../../game/audio';
import { useVoice } from '../../game/voice';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { useGoesOn } from '../components/device';
import { Icon, IconName } from '../forge/icons';
import { StatSocket } from '../forge/screen';
import { TrinketOffer } from '../hud/TrinketOffer';
import { SidequestChips, SidequestList } from '../hud/Sidequests';
import { menuStage, useMenuStage, useShort } from '../stage/menuStage';
import type { QuestEnd } from './game/questEnd';
import { FindsGained } from './results/FindsGained';
import { RelicsWoken } from './results/RelicsWoken';
import { TrophiesGained } from './results/TrophiesGained';
import { BondsGained, BookGains, CompanyFeats, LevelGained, OwnChoices } from './results/parts';

const JournalScreen = lazy(() => import('./Journal').then((m) => ({ default: m.JournalScreen })));

/** The keys go to the first button of what has just come up. */
function FirstButton({ of }: { of: RefObject<HTMLElement | null> }) {
  useEffect(() => of.current?.querySelector('button')?.focus(), [of]);
  return null;
}

/**
 * Back in the vault with the company: they cheer a victory; a defeat is met in silence. A trinket
 * offer the quest ended with (a boss's last blow) is chosen here first; `onPick` folds the choice
 * into the campaign.
 */
export function Results({
  end,
  campaign,
  before,
  custom,
  day,
  written,
  onMap,
  to = day ? 'daily.title' : onMap ? 'result.toVale' : 'result.toCampaign',
  onCamp,
  onLeave,
  onRetry,
  onMarket,
  onPick,
  mine,
  onDescend,
  act,
}: {
  end: QuestEnd;
  campaign: Campaign;
  /** The campaign as the quest began: what the heroes have since is what they gained. */
  before: Campaign;
  /** A scenario of one chapter: its company keeps nothing of it. */
  custom?: boolean;
  /** Today's vault: the day. */
  day?: string;
  /** What the company's book gained from it (none: a scenario of the library). */
  written?: Written;
  /** The company set out from the vale's map. */
  onMap?: boolean;
  /** What the button to go on says. */
  to?: string;
  onCamp(): void;
  /** A scenario's campaign: leave it here for now. */
  onLeave?(): void;
  onRetry(): void;
  onMarket?(): void;
  onPick(trinket: TrinketId | null): void;
  /** The heroes whose trinkets are this player's to choose (none said: all of them). */
  mine?: readonly HeroClass[];
  /** A delve floor won with more below: go down the stair. */
  onDescend?(): void;
  /** The company changes who wears and carries what it found (none: it keeps nothing of it). */
  act?: CampDo;
}) {
  useLang();
  const due = custom ? null : pendingOffer(end.state) ?? campaign.pendingTrinket ?? null;
  const offer = due && (!mine || mine.includes(due.hero)) ? due : null;
  const [chosen, setChosen] = useState(false);
  // the journal, open on the creatures just met
  const [reading, setReading] = useState(false);
  const journal = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!reading) {
      opener.current?.focus();
      return;
    }
    const back = (e: KeyboardEvent) => e.key === 'Escape' && setReading(false);
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [reading]);
  const q = questById(end.state.questId);
  const delve = parseDelveId(q.id);
  const deeds = deedsFelt(end.state);
  const story = end.won && !day ? aftermath(q.id) : null;
  const delveDone = end.won && delve !== null && delve.floor === delve.floors - 1;
  const words = day ? (end.won ? 'daily.won' : 'daily.lost') : (story ?? (delveDone ? 'result.delveDone' : end.won && delve ? 'result.delveWonText' : end.won && custom ? 'result.customWon' : end.won ? 'result.wonText' : 'result.lostText'));
  useVoice(words);
  useGoesOn(onCamp, [words, words], 14_000);
  const { lessons = 0 } = campaign;
  const reward = questPay(q.reward, end.state);
  // what of it the Reckoning and its oaths brought
  const more = [['result.reckoning', cyclePay(end.state)], ['result.oaths', oathPay(end.state.oaths)]] as const;
  const tall = useMenuStage(reading ? 'gate' : 'company', reading ? {} : { hero: null, land: custom ? undefined : campaign.region, wide: [0, -0.12], tall: [0, -0.3] });
  const short = useShort();
  useEffect(() => {
    audio.setIntensity(0);
    audio.setBoss(0);
    if (!end.won) return;
    // the survivors cheer, one after another
    const alive = campaign.party.filter((p) => end.state.heroes.find((h) => h.id === p.cls)?.alive);
    const timers = alive.map((p, i) => window.setTimeout(() => menuStage.play(p.cls, 'cheer'), 700 + i * 260));
    return () => timers.forEach(clearTimeout);
  }, [end, campaign.party]);

  // the quest's prize first (a rune the company knew already is no gain)
  const { prize } = end.state;
  const gained = end.won && !custom ? findsGained(before.party, end.state.heroes) : [];
  const finds = prize && gained.includes(prize) ? [prize, ...gained.filter((_, i) => i !== gained.indexOf(prize))] : gained;

  const stats: Array<{ icon: IconName; label: string; value: number }> = [
    { icon: 'hourglass', label: t('result.rounds'), value: end.stats.rounds },
    { icon: 'coin', label: t('result.gold'), value: end.stats.gold },
    { icon: 'swords', label: t('result.slain'), value: end.stats.slain },
    { icon: 'skull', label: t('result.fallen'), value: end.stats.fallen },
  ];
  // a phone on its side: what happened on the left, what it brought on the right
  const sideways = short && !tall;
  const half = sideways ? 'flex min-w-0 flex-col items-center gap-1.5' : 'contents';
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col items-center justify-end">
      <div className={`absolute inset-0 ${end.won ? 'bg-[radial-gradient(ellipse_at_50%_30%,transparent_30%,rgba(8,6,5,0.7)_85%)]' : 'bg-[radial-gradient(ellipse_at_50%_30%,rgba(40,8,6,0.35)_20%,rgba(8,6,5,0.85)_85%)]'}`} />
      <div className="f-wash-b absolute inset-x-0 bottom-0 h-[60%]" />
      {/* what happened scrolls; the way on is always in reach under it */}
      <section
        className={`anim-rise relative flex max-h-full min-h-0 w-full flex-col items-center text-center ${sideways ? 'max-w-4xl' : 'max-w-xl'} ${reading ? 'invisible' : ''}`}
        inert={reading}
        style={{ paddingTop: 'calc(var(--safe-top) + 10px)', paddingBottom: `calc(var(--safe-bottom) + ${tall || short ? 14 : 28}px)` }}
        aria-live="polite"
      >
        <div className={`scroll-y f-fades pointer-events-auto min-h-0 w-full bg-[linear-gradient(90deg,transparent,rgba(8,6,5,0.84)_7%,rgba(8,6,5,0.84)_93%,transparent)] px-4 pb-2 ${sideways ? 'grid grid-cols-2 items-start gap-x-4 gap-y-2' : 'flex flex-col items-center gap-3'}`} tabIndex={0} role="group" aria-label={t(end.won ? 'result.won' : 'result.lost')}>
          <div className={half}>
            <p className="f-kicker">{questT(q.id, 'title')}</p>
            <h1 className={`f-logo text-[3rem] sm:text-[4.4rem] [@media(max-height:520px)]:text-[2.4rem] ${end.won ? '' : 'grayscale-[0.6] hue-rotate-[-20deg]'}`}>{end.won ? t('result.won') : t('result.lost')}</h1>
            <div className="f-rule w-64 shrink-0" aria-hidden="true" />
            {/* on parchment: the heroes stand behind the words */}
            <div className="f-sheet w-full px-5 py-3 text-left">
              {story && <h2 className="mb-1 font-display text-[0.78rem] font-bold tracking-[0.06em] text-[#7d2c0c] uppercase">{t('result.story')}</h2>}
              <p className={`text-[1rem] leading-relaxed [@media(max-height:520px)]:text-[0.92rem] [@media(max-height:520px)]:leading-snug ${story ? '' : 'text-center text-balance'}`}>{t(words, { n: reward })}</p>
              {story && reward > 0 && <p className="mt-1.5 border-t border-[#7d2c0c]/30 pt-1.5 text-[0.9rem] font-bold text-[#6b2a10]">{t(custom ? 'result.customWon' : 'result.share', { n: reward })}</p>}
              {!end.won && lessons > (before.lessons ?? 0) && <p className="mt-1.5 border-t border-[#7d2c0c]/30 pt-1.5 text-[0.9rem] font-bold text-[#6b2a10]">{t('result.lesson', { n: lessons, max: LESSONS.most, ease: Math.round(lessons * LESSONS.ease * 100) })}</p>}
              {end.won && !custom && more.map(([key, share]) => share > 0 && (
                <p key={key} className="text-[0.86rem] text-[#6b2a10]">{t(key, { n: Math.round(q.reward * share), name: reckoningName(cycleOf(end.state)) })}</p>
              ))}
            </div>
            <dl className="grid w-full grid-cols-4 gap-1.5">
              {stats.map((s) => (
                <StatSocket
                  key={s.label}
                  label={s.label}
                  value={
                    <span className="flex items-center gap-1">
                      <Icon name={s.icon} size={14} className="text-[#d9a35a]" />
                      {s.value}
                    </span>
                  }
                />
              ))}
            </dl>
            {written?.score !== undefined && (
              <p className="f-plate anim-rise flex items-center gap-3 px-5 py-1.5">
                <span className="f-kicker">{t('daily.scored')}</span>
                <span className="f-num text-[1.6rem] leading-none font-bold text-[#ffcf7a]">{written.score}</span>
                <span className="text-[0.82rem] text-[#cdbb98]">{written.records.includes('day') ? t('daily.newBest') : t('daily.bestIs', { n: written.book.days[day!].best })}</span>
              </p>
            )}
          </div>
          <div className={half}>
            {end.won && !custom && <LevelGained before={before.party} after={campaign.party} />}
            {end.won && !custom && <OwnChoices campaign={campaign} />}
            {end.won && !custom && <RelicsWoken woken={wokenSince(before.party, end.state.heroes)} />}
            {act && <FindsGained finds={finds} prize={prize} campaign={campaign} before={before.party} act={act} />}
            {end.won && !custom && <TrophiesGained end={end.state} campaign={campaign} />}
            {deeds.length > 0 && (
              <p className="flex items-center gap-1.5 text-[0.86rem] text-[#e8c27a] [text-shadow:0_2px_6px_#000]">
                <Icon name="hand" size={13} className="shrink-0" />
                {t('result.echo', { n: deeds.filter((d) => d.met).length, total: deeds.length })}
              </p>
            )}
            {written && <BookGains written={written} onFoes={() => {
                  opener.current = document.activeElement as HTMLElement;
                  setReading(true);
                }} />}
            {/* a delve floor's side quests, done or not (where there are none: no wrapper, no gap) */}
            {end.state.sidequests?.length ? (
              <>
                <div className="w-full max-w-md [@media(max-height:520px)]:hidden">
                  <SidequestList state={end.state} dark heading />
                </div>
                <div className="hidden max-w-full justify-center [@media(max-height:520px)]:flex">
                  <SidequestChips state={end.state} />
                </div>
              </>
            ) : null}
            {end.won && <BondsGained before={before} after={campaign} />}
            <CompanyFeats end={end} party={campaign.party} ownGold={day !== undefined} tall={tall} sideways={sideways} />
          </div>
        </div>
        <div className="pointer-events-auto flex shrink-0 flex-wrap justify-center gap-2 px-4 pt-2">
          {(!end.won || day) && (
            <button className="f-btn" onClick={onRetry}>
              {t('result.retry')}
            </button>
          )}
          {onLeave && (
            <button className="f-btn" onClick={onLeave}>
              {t('menu.back')}
            </button>
          )}
          {end.won && onMarket && (
            <button className="f-btn" onClick={onMarket}>
              <Icon name="coin" size={16} />
              {t('campaign.market')}
            </button>
          )}
          {onDescend && delve ? (
            <>
              <button className="f-btn" onClick={onCamp}>
                {t('result.toCampaign')}
              </button>
              <button className="f-btn f-btn-ember !min-h-[3.25rem] !px-8 text-[1.02rem]" onClick={onDescend} data-autofocus>
                <Icon name="forward" size={18} />
                {t('result.descend', { n: delve.floor + 2 })}
              </button>
            </>
          ) : (
            <button className="f-btn f-btn-ember !min-h-[3.25rem] !px-8 text-[1.02rem]" onClick={onCamp} data-autofocus>
              {t(to)}
            </button>
          )}
        </div>
      </section>
      {reading && (
        <div ref={journal} className="anim-screen pointer-events-auto absolute inset-0">
          <Suspense fallback={null}>
            <JournalScreen met={written?.newFoes} party={campaign.party} back={t('journal.back')} onBack={() => setReading(false)} />
            <FirstButton of={journal} />
          </Suspense>
        </div>
      )}
      {offer && !chosen && (
        <div className="pointer-events-auto">
          <TrinketOffer
            offer={offer}
            worn={end.state.heroes.find((h) => h.id === offer.hero)?.trinket}
            onPick={(trinket) => {
              audio.play(trinket ? 'buy' : 'click');
              if (trinket) menuStage.play(offer.hero, 'cheer');
              setChosen(true);
              onPick(trinket);
            }}
          />
        </div>
      )}
    </div>
  );
}
