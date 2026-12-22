import { useState } from 'react';
import { WOUND_HEAL_COST } from '../../content/difficulty';
import { HEROES } from '../../content/heroes';
import { ITEMS, SHOP_ORDER } from '../../content/items';
import { SCHOOLS } from '../../content/spells';
import { Campaign, canHealWound, forgeUpgrade, healWound, setHeroSchools, transferGold } from '../../engine/campaign';
import { FOCUS_FORGE_COST, ForgeKind, RUNE_FORGE_COST, buy, canBuy, canForge, tradeInRefund } from '../../engine/gear';
import { beltCount, heroAtk, heroDef, heroSpeed } from '../../engine/queries';
import { BELT_ITEMS, BeltItem, HERO_ORDER, HeroClass, ItemId, PartyHero, School } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { SchoolIcon, schoolColor } from '../components/art';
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
  const [hoverItem, setHoverItem] = useState<ItemId | null>(null);
  const [toHero, setToHero] = useState<HeroClass>('arcanist');
  const p = campaign.party.find((x) => x.cls === who)!;
  const tall = useMenuStage('company', { hero: who, wide: [-0.22, 0], tall: [0, -0.3] });
  const otherHeroes = HERO_ORDER.filter((c) => c !== who);
  const sendTo = toHero === who ? otherHeroes[0] : toHero;
  const schoolLimit = HEROES[who].schools;

  const toggleSchool = (sc: School) => {
    if (schoolLimit <= 0) return;
    audio.play('click');
    const cur = p.schools;
    const next = cur.includes(sc) ? (cur.length > schoolLimit ? cur.filter((x) => x !== sc) : cur) : [...cur, sc].slice(-schoolLimit);
    if (next.length === schoolLimit) onChange(setHeroSchools(campaign, who, next));
  };

  const sendGold = (amount: number) => {
    if (amount <= 0 || p.gold <= 0) return;
    audio.play('buy');
    onChange(transferGold(campaign, who, sendTo, amount));
  };

  const curAtk = heroAtk(p);
  const curDef = heroDef(p);
  const curSpd = heroSpeed(p);
  const preview = hoverItem && !canBuy(p, hoverItem) ? buy(p, hoverItem) : null;
  const dAtk = preview ? heroAtk(preview) - curAtk : 0;
  const dDef = preview ? heroDef(preview) - curDef : 0;
  const dSpd = preview ? heroSpeed(preview) - curSpd : 0;
  const fmtD = (n: number) => (n > 0 ? `+${n}` : `${n}`);

  const forge = (kind: ForgeKind) => {
    if (canForge(p, kind)) return;
    audio.play('buy');
    menuStage.play(who, 'cheer');
    onChange(forgeUpgrade(campaign, who, kind));
  };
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
      {/* Equipped summary & live hover stat diffs */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-2 text-[0.78rem] text-[#cdbb98]">
        <span className="font-display text-[0.72rem] tracking-[0.04em]">
          {t('stat.abbr.attack')} <strong className="text-[#f0dcb4]">{curAtk}</strong>
          {dAtk !== 0 && <span className={dAtk > 0 ? 'ml-1 text-[#7ccf8a]' : 'ml-1 text-[#ff8a70]'}>{fmtD(dAtk)}</span>}
        </span>
        <span className="font-display text-[0.72rem] tracking-[0.04em]">
          {t('stat.abbr.defence')} <strong className="text-[#f0dcb4]">{curDef}</strong>
          {dDef !== 0 && <span className={dDef > 0 ? 'ml-1 text-[#7ccf8a]' : 'ml-1 text-[#ff8a70]'}>{fmtD(dDef)}</span>}
        </span>
        <span className="font-display text-[0.72rem] tracking-[0.04em]">
          {t('stat.abbr.speed')} <strong className="text-[#f0dcb4]">{curSpd}+</strong>
          {dSpd !== 0 && <span className={dSpd > 0 ? 'ml-1 text-[#7ccf8a]' : 'ml-1 text-[#ff8a70]'}>{fmtD(dSpd)}</span>}
        </span>
        <span className="ml-auto flex flex-wrap gap-1 text-[0.72rem] text-[#b4a17e] italic">
          {[p.equipment.weapon, p.equipment.body, p.equipment.helm ? 'helm' : null, p.equipment.shield ? 'buckler' : null]
            .filter((x): x is ItemId => Boolean(x))
            .map((eq) => t(`item.${eq}.name`))
            .join(' · ')}
        </span>
      </div>
      {(p.wounds ?? 0) > 0 && (
        <div className="mx-5 mb-2 flex items-center justify-between gap-2 rounded-sm border border-[rgba(255,122,106,0.45)] bg-[rgba(70,18,14,0.5)] px-3 py-1.5">
          <span className="text-[0.8rem] font-semibold text-[#ffd5ce]">{t('wound.badge', { n: p.wounds! })}</span>
          <button
            className={`f-btn !min-h-8 !px-2.5 !text-[0.76rem] ${canHealWound(p) ? '' : 'f-btn-ember'}`}
            disabled={Boolean(canHealWound(p))}
            title={canHealWound(p) ? t(canHealWound(p)!) : undefined}
            onClick={() => {
              audio.play('heal');
              onChange(healWound(campaign, who));
            }}
          >
            {t('wound.heal', { cost: WOUND_HEAL_COST })}
          </button>
        </div>
      )}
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
          const slot = ITEMS[id].slot;
          const refund = tradeInRefund(p, id);
          const net = Math.max(0, ITEMS[id].price - refund);
          const replaced = slot === 'weapon' ? p.equipment.weapon : slot === 'body' ? p.equipment.body : null;
          const dropBuckler = Boolean(slot === 'weapon' && ITEMS[id].twoHanded && p.equipment.shield);
          const runesmithKit = id === 'trap_kit' && HEROES[p.cls].runecraft;
          return (
            <li
              key={id}
              className={`f-socket flex items-center gap-3 py-2 pr-3 pl-2 ${owned ? 'is-owned' : ''}`}
              onMouseEnter={() => setHoverItem(id)}
              onMouseLeave={() => setHoverItem(null)}
            >
              <ItemArt id={id} size={58} />
              <div className="min-w-0 flex-1">
                <h3 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-display text-[0.98rem] font-bold text-[#f0dcb4]">
                  {t(`item.${id}.name`)}
                  {(slot === 'helm' || slot === 'shield' || slot === 'body') && <span className="f-kicker !text-[0.55rem]">{t(`shop.slot.${slot}`)}</span>}
                  <ItemStats id={id} />
                </h3>
                <p className="text-[0.86rem] leading-snug text-[#cdbb98]">{itemDesc(id)}</p>
                {n != null && <p className="f-num text-[0.78rem] text-[#a8977a]">{t('shop.carried', { n })}</p>}
                {refund > 0 && !owned && (
                  <p className="text-[0.76rem] text-[#9bd6a4]">
                    {replaced ? t('shop.replaceWarn', { item: t(`item.${replaced}.name`), refund }) : t('shop.tradeIn', { n: refund })}
                    {dropBuckler && ` ${t('shop.dropBucklerWarn', { refund: Math.floor(ITEMS.buckler.price / 2) })}`}
                  </p>
                )}
                {why && !owned && (
                  <p className="text-[0.76rem] text-[#ff9c86] italic">
                    {runesmithKit ? t('shop.noKitNeeded') : t(why)}
                  </p>
                )}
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
                  onFocus={() => setHoverItem(id)}
                  onBlur={() => setHoverItem(null)}
                  onClick={() => purchase(id)}
                >
                  <Icon name="coin" size={13} />
                  <span className="f-num">{net}</span>
                </button>
              )}
            </li>
          );
        })}
        {/* Rune forging & caster arcane focus (late-game gold sinks) */}
        <li className="f-socket mt-1 flex flex-col gap-2 px-3 py-2.5">
          <span className="f-kicker !text-[0.6rem]">{t('shop.forging')}</span>
          {(['weaponRune', 'armorRune', ...(schoolLimit > 0 ? ['focus'] : [])] as ForgeKind[]).map((kind) => {
            const cost = kind === 'focus' ? FOCUS_FORGE_COST : RUNE_FORGE_COST;
            const why = canForge(p, kind);
            const owned = why === 'shop.owned';
            return (
              <div key={kind} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[0.86rem] font-bold text-[#f0dcb4]">{t(`shop.${kind}`)}</p>
                  <p className="text-[0.76rem] leading-snug text-[#cdbb98]">{t(`shop.${kind}.desc`)}</p>
                  {why && !owned && <p className="text-[0.72rem] text-[#ff9c86] italic">{t(why)}</p>}
                </div>
                {owned ? (
                  <span className="flex shrink-0 items-center gap-1 font-display text-[0.76rem] font-bold text-[#d9a35a]">
                    <Icon name="check" size={13} />
                    {t('shop.owned')}
                  </span>
                ) : (
                  <button
                    className={`f-btn shrink-0 !min-h-9 !px-2.5 !text-[0.78rem] ${why ? '' : 'f-btn-ember'}`}
                    disabled={Boolean(why)}
                    title={why ? t(why) : undefined}
                    onClick={() => forge(kind)}
                  >
                    <Icon name="coin" size={12} />
                    <span className="f-num">{cost}</span>
                  </button>
                )}
              </div>
            );
          })}
        </li>
        {/* Gold transfer between party members */}
        <li className="f-socket mt-1 flex flex-col gap-1.5 px-3 py-2.5">
          <span className="f-kicker !text-[0.6rem]">{t('shop.transfer')}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              className="min-h-9 rounded-sm border border-[rgba(200,160,110,0.3)] bg-[#14100d] px-2 text-[0.82rem] text-[#eadbbf]"
              value={sendTo}
              aria-label={t('shop.transferTo')}
              onChange={(e) => setToHero(e.target.value as HeroClass)}
            >
              {otherHeroes.map((c) => (
                <option key={c} value={c}>
                  {t(`hero.${c}.name`)}
                </option>
              ))}
            </select>
            {[50, 100].map((amt) => (
              <button key={amt} className="f-btn !min-h-9 !px-2.5 !text-[0.76rem]" disabled={p.gold < amt} onClick={() => sendGold(amt)}>
                {t('shop.transferAmount', { n: amt })}
              </button>
            ))}
            <button className="f-btn !min-h-9 !px-2.5 !text-[0.76rem]" disabled={p.gold <= 0} onClick={() => sendGold(p.gold)}>
              {t('shop.transferAmount', { n: p.gold })}
            </button>
          </div>
        </li>
        {/* Spell school respec for casters between quests */}
        {schoolLimit > 0 && (
          <li className="f-socket flex flex-col gap-1.5 px-3 py-2.5">
            <span className="f-kicker !text-[0.6rem]">{t('shop.schools')} — {t('shop.schoolsDesc')}</span>
            <div className="grid grid-cols-2 gap-1.5">
              {SCHOOLS.map((sc) => {
                const on = p.schools.includes(sc);
                return (
                  <button
                    key={sc}
                    className={`f-choice flex min-h-9 items-center gap-1.5 px-2.5 py-1 text-[0.8rem] ${on ? 'is-on' : ''}`}
                    style={{ '--c': schoolColor(sc) } as React.CSSProperties}
                    aria-pressed={on}
                    onClick={() => toggleSchool(sc)}
                  >
                    <SchoolIcon school={sc} size={14} />
                    <span>{t(`school.${sc}`)}</span>
                    {on && <Icon name="check" size={12} className="ml-auto text-[#ffcf8a]" />}
                  </button>
                );
              })}
            </div>
          </li>
        )}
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
