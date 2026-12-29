// Anything a company could ask for between two quests, sense or nonsense: the camp's rules must take all
// of it (tests/camp.test.ts, and the table of several players).

import { SOLD_BLESSINGS } from '../src/content/blessings';
import { VALUABLE_GOLD } from '../src/content/chests';
import { FINDS, type FindId } from '../src/content/finds/finds';
import { FIND_SLOTS, type FindSlot } from '../src/content/finds/powers';
import { FIRE_IDS } from '../src/content/fireside';
import { ITEMS } from '../src/content/items';
import { ORDER_IDS } from '../src/content/orders';
import { OATH_IDS } from '../src/content/reckoning';
import { SCHOOLS, spellsOfSchool } from '../src/content/spells';
import { TRADER_IDS } from '../src/content/traders';
import { PLACES } from '../src/content/world/places';
import { regionIn } from '../src/content/world/regions';
import type { CampAction } from '../src/engine/camp/actions';
import { campDepth, type Campaign } from '../src/engine/campaign';
import { nextChoice } from '../src/engine/growth';
import { worldOf } from '../src/engine/journey';
import { campStock, sellable } from '../src/engine/market';
import { DIFFICULTIES, HERO_ORDER, type Goods, type HeroClass } from '../src/engine/types';
import { pick, type Rand } from './fuzz';

const keys = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];

/** One action of each kind, more often than not about something the company has. */
const MAKE: { [T in CampAction['t']]: (c: Campaign, r: Rand) => CampAction & { t: T } } = {
  wear: (c, r) => ({ t: 'wear', ...held(c, r) }),
  breakDown: (c, r) => ({ t: 'breakDown', ...held(c, r) }),
  shed: (c, r) => {
    const h = pick(r, c.party);
    const worn = Object.keys(h.finds.worn) as FindSlot[];
    return { t: 'shed', hero: h.cls, slot: pick(r, worn.length ? worn : FIND_SLOTS) };
  },
  give: (c, r) => ({ t: 'give', ...held(c, r), to: pick(r, HERO_ORDER) }),
  giveGold: (_, r) => ({ t: 'giveGold', hero: pick(r, HERO_ORDER), to: pick(r, HERO_ORDER), n: pick(r, [0, -5, 10, 2.5, 50, 1e9, NaN]) }),
  look: (c, r) => {
    const { hero, id } = held(c, r);
    return { t: 'look', hero, ids: [id] };
  },
  buy: (c, r) => {
    const trader = pick(r, TRADER_IDS);
    const depth = campDepth(c);
    return { t: 'buy', hero: pick(r, HERO_ORDER), trader, depth, key: r() < 0.1 ? 'smith:nothing' : pick(r, campStock(c, trader, depth)).key };
  },
  sell: (c, r) => {
    const h = pick(r, c.party);
    const own = sellable(h).map((x) => x.goods);
    const any: Goods[] = [{ find: pick(r, keys(FINDS)) }, { item: pick(r, keys(ITEMS)) }, { valuable: pick(r, keys(VALUABLE_GOLD)) }];
    return { t: 'sell', hero: h.cls, trader: pick(r, TRADER_IDS), goods: pick(r, own.length && r() < 0.8 ? own : any) };
  },
  sellValuables: (_, r) => ({ t: 'sellValuables', hero: pick(r, HERO_ORDER), trader: pick(r, TRADER_IDS) }),
  forge: (_, r) => ({ t: 'forge', hero: pick(r, HERO_ORDER), kind: pick(r, ['weaponRune', 'armorRune', 'focus'] as const) }),
  heal: (_, r) => ({ t: 'heal', hero: pick(r, HERO_ORDER) }),
  retrain: (_, r) => ({ t: 'retrain', hero: pick(r, HERO_ORDER) }),
  schools: (_, r) => ({ t: 'schools', hero: pick(r, HERO_ORDER), schools: SCHOOLS.filter(() => r() < 0.5) }),
  spells: (_, r) => {
    const school = pick(r, SCHOOLS);
    return { t: 'spells', hero: pick(r, HERO_ORDER), school, ids: spellsOfSchool(school).map((s) => s.id).filter(() => r() < 0.6) };
  },
  choose: (c, r) => {
    const h = pick(r, c.party);
    return { t: 'choose', hero: h.cls, gain: pick(r, nextChoice(h)?.options ?? nextChoice({ ...h, level: 2, rises: [], talents: [] })!.options) } as CampAction & { t: 'choose' };
  },
  trinket: (c, r) => ({ t: 'trinket', hero: pick(r, HERO_ORDER), pick: pick(r, [null, ...(c.pendingTrinket?.options ?? [])]) }),
  order: (_, r) => ({ t: 'order', hero: pick(r, HERO_ORDER), id: pick(r, ORDER_IDS) }),
  bless: (_, r) => ({ t: 'bless', id: pick(r, SOLD_BLESSINGS) }),
  goal: (_, r) => ({ t: 'goal', id: pick(r, [null, ...ORDER_IDS]) }),
  road: (_, r) => ({ t: 'road', choice: pick(r, ['a', 'b', null]) }),
  talk: (_, r) => ({ t: 'talk', id: pick(r, FIRE_IDS), way: pick(r, ['a', 'b', undefined]) }),
  difficulty: (_, r) => ({ t: 'difficulty', to: pick(r, DIFFICULTIES) }),
  layDown: (_, r) => ({ t: 'layDown', id: pick(r, OATH_IDS) }),
  ledger: (c, r) => ({ t: 'ledger', way: pick(r, ['nothing', ...regionIn(c).ending.ways.map((w) => w.id)]) }),
  read: () => ({ t: 'read' }),
  walk: (c, r) => ({ t: 'walk', to: pick(r, r() < 0.8 ? worldOf(c).seen : keys(PLACES)) }),
  settle: (_, r) => ({ t: 'settle', choice: pick(r, ['a', 'b', null]) }),
  flee: () => ({ t: 'flee' }),
  rest: () => ({ t: 'rest' }),
  sleep: () => ({ t: 'sleep' }),
  meal: () => ({ t: 'meal' }),
  build: () => ({ t: 'build' }),
  deed: () => ({ t: 'deed' }),
  told: () => ({ t: 'told' }),
};

/** A hero and a find: one they have, or any. */
function held(c: Campaign, r: Rand): { hero: HeroClass; id: FindId } {
  const h = pick(r, c.party);
  const own = [...h.finds.spare, ...h.finds.pack.map((p) => p.id), ...(Object.values(h.finds.worn) as FindId[])];
  return { hero: h.cls, id: pick(r, own.length && r() < 0.85 ? own : keys(FINDS)) };
}

export const CAMP_KINDS = keys(MAKE);

export const randomCampAction = (c: Campaign, r: Rand, kind = pick(r, CAMP_KINDS)): CampAction => MAKE[kind](c, r);
