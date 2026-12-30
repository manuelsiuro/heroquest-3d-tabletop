import { useState } from 'react';
import { ORDERS, type OrderId } from '../../content/orders';
import { TRADER_IDS, type TraderId } from '../../content/traders';
import type { CampDo } from '../../engine/camp/step';
import { campDepth, type Campaign } from '../../engine/campaign';
import { bestFor } from '../../engine/finds/worth';
import { bargainOf, campStock } from '../../engine/market';
import type { HeroClass } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { ScreenHeader } from '../forge/screen';
import { CampStall } from '../market/CampStall';
import { HeroPack } from '../market/HeroPack';
import { HeroStats, HeroTabs } from '../market/HeroBar';
import { TraderTabs, TraderWords } from '../market/Trader';
import { menuStage, useMenuStage, useShort } from '../stage/menuStage';

/** The traders who stay at the camp (the peddler waits at the delves' stairs). */
const CAMP: TraderId[] = TRADER_IDS.filter((id) => id !== 'peddler');

/**
 * The camp's market: the company in the vault, the hero who buys in the light; the traders and their goods on an iron board.
 * `away`: the company is on a suspended quest with all it owns, so nothing can be traded or changed here.
 * `depth`: how deep the traders are stocked, if not as the campaign has it. `order`: opens on this order, at its trader, with the hero it suits best.
 */
export function Market({ campaign, away, depth = campDepth(campaign), order, first = 'sellsword', act, onDone }: { campaign: Campaign; away: boolean; depth?: number; order?: OrderId; /** Who trades first. */ first?: HeroClass; act: CampDo; onDone(): void }) {
  useLang();
  const [who, setWho] = useState<HeroClass>(() => (order ? bestFor(campaign.party, order).cls : first));
  const [trader, setTrader] = useState<TraderId>(() => (order ? ORDERS[order].trader : null) ?? CAMP.find((id) => campStock(campaign, id, depth).some((o) => bargainOf(o) > 0)) ?? 'smith');
  const [pack, setPack] = useState(false);
  const h = campaign.party.find((x) => x.cls === who)!;
  const tall = useMenuStage('company', { hero: who, land: campaign.region, wide: [-0.22, 0], tall: [0, -0.3] });
  // a phone on its side: the trader on the left of the board, their goods on the right
  const short = useShort() && !tall;
  const trade: CampDo = (a) => {
    const r = act(a);
    // a hero who spent gold is pleased with it
    if (r.campaign.party.find((x) => x.cls === who)!.gold < h.gold) menuStage.play(who, 'cheer');
    return r;
  };

  const heroes = <HeroTabs party={campaign.party} who={who} onPick={setWho} size={tall ? 48 : short ? 46 : 60} names={!short} />;
  const board = (
    <section className="f-panel pointer-events-auto flex min-h-0 flex-1 flex-col [--fw:20px]">
      <div className={`flex min-h-0 flex-1 ${short ? 'gap-3 px-5 py-4' : 'flex-col gap-2 px-5 pt-6 pb-5 sm:px-6 sm:pt-7'}`}>
        <div className={short ? 'scroll-y flex w-[37%] shrink-0 flex-col gap-2' : 'contents'}>
          <TraderTabs ids={CAMP} value={trader} onPick={setTrader} columns={short ? 2 : undefined} />
          <TraderWords id={trader} />
          {short && !away && <HeroStats h={h} onPack={() => setPack(true)} />}
        </div>
        {away ? (
          <p className="px-1 py-3 text-[0.95rem] leading-relaxed text-[#e8d8b8]">{t('market.away')}</p>
        ) : (
          <>
            {!short && <HeroStats h={h} onPack={() => setPack(true)} />}
            <CampStall campaign={campaign} who={who} trader={trader} depth={depth} scroll side={order && ORDERS[order].trader === trader ? 'orders' : undefined} act={trade} />
          </>
        )}
      </div>
    </section>
  );
  const bags = pack && <HeroPack campaign={campaign} who={who} onWho={setWho} act={act} onClose={() => setPack(false)} />;

  if (tall)
    return (
      <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
        <div className="f-wash-b absolute inset-x-0 top-0 h-36 rotate-180" />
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
      <div className="f-wash-b absolute inset-x-0 top-0 h-36 rotate-180" />
      <div className="f-wash-r absolute inset-y-0 right-0 w-[50%]" />
      <div className="absolute top-0 left-0 px-6">
        <ScreenHeader kicker={t('campaign.party')} title={t('campaign.market')} onBack={onDone} />
        <p className="mt-2 max-w-md text-[0.98rem] text-[#cdbb98] [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:hidden">{t('market.intro')}</p>
      </div>
      <div className={`absolute bottom-0 left-0 ${short ? 'w-[32%] px-1' : 'w-[56%] px-6'}`} style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}>
        {heroes}
      </div>
      <div
        className={`absolute top-0 right-0 bottom-0 flex flex-col ${short ? 'w-[68%] pr-3' : 'w-[min(28.75rem,42%)] pr-5'}`}
        style={{ paddingTop: `calc(var(--safe-top) + ${short ? 10 : 18}px)`, paddingBottom: `calc(var(--safe-bottom) + ${short ? 10 : 18}px)` }}
      >
        {board}
      </div>
      {bags}
    </div>
  );
}
