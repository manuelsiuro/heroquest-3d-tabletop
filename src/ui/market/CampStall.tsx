// A trader's counter between quests: deals and services change the campaign at once.
import { TRADERS, type TraderId } from '../../content/traders';
import type { CampDo } from '../../engine/camp/step';
import type { Campaign } from '../../engine/campaign';
import { campStock, type CampOffer } from '../../engine/market';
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
  act,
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
  act: CampDo;
}) {
  // (in a quest the board's animation plays the sound of a deal)
  const deal: CampDo = (a) => {
    audio.play('buy');
    return act(a);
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
        buy: (o) => deal({ t: 'buy', hero: who, trader, depth, key: (o as CampOffer).key }),
        sell: (goods) => deal({ t: 'sell', hero: who, trader, goods }),
        sellValuables: () => deal({ t: 'sellValuables', hero: who, trader }),
      }}
      services={services?.length ? <Services campaign={campaign} who={who} services={services} act={act} /> : undefined}
      orders={ordersOf(trader).length ? <Orders trader={trader} campaign={campaign} who={who} act={deal} /> : undefined}
    />
  );
}
