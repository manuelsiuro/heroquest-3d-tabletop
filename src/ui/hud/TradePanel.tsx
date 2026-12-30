// Trading with a trader met in a quest: the same counter as at the camp, for the hero beside them.
import type { GameState, Goods, HeroClass, TraderState } from '../../engine/types';
import { heroById } from '../../engine/queries';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { FramedPortrait } from '../forge/parts';
import { HeroStats, Purse } from '../market/HeroBar';
import { TraderWords } from '../market/Trader';
import { Wares } from '../market/Wares';

export function TradePanel(props: {
  state: GameState;
  hero: HeroClass;
  trader: TraderState;
  busy: boolean;
  /** Buys the offer at this place in the trader's stock. */
  onBuy(offer: number): void;
  /** Sells these, one after another. */
  onSell(goods: Goods[]): void;
  onClose(): void;
}) {
  useLang();
  const { trader } = props;
  const h = heroById(props.state, props.hero);
  return (
    <Modal title={t('act.trade')} kicker={t(`trader.${trader.trader}.title`)} onClose={props.onClose}>
      <TraderWords id={trader.trader} portrait={64} />
      <div className="my-3 flex items-center gap-3">
        <span className="flex flex-col items-center">
          <FramedPortrait cls={h.cls} size={44} hot />
          <Purse gold={h.gold} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="mb-0.5 font-display text-[0.9rem] font-bold text-[#f0dcb4]">{t(`hero.${h.id}.name`)}</p>
          <HeroStats h={h} />
        </div>
      </div>
      <Wares
        h={h}
        party={props.state.heroes.filter((o) => o.alive)}
        trader={trader.trader}
        stock={trader.stock}
        busy={props.busy}
        deals={{
          buy: (o) => props.onBuy(trader.stock.indexOf(o)),
          sell: (goods) => props.onSell([goods]),
          sellValuables: () => props.onSell(h.valuables.map((valuable) => ({ valuable }))),
        }}
      />
    </Modal>
  );
}
