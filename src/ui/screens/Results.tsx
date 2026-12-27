import { useEffect, useState } from 'react';
import { findText } from '../findText';
import { aftermath, questT } from '../text';
import { paidReward } from '../../content/difficulty';
import { questById } from '../../content/quests';
import { parseDelveId } from '../../content/delve/spec';
import { findsGained, pendingOffer, type Campaign } from '../../engine/campaign';
import type { TrinketId } from '../../engine/types';
import { bestMoments } from '../../engine/tally';
import type { Written } from '../../game/book';
import { DEED_ICON } from '../camp/deedIcons';
import { audio } from '../../game/audio';
import { useVoice } from '../../game/voice';
import { t, useLang } from '../../i18n';
import { Icon, IconName } from '../forge/icons';
import { FindArt } from '../forge/itemArt';
import { FramedPortrait } from '../forge/parts';
import { StatSocket } from '../forge/screen';
import { TrinketBadge } from '../forge/trinket';
import { TrinketOffer } from '../hud/TrinketOffer';
import { SidequestChips, SidequestList } from '../hud/Sidequests';
import { menuStage, useMenuStage, useShort } from '../stage/menuStage';
import type { QuestEnd } from './game/useQuestPlay';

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
  onDescend,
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
  /** A delve floor won with more below: go down the stair. */
  onDescend?(): void;
}) {
  useLang();
  const offer = custom ? null : pendingOffer(end.state) ?? campaign.pendingTrinket ?? null;
  const [chosen, setChosen] = useState(false);
  const q = questById(end.state.questId);
  const delve = parseDelveId(q.id);
  const story = end.won && !day ? aftermath(q.id) : null;
  const delveDone = end.won && delve !== null && delve.floor === delve.floors - 1;
  const words = day ? (end.won ? 'daily.won' : 'daily.lost') : (story ?? (delveDone ? 'result.delveDone' : end.won && delve ? 'result.delveWonText' : end.won && custom ? 'result.customWon' : end.won ? 'result.wonText' : 'result.lostText'));
  useVoice(words);
  const reward = paidReward(q.reward, end.state.difficulty, end.state.mutators);
  const tall = useMenuStage('company', { hero: null, wide: [0, -0.12], tall: [0, -0.3] });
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
  const moments = bestMoments(end.tally);
  // a phone on its side: what happened on the left, what it brought on the right
  const sideways = short && !tall;
  const half = sideways ? 'flex min-w-0 flex-col items-center gap-1.5' : 'contents';
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col items-center justify-end">
      <div className={`absolute inset-0 ${end.won ? 'bg-[radial-gradient(ellipse_at_50%_30%,transparent_30%,rgba(8,6,5,0.7)_85%)]' : 'bg-[radial-gradient(ellipse_at_50%_30%,rgba(40,8,6,0.35)_20%,rgba(8,6,5,0.85)_85%)]'}`} />
      <div className="f-wash-b absolute inset-x-0 bottom-0 h-[60%]" />
      <section
        className={`anim-rise relative w-full px-4 text-center ${sideways ? 'grid max-w-4xl grid-cols-2 items-center gap-x-4 gap-y-2' : 'flex max-w-xl flex-col items-center gap-3'}`}
        style={{ paddingBottom: `calc(var(--safe-bottom) + ${tall || short ? 14 : 28}px)` }}
        aria-live="polite"
      >
        <div className={half}>
          <p className="f-kicker">{questT(q.id, 'title')}</p>
          <h1 className={`f-logo text-[3rem] sm:text-[4.4rem] [@media(max-height:520px)]:text-[2.4rem] ${end.won ? '' : 'grayscale-[0.6] hue-rotate-[-20deg]'}`}>{end.won ? t('result.won') : t('result.lost')}</h1>
          <div className="f-rule w-64" aria-hidden="true" />
          {/* dark behind the words: the heroes stand there */}
          <p className="max-w-md bg-[radial-gradient(closest-side,rgba(8,6,5,0.82)_55%,transparent)] text-[1.02rem] text-balance text-[#e3d3b4] italic [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:text-[0.95rem]">
            {t(words, { n: reward })}
          </p>
          {story && <p className="text-[0.92rem] text-[#e8c27a] [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:text-[0.85rem]">{t(custom ? 'result.customWon' : 'result.share', { n: reward })}</p>}
          <dl className="pointer-events-auto grid w-full grid-cols-4 gap-1.5">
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
          {written && (written.deeds.length > 0 || written.records.length > 0 || written.newFoes.length > 0) && (
            <ul className="scroll-y pointer-events-auto flex max-h-[max(17vh,4.75rem)] flex-wrap justify-center gap-1.5">
              {written.deeds.map((id) => (
                <li key={id} className="f-socket anim-rise flex items-center gap-2 py-1.5 pr-3 pl-2 text-left" title={t(`deed.${id}.desc`)}>
                  <Icon name={DEED_ICON[id]} size={20} className="text-[#ffcf7a]" />
                  <span>
                    <span className="f-kicker block !text-[0.66rem] max-sm:sr-only [@media(max-height:520px)]:sr-only">{t('result.deed')}</span>
                    <span className="block font-display text-[0.82rem] leading-tight font-bold text-[#f0dcb4]">{t(`deed.${id}`)}</span>
                  </span>
                </li>
              ))}
              {written.records.filter((r) => r !== 'day').map((r) => (
                <li key={r} className="f-socket flex items-center gap-2 px-3 py-1.5 text-[0.82rem] text-[#e8c27a]">
                  <Icon name="crown" size={15} />
                  {t(`result.record.${r}`)}
                </li>
              ))}
              {written.newFoes.length > 0 && (
                <li className="f-socket flex items-center gap-2 px-3 py-1.5 text-[0.82rem] text-[#cdbb98]" title={written.newFoes.map((m) => t(`monster.${m}`)).join(', ')}>
                  <Icon name="book" size={15} />
                  {t('result.newFoes', { n: written.newFoes.length })}
                </li>
              )}
            </ul>
          )}
          {end.stats.loot > 0 && (
            <p className="-mt-1 flex items-center gap-1.5 text-[0.86rem] text-[#cdbb98] italic [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:hidden">
              <Icon name="coin" size={12} className="text-[#d9a35a]" />
              {t('result.lootGold', { n: end.stats.loot })}
            </p>
          )}
          {finds.length > 0 && (
            <div className="pointer-events-auto w-full">
              <h2 className="f-kicker mb-1">{t('result.finds')}</h2>
              <ul className="scroll-y flex max-h-[19vh] flex-wrap justify-center gap-1.5">
                {finds.map((id, i) => (
                  <li key={`${id}${i}`} className="f-socket flex items-center gap-1.5 py-1 pr-2.5 pl-1 text-left" title={findText(id)}>
                    <FindArt id={id} size={34} />
                    <span className="font-display text-[0.78rem] leading-tight font-bold text-[#f0dcb4]">
                      {t(`item.${id}.name`)}
                      {i === 0 && id === prize && <span className="block text-[0.66rem] text-[#e8c27a]">{t('result.prize')}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* a delve floor's side quests, done or not (a written quest has none: no wrapper, no gap) */}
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
          <ul className={`flex ${sideways ? 'gap-1' : 'gap-2 sm:gap-3'}`}>
            {campaign.party.map((p) => {
              const h = end.state.heroes.find((hh) => hh.id === p.cls)!;
              return (
                <li key={p.cls} className={`flex w-[4.75rem] flex-col items-center gap-0.5 ${sideways ? '' : 'sm:w-[6.5rem]'}`}>
                  <span className="relative flex">
                    <FramedPortrait cls={p.cls} size={tall || sideways ? 46 : 54} dim={!h.alive} hot={end.won && h.alive} />
                    {p.trinket && <TrinketBadge id={p.trinket} size={tall ? 22 : 24} />}
                  </span>
                  <span className="f-num flex items-center gap-1 text-[0.8rem] text-[#e8c27a]">
                    <Icon name="coin" size={11} />
                    {day ? h.gold : p.gold}
                  </span>
                  {moments[p.cls] && <span className="text-[0.72rem] leading-tight text-balance text-[#e3d3b4] [text-shadow:0_1px_4px_#000] sm:text-[0.8rem]">{t(`feat.${moments[p.cls]!.feat}`, { n: moments[p.cls]!.n })}</span>}
                  {/* a delve hero's level, carried down the stair */}
                  {h.growth && <span className="f-num text-[0.72rem] leading-none text-[#cdbb98]">{t('xp.levelShort', { n: h.growth.level })}</span>}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="pointer-events-auto col-span-2 flex flex-wrap justify-center gap-2 pt-1">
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
