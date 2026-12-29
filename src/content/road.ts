// What the company meets on the road to the next quest: a scene, two things to do about it, and
// always the choice to walk on. Texts: `road.<id>`, `.text`, `.<option>`, `.<option>.ok` and, where
// luck decides, `.<option>.bad`.

import type { ConsumableId } from '../engine/types';
import type { BlessingId } from './blessings';
import type { RegionId } from './world/region';

export type RoadEffect =
  /** Gold for the company (its worth grows with the quests won). */
  | ['gold', number]
  | ['item', ConsumableId, number]
  /** A find of the depth the company has reached. */
  | ['find']
  /** One hero is wounded: a Body less until tended. */
  | ['wound']
  /** Every wound is tended; with none to tend, a draught instead. */
  | ['rest']
  | ['blessing', BlessingId];

export interface RoadOption {
  /** Gold it takes (its worth grows too), or a draught. */
  gold?: number;
  draught?: boolean;
  /** The chance that it goes well, where it may not. */
  odds?: number;
  ok: RoadEffect[];
  bad?: RoadEffect[];
}

export const ROAD_OPTIONS = ['a', 'b'] as const;
export type RoadChoice = (typeof ROAD_OPTIONS)[number];

/** Gold on the road is worth this much more for each quest won. */
export const ROAD_GOLD_GROWTH = 0.5;

export const ROAD = {
  toll_bridge: { a: { gold: 20, ok: [['blessing', 'calm']] }, b: { odds: 0.6, ok: [['gold', 40]], bad: [['wound']] } },
  pilgrim: { a: { draught: true, ok: [['blessing', 'mercy']] }, b: { ok: [['gold', 35], ['blessing', 'omen']] } },
  shrine: { a: { gold: 25, ok: [['blessing', 'vigour']] }, b: { odds: 0.5, ok: [['find']], bad: [['blessing', 'omen']] } },
  dice: { a: { gold: 25, odds: 0.5, ok: [['gold', 60]] }, b: { ok: [['item', 'draught', 1]] } },
  cart: { a: { ok: [['gold', 25], ['item', 'lantern_oil', 1]] }, b: { odds: 0.6, ok: [['find']], bad: [['wound']] } },
  witch: { a: { gold: 25, ok: [['item', 'draught', 2]] }, b: { odds: 0.6, ok: [['blessing', 'fortune']], bad: [['blessing', 'omen']] } },
  inn: { a: { gold: 15, ok: [['rest']] }, b: { ok: [['blessing', 'fortune']] } },
  gallows: { a: { ok: [['blessing', 'mercy']] }, b: { ok: [['gold', 50], ['blessing', 'omen']] } },
  deserters: { a: { gold: 15, ok: [['item', 'fire_flask', 1], ['item', 'smoke_bomb', 1]] }, b: { odds: 0.65, ok: [['find']], bad: [['wound']] } },
  ford: { a: { odds: 0.55, ok: [['gold', 30], ['blessing', 'calm']], bad: [['wound']] }, b: { ok: [['item', 'poultice', 1]] } },
} as const satisfies Record<string, Record<RoadChoice, RoadOption>>;

export type RoadId = keyof typeof ROAD;
export const ROAD_IDS = Object.keys(ROAD) as RoadId[];

/** Scenes that only some lands could show: an oak and a cold river are not met in a waste of sand. */
const ONLY: Partial<Record<RoadId, readonly RegionId[]>> = { shrine: ['vale', 'deep'], ford: ['vale', 'rime', 'deep'], witch: ['vale', 'coast', 'deep'] };
/** Those met in a land. */
export const roadsOf = (region: RegionId): RoadId[] => ROAD_IDS.filter((id) => ONLY[id]?.includes(region) ?? true);
export const roadOption = (id: RoadId, o: RoadChoice): RoadOption => ROAD[id][o];
