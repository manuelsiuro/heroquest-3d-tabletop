// The company's trophies and fittings in pictures and numbers: what the pouch holds, and how far an
// order has come. The market, the camp, the results and the logbook show the same.
import type { OrderId } from '../../content/orders';
import { PART_IDS, type PartId, type Parts, type TrophyId } from '../../content/trophies';
import { heldWith, needsOf } from '../../engine/orders';
import { emptyPouch, plusParts, type Pouch } from '../../engine/pouch';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { Icon } from '../forge/icons';
import { PartArt } from '../forge/itemArt';

export const partName = (id: PartId, n = 1) => t(`trophy.${id}`, { n });

/** "Ember hearts: 2 of 3". */
export const needWords = ({ part, have, need }: { part: PartId; have: number; need: number }) => t('order.have', { what: partName(part, need), have, need });

/** Every part an order takes, in one line of words. */
export const orderWords = (id: OrderId, held: Parts) => needsOf(id, held).map(needWords).join(' · ');

/** What to say as a foe leaves a trophy: which, and how far the goal has come with all that lies on the board. */
export function trophyWords(id: TrophyId, s: GameState, pouch: Pouch = emptyPouch()): string {
  const left = t('trophy.left', { trophy: partName(id) });
  if (!pouch.goal) return left;
  const lying = s.loot.flatMap((l) => l.trophies ?? []).reduce<Parts>((sum, x) => plusParts(sum, { [x]: 1 }), s.hunt?.got ?? {});
  const need = needsOf(pouch.goal, heldWith(pouch, lying)).find((x) => x.part === id);
  return need ? `${left} ${t('trophy.toward', { have: need.have, need: need.need, item: t(`item.${pouch.goal}.name`) })}` : left;
}

/** What the pouch holds, each with its number. `all`: the kinds it has none of too; `named`: with their names beside them. */
export function PartCounts({ parts, all, named, label }: { parts: Parts; all?: boolean; named?: boolean; label: string }) {
  const ids = PART_IDS.filter((id) => all || parts[id]);
  return (
    <ul className={named ? 'grid grid-cols-2 gap-1.5' : 'flex flex-wrap gap-1.5'} aria-label={label}>
      {ids.map((id) => {
        const n = parts[id] ?? 0;
        return (
          <li key={id} className={`flex items-center gap-1.5 ${n ? '' : 'opacity-50'}`} title={partName(id)}>
            <PartArt id={id} size={34} />
            <span className="f-num text-[0.9rem] font-bold text-[#f0dcb4]" aria-hidden="true">
              {n} {named && <span className="font-sans text-[0.82rem] leading-tight font-normal text-[#cdbb98]">{partName(id, n)}</span>}
            </span>
            <span className="sr-only">{t('trophy.held', { n, what: partName(id, n) })}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** What an order takes, against what is held: each part with its number, and who leaves those that are missing. */
export function Needs({ id, held, from = true }: { id: OrderId; held: Parts; from?: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {needsOf(id, held).map((x) => {
        const done = x.have >= x.need;
        return (
          <li key={x.part} className="flex items-center gap-2 text-left">
            <PartArt id={x.part} size={30} />
            <span className="min-w-0 flex-1 text-[0.82rem] leading-tight">
              <span className={`flex items-center gap-1.5 font-bold ${done ? 'text-[#9bd6a4]' : 'text-[#ffd59a]'}`}>
                {needWords(x)}
                {done && <Icon name="check" size={12} />}
              </span>
              {!done && from && <span className="block text-[0.76rem] text-[#a8977a]">{t(`trophy.${x.part}.from`)}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
