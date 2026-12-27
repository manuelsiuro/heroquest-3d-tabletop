// What a trader of the camp makes to order: each find with the trophies, fittings and gold it takes,
// what is still missing, and the mark of the one the company works towards.
import { ordersOf, orderPrice, type OrderId } from '../../content/orders';
import { TROPHY } from '../../content/trophies';
import type { TraderId } from '../../content/traders';
import type { Campaign } from '../../engine/campaign';
import { cannotOrder, fillOrder, ordersIn, pouchOf, setGoal } from '../../engine/orders';
import type { HeroClass } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { FindLines } from '../finds/FindLines';
import { Icon } from '../forge/icons';
import { FindArt } from '../forge/itemArt';
import { Needs, PartCounts } from './parts';

function Order({ id, campaign, who, onChange }: { id: OrderId; campaign: Campaign; who: HeroClass; onChange(c: Campaign): void }) {
  const { held, goal, filled } = pouchOf(campaign);
  const why = cannotOrder(campaign, id);
  const later = ordersIn(campaign, id);
  const made = filled.includes(id);
  const item = t(`item.${id}.name`);
  const cost = orderPrice(id);
  const isGoal = goal === id;
  return (
    <li className={`f-socket flex flex-col gap-2 px-2.5 py-2.5 ${made ? 'opacity-75' : ''}`}>
      <div className="flex items-start gap-2.5">
        <FindArt id={id} size={52} />
        <div className="min-w-0 flex-1">
          <h4 className="font-display text-[0.92rem] leading-tight font-bold text-[#f0dcb4]">{item}</h4>
          <FindLines id={id} h={made ? undefined : campaign.party.find((h) => h.cls === who)} party={campaign.party} />
        </div>
        {made && (
          <span className="flex shrink-0 items-center gap-1 font-display text-[0.76rem] font-bold text-[#d9a35a]">
            <Icon name="check" size={13} />
            {t('order.made')}
          </span>
        )}
      </div>
      {!made && (
        <>
          <Needs id={id} held={held} />
          {why && why !== 'order.missing' && <p className="text-[0.76rem] text-[#ff9c86] italic">{t(why, { n: later })}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              className={`f-choice flex min-h-11 items-center gap-1.5 px-3 font-display text-[0.8rem] font-bold ${isGoal ? 'is-on' : ''}`}
              aria-pressed={isGoal}
              aria-label={t('order.goalFor', { item })}
              onClick={() => {
                audio.play('click');
                onChange(setGoal(campaign, isGoal ? null : id));
              }}
            >
              <Icon name={isGoal ? 'check' : 'search'} size={13} />
              {t(isGoal ? 'order.isGoal' : 'order.goal')}
            </button>
            <button className={`f-btn !min-h-11 !px-3 !text-[0.82rem] ${why ? '' : 'f-btn-ember'}`} disabled={Boolean(why)} aria-label={t('order.makeFor', { item, gold: cost })} onClick={() => onChange(fillOrder(campaign, id, who))}>
              {t('order.make')}
              <Icon name="coin" size={13} />
              <span className="f-num">{cost}</span>
            </button>
          </div>
        </>
      )}
    </li>
  );
}

export function Orders({ trader, campaign, who, onChange }: { trader: TraderId; campaign: Campaign; who: HeroClass; onChange(c: Campaign): void }) {
  const { held, filled, goal } = pouchOf(campaign);
  // the goal first, then those that can be made, those still to open, and those that were made
  const rank = (id: OrderId) => (filled.includes(id) ? 3 : id === goal ? 0 : ordersIn(campaign, id) ? 2 : 1);
  const ids = ordersOf(trader).sort((a, b) => rank(a) - rank(b));
  return (
    <>
      <p className="text-[0.82rem] leading-snug text-[#cdbb98]">{t('order.intro', { hero: t(`hero.${who}.name`), chance: Math.round(TROPHY.chance * 100) })}</p>
      <PartCounts parts={held} all label={t('trophy.pouch')} />
      <ul className="flex flex-col gap-2">
        {ids.map((id) => (
          <Order key={id} id={id} campaign={campaign} who={who} onChange={onChange} />
        ))}
      </ul>
    </>
  );
}
