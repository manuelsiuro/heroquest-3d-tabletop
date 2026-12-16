import { useState } from 'react';
import { ArrowLeft, Coins } from 'lucide-react';
import { ITEMS, SHOP_ORDER } from '../../content/items';
import { Campaign, buy, canBuy } from '../../engine/campaign';
import { HERO_ORDER, HeroClass, ItemId, PartyHero } from '../../engine/types';
import { audio } from '../../game/audio';
import { t, useLang } from '../../i18n';
import { HeroPortrait } from '../components/HeroPortrait';
import { itemDesc } from '../contentText';

const GROUPS: Array<{ key: string; items: ItemId[] }> = [
  { key: 'shop.weapons', items: SHOP_ORDER.filter((i) => ITEMS[i].slot === 'weapon') },
  { key: 'shop.armor', items: SHOP_ORDER.filter((i) => ['helm', 'shield', 'body'].includes(ITEMS[i].slot)) },
  { key: 'shop.supplies', items: SHOP_ORDER.filter((i) => ITEMS[i].slot === 'consumable') },
];

function carried(p: PartyHero, id: ItemId): number | null {
  if (id === 'draught') return p.draughts;
  if (id === 'holy_water') return p.holyWater;
  if (id === 'trap_kit') return p.trapKits;
  return null;
}

export function Armory({ campaign, onChange, onDone }: { campaign: Campaign; onChange(c: Campaign): void; onDone(): void }) {
  useLang();
  const [who, setWho] = useState<HeroClass>('sellsword');
  const p = campaign.party.find((x) => x.cls === who)!;

  const purchase = (id: ItemId) => {
    if (canBuy(p, id)) return;
    audio.play('buy');
    onChange({ ...campaign, party: campaign.party.map((x) => (x.cls === who ? buy(x, id) : x)) });
  };

  return (
    <div className="scroll-y h-full w-full bg-[radial-gradient(ellipse_at_70%_0%,#2b1a0f_0%,#0b0a09_65%)]">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 sm:px-8" style={{ paddingTop: 'calc(var(--safe-top) + 18px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}>
        <header className="flex items-center gap-2">
          <button className="btn btn-ghost btn-icon" onClick={onDone} aria-label={t('menu.back')}>
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1">
            <h1 className="font-display text-3xl text-brass-hi">{t('shop.title')}</h1>
            <p className="text-sm text-ash">{t('shop.intro')}</p>
          </div>
        </header>

        <div role="tablist" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {HERO_ORDER.map((cls) => {
            const h = campaign.party.find((x) => x.cls === cls)!;
            const on = cls === who;
            return (
              <button
                key={cls}
                role="tab"
                aria-selected={on}
                className={`btn h-auto justify-start gap-2 p-2 ${on ? 'ring-2 ring-ember-hi' : ''}`}
                onClick={() => setWho(cls)}
              >
                <HeroPortrait cls={cls} size={40} />
                <span className="min-w-0 text-left">
                  <span className="font-display block truncate">{t(`hero.${cls}.name`)}</span>
                  <span className="nums flex items-center gap-1 text-xs text-brass-hi">
                    <Coins size={12} aria-hidden="true" /> {h.gold}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {GROUPS.map((g) => (
          <section key={g.key} className="flex flex-col gap-2">
            <h2 className="font-display text-lg text-brass">{t(g.key)}</h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((id) => {
                const why = canBuy(p, id);
                const n = carried(p, id);
                const owned = why === 'shop.owned';
                return (
                  <li key={id} className={`panel flex flex-col gap-1.5 p-3 ${owned ? 'ring-1 ring-moss/60' : ''}`}>
                    <div className="flex items-baseline gap-2">
                      <h3 className="font-display flex-1 text-base">{t(`item.${id}.name`)}</h3>
                      <span className="nums flex items-center gap-1 text-sm text-brass-hi">
                        <Coins size={13} aria-hidden="true" /> {ITEMS[id].price}
                      </span>
                    </div>
                    {(() => {
                      const slot = (ITEMS[id] as { slot?: string }).slot;
                      return slot === 'helm' || slot === 'shield' || slot === 'body' ? (
                        <p className="text-[11px] tracking-wider text-ash uppercase">{t(`shop.slot.${slot}`)}</p>
                      ) : null;
                    })()}
                    <p className="text-sm text-bone/85">{itemDesc(id)}</p>
                    {n != null && <p className="text-xs text-ash">{t('shop.carried', { n })}</p>}
                    <button className={`btn mt-auto h-10 ${why ? '' : 'btn-primary'}`} disabled={Boolean(why)} onClick={() => purchase(id)}>
                      {why ? t(why) : t('shop.buy', { n: ITEMS[id].price })}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <div className="flex justify-end">
          <button className="btn btn-primary font-display h-12 px-8 text-lg" onClick={onDone}>
            {t('shop.done')}
          </button>
        </div>
      </div>
    </div>
  );
}
