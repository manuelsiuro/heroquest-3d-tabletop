// What the belt holds, and what the hero may do with each thing now.
import { RARE_BELT_ITEMS } from '../../content/items';
import { beltCount, canAct, canDrink, canUse, holyWaterTargets } from '../../engine/queries';
import { BELT_ITEMS, type BeltItem, type ConsumableId, type GameState, type HeroState } from '../../engine/types';
import { t } from '../../i18n';
import { BELT_UI, beltError, beltRule, itemDesc } from '../contentText';

export type InventoryUse = 'drink' | 'holy' | BeltItem;

export interface BeltRow {
  id: ConsumableId;
  n: number;
  /** What the item does. */
  text: string;
  /** Its button (none: it is used by itself, in its time). */
  use?: InventoryUse;
  verb?: string;
  can: boolean;
  /** Why it cannot be used now. */
  why?: string;
}

/** `mine`: it is this hero's turn; `notYet`: what is said when it is not. */
export function beltRows(s: GameState, h: HeroState, mine: boolean, notYet: string): BeltRow[] {
  const whyNot = (use: InventoryUse) =>
    use === 'drink' || use === 'holy' ? t(use === 'drink' ? 'err.fullBody' : !canAct(s, h) ? 'err.acted' : 'inv.noUndead') : t(beltError(use, canUse(s, h, use) ?? 'err.acted'));
  const row = (id: ConsumableId, n: number, text: string, use: InventoryUse, verb: string, able: boolean): BeltRow => {
    const can = mine && able;
    return { id, n, text, use, verb, can, why: can ? undefined : mine ? whyNot(use) : notYet };
  };
  return [
    row('draught', h.draughts, itemDesc('draught'), 'drink', t('inv.drink'), canDrink(s, h)),
    row('holy_water', h.holyWater, itemDesc('holy_water'), 'holy', t('inv.throw'), canAct(s, h) && holyWaterTargets(s, h).length > 0),
    // fire flasks, smoke bombs, ember scrolls, lantern oil: any hero's action, with the engine's own checks
    // (the rarer ones only once carried)
    ...BELT_ITEMS.filter((id) => !(RARE_BELT_ITEMS as readonly BeltItem[]).includes(id) || beltCount(h, id) > 0).map((id) =>
      row(id, beltCount(h, id), beltRule(id), id, t(BELT_UI[id].verb), canUse(s, h, id) == null)
    ),
    { id: 'trap_kit', n: h.trapKits, text: t('inv.trapKit'), can: false },
  ];
}
