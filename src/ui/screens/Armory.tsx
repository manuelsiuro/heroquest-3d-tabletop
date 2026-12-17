import { useState } from 'react';
import { ITEMS, SHOP_ORDER } from '../../content/items';
import { Campaign, buy, canBuy } from '../../engine/campaign';
import { beltCount } from '../../engine/queries';
import { BELT_ITEMS, BeltItem, HERO_ORDER, HeroClass, ItemId, PartyHero } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { itemDesc } from '../contentText';
import { Icon, IconName } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { ItemArt } from '../forge/itemArt';
import { TrinketBadge } from '../forge/trinket';
import { ScreenHeader } from '../forge/screen';
import { ItemStats } from '../forge/stats';
import { menuStage, useMenuStage } from '../stage/menuStage';

const GROUPS: Array<{ key: string; icon: IconName; items: ItemId[] }> = [
  { key: 'shop.weapons', icon: 'swords', items: SHOP_ORDER.filter((i) => ITEMS[i].slot === 'weapon') },
  { key: 'shop.armor', icon: 'shield', items: SHOP_ORDER.filter((i) => ['helm', 'shield', 'body'].includes(ITEMS[i].slot)) },
  { key: 'shop.supplies', icon: 'flask', items: SHOP_ORDER.filter((i) => ITEMS[i].slot === 'consumable') },
];

function carried(p: PartyHero, id: ItemId): number | null {
  if (id === 'draught') return p.draughts;
  if (id === 'holy_water') return p.holyWater;
  if (id === 'trap_kit') return p.trapKits;
  if (BELT_ITEMS.includes(id as BeltItem)) return beltCount(p, id as BeltItem);
  return null;
}

/** The company in the vault, the hero being outfitted in the light; the stock on an iron board. */
export function Armory({ campaign, onChange, onDone }: { campaign: Campaign; onChange(c: Campaign): void; onDone(): void }) {
  useLang();
  const [who, setWho] = useState<HeroClass>('sellsword');
  const [group, setGroup] = useState(0);
  const p = campaign.party.find((x) => x.cls === who)!;
  const tall = useMenuStage('company', { hero: who, wide: [-0.22, 0], tall: [0, -0.3] });

  const purchase = (id: ItemId) => {
    if (canBuy(p, id)) return;
    audio.play('buy');
    menuStage.play(who, 'cheer');
    onChange({ ...campaign, party: campaign.party.map((x) => (x.cls === who ? buy(x, id) : x)) });
  };
  const pick = (c: HeroClass) => {
    if (c === who) return;
    audio.play('click');
    setWho(c);
  };

  const tabs = (
    <nav className="pointer-events-auto flex justify-center gap-2 sm:gap-4" role="tablist" aria-label={t('campaign.party')}>
      {HERO_ORDER.map((c) => {
        const h = campaign.party.find((x) => x.cls === c)!;
        return (
          <button key={c} role="tab" aria-selected={c === who} className="f-tab" onClick={() => pick(c)}>
            <span className="relative flex">
              <FramedPortrait cls={c} size={tall ? 50 : 60} hot={c === who} dim={c !== who} />
              {h.trinket && <TrinketBadge id={h.trinket} size={tall ? 22 : 24} />}
            </span>
            <span className="max-w-[78px] truncate">{t(`hero.${c}.name`)}</span>
            <span className="f-num flex items-center gap-1 text-[0.8rem] tracking-normal text-[#e8c27a]">
              <Icon name="coin" size={11} />
              {h.gold}
            </span>
          </button>
        );
      })}
    </nav>
  );

  const board = (
    <section className="f-panel pointer-events-auto flex min-h-0 flex-col [--fw:20px]">
      <div className="flex items-center gap-2 px-5 pt-7 pb-2">
        <div className="min-w-0 flex-1">
          <p className="f-kicker">{t(`hero.${who}.class`)}</p>
          <h2 className="f-title truncate text-[1.45rem] leading-tight">{t(`hero.${who}.name`)}</h2>
        </div>
        <span className="f-plate f-num flex items-center gap-1.5 px-3 py-1.5 text-[1.05rem] text-[#f2cf87]" aria-label={t('stat.gold')}>
          <Icon name="coin" size={15} />
          {p.gold}
        </span>
      </div>
      {/* compact tabs when the board is narrow: a phone held upright, or the side panel in landscape */}
      <div className="@container px-5 pb-2">
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label={t('shop.title')}>
          {GROUPS.map((g, i) => (
            <button
              key={g.key}
              role="tab"
              aria-selected={i === group}
              className={`f-choice flex min-h-11 items-center justify-center gap-1.5 px-2 font-display text-[0.8rem] font-bold tracking-wide @max-[22rem]:px-1 @max-[22rem]:text-[0.74rem] @max-[22rem]:tracking-normal ${i === group ? 'is-on' : ''}`}
              onClick={() => {
                audio.play('click');
                setGroup(i);
              }}
            >
              <Icon name={g.icon} size={15} className="@max-[22rem]:hidden" />
              <span className="truncate">{t(g.key)}</span>
            </button>
          ))}
        </div>
      </div>
      <ul key={`${who}-${group}`} className="anim-fade scroll-y flex min-h-0 flex-1 flex-col gap-2 px-5 pt-1 pb-3">
        {GROUPS[group].items.map((id) => {
          const why = canBuy(p, id);
          const n = carried(p, id);
          const owned = why === 'shop.owned';
          const slot = (ITEMS[id] as { slot?: string }).slot;
          return (
            <li key={id} className={`f-socket flex items-center gap-3 py-2 pr-3 pl-2 ${owned ? 'is-owned' : ''}`}>
              <ItemArt id={id} size={58} />
              <div className="min-w-0 flex-1">
                <h3 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-display text-[0.98rem] font-bold text-[#f0dcb4]">
                  {t(`item.${id}.name`)}
                  {(slot === 'helm' || slot === 'shield' || slot === 'body') && <span className="f-kicker !text-[0.55rem]">{t(`shop.slot.${slot}`)}</span>}
                  <ItemStats id={id} />
                </h3>
                <p className="text-[0.86rem] leading-snug text-[#cdbb98]">{itemDesc(id)}</p>
                {n != null && <p className="f-num text-[0.78rem] text-[#a8977a]">{t('shop.carried', { n })}</p>}
              </div>
              {owned ? (
                <span className="flex items-center gap-1 font-display text-[0.8rem] font-bold text-[#d9a35a]">
                  <Icon name="check" size={14} />
                  {t('shop.owned')}
                </span>
              ) : (
                <button
                  className={`f-btn shrink-0 !min-h-10 !px-3 !text-[0.82rem] ${why ? '' : 'f-btn-ember'}`}
                  disabled={Boolean(why)}
                  title={why ? t(why) : undefined}
                  onClick={() => purchase(id)}
                >
                  <Icon name="coin" size={13} />
                  <span className="f-num">{ITEMS[id].price}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="px-5 pt-1 pb-4">
        <button className="f-btn w-full" onClick={onDone}>
          {t('shop.done')}
        </button>
      </div>
    </section>
  );

  if (tall)
    return (
      <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
        <div className="f-wash-b absolute inset-x-0 bottom-0 h-[68%]" />
        <div className="relative px-4">
          <ScreenHeader kicker={t('campaign.party')} title={t('campaign.armory')} onBack={onDone} />
        </div>
        <div className="flex-1" />
        <div className="relative flex max-h-[66%] flex-col gap-2 px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}>
          {tabs}
          {board}
        </div>
      </div>
    );

  return (
    <div className="forge-ui pointer-events-none relative h-full w-full">
      <div className="f-wash-r absolute inset-y-0 right-0 w-[50%]" />
      <div className="absolute top-0 left-0 px-6">
        <ScreenHeader kicker={t('campaign.armory')} title={t('shop.title')} onBack={onDone} />
        <p className="mt-2 max-w-md text-[0.98rem] text-[#cdbb98] [text-shadow:0_2px_6px_#000] [@media(max-height:520px)]:hidden">{t('shop.intro')}</p>
      </div>
      <div className="absolute bottom-0 left-0 w-[56%] px-6" style={{ paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}>
        {tabs}
      </div>
      <div
        className="absolute top-0 right-0 bottom-0 flex w-[min(460px,42%)] flex-col justify-center pr-5"
        style={{ paddingTop: 'calc(var(--safe-top) + 18px)', paddingBottom: 'calc(var(--safe-bottom) + 18px)' }}
      >
        {board}
      </div>
    </div>
  );
}
