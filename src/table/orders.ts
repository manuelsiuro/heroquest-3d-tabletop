// Orders as they come through the network: known, whole, and nothing more. What they ask for may still
// make no sense at the table: that is for the rules to say.

import { SOLD_BLESSINGS } from '../content/blessings';
import { VALUABLE_GOLD } from '../content/chests';
import { FINDS } from '../content/finds/finds';
import { FIND_SLOTS } from '../content/finds/powers';
import { FIRE_IDS } from '../content/fireside';
import { ITEMS } from '../content/items';
import { ORDER_IDS } from '../content/orders';
import { OATH_IDS } from '../content/reckoning';
import { SCHOOLS, SPELLS } from '../content/spells';
import { TRADER_IDS } from '../content/traders';
import { FOLK_IDS } from '../content/world/folk';
import { PLACES } from '../content/world/places';
import { REGION_IDS } from '../content/world/region';
import type { CampAction } from '../engine/camp/actions';
import { BELT_ITEMS, DELVE_MUTATORS, DIFFICULTIES, GROWTH_STATS, HERO_ORDER, RISE_STATS, TALENTS, TRINKETS, type Action, type Goods } from '../engine/types';
import { either, keyOf, list, maybe, oneOf, oneShape, orNull, shape, text, whole, yes, type Check } from './shape';
import { PHRASES, PLAYINGS, type Order } from './types';

/** The longest thing said at the table. */
export const LONGEST = 300;

const hero = oneOf(HERO_ORDER);
const id = text();
const find = keyOf(FINDS);
const slot = oneOf(FIND_SLOTS);
const trader = oneOf(TRADER_IDS);
const place = keyOf(PLACES);
const tile = whole(0, 999);
const goods = either(either(shape({ find }), shape({ item: keyOf(ITEMS) })), shape({ valuable: keyOf(VALUABLE_GOLD) })) as Check<Goods>;
const aimed = { target: maybe(id), x: maybe(tile), y: maybe(tile) };
const choice = orNull(oneOf(['a', 'b'] as const));
const school = oneOf(SCHOOLS);

const action = oneShape<Action, 'a'>('a', {
  select: { hero },
  roll: {},
  move: { x: tile, y: tile },
  travel: { hero, x: tile, y: tile },
  door: { id },
  attack: { target: id },
  guard: {},
  cast: { spell: keyOf(SPELLS), ...aimed },
  searchTreasure: {},
  searchTraps: {},
  disarm: { trap: id },
  interact: { id },
  drink: {},
  holyWater: { target: id },
  use: { item: oneOf(BELT_ITEMS), ...aimed },
  bash: { id },
  pick: { trinket: orNull(oneOf(TRINKETS)) },
  grow: { hero, gain: either(oneOf(GROWTH_STATS), oneOf(TALENTS)) },
  skill: aimed,
  wearFind: { hero, find },
  shedFind: { hero, slot },
  giveFind: { hero, to: hero, find },
  useFind: { find, ...aimed },
  buy: { hero, trader: id, offer: whole(0, 99) },
  sell: { hero, trader: id, goods },
  talk: { hero, folk: oneOf(FOLK_IDS), node: id, reply: id },
  depart: {},
  end: {},
});

const campAction = oneShape<CampAction, 't'>('t', {
  wear: { hero, id: find },
  breakDown: { hero, id: find },
  shed: { hero, slot },
  give: { hero, to: hero, id: find },
  giveGold: { hero, to: hero, n: whole(1) },
  look: { hero, ids: list(find, 200) },
  buy: { hero, trader, depth: whole(0, 99), key: id },
  sell: { hero, trader, goods },
  sellValuables: { hero, trader },
  forge: { hero, kind: oneOf(['weaponRune', 'armorRune', 'focus'] as const) },
  heal: { hero },
  retrain: { hero },
  schools: { hero, schools: list(school, SCHOOLS.length) },
  spells: { hero, school, ids: list(keyOf(SPELLS), 20) },
  choose: { hero, gain: either(oneOf(RISE_STATS), oneOf(TALENTS)) },
  trinket: { hero, pick: orNull(oneOf(TRINKETS)) },
  order: { hero, id: oneOf(ORDER_IDS) },
  bless: { id: oneOf(SOLD_BLESSINGS) },
  goal: { id: orNull(oneOf(ORDER_IDS)) },
  road: { choice },
  talk: { id: oneOf(FIRE_IDS), way: maybe(oneOf(['a', 'b'] as const)) },
  difficulty: { to: oneOf(DIFFICULTIES) },
  layDown: { id: oneOf(OATH_IDS) },
  ledger: { way: id },
  read: {},
  walk: { to: place },
  settle: { choice },
  flee: {},
  rest: {},
  sleep: {},
  meal: {},
  build: {},
  deed: {},
  told: {},
});

const option = orNull(whole(0, 20));

export const checkOrder = oneShape<Order, 'o'>('o', {
  seat: { hero, to: orNull(id) },
  lead: { to: id },
  drop: { id },
  begin: { region: oneOf(REGION_IDS), difficulty: oneOf(DIFFICULTIES), schools: maybe(shape({ sellsword: maybe(list(school, 4)), runesmith: maybe(list(school, 4)), ranger: maybe(list(school, 4)), arcanist: maybe(list(school, 4)) })) },
  act: { hero, a: action },
  look: { hero, ids: list(find, 200) },
  undo: {},
  halt: {},
  abandon: {},
  camp: { a: campAction },
  journey: { to: place },
  setOut: { quest: id, onMap: maybe(yes), mutators: maybe(list(oneOf(DELVE_MUTATORS), DELVE_MUTATORS.length)) },
  again: { oaths: list(oneOf(OATH_IDS), OATH_IDS.length), region: oneOf(REGION_IDS) },
  daily: { day: text(10) },
  tale: { pack: text(200), own: maybe(yes), difficulty: maybe(oneOf(DIFFICULTIES)) },
  chapter: {},
  turn: { to: oneOf(PLAYINGS) },
  pick: { option },
  decide: { option },
  say: { text: text(LONGEST) },
  phrase: { id: oneOf(PHRASES) },
  mark: { at: either(shape({ x: tile, y: tile }), shape({ place })) },
});
