import { useEffect, useState } from 'react';
import { findText } from '../findText';
import { questT } from '../text';
import { paidReward } from '../../content/difficulty';
import { QUESTS, questById } from '../../content/quests';
import { parseDelveId } from '../../content/delve/spec';
import { findsGained, pendingOffer, type Campaign } from '../../engine/campaign';
import type { TrinketId } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { Icon, IconName } from '../forge/icons';
import { FindArt } from '../forge/itemArt';
import { FramedPortrait } from '../forge/parts';
import { StatSocket } from '../forge/screen';
import { TrinketBadge } from '../forge/trinket';
import { TrinketOffer } from '../hud/TrinketOffer';
import { SidequestChips, SidequestList } from '../hud/Sidequests';
import { menuStage, useMenuStage, useShort } from '../stage/menuStage';
import type { QuestEnd } from './Game';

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
  onCamp,
  onRetry,
  onMarket,
  onPick,
  onDescend,
}: {
  end: QuestEnd;
  campaign: Campaign;
  /** The campaign as the quest began: what the heroes have since is what they gained. */
  before: Campaign;
  /** A scenario of the library: nothing of it goes to the campaign. */
  custom?: boolean;
  onCamp(): void;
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
  const finale = end.won && !delve && !custom && q.order === QUESTS.length - 1;
  const delveDone = end.won && delve !== null && delve.floor === delve.floors - 1;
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
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col items-center justify-end">
      <div className={`absolute inset-0 ${end.won ? 'bg-[radial-gradient(ellipse_at_50%_30%,transparent_30%,rgba(8,6,5,0.7)_85%)]' : 'bg-[radial-gradient(ellipse_at_50%_30%,rgba(40,8,6,0.35)_20%,rgba(8,6,5,0.85)_85%)]'}`} />
      <div className="f-wash-b absolute inset-x-0 bottom-0 h-[60%]" />
      <section
        className="anim-rise relative flex w-full max-w-xl flex-col items-center gap-3 px-4 text-center [@media(max-height:520px)]:gap-1.5"
        style={{ paddingBottom: `calc(var(--safe-bottom) + ${tall || short ? 14 : 28}px)` }}
        aria-live="polite"
      >
        <p className="f-kicker">{questT(q.id, 'title')}</p>
        <h1 className={`f-logo text-[3rem] sm:text-[4.4rem] [@media(max-height:520px)]:text-[2.4rem] ${end.won ? '' : 'grayscale-[0.6] hue-rotate-[-20deg]'}`}>{end.won ? t('result.won') : t('result.lost')}</h1>
        <div className="f-rule w-64" aria-hidden="true" />
        <p className="max-w-md text-[1.02rem] text-balance text-[#e3d3b4] italic [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:text-[0.95rem]">
          {finale ? t('result.finale') : delveDone ? t('result.delveDone') : end.won && delve ? t('result.delveWonText', { n: reward }) : end.won && custom ? t('result.customWon') : end.won ? t('result.wonText', { n: reward }) : t('result.lostText')}
        </p>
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
        <ul className="flex gap-2">
          {campaign.party.map((p) => {
            const h = end.state.heroes.find((hh) => hh.id === p.cls)!;
            return (
              <li key={p.cls} className="flex flex-col items-center gap-0.5">
                <span className="relative flex">
                  <FramedPortrait cls={p.cls} size={tall ? 46 : 54} dim={!h.alive} hot={end.won && h.alive} />
                  {p.trinket && <TrinketBadge id={p.trinket} size={tall ? 22 : 24} />}
                </span>
                <span className="f-num flex items-center gap-1 text-[0.8rem] text-[#e8c27a]">
                  <Icon name="coin" size={11} />
                  {p.gold}
                </span>
                {/* a delve hero's level, carried down the stair */}
                {h.growth && <span className="f-num text-[0.72rem] leading-none text-[#cdbb98]">{t('xp.levelShort', { n: h.growth.level })}</span>}
              </li>
            );
          })}
        </ul>
        <div className="pointer-events-auto flex flex-wrap justify-center gap-2 pt-1">
          {!end.won && (
            <button className="f-btn" onClick={onRetry}>
              {t('result.retry')}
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
              <button className="f-btn f-btn-ember !min-h-[52px] !px-8 text-[1.02rem]" onClick={onDescend} data-autofocus>
                <Icon name="forward" size={18} />
                {t('result.descend', { n: delve.floor + 2 })}
              </button>
            </>
          ) : (
            <button className="f-btn f-btn-ember !min-h-[52px] !px-8 text-[1.02rem]" onClick={onCamp} data-autofocus>
              {t(custom ? 'menu.customScenarios' : 'result.toCampaign')}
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
