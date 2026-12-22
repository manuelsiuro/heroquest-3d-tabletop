import { useState } from 'react';
import { TRADER_IDS, type TraderId } from '../../content/traders';
import { campDepth, type Campaign } from '../../engine/campaign';
import type { HeroClass } from '../../engine/types';
import { t, useLang } from '../../i18n';
import { ScreenHeader } from '../forge/screen';
import { CampStall } from '../market/CampStall';
import { HeroPack } from '../market/HeroPack';
import { HeroStats, HeroTabs } from '../market/HeroBar';
import { TraderTabs, TraderWords } from '../market/Trader';
import { menuStage, useMenuStage, useShort } from '../stage/menuStage';

/** The traders who stay at the camp (the peddler waits at the delves' stairs). */
const CAMP: TraderId[] = TRADER_IDS.filter((id) => id !== 'peddler');

/** The camp's market: the company in the vault, the hero who buys in the light; the traders and their goods on an iron board. */
/** `away`: the company is on a suspended quest with all it owns, so nothing can be traded or changed here. */
export function Market({ campaign, away, onChange, onDone }: { campaign: Campaign; away: boolean; onChange(c: Campaign): void; onDone(): void }) {
  useLang();
  const [who, setWho] = useState<HeroClass>('sellsword');
  const [trader, setTrader] = useState<TraderId>('smith');
  const [pack, setPack] = useState(false);
  const h = campaign.party.find((x) => x.cls === who)!;
  const tall = useMenuStage('company', { hero: who, wide: [-0.22, 0], tall: [0, -0.3] });
  // a phone on its side has no room for a list of its own: the whole board scrolls
  const short = useShort() && !tall;
  const change = (c: Campaign) => {
    // a hero who spent gold is pleased with it
    if (c.party.find((x) => x.cls === who)!.gold < h.gold) menuStage.play(who, 'cheer');
    onChange(c);
  };

  const heroes = <HeroTabs party={campaign.party} who={who} onPick={setWho} size={tall ? 48 : 60} names />;
  const board = (
    <section className="f-panel pointer-events-auto flex min-h-0 flex-1 flex-col [--fw:20px]">
      <div className={`flex min-h-0 flex-1 flex-col gap-2 px-6 pt-7 pb-5 ${short ? 'scroll-y' : ''}`}>
        <TraderTabs ids={CAMP} value={trader} onPick={setTrader} />
        <TraderWords id={trader} />
        {away ? (
          <p className="px-1 py-3 text-[0.95rem] leading-relaxed text-[#e8d8b8]">{t('market.away')}</p>
        ) : (
          <>
            <HeroStats h={h} onPack={() => setPack(true)} />
            <CampStall campaign={campaign} who={who} trader={trader} depth={campDepth(campaign)} scroll={!short} onChange={change} />
          </>
        )}
      </div>
    </section>
  );
  const bags = pack && <HeroPack campaign={campaign} who={who} onWho={setWho} onChange={onChange} onClose={() => setPack(false)} />;

  if (tall)
    return (
      <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
        <div className="f-wash-b absolute inset-x-0 bottom-0 h-[84%]" />
        <div className="relative px-4">
          <ScreenHeader kicker={t('campaign.party')} title={t('campaign.market')} onBack={onDone} />
        </div>
        <div className="flex-1" />
        <div className="relative flex h-[84%] flex-col gap-2 px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}>
          {heroes}
          {board}
        </div>
        {bags}
      </div>
    );

  return (
    <div className="forge-ui pointer-events-none relative h-full w-full">
      <div className="f-wash-r absolute inset-y-0 right-0 w-[50%]" />
      <div className="absolute top-0 left-0 px-6">
        <ScreenHeader kicker={t('campaign.party')} title={t('campaign.market')} onBack={onDone} />
        <p className="mt-2 max-w-md text-[0.98rem] text-[#cdbb98] [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:hidden">{t('market.intro')}</p>
      </div>
      <div className="absolute bottom-0 left-0 w-[56%] px-6" style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}>
        {heroes}
      </div>
      <div
        className="absolute top-0 right-0 bottom-0 flex w-[min(460px,42%)] flex-col pr-5"
        style={{ paddingTop: 'calc(var(--safe-top) + 18px)', paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}
      >
        {board}
      </div>
      {bags}
    </div>
  );
}
