// A trader's counter between quests: deals and services change the campaign at once.
import { TRADERS, type TraderId } from '../../content/traders';
import type { Campaign } from '../../engine/campaign';
import { campBuy, campSell, campSellValuables, campStock, type CampOffer } from '../../engine/market';
import type { HeroClass } from '../../engine/types';
import { Services, type Service } from './Services';
import { Wares } from './Wares';

export function CampStall({
  campaign,
  who,
  trader,
  depth,
  services = TRADERS[trader].services,
  scroll,
  onChange,
}: {
  campaign: Campaign;
  who: HeroClass;
  trader: TraderId;
  /** How deep their stock is (0 to 2). */
  depth: number;
  services?: readonly Service[];
  scroll?: boolean;
  onChange(c: Campaign): void;
}) {
  return (
    <Wares
      key={trader}
      h={campaign.party.find((x) => x.cls === who)!}
      trader={trader}
      stock={campStock(campaign, trader, depth)}
      scroll={scroll}
      deals={{
        buy: (o) => onChange(campBuy(campaign, who, o as CampOffer)),
        sell: (goods) => onChange(campSell(campaign, who, trader, goods)),
        sellValuables: () => onChange(campSellValuables(campaign, who, trader)),
      }}
      services={services?.length ? <Services campaign={campaign} who={who} services={services} onChange={onChange} /> : undefined}
    />
  );
}
