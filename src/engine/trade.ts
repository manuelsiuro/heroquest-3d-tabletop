// Trading with a trader who stands on the quest's map: next to them, without an action.

import type { Ctx } from './ctx';
import { gainFind, lookedAt } from './finds/carry';
import { buyError, offerCost, payOffer, sellGoods } from './market';
import { heroById, onBoard, touching } from './queries';
import type { Board } from './board';
import type { GameState, Goods, HeroClass, HeroState, TraderState } from './types';

/** The traders a hero stands next to. */
export const tradersNear = (s: GameState, b: Board, h: HeroState): TraderState[] =>
  onBoard(h) ? s.traders.filter((t) => touching(s, b, h.x, h.y, t.x, t.y)) : [];

function meet(ctx: Ctx, who: HeroClass, id: string): { h: HeroState; t: TraderState } | null {
  const h = heroById(ctx.s, who);
  const t = h && tradersNear(ctx.s, ctx.b, h).find((x) => x.id === id);
  return t ? { h, t } : null;
}

export function buyFrom(ctx: Ctx, who: HeroClass, trader: string, offer: number): string | null {
  const met = meet(ctx, who, trader);
  const o = met?.t.stock[offer];
  if (!met || !o) return 'err.noTrader';
  const { h, t } = met;
  const err = buyError(h, o);
  if (err) return err;
  const cost = offerCost(h, o);
  payOffer(h, o);
  if (o.once) t.stock.splice(offer, 1);
  ctx.ev.push({ t: 'trade', hero: h.id, trader: t.id, goods: o.goods, gold: cost });
  if (!('find' in o.goods)) return null;
  const refused = gainFind(ctx, h.id, o.goods.find);
  // what was chosen at the counter is nothing new
  lookedAt(h, [o.goods.find]);
  return refused;
}

export function sellTo(ctx: Ctx, who: HeroClass, trader: string, goods: Goods): string | null {
  const met = meet(ctx, who, trader);
  if (!met) return 'err.noTrader';
  const gold = sellGoods(met.h, met.t.trader, goods);
  if (gold === null) return 'err.noFind';
  ctx.ev.push({ t: 'trade', hero: who, trader, goods, gold, sold: true });
  return null;
}
