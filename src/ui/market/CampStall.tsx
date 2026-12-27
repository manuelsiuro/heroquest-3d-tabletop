// A trader's counter between quests: deals and services change the campaign at once.
import { TRADERS, type TraderId } from '../../content/traders';
import type { Campaign } from '../../engine/campaign';
import { campBuy, campSell, campSellValuables, campStock, type CampOffer } from '../../engine/market';
import type { HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { ordersOf } from '../../content/orders';
import { Orders } from '../orders/Orders';
import { Services, type Service } from './Services';
import { Wares, type Side } from './Wares';

export function CampStall({
  campaign,
  who,
  trader,
  depth,
  services = TRADERS[trader].services,
  scroll,
  side,
  onChange,
}: {
  campaign: Campaign;
  who: HeroClass;
  trader: TraderId;
  /** How deep their stock is (0 to 2). */
  depth: number;
  services?: readonly Service[];
  scroll?: boolean;
  /** The side of the counter shown first. */
  side?: Side;
  onChange(c: Campaign): void;
}) {
  // (in a quest the board's animation plays the sound of a deal)
  const deal = (next: Campaign) => {
    audio.play('buy');
    onChange(next);
  };
  return (
    <Wares
      key={trader}
      h={campaign.party.find((x) => x.cls === who)!}
      party={campaign.party}
      trader={trader}
      stock={campStock(campaign, trader, depth)}
      scroll={scroll}
      side={side}
      deals={{
        buy: (o) => deal(campBuy(campaign, who, o as CampOffer)),
        sell: (goods) => deal(campSell(campaign, who, trader, goods)),
        sellValuables: () => deal(campSellValuables(campaign, who, trader)),
      }}
      services={services?.length ? <Services campaign={campaign} who={who} services={services} onChange={onChange} /> : undefined}
      orders={ordersOf(trader).length ? <Orders trader={trader} campaign={campaign} who={who} onChange={deal} /> : undefined}
    />
  );
}
