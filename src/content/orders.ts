// Orders: finds the camp's traders make to measure, for trophies, a few fittings and gold. Each is
// made once. They open as chapters are won, the best last. Never a relic (finds/legends.ts): there is one of each. Rules: engine/orders.ts.

import { gradeOf, type Grade } from './finds/grades';
import type { FindId } from './finds/finds';
import { TRADE, type TraderId } from './traders';
import type { Parts } from './trophies';

export interface OrderRule {
  trader: TraderId;
  /** Chapters the company has won before the trader takes it. */
  chapters: number;
  parts: Parts;
}

const rule = (trader: TraderId, chapters: number, parts: Parts): OrderRule => ({ trader, chapters, parts });

const RULES = {
  chevron_shield: rule('smith', 1, { token: 2, fitting: 1 }),
  tidefork: rule('smith', 1, { claw: 1, bone: 1, fitting: 1 }),
  gatebreaker: rule('smith', 3, { token: 2, bone: 2, fitting: 2 }),
  gnarlbow: rule('smith', 3, { claw: 3, token: 1, fitting: 2 }),
  fenscale_hauberk: rule('smith', 5, { scale: 2, bone: 1, fitting: 2 }),
  dawnwing_blade: rule('smith', 6, { bone: 4, glass: 1, fitting: 3 }),
  cinderscale_cuirass: rule('smith', 6, { scale: 2, ember: 2, fitting: 3 }),
  threefold_doom: rule('smith', 8, { token: 5, glass: 1, fitting: 4 }),
  sunscale_armour: rule('smith', 8, { scale: 3, bone: 3, fitting: 4 }),
  alembic_staff: rule('scribe', 1, { bone: 2, fitting: 1 }),
  rimewood_staff: rule('scribe', 3, { bone: 2, glass: 1, fitting: 1 }),
  magmaclaw_staff: rule('scribe', 5, { ember: 2, claw: 1, fitting: 1 }),
  emberheart_orb: rule('scribe', 6, { ember: 3, glass: 1, fitting: 2 }),
  grudge_orb: rule('scribe', 8, { glass: 3, scale: 2, fitting: 3 }),
  oxblood_band: rule('jeweller', 1, { token: 1, bone: 1, fitting: 1 }),
  featherlight_ring: rule('jeweller', 3, { claw: 2, token: 1, fitting: 1 }),
  stargazers_ring: rule('jeweller', 6, { glass: 2, token: 2, fitting: 2 }),
  wyrmcoil_medal: rule('jeweller', 8, { scale: 2, claw: 3, fitting: 3 }),
} satisfies Partial<Record<FindId, OrderRule>>;

/** An order goes by the find it makes. */
export type OrderId = keyof typeof RULES;
export const ORDERS: Record<OrderId, OrderRule> = RULES;
export const ORDER_IDS = Object.keys(RULES) as OrderId[];

/** The work costs this share of what the find sells for; the company brings the rest. */
const WORK = 0.4;
/** Its price in gold, to the nearest ten. */
export const orderPrice = (id: OrderId): number => Math.round((TRADE.price[gradeOf(id) as Grade] * WORK) / 10) * 10;

export const ordersOf = (trader: TraderId): OrderId[] => ORDER_IDS.filter((id) => ORDERS[id].trader === trader);
