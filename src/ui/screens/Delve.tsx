import { useEffect, useMemo, useState } from 'react';
import { MUTATOR_DEFS, WOUND_HEAL_COST } from '../../content/difficulty';
import { FINDS } from '../../content/finds/finds';
import { wearable } from '../../engine/finds/carry';
import { findText } from '../findText';
import { buyFind, buyMerchantOffer, merchantFinds, merchantStock } from '../../content/delve/merchant';
import { questById } from '../../content/quests';
import { DELVE_SIZE_IDS, delveId, type DelveSize } from '../../content/delve/spec';
import { canHealWound, healWound, type Campaign } from '../../engine/campaign';
import { DELVE_MUTATORS, HERO_ORDER, type DelveMutator, type HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { Icon } from '../forge/icons';
import { FramedPortrait } from '../forge/parts';
import { FindArt, ItemArt } from '../forge/itemArt';
import { ScreenHeader } from '../forge/screen';
import { useMenuStage } from '../stage/menuStage';

/** The sizes a player may choose (the stress maps and the shape gallery only on the developer's server). */
const SIZES: DelveSize[] = DELVE_SIZE_IDS.filter((s) => (s !== 'stress' && s !== 'colossal' && s !== 'shapes') || import.meta.env.DEV);
const FLOORS = [1, 2, 3];
const newSeed = () => String(1 + Math.floor(Math.random() * 999_999));
/** The typed seed as a number: digits only, 1 to 999 999 999 (an empty box gives 1). */
const seedOf = (text: string) => Math.max(1, Math.min(999_999_999, Number(text.replace(/\D/g, '')) || 1));

function Choice<T extends string | number>({ label, value, options, set }: { label: string; value: T; options: Array<[T, string]>; set(v: T): void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="f-kicker !text-[0.62rem]">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([v, text]) => (
          <button
            key={String(v)}
            role="radio"
            aria-checked={value === v}
            className={`f-choice min-h-11 min-w-11 px-4 text-center font-display text-[0.85rem] font-bold tracking-wide ${value === v ? 'is-on' : ''}`}
            onClick={() => {
              audio.play('click');
              set(v);
            }}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The Deep Vaults: generated floors beside the campaign. Size, number of floors and seed, then down the stair. */
export function DelveScreen(props: { onBegin(questId: string, mutators?: DelveMutator[]): void; onBack(): void; onArmory?(): void }) {
  useLang();
  useMenuStage('gate');
  const [size, setSize] = useState<DelveSize>('long');
  const [floors, setFloors] = useState(3);
  const [mutators, setMutators] = useState<DelveMutator[]>([]);
  const toggleMutator = (m: DelveMutator) => {
    audio.play('click');
    setMutators((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  };
  // the box keeps what is typed (it may be empty for a moment); the number is read on the way down
  const [seed, setSeed] = useState(newSeed);
  return (
    <div className="forge-ui pointer-events-none relative flex h-full w-full flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(8,6,5,0.35)_20%,rgba(8,6,5,0.85)_80%)]" />
      <div className="relative px-4">
        <ScreenHeader kicker={t('delve.kicker')} title={t('delve.title')} onBack={props.onBack} />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 14px)' }}>
        <article className="f-panel anim-rise pointer-events-auto flex max-h-full w-full max-w-lg min-h-0 flex-col [--fw:20px]">
          <div className="scroll-y flex min-h-0 flex-1 flex-col gap-4 px-5 pt-7 pb-2 [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:pt-5">
            <div className="f-sheet px-4 py-3 [@media(max-height:520px)]:hidden">
              <p className="text-[0.98rem] leading-relaxed">{t('delve.intro')}</p>
            </div>
            <div className="flex flex-wrap items-start gap-x-6 gap-y-4 [@media(max-height:520px)]:gap-y-2.5">
              <div className="flex flex-col gap-1">
                <Choice<DelveSize> label={t('delve.size')} value={size} options={SIZES.map((s) => [s, t(`delve.size.${s}`)])} set={setSize} />
                <p className="mt-1 text-[0.88rem] text-[#cdbb98] italic [@media(max-height:520px)]:hidden">{t(`delve.size.${size}.desc`)}</p>
              </div>
              <Choice<number> label={t('delve.floors')} value={floors} options={FLOORS.map((n) => [n, String(n)])} set={setFloors} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="f-kicker !text-[0.62rem]" htmlFor="delve-seed">
                {t('delve.seed')}
              </label>
              <div className="flex gap-2">
                <input
                  id="delve-seed"
                  className="f-num min-h-11 w-36 rounded-sm border border-[rgba(200,160,110,0.3)] bg-[rgba(10,8,7,0.6)] px-3 text-[1rem] text-[#eadbbf]"
                  inputMode="numeric"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  onBlur={() => setSeed(String(seedOf(seed)))}
                />
                <button className="f-btn" onClick={() => setSeed(newSeed())}>
                  <Icon name="dice" size={18} />
                  {t('delve.reroll')}
                </button>
              </div>
              <p className="text-[0.82rem] text-[#a8977a] italic [@media(max-height:520px)]:hidden">{t('delve.seedHint')}</p>
            </div>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="f-kicker !text-[0.62rem]">{t('mutator.label')}</legend>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {DELVE_MUTATORS.map((m) => {
                  const on = mutators.includes(m);
                  const pct = Math.round(MUTATOR_DEFS[m].rewardBonus * 100);
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={on}
                      className={`f-choice flex flex-col items-start gap-0.5 px-2.5 py-2 text-left ${on ? 'is-on' : ''}`}
                      onClick={() => toggleMutator(m)}
                    >
                      <span className="flex w-full items-center justify-between gap-1 font-display text-[0.76rem] font-bold">
                        <span>{t(`mutator.${m}`)}</span>
                        <span className="f-num text-[0.68rem] text-[#e8c27a]">{t('mutator.bonus', { pct })}</span>
                      </span>
                      <span className="text-[0.72rem] leading-snug text-[#cdbb98]">{t(`mutator.${m}.desc`)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
          <div className="flex flex-wrap gap-2 px-5 pt-1 pb-4">
            {props.onArmory && (
              <button className="f-btn !min-h-[52px]" onClick={props.onArmory}>
                <Icon name="shield" size={18} />
                {t('campaign.armory')}
              </button>
            )}
            <button
              className="f-btn f-btn-ember flex-1 !min-h-[52px] text-[1.02rem]"
              onClick={() => props.onBegin(delveId({ size, floors, floor: 0, seed: seedOf(seed) }), mutators.length ? mutators : undefined)}
              data-autofocus
            >
              <Icon name="forward" size={18} />
              {t('delve.begin')}
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}

/**
 * The wayfarer camp between two delve floors: pre-generates the next floor and lets the party
 * buy discounted consumables (or tend Grimdark wounds) from the traveling merchant before descending.
 */
export function DescendScreen(props: {
  questId: string;
  floor: number;
  floors: number;
  campaign?: Campaign;
  onCampaign?(c: Campaign): void;
  onReady(): void;
}) {
  useLang();
  const { questId, campaign, onCampaign, onReady } = props;
  const [who, setWho] = useState<HeroClass>('sellsword');
  const stock = useMemo(() => merchantStock(questId), [questId]);
  // each of his finds is one of a kind: bought, it is gone
  const finds = useMemo(() => merchantFinds(questId), [questId]);
  const [sold, setSold] = useState<string[]>([]);
  useEffect(() => {
    questById(questId);
  }, [questId]);
  const hero = campaign?.party.find((h) => h.cls === who);
  return (
    <div className="forge-ui relative flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_40%,rgba(22,15,11,0.92)_10%,#050405_85%)] px-3 py-6">
      <article className="f-panel anim-rise pointer-events-auto flex max-h-full w-full max-w-xl min-h-0 flex-col [--fw:20px]">
        <div className="scroll-y flex min-h-0 flex-1 flex-col gap-3 px-5 pt-7 pb-3">
          <div className="text-center">
            <p className="f-kicker">{t('merchant.kicker')}</p>
            <h1 className="f-title text-[1.7rem] leading-tight sm:text-[2rem]">{t('delve.loading', { floor: props.floor, floors: props.floors })}</h1>
            <p className="mt-1 text-[0.9rem] text-[#cdbb98] italic">{t('merchant.intro')}</p>
          </div>
          {campaign && onCampaign && hero && (
            <>
              <div className="flex justify-center gap-2" role="tablist" aria-label={t('campaign.party')}>
                {HERO_ORDER.map((c) => {
                  const h = campaign.party.find((x) => x.cls === c)!;
                  return (
                    <button
                      key={c}
                      role="tab"
                      aria-selected={c === who}
                      className={`f-tab ${c === who ? 'is-on' : ''}`}
                      onClick={() => {
                        audio.play('click');
                        setWho(c);
                      }}
                    >
                      <FramedPortrait cls={c} size={42} hot={c === who} dim={c !== who} />
                      <span className="f-num flex items-center gap-0.5 text-[0.75rem] text-[#e8c27a]">
                        <Icon name="coin" size={11} />
                        {h.gold}
                      </span>
                    </button>
                  );
                })}
              </div>
              {(hero.wounds ?? 0) > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-sm border border-[rgba(255,122,106,0.45)] bg-[rgba(70,18,14,0.5)] px-3 py-1.5">
                  <span className="text-[0.8rem] font-semibold text-[#ffd5ce]">{t('wound.badge', { n: hero.wounds! })}</span>
                  <button
                    className={`f-btn !min-h-8 !px-2.5 !text-[0.76rem] ${canHealWound(hero) ? '' : 'f-btn-ember'}`}
                    disabled={Boolean(canHealWound(hero))}
                    onClick={() => {
                      audio.play('heal');
                      onCampaign(healWound(campaign, who));
                    }}
                  >
                    {t('wound.heal', { cost: WOUND_HEAL_COST })}
                  </button>
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="f-kicker !text-[0.62rem]">{t('merchant.title')}</span>
                  <span className="rounded-sm border border-[rgba(232,194,122,0.4)] bg-[rgba(60,42,16,0.5)] px-1.5 py-0.5 text-[0.66rem] font-bold text-[#e8c27a]">
                    {t('merchant.discount')}
                  </span>
                </div>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {stock.map((offer) => {
                    const affordable = hero.gold >= offer.price;
                    return (
                      <li key={offer.item} className="f-socket flex items-center gap-2.5 p-2">
                        <ItemArt id={offer.item} size={44} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-[0.86rem] font-bold text-[#f0dcb4]">{t(`item.${offer.item}.name`)}</p>
                          <p className="f-num text-[0.76rem] text-[#cdbb98]">
                            <span className="mr-1 line-through opacity-55">{offer.basePrice}</span>
                            <span className="text-[#f2cf87]">{offer.price}g</span>
                          </p>
                        </div>
                        <button
                          className={`f-btn !min-h-9 !px-2.5 !text-[0.76rem] ${affordable ? 'f-btn-ember' : ''}`}
                          disabled={!affordable}
                          onClick={() => {
                            audio.play('buy');
                            onCampaign(buyMerchantOffer(campaign, who, offer));
                          }}
                        >
                          {t('merchant.buy')}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              {finds.some((o) => !sold.includes(o.find)) && (
                <div className="flex flex-col gap-1.5">
                  <span className="f-kicker !text-[0.62rem]">{t('merchant.finds')}</span>
                  <ul className="flex flex-col gap-2">
                    {finds.filter((o) => !sold.includes(o.find)).map((o) => {
                      const ok = hero.gold >= o.price;
                      return (
                        <li key={o.find} className="f-socket flex items-center gap-2.5 p-2">
                          <FindArt id={o.find} size={44} />
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-[0.86rem] leading-tight font-bold text-[#f0dcb4]">{t(`item.${o.find}.name`)}</p>
                            <p className="text-[0.8rem] leading-snug text-[#cdbb98]">{findText(o.find)}</p>
                            {FINDS[o.find].kind === 'worn' && !wearable(who, o.find) && <p className="text-[0.76rem] text-[#ff9c86]">{t('err.findForbidden')}</p>}
                          </div>
                          <button
                            className={`f-btn !min-h-10 shrink-0 !px-2.5 !text-[0.76rem] ${ok ? 'f-btn-ember' : ''}`}
                            disabled={!ok}
                            onClick={() => {
                              audio.play('buy');
                              onCampaign(buyFind(campaign, who, questId, o));
                              setSold((l) => [...l, o.find]);
                            }}
                          >
                            {t('merchant.buy')} <span className="f-num">{o.price}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="text-[0.74rem] text-[#a8977a] italic">{t('merchant.findsHint')}</p>
                </div>
              )}
            </>
          )}
        </div>
        <div className="px-5 pt-1 pb-4">
          <button
            className="f-btn f-btn-ember w-full !min-h-[52px] text-[1.02rem]"
            onClick={() => {
              audio.play('select');
              onReady();
            }}
            data-autofocus
          >
            <Icon name="forward" size={18} />
            {t('merchant.descend', { floor: props.floor })}
          </button>
        </div>
      </article>
    </div>
  );
}
