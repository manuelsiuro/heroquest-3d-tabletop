// A trader's counter: what they sell and what they buy from one hero. The camp, the stairs' camp
// and a trader met in a quest all show it; the parent carries out the deal.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TRADE, TRADERS, type TraderId } from '../../content/traders';
import { FINDS } from '../../content/finds/finds';
import { isRelic, RELICS } from '../../content/finds/legends';
import { slotOf } from '../../content/finds/powers';
import { HEROES } from '../../content/heroes';
import { ITEMS } from '../../content/items';
import { wearable } from '../../engine/finds/carry';
import { deedDone } from '../../engine/finds/deeds';
import { tradeInRefund } from '../../engine/gear';
import { bargainOf, buyError, offerCost, sellable, sellPrice, valuablesWorth } from '../../engine/market';
import { consumableCount } from '../../engine/party';
import type { ConsumableId, Goods, ItemId, Offer, PartyHero } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { percent } from '../contentText';
import { Change } from '../finds/Change';
import { FindLines } from '../finds/FindLines';
import { Icon } from '../forge/icons';
import { GoodsArt } from '../forge/itemArt';
import { ItemStats } from '../forge/stats';
import { tradesOf } from './Trader';
import { goodsKey, goodsKind, goodsRule } from '../goodsText';

export interface Deals {
  buy(offer: Offer): void;
  sell(goods: Goods): void;
  /** Every valuable at once (never a find). */
  sellValuables(): void;
}

export type Side = 'buy' | 'sell' | 'services' | 'orders';

const isGear = (g: Goods): boolean => 'item' in g && ITEMS[g.item].slot !== 'consumable';

/** Who might buy, and the company they might buy for. */
interface Buyer {
  h: PartyHero;
  party: readonly PartyHero[];
}

/** A row of the counter: picture, name, rule, notes, and what to do with it. `buyer`: what it would change for them. */
function Row({ goods, count, buyer, party = buyer?.party, action, children }: { goods: Goods; count?: number; buyer?: Buyer; party?: readonly PartyHero[]; action: ReactNode; children?: ReactNode }) {
  const kind = goodsKind(goods);
  const rule = goodsRule(goods);
  return (
    <li className="f-socket flex items-center gap-2.5 py-2 pr-2.5 pl-2">
      <GoodsArt goods={goods} size={52} />
      <div className="min-w-0 flex-1">
        <h4 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">
          <span>
            {t(goodsKey(goods))} {count !== undefined && count > 1 && <span className="f-num text-[#e8c27a]">×{count}</span>}
          </span>
          {kind && <span className="f-kicker !text-[0.66rem]">{kind}</span>}
          {'item' in goods && <ItemStats id={goods.item} />}
        </h4>
        {'find' in goods ? <FindLines id={goods.find} h={buyer?.h} party={party} /> : rule && <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{rule}</p>}
        {buyer && 'item' in goods && <Change h={buyer.h} goods={goods} />}
        {children}
      </div>
      {action}
    </li>
  );
}

const Note = ({ children, tone = 'text-[#a8977a]' }: { children: ReactNode; tone?: string }) => <p className={`text-[0.76rem] leading-snug ${tone}`}>{children}</p>;

/** What a bought item replaces, and the gold that gives back. */
function TradeIn({ h, item }: { h: PartyHero; item: ItemId }) {
  const refund = tradeInRefund(h, item);
  if (!refund) return null;
  const { slot, twoHanded } = ITEMS[item];
  const old = slot === 'weapon' ? h.equipment.weapon : slot === 'body' ? h.equipment.body : undefined;
  const buckler = slot === 'weapon' && twoHanded && h.equipment.shield;
  return (
    <Note tone="text-[#9bd6a4]">
      {old && `${t('shop.replaceWarn', { item: t(`item.${old}.name`) })} `}
      {buckler && `${t('shop.dropBucklerWarn')} `}
      {t('shop.tradeIn', { n: refund })}
    </Note>
  );
}

function BuyRow({ buyer, offer, busy, onBuy }: { buyer: Buyer; offer: Offer; busy: boolean; onBuy(): void }) {
  const { h } = buyer;
  const { goods } = offer;
  const why = buyError(h, offer);
  const cost = offerCost(h, offer);
  // each hero has a purse of their own: whose would do
  const richer = why === 'shop.tooPoor' ? buyer.party.filter((p) => !buyError(p, offer)) : [];
  const supply = 'item' in goods && !isGear(goods) ? (goods.item as ConsumableId) : null;
  const n = supply && consumableCount(h, supply);
  const name = t(goodsKey(goods));
  const noKit = why && supply === 'trap_kit' && HEROES[h.cls].runecraft;
  return (
    <Row
      goods={goods}
      buyer={buyer}
      action={
        why === 'shop.owned' ? (
          <span className="flex shrink-0 items-center gap-1 font-display text-[0.76rem] font-bold text-[#d9a35a]">
            <Icon name="check" size={13} />
            {t('shop.owned')}
          </span>
        ) : (
          <button className={`f-btn shrink-0 !min-h-11 !px-2.5 !text-[0.82rem] ${why ? '' : 'f-btn-ember'}`} disabled={busy || Boolean(why)} aria-label={t(cost < 0 ? 'market.swapFor' : 'market.buyFor', { item: name, gold: Math.abs(cost) })} onClick={onBuy}>
            <Icon name="coin" size={13} />
            <span className="f-num">{cost < 0 ? `+${-cost}` : cost}</span>
          </button>
        )
      }
    >
      {bargainOf(offer) > 0 && <Note tone="text-[#9bd6a4]">{t('market.bargain.why', { n: offer.price + bargainOf(offer) })}</Note>}
      {'find' in goods && slotOf(FINDS[goods.find]) && !wearable(h.cls, goods.find) && <Note tone="text-[#ff9c86] italic">{t('err.findForbidden')}</Note>}
      {Boolean(n) && <Note>{t('shop.carried', { n: n! })}</Note>}
      {'item' in goods && why !== 'shop.owned' && <TradeIn h={h} item={goods.item} />}
      {why && why !== 'shop.owned' && <Note tone="text-[#ff9c86] italic">{t(noKit ? 'shop.noKitNeeded' : why)}</Note>}
      {richer.length > 0 && <Note>{t('market.canPay', { n: richer.length, heroes: richer.map((p) => t(`hero.${p.cls}.name`)).join(', ') })}</Note>}
    </Row>
  );
}

function SellRow({ h, trader, goods, n, busy, onSell }: { h: PartyHero; trader: TraderId; goods: Goods; n: number; busy: boolean; onSell(): void }) {
  // gear worn is asked about first, and a relic that has some of its deed: the row turns into the question
  const [asking, setAsking] = useState(false);
  const gold = sellPrice(h, trader, goods);
  const name = t(goodsKey(goods));
  const forged = 'item' in goods && ((goods.item === h.equipment.weapon && h.equipment.weaponRune) || (goods.item === h.equipment.body && h.equipment.armorRune));
  const relic = 'find' in goods && isRelic(goods.find) ? { done: deedDone([h], goods.find), n: RELICS[goods.find].n } : null;
  const question = relic ? t('relic.sell', { item: name, ...relic }) : t('market.askWorn', { item: name });
  if (asking)
    return (
      <li className="f-socket flex flex-col gap-2 px-3 py-2.5" role="group" aria-label={question}>
        <p className="text-[0.86rem] text-[#ffd5ce]">
          {question} {forged ? t('market.askRune') : ''}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button className="f-btn !min-h-11 !px-3 !text-[0.8rem]" autoFocus onClick={() => setAsking(false)}>
            {t('market.keep')}
          </button>
          <button className="f-btn f-btn-danger !min-h-11 !px-3 !text-[0.8rem]" disabled={busy} onClick={onSell}>
            {t('market.sell')} · <Icon name="coin" size={12} /> {gold}
          </button>
        </div>
      </li>
    );
  return (
    <Row
      goods={goods}
      count={n}
      party={[h]}
      action={
        <button className="f-btn shrink-0 !min-h-11 !px-2.5 !text-[0.82rem]" disabled={busy} aria-label={t('market.sellFor', { item: name, gold })} onClick={() => (isGear(goods) || relic?.done ? setAsking(true) : onSell())}>
          <Icon name="coin" size={13} />
          <span className="f-num">+{gold}</span>
        </button>
      }
    >
      {isGear(goods) && <Note tone="text-[#d9a35a]">{t('market.wearing')}</Note>}
    </Row>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h3 className="f-kicker mt-1 !text-[0.66rem]">{children}</h3>;

export function Wares({
  h,
  party,
  trader,
  stock,
  deals,
  busy = false,
  services,
  orders,
  scroll,
  side: first = 'buy',
}: {
  h: PartyHero;
  party: readonly PartyHero[];
  trader: TraderId;
  stock: readonly Offer[];
  deals: Deals;
  busy?: boolean;
  /** What else the trader does for the hero (the camp only). */
  services?: ReactNode;
  /** What they make to order (the camp only). */
  orders?: ReactNode;
  /** The list scrolls by itself, in the room the parent leaves it (else it scrolls with the page). */
  scroll?: boolean;
  /** The side shown first. */
  side?: Side;
}) {
  const [picked, setSide] = useState<Side>(first);
  const [said, setSaid] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const dealt = useRef(false);
  const sides: Side[] = ['buy', 'sell', ...(services ? (['services'] as const) : []), ...(orders ? (['orders'] as const) : [])];
  // the services may go while they are shown (the last wound tended)
  const side = sides.includes(picked) ? picked : 'buy';
  const goods = sellable(h);
  const worth = valuablesWorth(h, trader);
  const trades = tradesOf(trader);

  // the row just sold may be gone, and its button with it: the keyboard stays in the list
  useEffect(() => {
    if (!dealt.current) return;
    dealt.current = false;
    if (document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
  });

  const deal = (key: string, item: string, gold: number, go: () => void) => {
    dealt.current = true;
    setSaid(t(gold < 0 ? 'market.swapped' : key, { item, gold: Math.abs(gold) }));
    go();
  };
  const offers = (list: readonly Offer[], title: string) =>
    list.length > 0 && (
      <>
        <Heading>{title}</Heading>
        <ul className="flex flex-col gap-2">
          {list.map((o) => (
            <BuyRow key={goodsKey(o.goods)} buyer={{ h, party }} offer={o} busy={busy} onBuy={() => deal('market.bought', t(goodsKey(o.goods)), offerCost(h, o), () => deals.buy(o))} />
          ))}
        </ul>
      </>
    );

  return (
    <div className={`flex flex-col gap-2 ${scroll ? 'min-h-0 flex-1' : ''}`}>
      <div className="grid auto-cols-fr grid-flow-col gap-1.5" role="tablist" aria-label={t(`trader.${trader}.name`)}>
        {sides.map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={k === side}
            className={`f-choice min-h-11 text-center font-display font-bold ${sides.length > 3 ? 'px-0.5 text-[0.74rem] tracking-tight max-[430px]:text-[0.62rem]' : 'px-1.5 text-[0.8rem] tracking-wide'} ${k === side ? 'is-on' : ''}`}
            onClick={() => {
              audio.play('click');
              setSide(k);
            }}
          >
            {t(`market.${k}`)}
          </button>
        ))}
      </div>
      <p className="sr-only" role="status">
        {said}
      </p>
      <div ref={panel} key={side} tabIndex={-1} role="tabpanel" aria-label={t(`market.${side}`)} className={`anim-fade flex flex-col gap-2 pb-3 outline-none ${scroll ? 'scroll-y min-h-0 flex-1' : ''}`}>
        {side === 'buy' && (
          <>
            {offers(stock.filter((o) => bargainOf(o) > 0), t('market.bargain'))}
            {offers(stock.filter((o) => 'find' in o.goods), t('market.rare'))}
            {/* (an item there is one of: the Oath of the Cup) */}
            {offers(stock.filter((o) => o.once && 'item' in o.goods && !bargainOf(o)), t('oath.cup'))}
            {offers(stock.filter((o) => !o.once), t('market.usual'))}
            {!stock.length && <Note>{t('market.soldOut')}</Note>}
          </>
        )}
        {side === 'sell' && (
          <>
            <Note>
              {!trades ? t('market.paysAll', { known: percent(TRADE.known) }) : t('market.pays', { trades, known: percent(TRADE.known), other: percent(TRADE.other) })}{' '}
              {TRADERS[trader].trades.includes('jewels') ? t('market.paysGold') : t('market.paysLess', { other: percent(TRADE.otherGold) })}
            </Note>
            {h.valuables.length > 1 && (
              <button className="f-btn !min-h-11 w-full" disabled={busy} onClick={() => deal('market.sold', t('inv.valuables'), worth, deals.sellValuables)}>
                {t('market.sellValuables', { n: h.valuables.length })} · <Icon name="coin" size={13} />
                <span className="f-num">+{worth}</span>
              </button>
            )}
            <ul className="flex flex-col gap-2">
              {goods.map((x) => (
                <SellRow
                  key={`${h.cls}${goodsKey(x.goods)}`}
                  h={h}
                  trader={trader}
                  goods={x.goods}
                  n={x.n}
                  busy={busy}
                  onSell={() => deal('market.sold', t(goodsKey(x.goods)), sellPrice(h, trader, x.goods), () => deals.sell(x.goods))}
                />
              ))}
            </ul>
            {!goods.length && <Note>{t('market.nothing', { hero: t(`hero.${h.cls}.name`) })}</Note>}
            {Object.keys(h.finds.worn).length > 0 && <Note>{t('market.wornFinds')}</Note>}
          </>
        )}
        {side === 'services' && services}
        {side === 'orders' && orders}
      </div>
    </div>
  );
}
