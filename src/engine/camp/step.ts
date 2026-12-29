// The rules between two quests in one function, as engine/reducer.ts is for a quest: the same company
// and the same action always give the same result, alone or at a table of several players. An action
// that changes nothing, or that cannot be done, gives the very same company back.

import { FIRESIDE } from '../../content/fireside';
import { bless, campGive, campLook, campShed, campWear, choose, forgeUpgrade, healWound, resolvePendingTrinket, retrain, setCarriedSpells, setDifficulty, setHeroSchools, transferGold, type Campaign } from '../campaign';
import { settleLedger } from '../ending';
import { talkOver, talksWaiting } from '../fireside';
import { build, buyFood, deedDone, explained, flee, makeCamp, sleepAtInn, walkTo, type DeedGain } from '../journey';
import { allRead } from '../logbook';
import { campBuy, campSell, campSellValuables, campStock } from '../market';
import { settle, type MeetGain } from '../meeting';
import { breakDown, fillOrder, setGoal } from '../orders';
import { layDown } from '../reckoning';
import { chooseRoad, type RoadGain } from '../road';
import type { CampAction } from './actions';

type Kind = CampAction['t'];
type Of<T extends Kind> = CampAction & { t: T };

/** What some actions bring, for the screen to tell. */
interface Gains {
  road: RoadGain;
  settle: MeetGain;
  deed: DeedGain;
}

export interface CampResult<T extends Kind = Kind> {
  campaign: Campaign;
  /** Luck was with the company (always so where none is needed). */
  ok: boolean;
  gains: Array<T extends keyof Gains ? Gains[T] : never>;
}

/** Does an action, on the company as it is, and tells what came of it. */
export type CampDo = <A extends CampAction>(a: A) => CampResult<A['t']>;

type Rule<T extends Kind> = (c: Campaign, a: Of<T>) => T extends keyof Gains ? CampResult<T> : Campaign;

const RULES: { [T in Kind]: Rule<T> } = {
  wear: (c, a) => campWear(c, a.hero, a.id),
  shed: (c, a) => campShed(c, a.hero, a.slot),
  give: (c, a) => campGive(c, a.hero, a.to, a.id),
  giveGold: (c, a) => transferGold(c, a.hero, a.to, a.n),
  look: (c, a) => campLook(c, a.hero, a.ids),
  breakDown: (c, a) => breakDown(c, a.hero, a.id),
  buy: (c, a) => {
    const offer = campStock(c, a.trader, a.depth).find((o) => o.key === a.key);
    return offer ? campBuy(c, a.hero, offer) : c;
  },
  sell: (c, a) => campSell(c, a.hero, a.trader, a.goods),
  sellValuables: (c, a) => campSellValuables(c, a.hero, a.trader),
  forge: (c, a) => forgeUpgrade(c, a.hero, a.kind),
  heal: (c, a) => healWound(c, a.hero),
  retrain: (c, a) => retrain(c, a.hero),
  schools: (c, a) => setHeroSchools(c, a.hero, a.schools),
  spells: (c, a) => setCarriedSpells(c, a.hero, a.school, a.ids),
  choose: (c, a) => choose(c, a.hero, a.gain),
  trinket: (c, a) => (c.pendingTrinket?.hero === a.hero ? resolvePendingTrinket(c, a.pick) : c),
  order: (c, a) => fillOrder(c, a.id, a.hero),
  bless: (c, a) => bless(c, a.id),
  goal: (c, a) => setGoal(c, a.id),
  road: (c, a) => (c.road ? chooseRoad(c, a.choice) : { campaign: c, ok: false, gains: [] }),
  // (a talk with a question in it is over once it is answered)
  talk: (c, a) => (talksWaiting(c).includes(a.id) && Boolean(FIRESIDE[a.id].ask) === Boolean(a.way) ? talkOver(c, a.id, a.way) : c),
  difficulty: (c, a) => setDifficulty(c, a.to),
  layDown: (c, a) => layDown(c, a.id),
  ledger: (c, a) => settleLedger(c, a.way),
  read: (c, a) => allRead(c, a.facts),
  walk: (c, a) => walkTo(c, a.to),
  settle: (c, a) => settle(c, a.choice),
  flee: (c) => flee(c),
  rest: (c) => makeCamp(c),
  sleep: (c) => sleepAtInn(c),
  meal: (c) => buyFood(c),
  build: (c) => build(c),
  deed: (c) => {
    const done = deedDone(c);
    return done ? { ...done, ok: true } : { campaign: c, ok: false, gains: [] };
  },
  told: (c) => explained(c),
};

export function campStep<A extends CampAction>(c: Campaign, a: A): CampResult<A['t']> {
  const out = (RULES[a.t] as (c: Campaign, a: CampAction) => Campaign | CampResult)(c, a);
  const r: CampResult = 'campaign' in out ? out : { campaign: out, ok: true, gains: [] };
  // (some rules copy the company before they find there is nothing to do)
  if (JSON.stringify(r.campaign) === JSON.stringify(c)) return { campaign: c, ok: false, gains: [] };
  return r as CampResult<A['t']>;
}
