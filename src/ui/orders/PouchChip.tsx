// The company's pouch at the camp: how far the goal order has come, and all the pouch holds, a tap away.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ORDERS, type OrderId } from '../../content/orders';
import { TROPHY, TROPHY_IDS } from '../../content/trophies';
import type { Campaign } from '../../engine/campaign';
import { cannotOrder, needsOf, openOrders, partsReady, pouchOf } from '../../engine/orders';
import { partsIn } from '../../engine/pouch';
import { t } from '../../i18n';
import { Modal } from '../components/Modal';
import { Icon } from '../forge/icons';
import { FindArt, PartArt } from '../forge/itemArt';
import { Needs, PartCounts } from './parts';

/** Nothing before the first trophy. `onOrders`: to the market, at the trader of this order. */
export function PouchChip({ campaign, onOrders }: { campaign: Campaign; onOrders(id?: OrderId): void }) {
  const [open, setOpen] = useState(false);
  const pouch = pouchOf(campaign);
  const { held, goal } = pouch;
  if (!partsIn(held) && !goal) return null;
  const needs = goal ? needsOf(goal, held) : [];
  const sum = (key: 'have' | 'need') => needs.reduce((n, x) => n + x[key], 0);
  // the part that is missing most, or the first
  const shown = needs.find((x) => x.have < x.need)?.part ?? TROPHY_IDS.find((id) => held[id]) ?? 'fitting';
  const count = goal ? t('order.sum', { have: sum('have'), need: sum('need') }) : String(partsIn(held));
  const label = goal ? t('order.goalAt', { item: t(`item.${goal}.name`), have: sum('have'), need: sum('need') }) : t('trophy.pouch');
  const ready = openOrders(campaign).filter((id) => partsReady(id, held));
  const go = (id?: OrderId) => {
    setOpen(false);
    onOrders(id);
  };
  return (
    <>
      <button className="f-choice pointer-events-auto flex min-h-11 max-w-full items-center gap-1.5 py-0.5 pr-3 pl-1.5 text-[0.84rem] text-[#ffe2ac]" aria-label={`${label} (${count})`} title={label} onClick={() => setOpen(true)}>
        <PartArt id={shown} size={32} />
        {/* (a phone has room for the number alone: the picture and the label say of what) */}
        <span className="min-w-0 truncate max-[430px]:hidden [@media(max-height:520px)]:hidden">{goal ? t(`item.${goal}.name`) : t('trophy.pouch')}</span>
        <span className="f-num shrink-0 font-bold">{count}</span>
        {goal && !cannotOrder(campaign, goal) && <Icon name="check" size={14} className="shrink-0 text-[#9bd6a4]" />}
      </button>
      {open &&
        createPortal(
          <Modal
            title={t('trophy.pouch')}
            onClose={() => setOpen(false)}
            footer={
              <button className="f-btn f-btn-ember" onClick={() => go(goal ?? ready[0])} data-autofocus>
                <Icon name="coin" size={16} />
                {t('order.toTraders')}
              </button>
            }
          >
            <p className="mb-3 text-[0.92rem] leading-snug text-[#cdbb98]">{t('trophy.intro', { chance: Math.round(TROPHY.chance * 100) })}</p>
            <PartCounts parts={held} all named label={t('trophy.pouch')} />
            {goal ? (
              <section className="mt-4">
                <h3 className="f-kicker mb-1.5">{t('order.isGoal')}</h3>
                <div className="f-socket flex items-start gap-3 px-3 py-3">
                  <FindArt id={goal} size={52} />
                  <div className="min-w-0 flex-1">
                    <h4 className="mb-1.5 font-display text-[0.95rem] leading-tight font-bold text-[#f0dcb4]">
                      {t(`item.${goal}.name`)} <span className="block text-[0.78rem] font-normal text-[#a8977a]">{t(`trader.${ORDERS[goal].trader}.title`)}</span>
                    </h4>
                    <Needs id={goal} held={held} />
                  </div>
                </div>
              </section>
            ) : (
              <p className="mt-4 text-[0.88rem] text-[#a8977a] italic">{t('order.noGoal')}</p>
            )}
            {ready.length > 0 && (
              <section className="mt-4">
                <h3 className="f-kicker mb-1.5">{t('order.ready')}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {ready.map((id) => (
                    <li key={id}>
                      <button className="f-choice flex min-h-11 items-center gap-1.5 py-1 pr-2.5 pl-1 text-left text-[0.82rem]" onClick={() => go(id)}>
                        <FindArt id={id} size={34} />
                        {t(`item.${id}.name`)}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </Modal>,
          document.body,
        )}
    </>
  );
}
